import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { TraceList } from "./traces.tsx";

export const meta: ComponentMeta<ComponentProps<typeof TraceList>> = {
  args: {
    rows: [{
      id: "request-184",
      account: "11111111111111111111111111111111",
      wallet: "11111111111111111111111111111111",
      started: 1795564800000,
      settled: 1795564800950,
      keyName: "Notebook",
      model: "deepseek-r1",
      provider: "near-ai",
      status: "complete",
      input: 172,
      output: 94,
      cached: 0,
      cost: 12_000,
      providerMs: 950,
      providerRequest: undefined,
      providerNano: undefined,
      outcome: "complete",
    }],
  },
  examples: { "No matching traces": { rows: [] } },
};
