import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

/**
 * Claude through the local Claude Code CLI (`claude -p`), using whatever login
 * the CLI already has. Used when no ANTHROPIC_API_KEY is set.
 * Each call is one headless, tool-less, session-less CLI run.
 *
 * Live interviewer turns use a pre-started process: starting the CLI costs
 * about a second, so after each turn we start the next turn's process and let
 * it wait for its prompt (stream-json input waits; plain `-p` stdin doesn't).
 * Each process still answers exactly one prompt, so no context carries over.
 */

const BIN_CANDIDATES = [process.env.FR_CLAUDE_BIN, "claude", path.join(os.homedir(), ".local/bin/claude")].filter(Boolean) as string[];

let bin: string | null | undefined;

function env() {
  const e = { ...process.env };
  // Allow running from inside a Claude Code session, and never pass an API key we don't intend to use.
  delete e.CLAUDECODE;
  delete e.CLAUDE_CODE_ENTRYPOINT;
  return e;
}

/** Path of a working `claude` binary, or null. Cached per server process. */
export function cliBinary(): string | null {
  if (bin !== undefined) return bin;
  bin = null;
  for (const b of BIN_CANDIDATES) {
    try {
      execFileSync(b, ["--version"], { timeout: 8000, stdio: "pipe", env: env() });
      bin = b;
      break;
    } catch {}
  }
  return bin;
}

export interface CliResult {
  is_error?: boolean;
  subtype?: string;
  result?: string;
  stop_reason?: string;
  structured_output?: unknown;
  total_cost_usd?: number;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_read_input_tokens?: number;
    cache_creation_input_tokens?: number;
  };
}

function baseArgs(o: { model: string; effort: string; system: string; tools?: string }) {
  return [
    "-p",
    "--model", o.model,
    "--effort", o.effort,
    "--system-prompt", o.system,
    "--tools", o.tools ?? "",
    "--no-session-persistence",
    "--strict-mcp-config",
    "--setting-sources", "",
  ];
}

function neutralDir() {
  // Run outside the project so no project CLAUDE.md or settings are picked up.
  return fs.mkdtempSync(path.join(os.tmpdir(), "firstround-cli-"));
}

