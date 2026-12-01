// spec/app/gateway/requests.md, "Story: Serve a metered completion"
import { Effect } from "effect";
import { Download, Image as ImageIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Alert, Bubble, BubbleContent, Button } from "@repo/ui";
import { creditBalance } from "../console/bits.tsx";
import { specializedRoutes } from "../console/playground-data.ts";
import { GenerationElapsed } from "./GenerationElapsed.tsx";
import { generationStartedAt } from "./generation-clock.vibe";
import type { MediaComposerTool, MediaModelPicker } from "./composer-tool.ts";
import { ChatImageFailed, generateChatImage, type GeneratedChatImage } from "./image-client.vibe";

const routes = specializedRoutes("images/generations").filter((entry) => entry.privacyRoute === "private-tee" && entry.request > 0);
const models = routes.map(({ modelId, name }) => ({ id: modelId, name }));
const maxPromptLength = 4096;
const maxImageTurns = 4;

type ImageResult = {
  id: number;
  wallet: string;
  prompt: string;
} & (
  | { kind: "pending"; startedAt: number }
  | { kind: "generated"; image: GeneratedChatImage }
  | { kind: "failed"; message: string; requestId?: string }
  | { kind: "stopped" }
);

type ImageViewer = { wallet: string | undefined; balance: number | undefined; termsBlocked: boolean };

function ImageTurn({ turn }: { turn: ImageResult }) {
  return (
    <article aria-label="Image generation" className="grid min-w-0 gap-2">
      <Bubble variant="secondary" className="justify-self-end">
        <BubbleContent asChild className="whitespace-pre-wrap"><p>{turn.prompt}</p></BubbleContent>
      </Bubble>
      {turn.kind === "pending" && <div className="flex items-center gap-2 text-sm text-muted-foreground"><ImageIcon className="size-4" aria-hidden="true" /><span role="status">Generating image…</span><GenerationElapsed startedAt={turn.startedAt} /></div>}
      {turn.kind === "stopped" && <p role="status" className="text-sm text-muted-foreground">Stopped waiting. Check Usage for the request’s status.</p>}
      {turn.kind === "failed" && (
        <Alert variant="destructive">
          <p>{turn.message}</p>
          {turn.requestId && <code className="wrap-anywhere text-xs">{turn.requestId}</code>}
        </Alert>
      )}
      {turn.kind === "generated" && (
        <figure className="grid max-w-lg gap-1 overflow-hidden rounded-lg border border-border bg-card p-1.5">
          <img alt="Generated image" src={turn.image.source} className="max-h-[54dvh] w-full rounded-md object-contain" />
          <figcaption className="flex flex-wrap items-center justify-between gap-1 px-1 text-xs text-muted-foreground">
            <span>Download to keep this image.</span>
            <Button asChild variant="ghost" size="sm" className="min-h-11 md:min-h-9 pointer-coarse:min-h-11">
              <a href={turn.image.source} download={`sonnely-image.${turn.image.extension}`}><Download className="size-4" aria-hidden="true" />Download image</a>
            </Button>
          </figcaption>
        </figure>
      )}
    </article>
  );
}

export function useChatImage({ wallet, balance, termsBlocked }: ImageViewer): {
  tool: MediaComposerTool;
  result: ReactNode;
  modelPicker: MediaModelPicker;
  latestImage?: string | null;
} {
  const [selected, setSelected] = useState<string>();
  const route = routes.find((entry) => entry.modelId === selected) ?? routes[0];
  const [results, setResults] = useState<ImageResult[]>([]);
  const requestRef = useRef<{ wallet: string; controller: AbortController }>(undefined);
  const sequenceRef = useRef(0);
  const turns = results.filter((turn) => turn.wallet === wallet);
  const busy = turns.at(-1)?.kind === "pending";
  const blocker = !route ? "Image generation is unavailable."
    : !wallet ? "Sign in to generate an image."
    : termsBlocked ? "Accept the terms to generate."
    : balance === undefined ? "Checking your credit balance…"
    : balance < route.request ? "Add credits to generate."
    : "";

  function recordTurn(next: ImageResult) {
    setResults((previous) => [...previous.filter((turn) => turn.wallet === next.wallet && turn.id !== next.id), next].slice(-maxImageTurns));
  }

  function canSubmit(input: string) {
    const prompt = input.trim();
    return !blocker && !busy && prompt.length > 0 && prompt.length <= maxPromptLength;
  }

  async function submit(input: string) {
    if (!wallet || !route || !canSubmit(input) || requestRef.current?.wallet === wallet) return false;
    requestRef.current?.controller.abort();
    const current = { wallet, controller: new AbortController() };
    const { signal } = current.controller;
    requestRef.current = current;
    const item = { id: ++sequenceRef.current, wallet, prompt: input.trim() };
    recordTurn({ ...item, kind: "pending", startedAt: generationStartedAt() });
    try {
      const image = await Effect.runPromise(generateChatImage({ prompt: item.prompt, model: route.modelId, maximumMicros: route.request, signal }), { signal });
      if (requestRef.current !== current) return false;
      if (signal.aborted) {
        recordTurn({ ...item, kind: "stopped" });
        return false;
      }
      recordTurn({ ...item, kind: "generated", image });
      return true;
    } catch (cause) {
      if (requestRef.current !== current) return false;
      if (signal.aborted) recordTurn({ ...item, kind: "stopped" });
      else if (cause instanceof ChatImageFailed) recordTurn({ ...item, kind: "failed", message: cause.message, requestId: cause.requestId });
      else recordTurn({ ...item, kind: "failed", message: "The image request was interrupted. Check Usage before retrying." });
      return false;
    } finally {
      if (requestRef.current === current) requestRef.current = undefined;
    }
  }

  return {
    latestImage: turns.findLast((turn) => turn.kind === "generated")?.image.requestId,
    modelPicker: {
      choices: models,
      selected: route?.modelId,
      disabled: busy,
      emptyLabel: "No image models available",
      pick: setSelected,
    },
    tool: {
      actionLabel: "Generate image",
      maxLength: maxPromptLength,
      canSubmit,
      submit,
      controls: (
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {route && <span>{creditBalance(route.request)} per image</span>}
          {blocker && <span role="status">{blocker}</span>}
        </div>
      ),
      ...(busy ? { cancel: () => {
        if (requestRef.current?.wallet === wallet) requestRef.current?.controller.abort();
      } } : {}),
    },
    result: turns.map((turn) => <ImageTurn key={turn.id} turn={turn} />),
  };
}
