import { Layer, Scheduler } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { docsApi } from "../src/api/docs.vibe";
import { apiEndpoints } from "../gen/app__docs.ts";
import { batchEndpointRoutes, inferenceEndpointRoutes, usageEndpointRoutes } from "../gen/app__keys.ts";
import {
  browserRouteReferences,
  duplicateInventoryRoutes,
  inventoryRoutes,
  referenceMatchesInventory,
  routeInventory,
  scannedServerRouteDuplicates,
  scannedServerRoutes,
  unresolvedServerRouteExpressions,
} from "./route-inventory.ts";

function makeDocsApi() {
  const scheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"));
  const appLayer = docsApi.pipe(
    Layer.provide(HttpServer.layerServices),
    Layer.provideMerge(scheduler),
  );
  return HttpRouter.toWebHandler(appLayer);
}

describe("GET /api/openapi", () => {
  // spec/app/docs/index.md, "Every endpoint the reference lists is documented"
  it("serves the OpenAPI 3.1 document as JSON", async () => {
    const app = makeDocsApi();
    try {
      const response = await app.handler(new Request("http://localhost/api/openapi"));
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("application/json");
      const document = z.object({
        openapi: z.string(),
        paths: z.record(z.string(), z.record(z.string(), z.unknown())),
        components: z.object({ schemas: z.record(z.string(), z.unknown()) }),
      }).parse(await response.json());
      expect(document.openapi).toBe("3.1.0");
      expect(Object.keys(document.paths)).toEqual(expect.arrayContaining([
        "/api/sonnely/v1/chat/completions", "/api/sonnely/v1/models", "/api/sonnely/batch",
      ]));
      expect(document.paths).toMatchObject({
        "/api/sonnely/v1/rerank": {
          post: { requestBody: { content: { "application/json": { schema: {
            properties: { top_n: { type: "integer", minimum: 1, maximum: 16 } },
          } } } } },
        },
        "/api/sonnely/v1/responses": {
          post: { requestBody: { content: { "application/json": { schema: {
            properties: {
              instructions: { type: "string", maxLength: 32_000 },
              store: { type: "boolean", const: false },
              stream: { type: "boolean", const: false },
            },
          } } } } },
        },
      });
      const sizeSchema = z.object({ type: z.literal("string"), pattern: z.string() });
      const imageRequest = (mediaType: string) => z.object({
        post: z.object({
          requestBody: z.object({
            content: z.record(z.string(), z.object({ schema: z.object({ properties: z.object({ size: sizeSchema }) }) })),
          }),
        }),
      }).transform((route) => new RegExp(route.post.requestBody.content[mediaType].schema.properties.size.pattern));
      const generatedSize = imageRequest("application/json").parse(document.paths["/api/sonnely/v1/images/generations"]);
      const editedSize = imageRequest("multipart/form-data").parse(document.paths["/api/sonnely/v1/images/edits"]);
      expect(["64x2048", "768x1152", "100x100", "64x2049", "512x512\n"].map((size) =>
        [generatedSize.test(size), editedSize.test(size)],
      )).toEqual([[true, true], [true, true], [false, false], [false, false], [false, false]]);
      expect(document.components.schemas).toHaveProperty("ChatCompletionRequest");
      const message = z.object({
        oneOf: z.array(z.object({
          properties: z.object({ role: z.object({ const: z.string() }), content: z.unknown().optional() }),
        })),
      }).parse(document.components.schemas.ChatMessage);
      const assistant = message.oneOf.find(({ properties }) => properties.role.const === "assistant");
      expect(assistant?.properties.content).toMatchObject({ type: ["string", "null"] });
      expect(document.components.schemas.ChatCompletionChunk).toMatchObject({
        properties: { usage: { type: ["object", "null"] } },
      });
      expect(document.components.schemas.KeyStatus).toMatchObject({
        properties: {
          data: {
            properties: {
              name: { type: "string" },
              expires_at_ms: { type: ["integer", "null"] },
              daily: { properties: { resets_at: { type: "string", format: "date-time" } } },
              lifetime: { properties: { remaining_microusd: { type: ["integer", "null"] } } },
            },
          },
        },
      });
      expect(document.components.schemas.KeyStatus).toHaveProperty("properties.data.required",
        expect.arrayContaining(["name", "expires_at_ms", "daily", "lifetime"]));
      expect(document.components.schemas.UsageRow).toHaveProperty("properties.provider.enum",
        expect.arrayContaining(["near-ai", "phala", "tinfoil", "nureta"]));
      expect(document.components.schemas.VideoGeneration).toHaveProperty("required",
        expect.arrayContaining(["model", "seconds", "poll_url"]));

      const methods = new Set(["get", "post", "put", "patch", "delete"]);
      const pathTemplate = (path: string) => path.replace(/\{([^}]+)\}/g, ":$1");
      const documentedRoutes = Object.entries(document.paths).flatMap(([path, operations]) =>
        Object.keys(operations)
          .filter((method) => methods.has(method))
          .map((method) => ({ method: method.toUpperCase(), path: pathTemplate(path) })),
      );
      const publicRoutes = routeInventory
        .filter(({ surface }) => surface === "public-api")
        .map(({ method, path }) => ({ method, path }))
        .sort((a, b) => `${a.method} ${a.path}`.localeCompare(`${b.method} ${b.path}`));
      expect(documentedRoutes.sort((a, b) => `${a.method} ${a.path}`.localeCompare(`${b.method} ${b.path}`))).toEqual(publicRoutes);

      const openApiRows = new Set(documentedRoutes.map(({ method, path }) => `${method} ${path}`));
      const referenceRows = apiEndpoints.map(({ method, path }) => `${method} /api/sonnely/v1${pathTemplate(path)}`);
      expect(new Set(referenceRows).size).toBe(referenceRows.length);
      expect(referenceRows.filter((row) => !openApiRows.has(row))).toEqual([]);

      const publicPaths = new Set(routeInventory.filter(({ surface }) => surface === "public-api").map(({ path }) => path));
      const v1Routes = [...publicPaths]
        .filter((path) => path.startsWith("/api/sonnely/v1/"))
        .map((path) => path.slice("/api/sonnely/v1/".length));
      const usageRoutes = v1Routes.filter((path) => path === "usage" || path.startsWith("usage/"));
      const inferenceRoutes = v1Routes.filter((path) => !["models", "provider-models", "key", ...usageRoutes].includes(path) && !path.startsWith("videos/generations/"));
      const batchRoutes = [...new Set([...publicPaths]
        .filter((path) => path.startsWith("/api/sonnely/batch"))
        .map((path) => path.slice("/api/sonnely/".length)))].sort();
      expect(inferenceRoutes.sort()).toEqual([...inferenceEndpointRoutes].sort());
      expect(batchRoutes).toEqual([...batchEndpointRoutes].sort());
      expect(usageRoutes.sort()).toEqual([...usageEndpointRoutes].sort());
    } finally {
      await app.dispose();
    }
  });
});

describe("server route inventory", () => {
  // spec/app/docs/index.md, "Every endpoint the reference lists is documented"
  it("matches the registered server routes exactly", () => {
    expect(duplicateInventoryRoutes()).toEqual([]);
    expect(scannedServerRouteDuplicates()).toEqual([]);
    expect(unresolvedServerRouteExpressions()).toEqual([]);
    expect(scannedServerRoutes()).toEqual(inventoryRoutes());
  });

  // spec/app/docs/index.md, "Every endpoint the reference lists is documented"
  it("keeps every browser API reference on a registered route", () => {
    expect(browserRouteReferences().filter((reference) => !referenceMatchesInventory(reference))).toEqual([]);
  });
});
