import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type RouteMethod = "GET" | "POST" | "DELETE" | "PUT" | "PATCH";
export type RouteSurface = "static" | "docs" | "ops" | "browser" | "operator" | "machine" | "public-api" | "retired";

export type RouteInventoryEntry = {
  method: RouteMethod;
  path: string;
  surface: RouteSurface;
  owner: string;
};

const entry = (method: RouteMethod, path: string, surface: RouteSurface, owner: string): RouteInventoryEntry => ({ method, path, surface, owner });
const machine = (name: string, owner: string, write = true): RouteInventoryEntry[] => [
  entry("GET", `/api/machines/${name}`, "machine", owner),
  ...(write ? [entry("POST", `/api/machines/${name}`, "machine", owner)] : []),
  entry("GET", `/api/machines/${name}/stream`, "machine", owner),
];

const playground = [
  "responses", "embeddings", "rerank", "systemone", "redact", "convert/file",
  "images/generations", "images/edits", "audio/transcriptions", "audio/translations", "audio/speech",
].map((path) => entry("POST", `/api/console/playground/${path}`, "browser", "console-playground"));

const specialized = [
  "embeddings", "rerank", "responses", "redact", "systemone", "images/generations", "images/edits",
  "audio/speech", "audio/transcriptions", "audio/translations", "convert/file",
].map((path) => entry("POST", `/api/sonnely/v1/${path}`, "public-api", "gateway"));

