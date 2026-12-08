import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Whose data a request works on. Every signed-in request runs inside `runAs(uid, …)`, and the store
 * (db.ts) reads and writes that account's own file. Outside of it there is no data to read: the store
 * refuses, so one account can never fall through to another's file.
 */
const scope = new AsyncLocalStorage<{ uid: string }>();

export const runAs = <T>(uid: string, fn: () => T): T => scope.run({ uid }, fn);

export const currentUid = () => scope.getStore()?.uid;

/** For work that continues after the response (grading, a reply that is still streaming): keep the same account. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const keepUser = <F extends (...args: any[]) => any>(fn: F): F => AsyncLocalStorage.bind(fn);
