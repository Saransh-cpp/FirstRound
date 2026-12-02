import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

/**
 * Claude through the local Claude Code CLI (`claude -p`), using whatever login
 * the CLI already has. Used when no ANTHROPIC_API_KEY is set.
 * Each call is one headless, tool-less, session-less CLI run.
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

/** One streamed call. Yields text deltas; returns the final result object. */
export async function* cliStream(o: { model: string; effort: string; system: string; prompt: string }): AsyncGenerator<string, CliResult> {
  const b = cliBinary();
  if (!b) throw new Error("Claude CLI not found");
  const cwd = neutralDir();
  const args = [...baseArgs(o), "--output-format", "stream-json", "--verbose", "--include-partial-messages"];
  const child = spawn(b, args, { cwd, env: env(), stdio: ["pipe", "pipe", "pipe"] });
  child.stdin.end(o.prompt);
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
