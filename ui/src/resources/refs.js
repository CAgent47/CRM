// Resolves foreign-key ids to human labels (for table cells and select boxes).
import { api } from "../api/index.js";
import { DEFS } from "./index.js";

const labels = new Map();            // "customers:5" -> "مریم احمدی"
const key = (ref, id) => `${ref}:${id}`;

export const labelOf = (ref, id) => labels.get(key(ref, id)) ?? "…";
export const invalidate = (ref) => { for (const k of [...labels.keys()]) if (k.startsWith(`${ref}:`)) labels.delete(k); };

/** Load labels for every distinct id a page of rows refers to. Missing records show as "#id". */
export async function preload(rows, columns) {
  const wanted = new Map();
  for (const column of columns.filter((c) => c.ref)) {
    for (const row of rows) {
      const id = row[column.key];
      if (id != null && !labels.has(key(column.ref, id))) (wanted.get(column.ref) ?? wanted.set(column.ref, new Set()).get(column.ref)).add(id);
    }
  }
  await Promise.all([...wanted].flatMap(([ref, ids]) => [...ids].map(async (id) => {
    try { labels.set(key(ref, id), DEFS[ref].label(await api[ref].get(id))); } catch { labels.set(key(ref, id), `#${id}`); }
  })));
}

/** Options for a select box. Limited to the first 200 records (prototype: replace with a search picker later). */
export async function options(ref) {
  const { items } = await api[ref].list({ limit: 200 });
  return items.map((row) => { const label = DEFS[ref].label(row); labels.set(key(ref, row[DEFS[ref].pk]), label); return { value: String(row[DEFS[ref].pk]), label }; });
}
