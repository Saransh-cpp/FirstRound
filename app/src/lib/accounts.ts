import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { DATA_DIR, readDB, updateDB, userDir } from "./db";
import { runAs } from "./tenant";
import type { DB } from "./types";

/**
 * Accounts for the prototype: an email, a name and a password (stored as a salted scrypt hash, never as text).
 * Each account has its own data file. No email is sent: there is no address check and no password reset yet.
 *
 * A visitor starts as a guest: an account without email or password, made when they start their first interview
 * and known only by the cookie in their browser. Creating an account turns the guest into a real one and keeps
 * its data; that is also what unlocks the feedback.
 */
export interface Account {
  id: string;
  email: string;
  name: string;
  salt: string;
  hash: string;
  createdAt: string;
  /** No email or password yet. */
  guest?: boolean;
}

const FILE = path.join(DATA_DIR, "accounts.json");
const ID = /^u_[0-9a-f]{12}$/;

function readAccounts(): Record<string, Account> {
  if (!fs.existsSync(FILE)) return {};
  return JSON.parse(fs.readFileSync(FILE, "utf8")) as Record<string, Account>;
}

function writeAccounts(all: Record<string, Account>) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(all, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
}

const cleanEmail = (email: string) => email.trim().toLowerCase();
const hashOf = (password: string, salt: string) => crypto.scryptSync(password, salt, 64).toString("hex");
const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

const newId = () => `u_${crypto.randomBytes(6).toString("hex")}`;

/**
 * Create an account. With `guestId`, the guest who is asking becomes that account: same id, same data.
 */
