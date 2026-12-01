import type { ComponentMeta } from "vibestack/stories";
import { Attachment } from "./Attachment.tsx";
import { InputGroupAddon, InputGroupButton, InputGroupTextarea, type InputGroupProps } from "./InputGroup.tsx";

export const meta: ComponentMeta<InputGroupProps> = {
  args: {
    "aria-label": "Prompt",
    children: <>
      <InputGroupTextarea aria-label="Message" placeholder="Ask a question…" />
      <InputGroupAddon align="block-end">
        <InputGroupButton size="sm">Attach files</InputGroupButton>
        <InputGroupButton size="sm" variant="primary" className="ms-auto">Send</InputGroupButton>
      </InputGroupAddon>
    </>,
  },
  examples: {
    WithAttachment: {
      children: <>
        <InputGroupAddon align="block-start"><Attachment filename="reference.png" /></InputGroupAddon>
        <InputGroupTextarea aria-label="Message" defaultValue="Describe this image" />
      </>,
    },
  },
};
