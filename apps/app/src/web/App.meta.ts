import { expect, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { AppProps } from "./App.tsx";

export const meta: ComponentMeta<AppProps> = {
  args: { path: "/" },
  examples: {
    "Browse the catalog": { path: "/models" },
    "Read the documentation": { path: "/docs/quickstart" },
    "Converse with a model": { path: "/console/chat" },
    "Set up the workspace profile": { path: "/console/settings" },
    "Run a resumable batch": { path: "/console/batch" },
    "Issue a key": { path: "/console/keys" },
    "Form a team": { path: "/console/teams" },
    "Review request activity": { path: "/console/logs" },
    "Roll usage up": { path: "/console/usage" },
    "Open a payment intent": { path: "/console/billing" },
    "Open a request": { path: "/console/support" },
    "Invite a wallet": { path: "/console/referrals" },
    "Review customers": { path: "/console/admin/customers" },
    "Review operator activity": { path: "/console/admin/logs" },
    "Assign ownership": { path: "/console/admin/support" },
    "Grant and revoke access": { path: "/console/admin/operators" },
    "Prepare a margin payout": { path: "/console/admin/payouts" },
  },
  play: {
    "Converse with a model": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await userEvent.click(await canvas.findByRole("button", { name: "Private inference" }));
      await expect(await canvas.findByText("Sample transcript")).toBeVisible();
      await expect(canvas.getByRole("button", { name: "Send message" })).toBeDisabled();
    },
    "Read the documentation": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      const input = await canvas.findByRole("searchbox", { name: "Search documentation" });
      await userEvent.type(input, "receipt");
      const results = canvas.getByRole("region", { name: "Documentation search results" });
      await userEvent.keyboard("{ArrowDown}");
      await expect(within(results).getAllByRole("link")[0]).toHaveFocus();
    },
  },
};