export function createAccount(input: { name: string; email: string; password: string }, guestId?: string): { account: Account } | { error: string } {
  const name = input.name.trim().slice(0, 80);
  const email = cleanEmail(input.email);
  if (!name) return { error: "Tell us your name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { error: "That email address doesn't look right." };
  if (input.password.length < 8) return { error: "Choose a password of at least 8 characters." };
  if (input.password.length > 200) return { error: "That password is too long." };
  const all = readAccounts();
  if (Object.values(all).some((a) => !a.guest && a.email === email)) return { error: "There is already an account with this email. Sign in instead." };
  const salt = crypto.randomBytes(16).toString("hex");
  const guest = guestId && all[guestId]?.guest ? all[guestId] : undefined;
  const account: Account = { id: guest?.id ?? newId(), email, name, salt, hash: hashOf(input.password, salt), createdAt: guest?.createdAt ?? new Date().toISOString() };
  // A folder used before accounts existed (one shared file): its data goes to the first account created on it.
  const legacy = path.join(DATA_DIR, "db.json");
  if (!guest && !Object.values(all).some((a) => !a.guest) && fs.existsSync(legacy)) {
    fs.mkdirSync(userDir(account.id), { recursive: true });
    fs.renameSync(legacy, path.join(userDir(account.id), "db.json"));
  }
  all[account.id] = account;
  writeAccounts(all);
  runAs(account.id, () =>
    updateDB((db) => {
      db.profile.name ||= name;
    }),
  );
  return { account };
}

/** A guest's data is out of reach once its cookie has expired: remove it then. */
const GUEST_DAYS = 30;

/** A visitor who starts without an account. Their data is real; only the sign-in is missing. */
export function createGuest(): Account {
  const all = readAccounts();
  const cutoff = Date.now() - GUEST_DAYS * 86_400_000;
  for (const a of Object.values(all)) {
    if (!a.guest || new Date(a.createdAt).getTime() > cutoff) continue;
    delete all[a.id];
    fs.rmSync(userDir(a.id), { recursive: true, force: true });
  }
  const account: Account = { id: newId(), email: "", name: "", salt: "", hash: "", createdAt: new Date().toISOString(), guest: true };
  all[account.id] = account;
  writeAccounts(all);
  return account;
}

/**
 * A guest signed in to the account they already had: what they did as a guest moves into it.
 * The CV they just used becomes the account's CV.
 */
export function moveGuestInto(guestId: string, accountId: string) {
  const all = readAccounts();
  if (guestId === accountId || !all[guestId]?.guest || !all[accountId] || all[accountId].guest) return;
  if (fs.existsSync(path.join(userDir(guestId), "db.json"))) {
    const from = runAs(guestId, readDB);
    runAs(accountId, () =>
      updateDB((db) => {
        db.interviews = { ...db.interviews, ...from.interviews };
        db.loops = { ...from.loops, ...db.loops };
        db.goals = { ...from.goals, ...db.goals };
        if (from.profile.cv) db.profile.cv = from.profile.cv;
        db.profile.onboarded ||= from.profile.onboarded;
        db.profile.trialEndsAt ??= from.profile.trialEndsAt;
      }),
    );
  }
  deleteAccount(guestId);
}

// A few wrong passwords in a row for one email: wait before trying again.
const misses = new Map<string, { count: number; until: number }>();

export function checkPassword(emailInput: string, password: string): { account: Account } | { error: string } {
  const email = cleanEmail(emailInput);
  const miss = misses.get(email);
  if (miss && miss.count >= 8 && miss.until > Date.now()) return { error: "Too many attempts. Try again in a few minutes." };
  const account = Object.values(readAccounts()).find((a) => !a.guest && a.email === email);
  // Hash even when the email is unknown, so the answer takes the same time either way.
  const ok = same(hashOf(password.slice(0, 200), account?.salt ?? "0".repeat(32)), account?.hash ?? "x".repeat(128)) && !!account;
  if (!ok || !account) {
    misses.set(email, { count: (miss && miss.until > Date.now() ? miss.count : 0) + 1, until: Date.now() + 10 * 60_000 });
    return { error: "The email or the password is wrong." };
  }
  misses.delete(email);
  return { account };
}

export function accountOf(id: string) {
  return ID.test(id) ? readAccounts()[id] : undefined;
}

/** Remove the account and everything stored for it. */
export function deleteAccount(id: string) {
  if (!ID.test(id)) return;
  const all = readAccounts();
  delete all[id];
  writeAccounts(all);
  fs.rmSync(userDir(id), { recursive: true, force: true });
}

// ---------- Sessions: a signed cookie, nothing stored on the server ----------

const COOKIE = "fr_session";
const DAYS = 30;
let secretValue: Buffer | null = null;

function secret() {
  if (secretValue) return secretValue;
  if (process.env.FR_SESSION_SECRET) return (secretValue = Buffer.from(process.env.FR_SESSION_SECRET));
  // No secret configured: keep one next to the data, so sessions survive restarts.
  const file = path.join(DATA_DIR, "session.key");
  if (!fs.existsSync(file)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
  }
  return (secretValue = Buffer.from(fs.readFileSync(file, "utf8").trim()));
}

const sign = (body: string) => crypto.createHmac("sha256", secret()).update(body).digest("hex");

export async function startSession(uid: string) {
  const body = `${uid}.${Date.now() + DAYS * 86_400_000}`;
  const https = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(COOKIE, `${body}.${sign(body)}`, { httpOnly: true, sameSite: "lax", secure: https, path: "/", maxAge: DAYS * 86_400 });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

/** The id of the account this browser is on (a guest's too), or null. */
export async function sessionUid(): Promise<string | null> {
  const value = (await cookies()).get(COOKIE)?.value ?? "";
  const [uid, until, mark] = value.split(".");
  if (!uid || !until || !mark || !ID.test(uid)) return null;
  if (!same(sign(`${uid}.${until}`), mark) || Number(until) < Date.now()) return null;
  return accountOf(uid) ? uid : null;
}

// ---------- Used by pages and routes ----------

/** For a route handler: only for a signed-in account, and on that account's data. */
export function withUser<A extends unknown[]>(handler: (...args: A) => Response | Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    const uid = await sessionUid();
    if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
    return runAs(uid, () => handler(...args));
  };
}

/** For the Start page, which also opens for a visitor nobody knows yet: their account and data, if they have any. */
export async function visitor(): Promise<{ db: DB; account: Account } | null> {
  const uid = await sessionUid();
  const account = uid ? accountOf(uid) : undefined;
  return uid && account ? { db: runAs(uid, readDB), account } : null;
}

/** For a page: the account's data (a guest's too), or on to the sign-in page. */
export async function userDB(): Promise<{ db: DB; account: Account }> {
  const uid = await sessionUid();
  const account = uid ? accountOf(uid) : undefined;
  if (!uid || !account) redirect("/login");
  return { db: runAs(uid, readDB), account };
}
