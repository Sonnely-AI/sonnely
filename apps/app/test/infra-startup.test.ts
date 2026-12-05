// spec/app/admin/operators.md, "Story: Grant and revoke access"; spec/app/billing/deposits.md, "Story: Open a payment intent"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { ConfigProvider, Effect, Exit, Layer } from "effect";
import { HttpRouter, HttpServer, HttpServerResponse } from "effect/http";
import { describe, expect, it } from "vitest";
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
  const api = HttpRouter.add("GET", "/api/fixture", HttpServerResponse.text("ok"));
  const server = serve(web, listening(0), api, Layer.empty);
  let navigationResponse: Response | undefined;
  let assetResponse: Response | undefined;
  let apiResponse: Response | undefined;
  let missingApiResponse: Response | undefined;
  try {
    const responses = await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const { address } = yield* HttpServer.HttpServer;
      if (!("port" in address)) throw new Error("Expected a local TCP address");
      return yield* Effect.promise(() => Promise.all([
        "/models/near-ai/anthropic/claude-fable-5",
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
      ].map((path) => fetch(`http://127.0.0.1:${address.port}${path}`, {
        headers: { accept: "text/html" }, signal: AbortSignal.timeout(3_000), redirect: "manual",
      }).then(async (response) => {
        if (path === "/chat?mode=image") navigationResponse = response;
        if (path === "/assets/client.js") assetResponse = response;
        if (path === "/api/fixture") apiResponse = response;
        if (path === "/api/missing") missingApiResponse = response;
        const body = await response.text();
        return [response.status, response.headers.get("location") ?? body.includes("<title>Sonnely</title>")];
      }))));
    }).pipe(Effect.provide(server), Effect.provide(NodeServices.layer))));
    expect(responses).toEqual([
      [200, true], [404, true], [200, true], [404, true], [404, true], [404, true], [404, true], [404, true],
      [200, true], [308, "/chat?job=local-ref&mode=video"], [308, "/models#pricing"], [200, true], [404, true], [200, true], [200, false], [404, false], [404, false], [200, false], [404, false],
    ]);
    const expectedSecurityHeaders = {
      "content-security-policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' data: blob:; frame-src solana-wallet:; connect-src 'self' http://localhost ws://localhost:* wss://sonnely.com wss://www.sonnely.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; manifest-src 'self'",
      "strict-transport-security": "max-age=31536000",
      "x-frame-options": "DENY",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    };
    const headersOf = (response: Response | undefined) => response === undefined ? undefined : Object.fromEntries(
      Object.keys(expectedSecurityHeaders).map((name) => [name, response.headers.get(name)]),
    );
    expect(headersOf(navigationResponse)).toEqual(expectedSecurityHeaders);
    expect(headersOf(assetResponse)).toEqual(expectedSecurityHeaders);
    expect(headersOf(apiResponse)).toEqual(expectedSecurityHeaders);
    expect(headersOf(missingApiResponse)).toEqual(expectedSecurityHeaders);
  } finally {
    rmSync(web, { recursive: true, force: true });
  }
});
