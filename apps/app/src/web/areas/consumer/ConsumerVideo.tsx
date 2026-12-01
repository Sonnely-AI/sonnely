// spec/app/gateway/index.md, "Story: Generate a private video with credits"
import { useState, type ReactNode } from "react";
import { Alert } from "@repo/ui";
import { VideoStudio, type VideoStudioProps } from "./VideoStudio.tsx";
import { useVideoWorkspace } from "./use-video.ts";
import { videoMedia } from "./video-client.vibe";

type VideoPageProps = {
  wallet: string | undefined;
  availableCredits: number | undefined;
  terms: ReactNode;
};

function videoPresentation(workspace: ReturnType<typeof useVideoWorkspace>) {
  const { job, availability, busy } = workspace;
  if (busy === "start" || job?.stage === "pending") return { kind: "pending" } as const;
  if (job?.stage === "ready") return { kind: "ready", videoUrl: videoMedia(job.ref) } as const;
  if (job?.stage === "review") return { kind: "error", message: "This generation and its reserved credits are under review." } as const;
  if (job?.stage === "expired") return { kind: "error", message: "This video has expired." } as const;
  if (job?.stage === "failed") return { kind: "error", message: "The provider could not finish this video." } as const;
  if (availability === "checking") return { kind: "unavailable", reason: "Checking video availability…" } as const;
  if (availability === "unavailable") return { kind: "unavailable", reason: "Video generation is currently unavailable." } as const;
  return { kind: "live" } as const;
}

export function ConsumerVideo({ wallet, availableCredits, terms }: VideoPageProps) {
  const workspace = useVideoWorkspace(wallet);
  const { attach, prompt, setPrompt, quote, busy, requestQuote, submit, job } = workspace;
  const [consentedPrice, setConsentedPrice] = useState<number>();
  const presentation = videoPresentation(workspace);
  const props: VideoStudioProps = {
    ...presentation,
    prompt,
    quoteMicros: quote ?? null,
    creditBalanceMicros: availableCredits ?? null,
    authenticated: wallet !== undefined,
    consent: quote !== undefined && consentedPrice === quote,
    quotePending: busy === "quote",
    onQuote: wallet && !terms && workspace.availability === "available" ? () => {
      setConsentedPrice(undefined);
      void requestQuote();
    } : undefined,
    onPromptChange: setPrompt,
    onConsentChange: (accepted) => setConsentedPrice(accepted ? quote : undefined),
    onGenerate: () => {
      if (terms || quote === undefined || consentedPrice !== quote || (availableCredits ?? 0) < quote) return;
      setConsentedPrice(undefined);
      void submit();
    },
  };
  return (
    <div ref={attach} className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-7">
      {terms}
      {workspace.error && <Alert variant="destructive">{workspace.error}</Alert>}
      <VideoStudio {...props} />
      {job?.stage === "ready" && (
        <p className="mt-3 text-sm text-muted-foreground">
          <a href={`/video?job=${encodeURIComponent(job.ref)}`} className="underline underline-offset-4 hover:text-foreground">Open this video later</a>
        </p>
      )}
    </div>
  );
}
