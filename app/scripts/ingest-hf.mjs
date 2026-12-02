// Pull public interview-question datasets from Hugging Face into the question bank.
// Usage: node scripts/ingest-hf.mjs   (writes src/data/questions.hf.json)
// Production version: tag with Claude via Message Batches, embed with Voyage, upsert to pgvector.
import fs from "node:fs";

const API = "https://datasets-server.huggingface.co/rows";

async function rows(dataset, total) {
  const out = [];
  for (let offset = 0; offset < total; offset += 100) {
    const url = `${API}?dataset=${encodeURIComponent(dataset)}&config=default&split=train&offset=${offset}&length=100`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${dataset}: HTTP ${res.status}`);
    const data = await res.json();
    out.push(...data.rows.map((r) => r.row));
    if (data.rows.length < 100) break;
  }
  return out;
}

function competency(text) {
  const t = text.toLowerCase();
  if (/\btest|unit test|mock|tdd|qa\b/.test(t)) return "testing";
  if (/design|architect|scal|microservice|api|rest|cache|database|distributed|system/.test(t)) return "system_design";
  if (/team|conflict|deadline|mistake|disagree|lead|feedback|weakness|strength|yourself|hire you/.test(t)) return "collaboration";
  return "problem_solving";
}

const seen = new Set();
const bank = [];
function add(q) {
  const text = q.text.replace(/\s+/g, " ").trim();
  if (text.length < 12 || text.length > 300) return;
  // Keep questions and prompts only; some rows are statements or answers.
  const looksLikeQuestion = /\?$/.test(text) || /^(what|how|why|when|which|who|where|explain|describe|tell|can|could|would|do|does|did|is|are|write|implement|design|give|name|list|compare|walk)\b/i.test(text);
  if (!looksLikeQuestion) return;
  const key = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (seen.has(key)) return;
  seen.add(key);
  bank.push({ ...q, text: /[?.]$/.test(text) ? text : `${text}?` });
}

const a = await rows("ali-alkhars/interviews", 2400);
for (const r of a) {
  const text = String(r.response ?? "");
  const behavioural = /general interview question/i.test(String(r.input ?? ""));
  add({
    id: `hf-a-${bank.length}`,
    field: behavioural ? "behavioural" : "swe",
    competency: behavioural ? "motivation" : competency(text),
    text,
    difficulty: "medium",
    source: "public dataset: ali-alkhars/interviews",
    verified: false,
  });
}

const b = await rows("Aiman1234/Interview-questions", 600);
for (const r of b) {
  const text = String(r.Questions ?? "");
  const level = String(r[" level "] ?? r.level ?? "").trim().toLowerCase();
  add({
    id: `hf-b-${bank.length}`,
    field: "swe",
    competency: competency(text),
    text,
    difficulty: level === "easy" ? "easy" : "medium",
    source: "public dataset: Aiman1234/Interview-questions",
    verified: false,
  });
}

fs.writeFileSync("src/data/questions.hf.json", JSON.stringify(bank, null, 0));
console.log(`ali-alkhars rows: ${a.length}, Aiman1234 rows: ${b.length}, kept after cleaning: ${bank.length}`);
