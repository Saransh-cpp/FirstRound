import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { getModel } from "./models";
import { cliBinary, cliJson, cliPrewarm, cliStream, type CliResult } from "./claude-cli";

/**
 * Where Claude calls go:
 *  - "api":     Anthropic API (ANTHROPIC_API_KEY or ANTHROPIC_AUTH_TOKEN is set)
 *  - "cli":     the local Claude Code CLI and its login (`claude -p`), when no key is set
 *  - "offline": deterministic demo stand-ins (no key and no CLI)
 * Force one with FIRSTROUND_LLM=api|cli|offline.
 */
export type Backend = "api" | "cli" | "offline";

export function backend(): Backend {
  const forced = process.env.FIRSTROUND_LLM;
  if (forced === "api" || forced === "cli" || forced === "offline") return forced;
  if (process.env.FIRSTROUND_OFFLINE === "1") return "offline";
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return "api";
  if (cliBinary()) return "cli";
  return "offline";
}

export function isOffline() {
  return backend() === "offline";
}

export const BACKEND_LABEL: Record<Backend, string> = {
  api: "Anthropic API",
  cli: "Claude Code CLI (your Claude login)",
  offline: "offline demo mode",
};

let client: Anthropic | null = null;
function anthropic() {
  if (!client) client = new Anthropic();
  return client;
}

// USD per 1M tokens (input, output) for cost logging.
const PRICES: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-sonnet-5-5": [2, 10],
  "claude-opus-5-5": [4, 20],
};

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  usd: number;
}

type RawUsage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

function usageOf(model: string, u: RawUsage | undefined, reportedUsd?: number): Usage {
  const [pin, pout] = PRICES[model] ?? [0, 0];
  const raw = u ?? {};
  const input = (raw.input_tokens ?? 0) + (raw.cache_creation_input_tokens ?? 0) * 1.25 + (raw.cache_read_input_tokens ?? 0) * 0.1;
  const output = raw.output_tokens ?? 0;
  return {
    inputTokens: (raw.input_tokens ?? 0) + (raw.cache_read_input_tokens ?? 0) + (raw.cache_creation_input_tokens ?? 0),
    outputTokens: output,
    usd: reportedUsd ?? (input * pin + output * pout) / 1_000_000,
  };
}

export class RefusalError extends Error {}

type Content = Anthropic.Beta.BetaContentBlockParam[] | string;

/**
 * Structured call through a Firstround model name.
 * API: Sonnet/Opus go through the beta endpoint with server-side fallbacks enabled.
 * CLI: the same JSON schema is passed to `claude -p --json-schema`.
 */
export async function structured<S extends z.ZodType>(
  modelName: string,
  schema: S,
  system: string,
  content: Content,
): Promise<{ data: z.infer<S>; usage: Usage }> {
  const entry = getModel(modelName);
  const { model, effort, maxTokens } = entry.serve;

  if (backend() === "cli") return structuredCli(model, effort, schema, system, content);

  const useFallbacks = model !== "claude-haiku-5-5";
  const response = await anthropic().beta.messages.parse({
    model,
    max_tokens: maxTokens,
    ...(useFallbacks ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    output_config: { effort, format: betaZodOutputFormat(schema) },
    system,
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") {
    throw new RefusalError("The model declined this request.");
  }
  if (!response.parsed_output) {
    throw new Error(`No structured output (stop_reason: ${response.stop_reason})`);
  }
  return { data: response.parsed_output as z.infer<S>, usage: usageOf(model, response.usage) };
}

async function structuredCli<S extends z.ZodType>(
  model: string,
  effort: string,
  schema: S,
  system: string,
  content: Content,
): Promise<{ data: z.infer<S>; usage: Usage }> {
  const blocks = typeof content === "string" ? [{ type: "text" as const, text: content }] : content;
  const files: { name: string; data: Buffer }[] = [];
  const parts: string[] = [];
  for (const b of blocks) {
    if (b.type === "text") parts.push(b.text);
    else if (b.type === "document" && b.source.type === "base64") {
      const name = `document-${files.length + 1}.pdf`;
      files.push({ name, data: Buffer.from(b.source.data, "base64") });
      parts.unshift(`Read the attached file ./${name} first; it is part of the input.`);
    }
  }
  // The CLI validates with a draft-07 validator; drop the $schema marker.
  const { $schema: _ignored, ...jsonSchema } = z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>;
  void _ignored;
  const res = await cliJson({ model, effort, system, prompt: parts.join("\n\n"), jsonSchema, files });
  if (res.stop_reason === "refusal") throw new RefusalError("The model declined this request.");
  const raw = res.structured_output ?? (res.result ? JSON.parse(res.result) : undefined);
  const data = schema.parse(raw) as z.infer<S>;
  return { data, usage: usageOf(model, res.usage, res.total_cost_usd) };
}

/** Turn API-style messages into a plain transcript prompt for the CLI. */
function transcriptPrompt(messages: Anthropic.MessageParam[]) {
  const lines: string[] = [];
  const notes: string[] = [];
  for (const m of messages as { role: string; content: Anthropic.MessageParam["content"] }[]) {
    const text = typeof m.content === "string" ? m.content : m.content.map((c) => ("text" in c ? c.text : "")).join("\n");
    if (m.role === "system") notes.push(text);
    else if (m.role === "assistant") lines.push(`Interviewer: ${text}`);
    else if (text.startsWith("(The candidate has joined")) lines.push(text);
    else lines.push(`Candidate: ${text}`);
  }
  return `<transcript>
${lines.join("\n\n")}
</transcript>
${notes.length ? `<private_notes>\n${notes.join("\n")}\n</private_notes>\n` : ""}
Write only the interviewer's next spoken reply, with no speaker label.`;
}

/** CLI mode: start the interviewer's process ahead of the candidate's first answer, saving about a second. */
export function prewarmTurn(modelName: string, stableSystem: string) {
  if (backend() !== "cli") return;
  const { model, effort } = getModel(modelName).serve;
  cliPrewarm({ model, effort, system: stableSystem });
}

/**
 * Streamed live turn through a Firstround interviewer model.
 * API: the stable prefix (persona, plan, CV, job, field pack) is cached.
 */
export async function* streamTurn(
  modelName: string,
  stableSystem: string,
  messages: Anthropic.MessageParam[],
  onDone: (text: string, usage: Usage) => void,
): AsyncGenerator<string> {
  const entry = getModel(modelName);
  const { model, effort, maxTokens, thinking } = entry.serve;

  if (backend() === "cli") {
    let full = "";
    const gen = cliStream({ model, effort, system: stableSystem, prompt: transcriptPrompt(messages) });
    let next = await gen.next();
    while (!next.done) {
      full += next.value;
      yield next.value;
      next = await gen.next();
    }
    const res: CliResult = next.value;
    if (res.stop_reason === "refusal") {
      const fallback = "Let's move on to the next question.";
      full += fallback;
      yield fallback;
    }
    onDone(full, usageOf(model, res.usage, res.total_cost_usd));
    return;
  }

  const stream = anthropic().messages.stream({
    model,
    max_tokens: maxTokens,
    thinking: thinking === "disabled" ? { type: "disabled" } : { type: "adaptive" },
    output_config: { effort },
    system: [{ type: "text", text: stableSystem, cache_control: { type: "ephemeral" } }],
    messages,
  });

  let full = "";
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      full += event.delta.text;
      yield event.delta.text;
    }
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") {
    const fallback = "Let's move on to the next question.";
    full += fallback;
    yield fallback;
  }
  onDone(full, usageOf(model, final.usage));
}
