// Hash router: "#/customers" -> "customers". Pure helpers, no DOM needed.
export const DEFAULT_ROUTE = "dashboard";

export function parseHash(hash) {
  return hash.replace(/^#\/?/, "").split(/[/?]/)[0] || DEFAULT_ROUTE;
}

export const hrefFor = (path) => `#/${path}`;

export function startRouter(onChange) {
  const handler = () => onChange(parseHash(window.location.hash));
  window.addEventListener("hashchange", handler);
  handler();
  return () => window.removeEventListener("hashchange", handler);
}
