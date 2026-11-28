import { expect, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { Badge } from "./Badge.tsx";
import type { DataTableColumn, DataTableProps } from "./DataTable.tsx";

type RequestFixture = {
  id: string;
  name: string;
  status: "Complete" | "Failed";
  tokens: number;
  note?: string;
};

const rows: RequestFixture[] = [
  { id: "req-example-a", name: "Example model A", status: "Complete", tokens: 1204, note: "Synthetic fixture" },
  { id: "req-example-b", name: "Example model B", status: "Failed", tokens: 40 },
];

const columns: DataTableColumn<RequestFixture>[] = [
  { label: "Request", header: true, value: (row) => row.name },
  { label: "Status", value: (row) => <Badge variant={row.status === "Complete" ? "ok" : "destructive"}>{row.status}</Badge> },
  { label: "Tokens", value: (row) => row.tokens.toLocaleString("en-US") },
  { label: "Note", optional: true, span: true, value: (row) => row.note },
];

export const meta: ComponentMeta<DataTableProps<RequestFixture>> = {
  args: {
    rows,
    columns,
    rowKey: (row) => row.id,
    ariaLabel: "Example request rows",
  },
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await expect(canvas.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Example model A", "Example model B"]);
      await expect(canvas.getByRole("columnheader", { name: "Status" })).toBeTruthy();
      await expect(canvas.getAllByText("Note").length).toBeGreaterThan(0);
      await expect(canvas.getByText("Synthetic fixture")).toBeTruthy();
    },
  },
};
