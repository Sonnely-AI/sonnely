export const adminAreas = [
  "overview",
  "customers",
  "support",
  "traces",
  "operators",
  "keys",
  "payouts",
  "analytics",
  "logs",
] as const;
export type AdminArea = (typeof adminAreas)[number];
