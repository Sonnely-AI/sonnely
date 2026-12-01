import type { ComponentMeta } from "vibestack/stories";
import type { AttachmentProps } from "./Attachment.tsx";

export const meta: ComponentMeta<AttachmentProps> = {
  args: { filename: "reference-image.png" },
  examples: {
    Removable: { onRemove: () => undefined },
  },
};
