// spec/app/nav.md, "Story: Create from one composer"; spec/app/console/chat.md, "Choosing a model picks what the next message runs on"

export type ModelChoice = {
  id: string;
  name: string;
  mark?: string;
  detail?: string;
};

export type ModelSelection = {
  choices: readonly ModelChoice[];
  selected: string | undefined;
  pick: (id: string) => void;
};

export const modelTargetHeight = "min-h-9 max-md:min-h-11 pointer-coarse:min-h-11";
