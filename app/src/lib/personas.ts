import { buildPersona } from "./ai";
import { newId, updateDB } from "./db";
import type { Job, Persona } from "./types";

/** Builds an interviewer from pasted profile text and saves it. The pasted text itself isn't stored. */
export async function createPersona(text: string, job: Job): Promise<Persona> {
  const base = await buildPersona(text, job);
  const persona: Persona = { ...base, id: newId("p"), createdAt: new Date().toISOString() };
  updateDB((db) => {
    db.personas[persona.id] = persona;
  });
  return persona;
}
