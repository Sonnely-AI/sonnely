// spec/app/admin/operators.md, "Story: Grant and revoke access"; spec/app/billing/deposits.md, "Story: Open a payment intent"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request as nodeRequest, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliDecompressSync, gunzipSync, gzipSync } from "node:zlib";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { ConfigProvider, Effect, Exit, Layer } from "effect";
import { HttpRouter, HttpServer, HttpServerResponse } from "effect/http";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { listening, serve, validateStartup } from "../src/serve.vibe";

const operator = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const support = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

const validProduction: Record<string, string> = {
  NODE_ENV: "production",
  SONNELY_ADMIN_WALLETS: operator,
  SONNELY_SUPPORT_WALLETS: support,
  SONNELY_PUBLIC_INFERENCE: "true",
  NEAR_AI_API_KEY: "near-key",
  SOLANA_BILLING_CLUSTER: "mainnet",
  SOLANA_TREASURY: operator,
  SOLANA_RPC_URL: "https://rpc.example.test",
};

function runWith(env: Record<string, string>) {
  return Effect.runPromise(
    Effect.exit(
      validateStartup().pipe(
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(env)),
      ),
    ),
  );
}

type StaticResponse = {
  readonly status: number;
  readonly headers: IncomingHttpHeaders;
  readonly body: Buffer;
};

function staticRequest(port: number, path: string, init: { method?: string; headers?: Record<string, string> } = {}) {
  return new Promise<StaticResponse>((resolve, reject) => {
    const req = nodeRequest({
      host: "127.0.0.1",
      port,
      path,
      method: init.method ?? "GET",
      headers: init.headers ?? {},
      signal: AbortSignal.timeout(3_000),
    }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => resolve({
        status: response.statusCode ?? 0,
        headers: response.headers,
        body: Buffer.concat(chunks),
      }));
    });
    req.on("error", reject);
    req.end();
  });
}

function header(response: StaticResponse, name: string) {
  const value = response.headers[name];
  return Array.isArray(value) ? value.join(", ") : value;
}

async function withStaticServer<T>(web: string, run: (port: number) => Promise<T>) {
  const api = HttpRouter.add("GET", "/api/fixture", HttpServerResponse.text("ok".repeat(1200)));
  const server = serve(web, listening(0), api, Layer.empty);
  try {
    return await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const { address } = yield* HttpServer.HttpServer;
      if (!("port" in address)) throw new Error("Expected a local TCP address");
      return yield* Effect.promise(() => run(address.port));
    }).pipe(Effect.provide(server), Effect.provide(NodeServices.layer))));
  } finally {
    rmSync(web, { recursive: true, force: true });
  }
}

