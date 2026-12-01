// spec/app/nav.md, "Story: Create from one composer"
import type { ReactNode } from "react";
import type { ComposerMode } from "../../../../gen/app__nav.ts";

export type MediaComposerTool = {
  actionLabel: string;
  maxLength: number;
  canSubmit: (prompt: string) => boolean;
  submit: (prompt: string) => Promise<boolean>;
  controls: ReactNode;
  cancel?: () => void;
};

export type ChatComposer = {
  mode: ComposerMode;
  draft: { text: string; write: (text: string) => void };
  selected: MediaComposerTool | undefined;
  options: ReactNode;
  results: ReactNode;
};
