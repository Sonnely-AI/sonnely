import { providerNames as names } from "../../../site/data.ts";

export const providerIds = ["near-ai", "phala", "tinfoil"] as const;
export type ProviderId = (typeof providerIds)[number];

export const providerNames: Record<ProviderId, string> = {
  "near-ai": names.NearAI,
  phala: names.Phala,
  tinfoil: names.Tinfoil,
};
