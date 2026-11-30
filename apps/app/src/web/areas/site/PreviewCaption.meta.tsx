import { ReceiptText } from "lucide-react";
import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { PreviewCaption } from "./preview.tsx";

export const meta: ComponentMeta<ComponentProps<typeof PreviewCaption>> = {
  args: {
    icon: <ReceiptText size={14} aria-hidden="true" />,
    title: "Example receipt",
    note: "USD",
  },
  decorator: (story) => <figure>{story()}</figure>,
};
