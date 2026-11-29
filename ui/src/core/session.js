// Login state. Kept in sessionStorage (cleared when the window closes); storage may be unavailable.
const KEY = "a1crm.session";
let state = null;

function read() {
  try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; }
}
function write(value) {
  try { value ? sessionStorage.setItem(KEY, JSON.stringify(value)) : sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function load() { state = read(); return state; }
export function save({ token, user, permissions }) { state = { token, user, permissions }; write(state); }
export function clear() { state = null; write(null); }
export const current = () => state;
export const token = () => state?.token ?? null;
export const user = () => state?.user ?? null;
export const can = (permission) => Boolean(state?.permissions?.includes(permission));
