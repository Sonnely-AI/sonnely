// spec/app/gateway/requests.md, "Story: Serve a metered completion"
import { z } from "zod";
import { sha256 } from "./gateway/providers.ts";

export const chatReplayPrefix = "http-chat-replay/";
export const retentionMilliseconds = 24 * 60 * 60 * 1000;
export const replayBodyLimit = 2 * 1024 * 1024;

const durableHeaders = ["cache-control", "content-type", "x-accel-buffering", "x-sonnely-request-id", "x-sonnely-provider"] as const;
const response = z.strictObject({
  status: z.int().min(200).max(299),
  headers: z.partialRecord(z.enum(durableHeaders), z.string().max(512).regex(/^[^\r\n]*$/u)),
  body: z.base64().max(4 * Math.ceil(replayBodyLimit / 3)),
});
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/u);
const recordedTime = z.int().nonnegative();
const record = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("running"), fingerprint, boot: z.uuid() }),
  z.strictObject({ kind: z.literal("complete"), fingerprint, recordedAt: recordedTime, response }),
  z.strictObject({ kind: z.literal("interrupted"), fingerprint, recordedAt: recordedTime }),
]);

export type ReplayRecord = z.infer<typeof record>;
export type StoredResponse = z.infer<typeof response>;

export function parseReplayRecord(raw: string) {
  try {
    const parsed = record.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function completionFingerprint({ body, url, receipt }: { body: unknown; url: string; receipt: boolean }) {
  const encoded = JSON.stringify({ body, url, receipt }, (_key, value: unknown) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)));
  });
  return sha256(encoded);
}

export function storableResponse(status: number, headers: Readonly<Record<string, string>>, bytes: Uint8Array): StoredResponse {
  return {
    status,
    headers: Object.fromEntries(durableHeaders.flatMap((name) => headers[name] === undefined ? [] : [[name, headers[name]]])),
    body: Buffer.from(bytes).toString("base64"),
  };
}

export function responseBytes(record: StoredResponse) {
  return Uint8Array.from(Buffer.from(record.body, "base64"));
}