describe("production startup validation", () => {
  it("does nothing outside production", async () => {
    expect(Exit.isSuccess(await runWith({ NODE_ENV: "development" }))).toBe(true);
  });

  it("fails fast when production has no operator seed and no billing config", async () => {
    const exit = await runWith({ NODE_ENV: "production" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("refuses production when all configured inference providers are paused", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_PAUSED_PROVIDERS: "near-ai" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast when an operator seed is not a Solana wallet", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_SUPPORT_WALLETS: "not-a-wallet" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("accepts multiple configured administrator wallets", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_ADMIN_WALLETS: `${operator}, ${support}` });
    expect(Exit.isSuccess(exit)).toBe(true);
  });

  it("fails fast when support and finance seeds exist without any admin", async () => {
    const rest = { ...validProduction } as Record<string, string>;
    delete rest.SONNELY_ADMIN_WALLETS;
    const exit = await runWith({ ...rest, SONNELY_FINANCE_WALLETS: support });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast when the cluster is not mainnet", async () => {
    const exit = await runWith({ ...validProduction, SOLANA_BILLING_CLUSTER: "devnet" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast without a treasury or rpc endpoint", async () => {
    const rest = { ...validProduction } as Record<string, string>;
    delete rest.SOLANA_TREASURY;
    delete rest.SOLANA_RPC_URL;
    const exit = await runWith(rest);
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast when no inference provider key is set", async () => {
    const rest = { ...validProduction } as Record<string, string>;
    delete rest.NEAR_AI_API_KEY;
    const exit = await runWith(rest);
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast when every keyed provider is paused", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_PAUSED_PROVIDERS: "near-ai" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("passes with one unpaused provider key among several", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_PAUSED_PROVIDERS: "near-ai", TINFOIL_API_KEY: "tinfoil-key" });
    expect(Exit.isSuccess(exit)).toBe(true);
  });

  it("fails fast when the public inference kill switch leaves no provider usable", async () => {
    const rest = { ...validProduction } as Record<string, string>;
    delete rest.SONNELY_PUBLIC_INFERENCE;
    const exit = await runWith(rest);
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("passes with operators, mainnet, treasury, rpc and a usable provider", async () => {
    expect(Exit.isSuccess(await runWith(validProduction))).toBe(true);
  });
});


it('serves real deep links with baseline security headers and uses the app recovery page for missing navigation URLs (spec/app/nav.md, "Story: Move around")', async () => {
  const web = mkdtempSync(join(tmpdir(), "sonnely-static-routing-"));
  mkdirSync(join(web, "assets"));
  writeFileSync(join(web, "index.html"), "<!doctype html><title>Sonnely</title>");
  writeFileSync(join(web, "assets", "client.js"), "export default true;");
  const responses = await withStaticServer(web, (port) => Promise.all([
    "/models/near-ai/anthropic/claude-fable-5",
    "/models/nope",
    "/models/provider/model.v2",
    "/docs/api",
    "/docs/missing",
    "/blog/missing",
    "/blog",
    "/inference",
    "/observability",
    "/chat?mode=image",
    "/video?job=local-ref",
    "/pricing",
    "/models",
    "/unrecognized-page",
    "/console/admin/customers",
    "/assets/client.js",
    "/assets/missing.js",
    "/assets/missing",
    "/api/fixture",
    "/api/missing",
  ].map((path) => staticRequest(port, path, { headers: { accept: "text/html" } }))));
  const pages = responses.map((response) => [
    response.status, header(response, "location") ?? response.body.toString().includes("<title>Sonnely</title>"),
  ]);
  expect(pages).toEqual([
    [200, true], [404, true], [404, true], [200, true], [404, true], [404, true], [404, true], [404, true], [404, true],
    [200, true], [308, "/chat?job=local-ref&mode=video"], [308, "/models#pricing"], [200, true], [404, true], [200, true], [200, false], [404, false], [404, false], [200, false], [404, false],
  ]);
  const expectedSecurityHeaders = {
    "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' data: blob:; frame-src solana-wallet:; connect-src 'self' http://localhost ws://localhost:*; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; manifest-src 'self'",
    "strict-transport-security": "max-age=31536000",
    "x-frame-options": "DENY",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  };
  for (const response of responses) {
    expect(Object.fromEntries(Object.keys(expectedSecurityHeaders).map((name) => [name, header(response, name)]))).toEqual(expectedSecurityHeaders);
  }
});

it('negotiates compressed static assets without caching mutable HTML or API responses immutably (spec/app/nav.md, "Story: Move around")', async () => {
  const web = mkdtempSync(join(tmpdir(), "sonnely-static-compression-"));
  mkdirSync(join(web, "assets"));
  const script = `export const payload = "${"x".repeat(4096)}";`;
  const mutableScript = `export const mutable = "${"y".repeat(2048)}";`;
  const indexHtml = `<!doctype html><title>Sonnely</title>${" ".repeat(2048)}`;
  const packed = gzipSync("already compressed");
  writeFileSync(join(web, "index.html"), indexHtml);
  writeFileSync(join(web, "assets", "app-Abcd1234.js"), script);
  writeFileSync(join(web, "assets", "client.js"), mutableScript);
  writeFileSync(join(web, "assets", "archive.gz"), packed);
  const [brotli, gzip, negotiated, identity, range, head, html, mutable, archive, api, revalidated, compressedRevalidated, htmlRevalidated, rangeRevalidated, missingHtml] = await withStaticServer(web, async (port) => {
    const responses = await Promise.all([
      staticRequest(port, "/assets/app-Abcd1234.js", { headers: { "accept-encoding": "br" } }),
      staticRequest(port, "/assets/app-Abcd1234.js", { headers: { "accept-encoding": "gzip" } }),
      staticRequest(port, "/assets/app-Abcd1234.js", { headers: { "accept-encoding": "br;q=0, gzip;q=0.7" } }),
      staticRequest(port, "/assets/app-Abcd1234.js", { headers: { "accept-encoding": "identity" } }),
      staticRequest(port, "/assets/app-Abcd1234.js", { headers: { "accept-encoding": "gzip", range: "bytes=10-109" } }),
      staticRequest(port, "/assets/app-Abcd1234.js", { method: "HEAD", headers: { "accept-encoding": "gzip" } }),
      staticRequest(port, "/chat?mode=image", { headers: { accept: "text/html", "accept-encoding": "br" } }),
      staticRequest(port, "/assets/client.js", { headers: { "accept-encoding": "gzip" } }),
      staticRequest(port, "/assets/archive.gz", { headers: { "accept-encoding": "gzip" } }),
      staticRequest(port, "/api/fixture", { headers: { "accept-encoding": "br" } }),
    ]);
    const etag = header(responses[3], "etag");
    const compressedEtag = header(responses[1], "etag");
    const htmlEtag = header(responses[6], "etag");
    if (etag === undefined || compressedEtag === undefined || htmlEtag === undefined) throw new Error("Expected static response validators");
    const revalidations = await Promise.all([
      staticRequest(port, "/assets/app-Abcd1234.js", { headers: { "if-none-match": etag } }),
      staticRequest(port, "/assets/app-Abcd1234.js", { headers: { "accept-encoding": "gzip", "if-none-match": compressedEtag } }),
      staticRequest(port, "/chat?mode=image", { headers: { accept: "text/html", "accept-encoding": "br", "if-none-match": htmlEtag } }),
      staticRequest(port, "/assets/app-Abcd1234.js", { headers: { "accept-encoding": "gzip", "if-none-match": compressedEtag, range: `bytes=${script.length}-` } }),
      staticRequest(port, "/docs/missing", { headers: { accept: "text/html", "accept-encoding": "br", "if-none-match": htmlEtag } }),
    ]);
    return [...responses, ...revalidations];
  });
  expect({
    status: brotli.status,
    encoding: header(brotli, "content-encoding"),
    vary: header(brotli, "vary"),
    cache: header(brotli, "cache-control"),
    type: header(brotli, "content-type"),
  }).toEqual({
    status: 200,
    encoding: "br",
    vary: "Accept-Encoding",
    cache: "public, max-age=31536000, immutable",
    type: "text/javascript; charset=utf-8",
  });
  expect(brotliDecompressSync(brotli.body).toString()).toBe(script);
  expect(gunzipSync(gzip.body).toString()).toBe(script);
  expect(header(gzip, "content-encoding")).toBe("gzip");
  expect(header(negotiated, "content-encoding")).toBe("gzip");
  expect(brotli.body.length).toBeLessThan(identity.body.length);
  expect(gzip.body.length).toBeLessThan(identity.body.length);
  expect({
    encoding: header(identity, "content-encoding"),
    vary: header(identity, "vary"),
    cache: header(identity, "cache-control"),
    body: identity.body.toString(),
  }).toEqual({
    encoding: undefined,
    vary: "Accept-Encoding",
    cache: "public, max-age=31536000, immutable",
    body: script,
  });
  expect({
    status: range.status,
    encoding: header(range, "content-encoding"),
    contentRange: header(range, "content-range"),
    contentLength: header(range, "content-length"),
    cache: header(range, "cache-control"),
    body: range.body.toString(),
  }).toEqual({
    status: 206,
    encoding: undefined,
    contentRange: `bytes 10-109/${script.length}`,
    contentLength: "100",
    cache: "public, max-age=31536000, immutable",
    body: script.slice(10, 110),
  });
  expect({
    status: head.status,
    encoding: header(head, "content-encoding"),
    cache: header(head, "cache-control"),
    bodyLength: head.body.length,
  }).toEqual({
    status: 200,
    encoding: "gzip",
    cache: "public, max-age=31536000, immutable",
    bodyLength: 0,
  });
  expect({
    status: html.status,
    encoding: header(html, "content-encoding"),
    cache: header(html, "cache-control"),
    type: header(html, "content-type"),
    body: brotliDecompressSync(html.body).toString().includes("<title>Sonnely</title>"),
  }).toEqual({ status: 200, encoding: "br", cache: "no-cache", type: "text/html", body: true });
  expect({
    encoding: header(mutable, "content-encoding"),
    cache: header(mutable, "cache-control"),
  }).toEqual({ encoding: "gzip", cache: "no-cache" });
  expect({
    encoding: header(archive, "content-encoding"),
    cache: header(archive, "cache-control"),
    unchanged: archive.body.equals(packed),
  }).toEqual({ encoding: undefined, cache: "no-cache", unchanged: true });
  expect({
    status: revalidated.status,
    cache: header(revalidated, "cache-control"),
    bodyLength: revalidated.body.length,
  }).toEqual({ status: 304, cache: "public, max-age=31536000, immutable", bodyLength: 0 });
  expect({
    status: compressedRevalidated.status,
    etag: header(compressedRevalidated, "etag"),
    vary: header(compressedRevalidated, "vary"),
    cache: header(compressedRevalidated, "cache-control"),
    bodyLength: compressedRevalidated.body.length,
  }).toEqual({
    status: 304,
    etag: header(gzip, "etag"),
    vary: "Accept-Encoding",
    cache: "public, max-age=31536000, immutable",
    bodyLength: 0,
  });
  expect(header(gzip, "etag")?.startsWith("W/")).toBe(true);
  expect({
    status: rangeRevalidated.status,
    cache: header(rangeRevalidated, "cache-control"),
    bodyLength: rangeRevalidated.body.length,
  }).toEqual({ status: 304, cache: "public, max-age=31536000, immutable", bodyLength: 0 });
  expect({
    status: htmlRevalidated.status,
    etag: header(htmlRevalidated, "etag"),
    vary: header(htmlRevalidated, "vary"),
    cache: header(htmlRevalidated, "cache-control"),
    bodyLength: htmlRevalidated.body.length,
    contentSecurityPolicy: header(htmlRevalidated, "content-security-policy"),
  }).toEqual({
    status: 304,
    etag: header(html, "etag"),
    vary: "Accept-Encoding",
    cache: "no-cache",
    bodyLength: 0,
    contentSecurityPolicy: header(html, "content-security-policy"),
  });
  expect({
    status: missingHtml.status,
    recovery: missingHtml.body.length !== 0,
  }).toEqual({ status: 404, recovery: true });
  expect({
    encoding: header(api, "content-encoding"),
    vary: header(api, "vary"),
    immutable: (header(api, "cache-control") ?? "").includes("immutable"),
  }).toEqual({ encoding: undefined, vary: undefined, immutable: false });
});

const railwayExpectationsSchema = z.object({
  project: z.string().min(1),
  service: z.object({
    name: z.string().min(1),
    port: z.number().int().positive(),
    healthcheckPath: z.string().regex(/^\//),
    healthcheckTimeoutSeconds: z.number().positive(),
    drainingSeconds: z.number().positive(),
  }),
  persistence: z.object({
    volumeMountPath: z.string().regex(/^\//),
    database: z.object({
      type: z.literal("postgresql"),
      urlVariable: z.string().min(1),
      writerLockTimeoutSeconds: z.number().positive(),
    }),
  }),
  release: z.object({
    dockerfile: z.string().min(1),
    entrypoint: z.string().min(1),
    containerHealthcheckStartPeriodSeconds: z.number().positive(),
    gracefulShutdownSeconds: z.number().positive(),
  }),
});

function numericLiteral(source: string, pattern: RegExp) {
  const match = source.match(pattern);
  return match ? Number(match[1].replaceAll("_", "")) : Number.NaN;
}

it('keeps the Railway service, persistence and healthcheck contract aligned with the release artifacts (spec/app/site/index.md, "Story: Check the service status"; spec/app/usage.md, "Story: Meter a request")', () => {
  const root = fileURLToPath(new URL("../../..", import.meta.url));
  const expectations = railwayExpectationsSchema.parse(JSON.parse(readFileSync(join(root, "deploy/railway/expectations.json"), "utf8")));
  const dockerfile = readFileSync(join(root, expectations.release.dockerfile), "utf8");
  const entrypoint = readFileSync(join(root, expectations.release.entrypoint), "utf8");
  const compose = readFileSync(join(root, "deploy/phala/docker-compose.yml"), "utf8");
  const server = readFileSync(join(root, "apps/app/src/serve.vibe"), "utf8");
  const postgresStore = readFileSync(join(root, "apps/app/src/postgres-store.vibe"), "utf8");
  const health = readFileSync(join(root, "apps/app/src/api/health.vibe"), "utf8");
  const mount = expectations.persistence.volumeMountPath;
  const databaseVariable = expectations.persistence.database.urlVariable;
  const containerStartPeriodSeconds = numericLiteral(dockerfile, /--start-period=(\d+)s/);
  const writerLockTimeoutSeconds = numericLiteral(postgresStore, /advisoryLockWaitMilliseconds = ([\d_]+)/) / 1000;
  const gracefulShutdownSeconds = numericLiteral(server, /drainUnderRailwaySigtermWindow = "(\d+) seconds"/);

  expect({
    port: numericLiteral(dockerfile, /PORT=(\d+)/),
    dockerfileHealthchecksServicePath: dockerfile.includes(expectations.service.healthcheckPath),
    routerServesHealthcheck: health.includes(`"/api/health", health()`),
    containerStartPeriodSeconds,
    writerLockTimeoutSeconds,
    gracefulShutdownSeconds,
    healthcheckTimeoutCoversWriterLock: expectations.service.healthcheckTimeoutSeconds > writerLockTimeoutSeconds,
    containerStartPeriodCoversWriterLock: containerStartPeriodSeconds > writerLockTimeoutSeconds,
    drainingCoversGracefulShutdown: expectations.service.drainingSeconds > gracefulShutdownSeconds,
    postgresStoreImplementsExpectedDatabase: postgresStore.includes("pg_advisory_lock"),
    entrypointUsesVolumeMount: entrypoint.includes(`data_dir=${mount}`),
    entrypointDropsPrivileges: entrypoint.includes("setpriv") && entrypoint.includes("node_uid") && entrypoint.includes("node_gid"),
    composeMountsVolume: compose.includes(`- data:${mount}`),
    composeForwardsDatabase: compose.includes(`${databaseVariable}:`) && compose.includes(`${databaseVariable}:-`),
    releaseFilesMatch: dockerfile.includes(expectations.release.entrypoint) && dockerfile.includes('ENTRYPOINT ["/usr/local/bin/railway-entrypoint"]'),
  }).toEqual({
    port: expectations.service.port,
    dockerfileHealthchecksServicePath: true,
    routerServesHealthcheck: true,
    containerStartPeriodSeconds: expectations.release.containerHealthcheckStartPeriodSeconds,
    writerLockTimeoutSeconds: expectations.persistence.database.writerLockTimeoutSeconds,
    gracefulShutdownSeconds: expectations.release.gracefulShutdownSeconds,
    healthcheckTimeoutCoversWriterLock: true,
    containerStartPeriodCoversWriterLock: true,
    drainingCoversGracefulShutdown: true,
    postgresStoreImplementsExpectedDatabase: true,
    entrypointUsesVolumeMount: true,
    entrypointDropsPrivileges: true,
    composeMountsVolume: true,
    composeForwardsDatabase: true,
    releaseFilesMatch: true,
  });
});
