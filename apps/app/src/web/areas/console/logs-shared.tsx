// spec/app/console/logs.md, "Story: Review request activity"

import type { LogEntry, LogStatus } from "../../../../gen/app__console__logs.ts";
import { creditDecimal } from "./bits.tsx";

export const providerIds = ["near-ai", "phala", "tinfoil", "nureta"] as const;
export type ProviderId = (typeof providerIds)[number];
export const providerNames: Record<string, string> = { "near-ai": "NEAR AI", phala: "Phala", tinfoil: "Tinfoil", nureta: "Nureta" };

export type RequestLogRow = LogEntry & {
  providerStatus?: number;
  cachedTokens?: number;
  reasoningTokens?: number;
};

export const machineStatus: Record<LogStatus, string> = {
  Pending: "pending",
  Complete: "complete",
  Failed: "failed",
  Unreported: "unreported",
};

export function rowTime(row: Pick<LogEntry, "time" | "ageDays">) {
  return row.time > 0 ? row.time : Date.now() - row.ageDays * 86_400_000;
}

function csvCell(value: string | number) {
  let text = String(value);
  if (typeof value === "string" && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function requestLogCsv(rows: readonly RequestLogRow[]) {
  const header = [
    "request_id",
    "time_utc",
    "model",
    "provider",
    "endpoint",
    "key_name",
    "status",
    "input_tokens",
    "output_tokens",
    "cached_tokens",
    "reasoning_tokens",
    "duration_ms",
    "charged_usd",
    "reserved_usd",
    "provider_status",
  ];
  return (
    [
      header.join(","),
      ...rows.map((row) =>
        [
          row.id,
          new Date(rowTime(row)).toISOString(),
          row.model,
          row.provider,
          row.endpoint ?? "",
          row.keyName,
          machineStatus[row.status],
          row.input,
          row.output,
          row.cachedTokens ?? "",
          row.reasoningTokens ?? "",
          row.durationMs ?? "",
          row.status === "Complete" ? creditDecimal(row.cost) : "",
          row.status === "Pending" || row.status === "Unreported" ? creditDecimal(row.cost) : "",
          row.providerStatus ?? "",
        ]
          .map(csvCell)
          .join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}
