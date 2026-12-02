import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { DB, Interview, Persona, Profile } from "./types";
import { SEED_PERSONAS } from "./seed";

/**
 * Local JSON store for the prototype (single user, single process).
 * Production target: Supabase Postgres with the same shapes.
 */
const DIR = process.env.FR_DATA_DIR || path.join(process.cwd(), ".data");
const FILE = path.join(DIR, "db.json");
const VERSION = 1;

function defaultProfile(): Profile {
  return {
    name: "",
    onboarded: false,
    fields: ["swe"],
    level: "intern",
    targetRoles: [],
    companies: [],
    language: "en-US",
    plan: "free",
    home: {
      weeklyTarget: 3,
      practiceNext: [],
      cards: { goals: true, week: true, next: true, recent: true, past: true },
    },
    improveOptIn: false,
    settings: { captions: true, showTimer: false, assessorLens: false, speakingRate: 1 },
  };
}

function fresh(): DB {
  const personas: Record<string, Persona> = {};
  for (const p of SEED_PERSONAS) personas[p.id] = p;
  return {
    version: VERSION,
    profile: defaultProfile(),
    interviews: {},
    personas,
    loops: {},
    goals: {},
    experiences: [],
    ledger: [{ at: new Date().toISOString(), delta: 1, reason: "Welcome credit" }],
  };
}

export function readDB(): DB {
  if (!fs.existsSync(FILE)) {
    const db = fresh();
    writeDB(db);
    return db;
  }
  const db = JSON.parse(fs.readFileSync(FILE, "utf8")) as DB;
  // Seed personas always come from code; older stored personas get the newer fields.
  for (const p of SEED_PERSONAS) db.personas[p.id] = p;
  for (const p of Object.values(db.personas)) {
    p.headline ??= p.role && p.role !== "Interviewer" ? p.role : "Interviewer";
    p.experience ??= [];
    p.education ??= [];
    p.skills ??= p.focus ?? [];
    p.languages ??= [];
  }
  const d = defaultProfile();
  db.profile = {
    ...d,
    ...db.profile,
    settings: { ...d.settings, ...db.profile.settings },
    home: { ...d.home, ...db.profile.home, cards: { ...d.home.cards, ...db.profile.home?.cards } },
  };
  db.goals ??= {};
  return db;
}

export function writeDB(db: DB) {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, FILE);
}

/** Read-modify-write in one synchronous step. */
export function updateDB<T>(fn: (db: DB) => T): T {
  const db = readDB();
  const out = fn(db);
  writeDB(db);
  return out;
}

export function resetDB() {
  writeDB(fresh());
}

export function getInterview(id: string): Interview | undefined {
  return readDB().interviews[id];
}

export function updateInterview(id: string, fn: (iv: Interview) => void): Interview {
  return updateDB((db) => {
    const iv = db.interviews[id];
    if (!iv) throw new Error("Interview not found");
    fn(iv);
    return iv;
  });
}

export function newId(prefix: string) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

/** CV and background are both needed before any interview. */
export function profileReady(db: DB) {
  return !!db.profile.cv && !!db.profile.background;
}

export function creditBalance(db: DB) {
  return db.ledger.reduce((s, e) => s + e.delta, 0);
}