/** One structured call. Returns the CLI's final result object. */
export async function cliJson(o: {
  model: string;
  effort: string;
  system: string;
  prompt: string;
  jsonSchema: object;
  files?: { name: string; data: Buffer }[];
  timeoutMs?: number;
}): Promise<CliResult> {
  const b = cliBinary();
  if (!b) throw new Error("Claude CLI not found");
  const cwd = neutralDir();
  for (const f of o.files ?? []) fs.writeFileSync(path.join(cwd, f.name), f.data);
  const args = [
    ...baseArgs({ ...o, tools: o.files?.length ? "Read" : "" }),
    ...(o.files?.length ? ["--allowedTools", "Read"] : []),
    "--output-format", "json",
    "--json-schema", JSON.stringify(o.jsonSchema),
  ];
  try {
    const out = await new Promise<string>((resolve, reject) => {
      const child = spawn(b, args, { cwd, env: env(), stdio: ["pipe", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => {
        child.kill("SIGTERM");
        reject(new Error("Claude CLI timed out"));
      }, o.timeoutMs ?? 180_000);
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", reject);
      child.on("close", (code) => {
        clearTimeout(timer);
        if (!stdout.trim()) reject(new Error(`Claude CLI exited with ${code}: ${stderr.slice(0, 300)}`));
        else resolve(stdout);
      });
      child.stdin.end(o.prompt);
    });
    const res = JSON.parse(out) as CliResult;
    if (res.is_error) throw new Error(`Claude CLI error: ${String(res.result ?? res.subtype).slice(0, 300)}`);
    return res;
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

// ---------- Streamed calls, with pre-started processes ----------

type StreamOpts = { model: string; effort: string; system: string };
interface Warm {
  child: ChildProcessWithoutNullStreams;
  cwd: string;
  timer: ReturnType<typeof setTimeout>;
}

/** Idle processes are dropped after this long (a candidate may think for a while). */
const WARM_TTL_MS = 10 * 60_000;
/** At most this many idle processes at once (each is a small Node process). */
const WARM_MAX = 3;
const warm = new Map<string, Warm>();

const streamArgs = (o: StreamOpts) => [
  ...baseArgs(o),
  "--input-format", "stream-json",
  "--output-format", "stream-json",
  "--verbose",
  "--include-partial-messages",
];

function startProcess(o: StreamOpts) {
  const cwd = neutralDir();
  const child = spawn(cliBinary()!, streamArgs(o), { cwd, env: env(), stdio: ["pipe", "pipe", "pipe"] });
  child.on("error", () => {});
  return { child, cwd };
}

function discard(w: { child: ChildProcessWithoutNullStreams; cwd: string; timer?: ReturnType<typeof setTimeout> }) {
  if (w.timer) clearTimeout(w.timer);
  w.child.kill();
  fs.rmSync(w.cwd, { recursive: true, force: true });
}

/** Start a process for the next call with these settings, so it's ready when the prompt arrives. */
export function cliPrewarm(o: StreamOpts) {
  if (!cliBinary()) return;
  const key = JSON.stringify(streamArgs(o));
  if (warm.has(key)) return;
  if (warm.size >= WARM_MAX) {
    const [oldest] = warm.entries();
    warm.delete(oldest[0]);
    discard(oldest[1]);
  }
  const { child, cwd } = startProcess(o);
  const w: Warm = {
    child,
    cwd,
    timer: setTimeout(() => {
      if (warm.get(key) === w) warm.delete(key);
      discard(w);
    }, WARM_TTL_MS),
  };
  w.timer.unref?.();
  child.on("exit", () => {
    if (warm.get(key) === w) {
      warm.delete(key);
      discard(w);
    }
  });
  warm.set(key, w);
}

function takeProcess(o: StreamOpts) {
  const key = JSON.stringify(streamArgs(o));
  const w = warm.get(key);
  warm.delete(key);
  if (w && w.child.exitCode === null && !w.child.killed) {
    clearTimeout(w.timer);
    return { child: w.child, cwd: w.cwd };
  }
  if (w) discard(w);
  return startProcess(o);
}

process.once("exit", () => {
  for (const w of warm.values()) w.child.kill();
});

/** One streamed call. Yields text deltas; returns the final result object. */
export async function* cliStream(o: StreamOpts & { prompt: string }): AsyncGenerator<string, CliResult> {
  if (!cliBinary()) throw new Error("Claude CLI not found");
  const { child, cwd } = takeProcess(o);
  // One prompt per process: send it and close the input.
  child.stdin.end(`${JSON.stringify({ type: "user", message: { role: "user", content: o.prompt } })}\n`);
  // Get the next turn's process ready while this one answers.
  cliPrewarm(o);
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));
  let result: CliResult | null = null;
  try {
    const rl = readline.createInterface({ input: child.stdout });
    for await (const line of rl) {
      if (!line.trim()) continue;
      let msg: { type?: string; event?: { type?: string; delta?: { type?: string; text?: string } } } & CliResult;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.type === "stream_event" && msg.event?.type === "content_block_delta" && msg.event.delta?.type === "text_delta") {
        yield msg.event.delta.text ?? "";
      } else if (msg.type === "result") {
        result = msg;
      }
    }
  } finally {
    child.kill();
    fs.rmSync(cwd, { recursive: true, force: true });
  }
  if (!result) throw new Error(`Claude CLI produced no result: ${stderr.slice(0, 300)}`);
  if (result.is_error) throw new Error(`Claude CLI error: ${String(result.result ?? result.subtype).slice(0, 300)}`);
  return result;
}
