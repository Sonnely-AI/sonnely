import type { ComponentMeta } from "vibestack/stories";
import type { TableProps } from "./Table.tsx";

export const meta: ComponentMeta<TableProps> = {
  args: {
    mobileCards: true,
    children: (
      <>
        <caption>Requests by endpoint</caption>
        <thead>
          <tr><th scope="col">Endpoint</th><th scope="col">Requests</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row" data-label="Endpoint">Chat completions</th><td data-label="Requests">42</td></tr>
          <tr><th scope="row" data-label="Endpoint">Text embeddings</th><td data-label="Requests">12</td></tr>
        </tbody>
      </>
    ),
  },
  states: { Empty: { mobileCards: true, children: null } },
};
