import { createHash } from "node:crypto";

export const idempotencyPrefix = "http-idempotency/";
export const idempotencyTtlMs = 24 * 60 * 60 * 1000;
export const replayBodyLimit = 8 * 1024 * 1024;

export interface StoredResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
}

export interface IdempotencyRecord {
  version: 1;
  state: "running" | "completed" | "interrupted";
  tenant: string;
  keyHash: string;
  fingerprint: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  owner: string;
  response?: StoredResponse;
  interruption?: string;
}

export interface CanonicalRequest {
  method: string;
  url: string;
  contentType: string | undefined;
  body: Uint8Array;
}

/** @throws {never} */
export function sha256(value: string | Uint8Array) {
  return createHash("sha256").update(value).digest("base64url");
}

/** @throws {never} */
export function idempotencyStorageKey(tenant: string, key: string) {
  return idempotencyPrefix + sha256(tenant + "\n" + key);
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  const object = value as Record<string, unknown>;
  return "{" + Object.keys(object).sort().map((key) => JSON.stringify(key) + ":" + stableJson(object[key])).join(",") + "}";
}

function mediaType(contentType: string | undefined) {
  return (contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

function canonicalQuery(url: string) {
  const query = url.split("?").slice(1).join("?");
  if (query === "") return "";
  const pairs = [...new URLSearchParams(query).entries()].map(([key, value]) => [encodeURIComponent(key), encodeURIComponent(value)].join("="));
  return pairs.sort().join("&");
}

function canonicalMultipart(body: Uint8Array, contentType: string | undefined) {
  const boundary = /(?:^|;)\s*boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType ?? "")?.slice(1).find((part) => part !== undefined);
  if (!boundary) return undefined;
  const buffer = Buffer.from(body);
  const delimiter = Buffer.from("--" + boundary);
  let position = buffer.indexOf(delimiter);
  if (position < 0) return undefined;
  const parts: Array<Record<string, unknown>> = [];
  while (position >= 0) {
    position += delimiter.length;
    if (buffer[position] === 45 && buffer[position + 1] === 45) break;
    if (buffer[position] === 13 && buffer[position + 1] === 10) position += 2;
    const headerEnd = buffer.indexOf("\r\n\r\n", position);
    if (headerEnd < 0) return undefined;
    const headers = buffer.subarray(position, headerEnd).toString("latin1").split("\r\n").map((line) => line.toLowerCase());
    const disposition = headers.find((line) => line.startsWith("content-disposition:"));
    const name = /(?:^|;)\s*name="([^"]*)"/.exec(disposition ?? "")?.[1];
    if (name === undefined) return undefined;
    const filename = /(?:^|;)\s*filename="([^"]*)"/.exec(disposition ?? "")?.[1];
    const partType = headers.find((line) => line.startsWith("content-type:"))?.slice("content-type:".length).trim() ?? "";
    const contentStart = headerEnd + 4;
    const next = buffer.indexOf(delimiter, contentStart);
    if (next < 0) return undefined;
    const contentEnd = buffer[next - 2] === 13 && buffer[next - 1] === 10 ? next - 2 : next;
    const content = buffer.subarray(contentStart, contentEnd);
    parts.push({
      name,
      ...(filename === undefined ? {} : { filename }),
      contentType: partType.toLowerCase(),
      sha256: sha256(content),
    });
    position = next;
  }
  return parts.map((part) => stableJson(part)).sort();
}

function canonicalBody(body: Uint8Array, contentType: string | undefined): unknown {
  const type = mediaType(contentType);
  if (body.length === 0) return { kind: "empty" };
  if (type === "application/json" || type.endsWith("+json")) {
    try {
      return { kind: "json", value: JSON.parse(new TextDecoder().decode(body)) as unknown };
    } catch {
      return { kind: "bytes", sha256: sha256(body) };
    }
  }
  if (type === "multipart/form-data") {
    const parts = canonicalMultipart(body, contentType);
    if (parts !== undefined) return { kind: "multipart", parts };
  }
  if (type === "application/x-www-form-urlencoded") {
    const params = [...new URLSearchParams(new TextDecoder().decode(body)).entries()].map(([key, value]) => [key, value]).sort();
    return { kind: "form", params };
  }
  return { kind: "bytes", sha256: sha256(body) };
}