export const routeInventory: readonly RouteInventoryEntry[] = [
  entry("GET", "/*", "static", "shell"),
  entry("GET", "/api/health", "ops", "health"),
  entry("GET", "/api/ready", "ops", "health"),
  entry("GET", "/api/openapi", "docs", "docs"),
  entry("GET", "/api/search", "docs", "docs"),
  entry("GET", "/llms.txt", "docs", "docs"),
  entry("GET", "/llms-full.txt", "docs", "docs"),
  entry("GET", "/llms.mdx/docs/content.md", "docs", "docs"),
  entry("GET", "/llms.mdx/docs/:slug/content.md", "docs", "docs"),
  entry("GET", "/docs/api-reference", "docs", "docs"),
  entry("GET", "/api/session", "browser", "session"),
  entry("GET", "/api/session/stream", "browser", "session"),
  entry("POST", "/api/session/challenge", "browser", "session"),
  entry("POST", "/api/session/verify", "browser", "session"),
  entry("POST", "/api/session/referral", "browser", "session"),
  entry("POST", "/api/session/revoke", "browser", "session"),
  entry("POST", "/api/session/signout", "browser", "session"),
  entry("POST", "/api/site/status", "operator", "site"),
  entry("POST", "/api/admin/incidents/open", "operator", "site"),
  entry("POST", "/api/admin/incidents/update", "operator", "site"),
  entry("GET", "/api/billing/config", "browser", "billing"),
  entry("POST", "/api/billing/deposits", "browser", "billing"),
  entry("POST", "/api/billing/deposits/prepare", "browser", "billing"),
  entry("POST", "/api/billing/deposits/confirm", "browser", "billing"),
  entry("POST", "/api/billing/intents/quote", "browser", "billing"),
  entry("GET", "/api/sonnely/v1/usage", "public-api", "usage"),
  entry("GET", "/api/sonnely/v1/usage/export", "public-api", "usage"),
  entry("GET", "/api/sonnely/usage-max", "browser", "usage"),
  entry("POST", "/api/sonnely/usage-max", "browser", "usage"),
  entry("GET", "/api/console/catalog", "browser", "console"),
  entry("POST", "/api/console/chat/stream", "browser", "console-chat"),
  ...playground,
  entry("GET", "/api/consumer/gallery", "browser", "consumer-gallery"),
  entry("GET", "/api/consumer/gallery/preview/:ref", "browser", "consumer-gallery"),
  entry("GET", "/api/consumer/gallery/images/:ref/:started/:expires/:format", "browser", "consumer-gallery"),
  entry("GET", "/api/consumer/video", "browser", "consumer-video"),
  entry("GET", "/api/consumer/video/age", "browser", "consumer-video"),
  entry("POST", "/api/consumer/video/age", "browser", "consumer-video"),
  entry("POST", "/api/consumer/video/quote", "browser", "consumer-video"),
  entry("POST", "/api/consumer/video/jobs", "browser", "consumer-video"),
  entry("GET", "/api/consumer/video/jobs/:ref", "browser", "consumer-video"),
  entry("GET", "/api/consumer/video/jobs/:ref/media", "browser", "consumer-video"),
  entry("GET", "/api/admin/consumer-video/reviews", "operator", "consumer-video"),
  entry("POST", "/api/admin/consumer-video/review", "operator", "consumer-video"),
  entry("POST", "/api/admin/reset-sessions", "operator", "admin"),
  entry("POST", "/api/admin/adjust", "operator", "admin"),
  entry("GET", "/api/admin/overview", "operator", "admin"),
  entry("GET", "/api/admin/provider-credits", "operator", "admin"),
  entry("POST", "/api/admin/revoke-key", "operator", "admin"),
  entry("GET", "/api/admin/held-credit", "operator", "billing-reviews"),
  entry("POST", "/api/admin/held-credit", "operator", "billing-reviews"),
  entry("GET", "/api/admin/provider-costs", "operator", "billing-reconciliation"),
  entry("POST", "/api/admin/provider-costs", "operator", "billing-reconciliation"),
  entry("GET", "/api/admin/payouts", "operator", "payouts"),
  entry("POST", "/api/admin/payouts/prepare", "operator", "payouts"),
  entry("POST", "/api/admin/payouts/execute", "operator", "payouts"),
  entry("POST", "/api/admin/payouts/cancel", "operator", "payouts"),
  entry("GET", "/api/sonnely/v1/models", "public-api", "gateway"),
  entry("GET", "/api/sonnely/v1/provider-models", "public-api", "gateway"),
  entry("GET", "/api/sonnely/v1/key", "public-api", "gateway"),
  entry("GET", "/api/sonnely/v1/realtime", "public-api", "realtime"),
  entry("POST", "/api/sonnely/v1/chat/completions", "public-api", "gateway"),
  ...specialized,
  entry("POST", "/api/sonnely/v1/videos/generations/quote", "public-api", "consumer-video"),
  entry("POST", "/api/sonnely/v1/videos/generations", "public-api", "consumer-video"),
  entry("GET", "/api/sonnely/v1/videos/generations/:ref", "public-api", "consumer-video"),
  entry("GET", "/api/sonnely/v1/videos/generations/:ref/media", "public-api", "consumer-video"),
  entry("POST", "/api/sonnely/batch", "public-api", "gateway-batch"),
  entry("GET", "/api/sonnely/batch", "public-api", "gateway-batch"),
  entry("DELETE", "/api/sonnely/batch", "public-api", "gateway-batch"),
  entry("POST", "/api/sonnely/batch/interrupt", "public-api", "gateway-batch"),
  entry("POST", "/api/sonnely/batch/chat", "public-api", "gateway-batch"),
  entry("GET", "/api/v1/*", "retired", "gateway"),
  entry("POST", "/api/v1/*", "retired", "gateway"),
  entry("PUT", "/api/v1/*", "retired", "gateway"),
  entry("PATCH", "/api/v1/*", "retired", "gateway"),
  entry("DELETE", "/api/v1/*", "retired", "gateway"),
  ...machine("admin", "admin"),
  ...machine("admin-crm", "admin"),
  ...machine("admin-referrals", "admin"),
  ...machine("support", "support"),
  ...machine("teams", "teams"),
  ...machine("workspace-keys", "keys"),
  ...machine("site", "site", false),
  ...machine("site-incidents", "site", false),
  ...machine("usage", "usage", false),
  ...machine("billing-ledger", "billing", false),
  ...machine("billing-deposits", "billing", false),
  ...machine("billing-payouts", "payouts", false),
  ...machine("gateway-requests", "gateway", false),
  ...machine("console", "console"),
  ...machine("console__chat", "console-chat"),
  ...machine("console__logs", "console-logs"),
  entry("GET", "/api/machines/gateway-batch", "machine", "gateway-batch"),
  entry("GET", "/api/machines/gateway-batch/stream", "machine", "gateway-batch"),
  entry("GET", "/api/machines/stream", "machine", "machines"),
];

export const routeKey = ({ method, path }: Pick<RouteInventoryEntry, "method" | "path">) => `${method} ${path}`;

const sourceRoot = join(import.meta.dirname, "../src");

function vibeFiles(dir = sourceRoot, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const path = join(dir, item.name);
    const name = prefix === "" ? item.name : `${prefix}/${item.name}`;
    if (item.isDirectory()) return vibeFiles(path, name);
    return item.name.endsWith(".vibe") ? [name] : [];
  }).sort();
}

function source(file: string) {
  return readFileSync(join(sourceRoot, file), "utf8");
}

