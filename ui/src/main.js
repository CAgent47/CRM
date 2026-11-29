import { initApi } from "./api/index.js";
import "./components/a1-app-shell.js";
import "./components/a1-toast.js";
import { messageFor } from "./core/errors.js";
import { parseHash, startRouter } from "./core/router.js";
import * as session from "./core/session.js";
import "./pages/a1-dashboard-page.js";
import "./pages/a1-login-page.js";
import "./pages/a1-resource-page.js";
import "./pages/a1-sms-page.js";
import { DEFS } from "./resources/index.js";
import { ROUTES } from "./routes.js";

const app = document.getElementById("app");
let stopRouter = null;

function showLogin(notice = "") {
  stopRouter?.(); stopRouter = null;
  const login = document.createElement("a1-login-page");
  if (notice) login.notice = notice;
  login.addEventListener("a1-logged-in", showApp);
  app.replaceChildren(login);
}

function pageFor(route) {
  const page = document.createElement(route.page ?? "a1-resource-page");
  if (route.resource) page.def = DEFS[route.resource];
  return page;
}

function showApp() {
  const items = ROUTES.filter((r) => session.can(r.permission));
  const shell = document.createElement("a1-app-shell");
  shell.items = items;
  shell.username = session.user()?.username ?? "";
  shell.addEventListener("logout", () => { session.clear(); showLogin(); });
  app.replaceChildren(shell);
  stopRouter?.();
  stopRouter = startRouter((path) => {
    const route = items.find((r) => r.path === path) ?? items[0];
    if (!route) return showLogin("به هیچ بخشی دسترسی ندارید.");
    if (route.path !== path) { window.location.hash = `#/${route.path}`; return; }
    shell.active = route.path;
    shell.replaceChildren(pageFor(route));
  });
}

async function boot() {
  await initApi();
  window.addEventListener("a1:unauthorized", () => showLogin(messageFor({ code: "invalid_token" })));
  // A real (http) session can be resumed after a reload; mock sessions cannot, so they start at login.
  const saved = session.load();
  saved ? showApp() : showLogin();
}

boot();