/** @throws {never} */
export function requestFingerprint(request: CanonicalRequest) {
  const path = request.url.split("?")[0] ?? "";
  return sha256(stableJson({
    method: request.method.toUpperCase(),
    path,
    query: canonicalQuery(request.url),
    contentType: mediaType(request.contentType),
    body: canonicalBody(request.body, request.contentType),
  }));
}

/** @throws {never} */
export function makeRunningRecord(input: {
  tenant: string;
  key: string;
  fingerprint: string;
  owner: string;
  now: number;
}): IdempotencyRecord {
  return {
    version: 1,
    state: "running",
    tenant: input.tenant,
    keyHash: sha256(input.key),
    fingerprint: input.fingerprint,
    createdAt: input.now,
    updatedAt: input.now,
    expiresAt: input.now + idempotencyTtlMs,
    owner: input.owner,
  };
}

/** @throws {never} */
export function completeRecord(record: IdempotencyRecord, response: StoredResponse, now: number): IdempotencyRecord {
  return { ...record, state: "completed", response, updatedAt: now, interruption: undefined };
}

/** @throws {never} */
export function interruptRecord(record: IdempotencyRecord, interruption: string, now: number): IdempotencyRecord {
  return { ...record, state: "interrupted", interruption, updatedAt: now, response: undefined };
}

function validStoredResponse(input: unknown): input is StoredResponse {
  if (input === null || typeof input !== "object") return false;
  const response = input as StoredResponse;
  return Number.isSafeInteger(response.status) && response.status >= 100 && response.status <= 599 &&
    typeof response.statusText === "string" && typeof response.body === "string" &&
    response.headers !== null && typeof response.headers === "object" &&
    Object.values(response.headers).every((value) => typeof value === "string");
}

/** @throws {never} */
export function parseIdempotencyRecord(raw: string): IdempotencyRecord | undefined {
  try {
    const input = JSON.parse(raw) as IdempotencyRecord;
    if (input === null || typeof input !== "object") return undefined;
    if (input.version !== 1 || input.state !== "running" && input.state !== "completed" && input.state !== "interrupted") return undefined;
    if (typeof input.tenant !== "string" || typeof input.keyHash !== "string" || typeof input.fingerprint !== "string" || typeof input.owner !== "string") return undefined;
    if (!Number.isSafeInteger(input.createdAt) || !Number.isSafeInteger(input.updatedAt) || !Number.isSafeInteger(input.expiresAt)) return undefined;
    if (input.response !== undefined && !validStoredResponse(input.response)) return undefined;
    if (input.interruption !== undefined && typeof input.interruption !== "string") return undefined;
    return input;
  } catch {
    return undefined;
  }
}

/** @throws {never} */
export function concatBytes(chunks: ReadonlyArray<Uint8Array>) {
  const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return joined;
}

/** @throws {never} */
export function encodeBytes(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64");
}

/** @throws {never} */
export function decodeBytes(encoded: string) {
  return Uint8Array.from(Buffer.from(encoded, "base64"));
}

/** @throws {never} */
export function storableHeaders(headers: Record<string, string>) {
  const omitted = new Set(["connection", "content-length", "date", "keep-alive", "set-cookie", "transfer-encoding"]);
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !omitted.has(name.toLowerCase())));
}

/** @throws {never} */
export function replayHeaders(record: StoredResponse) {
  return { ...record.headers, "idempotency-replayed": "true" };
}

/** @throws {never} */
export function expired(record: IdempotencyRecord, now: number) {
  return record.expiresAt <= now;
}
