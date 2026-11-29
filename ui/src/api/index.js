import { createHttpApi } from "./http.js";
import { createMockApi } from "./mock.js";

/** The active adapter. Pages import { api } and never care which one it is. */
export const api = {};

/**
 * Chooses the adapter: ?api=mock|http in the URL wins, then /runtime-config.json from the server,
 * then "mock" (so the UI also works from any plain static file server).
 */
export async function initApi() {
  let config = { api: "mock" };
  try {
    const response = await fetch("/runtime-config.json", { cache: "no-store" });
    if (response.ok) config = await response.json();
  } catch { /* static hosting: stay with mock */ }
  const forced = new URLSearchParams(window.location.search).get("api");
  const mode = forced === "mock" || forced === "http" ? forced : config.api;
  for (const key of Object.keys(api)) delete api[key];
  Object.assign(api, mode === "http" ? createHttpApi() : createMockApi());
  return { ...config, api: mode };
}
