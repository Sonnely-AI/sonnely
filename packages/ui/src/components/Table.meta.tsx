import type { ComponentMeta } from "vibestack/stories";
import type { TableProps } from "./Table.tsx";

export const meta: ComponentMeta<TableProps> = {
  args: {
    children: (
      <>
        <caption>Requests by endpoint</caption>
        <thead>
          <tr><th scope="col">Endpoint</th><th scope="col">Requests</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row">Chat completions</th><td>42</td></tr>
          <tr><th scope="row">Text embeddings</th><td>12</td></tr>
        </tbody>
      </>
    ),
  },
};
