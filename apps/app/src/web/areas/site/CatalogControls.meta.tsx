import type { ComponentMeta } from "vibestack/stories";
import type { CatalogControlsProps } from "./CatalogControls.tsx";

export const meta: ComponentMeta<CatalogControlsProps> = {
  args: {
    inventory: false,
    routedCount: 29,
    inventoryCount: 69,
    chooseInventory: () => undefined,
    query: "",
    search: () => undefined,
    onFilterChange: () => undefined,
    filters: [
      { id: "provider", label: "Provider", value: "all", options: [["all", "All providers"], ["near-ai", "NEAR AI"], ["phala", "Phala"]] },
      { id: "workload", label: "Workload", value: "all", options: [["all", "All workloads"], ["chat/completions", "Chat Completions"], ["images/edits", "Image editing"]] },
      { id: "sort", label: "Sort models", value: "default", options: [["default", "Catalog order"], ["name", "Model name"], ["input", "Lowest input token rate"]] },
    ],
  },
  examples: {
    ProviderInventory: { inventory: true, query: "Qwen" },
  },
};