function constantStrings(text: string) {
  const values = new Map<string, string>();
  for (const match of text.matchAll(/(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*("(?:\/[^"]*)"|`(?:\/[^`$]*)`)/g)) {
    values.set(match[1], match[2].slice(1, -1));
  }
  return values;
}

function pathExpression(expression: string, constants: Map<string, string>): string | undefined {
  const trimmed = expression.trim();
  const quoted = /^("([^"]*)"|`([^`]*)`)$/.exec(trimmed);
  if (!quoted) return constants.get(trimmed);
  const raw = quoted[2] ?? quoted[3] ?? "";
  if (raw.includes("${")) {
    let missing = false;
    const resolved = raw.replace(/\$\{([A-Za-z_$][\w$]*)\}/g, (_, name: string) => {
      const value = constants.get(name);
      if (value === undefined) missing = true;
      return value ?? "";
    });
    return missing || resolved.includes("${") || /^\/\//.test(resolved) ? undefined : resolved;
  }
  return raw;
}

const generatedRouteTemplates = new Set([
  "`/api/machines/${name}`",
  "`/api/machines/${name}/stream`",
  "`/api/sonnely/v1/${path}`",
  "`/api/console/playground/${path}`",
]);

function directRoutes() {
  const routes: { method: string; path: string }[] = [];
  const unresolved: string[] = [];
  for (const file of vibeFiles()) {
    const text = source(file);
    const constants = constantStrings(text);
    for (const match of text.matchAll(/HttpRouter\.add\(\s*"([A-Z]+)"\s*,\s*([^,\n]+)/g)) {
      const path = pathExpression(match[2], constants);
      if (path !== undefined) routes.push({ method: match[1], path });
      else if (!generatedRouteTemplates.has(match[2].trim())) unresolved.push(`${file}: ${match[2].trim()}`);
    }
  }
  return { routes, unresolved };
}

function expandedRoutes() {
  const { routes } = directRoutes();
  return expandRoutes(routes);
}

function expandRoutes(routes: { method: string; path: string }[]) {
  const gateway = source("api/gateway.vibe");
  for (const match of gateway.matchAll(/\{\s*path:\s*"([^"]+)",\s*endpoint:/g)) {
    routes.push({ method: "POST", path: `/api/sonnely/v1/${match[1]}` });
  }
  const chat = source("api/console/chat.vibe");
  for (const match of chat.matchAll(/playgroundRoute\("([^"]+)"/g)) {
    routes.push({ method: "POST", path: `/api/console/playground/${match[1]}` });
  }
  for (const file of vibeFiles()) {
    const text = source(file);
    for (const match of text.matchAll(/(?:fleetMachineApi|machineApi)\("([^"]+)"/g)) {
      routes.push(
        { method: "GET", path: `/api/machines/${match[1]}` },
        { method: "POST", path: `/api/machines/${match[1]}` },
        { method: "GET", path: `/api/machines/${match[1]}/stream` },
      );
    }
    for (const match of text.matchAll(/(?:fleetMachineReadApi|machineReadApi)\("([^"]+)"/g)) {
      routes.push(
        { method: "GET", path: `/api/machines/${match[1]}` },
        { method: "GET", path: `/api/machines/${match[1]}/stream` },
      );
    }
  }
  return routes;
}

export function unresolvedServerRouteExpressions() {
  return directRoutes().unresolved;
}

function uniqueRoutes(routes: { method: string; path: string }[]) {
  return [...new Map(routes.map((route) => [`${route.method} ${route.path}`, route])).values()].sort((a, b) => `${a.method} ${a.path}`.localeCompare(`${b.method} ${b.path}`));
}

export function scannedServerRoutes() {
  return uniqueRoutes(expandedRoutes());
}

function duplicateRoutes(routes: { method: string; path: string }[]) {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const route of routes) {
    const key = `${route.method} ${route.path}`;
    if (seen.has(key)) duplicates.push(key);
    seen.add(key);
  }
  return duplicates;
}

export function scannedServerRouteDuplicates() {
  return duplicateRoutes(expandedRoutes());
}

export function inventoryRoutes() {
  return uniqueRoutes(routeInventory.map(({ method, path }) => ({ method, path })));
}

export function duplicateInventoryRoutes() {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const route of routeInventory) {
    const key = routeKey(route);
    if (seen.has(key)) duplicates.push(key);
    seen.add(key);
  }
  return duplicates;
}

function webFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const path = join(dir, item.name);
    if (item.isDirectory()) return webFiles(path);
    return /\.(?:tsx?|vibe)$/.test(item.name) ? [path] : [];
  });
}

export function browserRouteReferences() {
  const root = join(sourceRoot, "web");
  const references = new Set<string>();
  for (const file of webFiles(root)) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/["'`](\/api\/[^"'`?]*)["'`]/g)) references.add(match[1]);
  }
  return [...references].sort();
}

export function referenceMatchesInventory(reference: string) {
  if (reference === "/api/machines/" || reference === "/api/machines/${name}") return true;
  return routeInventory.some(({ path }) => path === reference || path.startsWith(reference.endsWith("/") ? reference : `${reference}/`));
}
