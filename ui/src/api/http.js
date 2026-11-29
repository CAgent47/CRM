import { ApiError } from "../core/errors.js";
import * as session from "../core/session.js";
import { RESOURCES } from "./contract.js";

async function request(method, path, { query, body } = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") params.set(key, value);
  }
  const qs = params.toString();
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (session.token()) headers.Authorization = `Bearer ${session.token()}`;

  let response;
  try {
    response = await fetch(`/api${path}${qs ? `?${qs}` : ""}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError({ code: "network", message: "Network error" });
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new ApiError({ ...(data.error ?? {}), status: response.status });
    if (response.status === 401 && path !== "/auth/login") {
      session.clear();
      window.dispatchEvent(new Event("a1:unauthorized"));
    }
    throw error;
  }
  return data;
}

const resourceClient = (path) => ({
  list: (params) => request("GET", path, { query: params }),
  get: (id) => request("GET", `${path}/${id}`),
  create: (body) => request("POST", path, { body }),
  update: (id, patch) => request("PATCH", `${path}/${id}`, { body: patch }),
  remove: (id) => request("DELETE", `${path}/${id}`),
});

export function createHttpApi() {
  const api = { mode: "http" };
  for (const [name, { path }] of Object.entries(RESOURCES)) api[name] = resourceClient(path);
  api.sms.send = (body) => request("POST", "/sms/send", { body });
  api.dashboard = { summary: () => request("GET", "/dashboard") };
  api.auth = {
    login: (username, password) => request("POST", "/auth/login", { body: { username, password } }),
    me: () => request("GET", "/auth/me"),
  };
  return api;
}
