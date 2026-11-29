// spec/app/models.md, "Story: Filter the catalog"
import { catalog } from "../../../../../../gen/app__models.ts";

const labels = new Map<string, string>();
for (const model of catalog) {
  for (const route of model.routes) {
    if (route.endpoint === "ChatCompletions" && !labels.has(route.modelId)) {
      labels.set(route.modelId, model.name);
    }
  }
}

export const models = Array.from(labels, ([id, name]) => ({ id, name }));
export const usd = (micros: number) =>
  "$" + (micros / 1_000_000).toFixed(micros > 0 && micros < 10_000 ? 6 : 2);
export const shorten = (wallet: string) => wallet.slice(0, 4) + "…" + wallet.slice(-4);
