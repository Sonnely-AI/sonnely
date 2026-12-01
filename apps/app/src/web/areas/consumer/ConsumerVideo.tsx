// spec/app/gateway/index.md, "Story: Generate a private video with credits"; spec/app/gateway/index.md, "A video quote and submission use the selected clip length"; spec/app/nav.md, "Story: Create from one composer"
import { useCallback, useId, useRef, useState } from "react";
import { Alert, Bubble, BubbleContent, Button, Checkbox, Label, Select } from "@repo/ui";
import { ModelSelector } from "../../ModelSelector.tsx";
import { creditBalance as formatCreditBalance } from "../console/bits.tsx";
import type { MediaComposerTool } from "./composer-tool.ts";
import { VideoStudio, type VideoStudioProps } from "./VideoStudio.tsx";
import { useVideoWorkspace } from "./use-video.ts";
import { videoMedia, type VideoQuote } from "./video-client.vibe";

type VideoOptions = {
  wallet: string | undefined;
  balance: number | undefined;
  termsBlocked: boolean;
};

const maxVideoPrompt = 2500;
const videoControlClass = "min-h-11 md:min-h-9 pointer-coarse:min-h-11";

function videoPresentation({ job, busy, age, submittingSince }: ReturnType<typeof useVideoWorkspace>): VideoStudioProps | undefined {
  if (age?.status !== "confirmed") return;
  if (busy === "start" || job?.stage === "pending") return { kind: "pending", startedAt: job?.startedAt ?? submittingSince, resumable: job?.stage === "pending" && job.startedAt !== undefined };
  if (job?.stage === "ready") return {
    kind: "ready",
    videoUrl: videoMedia(job.ref),
    reopenUrl: `/chat?mode=video&job=${encodeURIComponent(job.ref)}`,
  };
  if (job?.stage === "review") return { kind: "error", message: "This generation and its reserved credits are under review." };
  if (job?.stage === "expired") return { kind: "error", message: "This video has expired." };
  if (job?.stage === "failed") return { kind: "error", message: "The provider could not finish this video." };
}

type VideoControlsProps = VideoOptions & {
  workspace: Pick<ReturnType<typeof useVideoWorkspace>, "availability" | "age" | "confirmAge" | "busy" | "job" | "quote">;
  consent: boolean;
  onQuote: () => void;
  onConsentChange: (accepted: boolean) => void;
};

function VideoAgeControls({ age, busy, confirmAge }: Pick<VideoControlsProps["workspace"], "age" | "busy" | "confirmAge">) {
  const ageId = useId();
  const [accepted, setAccepted] = useState(false);
  if (age === undefined) return <p role="status" className="text-sm text-muted-foreground">Checking age confirmation…</p>;
  if (age.status === "unavailable") return (
    <Button variant="outline" size="sm" className={videoControlClass} loading={busy === "age-check"} onClick={() => void confirmAge("check")}>
      Retry age check
    </Button>
  );
  const confirming = busy === "age-confirm";
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <div className="flex items-center gap-1.5">
        <Checkbox id={ageId} checked={accepted} disabled={confirming} onCheckedChange={(checked) => setAccepted(checked === true)} />
        <Label htmlFor={ageId} className="flex min-h-11 items-center text-sm font-normal md:min-h-9 pointer-coarse:min-h-11">I confirm I’m 18 or older.</Label>
      </div>
      <Button variant="outline" size="sm" className={videoControlClass} disabled={!accepted} loading={confirming} onClick={() => void confirmAge("confirm")}>
        Confirm age
      </Button>
    </div>
  );
}

function VideoControls({ wallet, balance, termsBlocked, workspace, consent, onQuote, onConsentChange }: VideoControlsProps) {
  const consentId = useId();
  const keyboardQuoteRef = useRef(false);
  const focusQuoteChoice = useCallback((node: HTMLElement | null) => {
    if (!node || !keyboardQuoteRef.current) return;
    keyboardQuoteRef.current = false;
    node.focus({ preventScroll: true });
  }, []);
  const { availability, age, busy, job, quote, confirmAge } = workspace;
  if (!wallet) return <p role="status" className="text-sm text-muted-foreground">Connect a wallet to generate video.</p>;
  if (age?.status !== "confirmed") return <VideoAgeControls age={age} busy={busy} confirmAge={confirmAge} />;
  if (availability === "checking") return <p role="status" className="text-sm text-muted-foreground">Checking video availability…</p>;
  if (availability === "unavailable") return <p role="status" className="text-sm text-muted-foreground">Video generation is currently unavailable.</p>;
  if (termsBlocked || busy === "start" || job?.stage === "pending") return null;
  if (quote === undefined) return (
    <Button type="button" variant="outline" size="sm" className={videoControlClass} loading={busy === "quote"} onClick={(event) => {
      keyboardQuoteRef.current = event.detail === 0;
      onQuote();
    }}>
      Check price
    </Button>
  );
  if (balance === undefined) return <p role="status" className="text-sm text-muted-foreground">Checking your credit balance…</p>;
  const price = formatCreditBalance(quote.maxCharge);
  if (balance < quote.maxCharge) return (
    <p role="status" className="text-sm text-muted-foreground">
      Maximum {price}. <a ref={focusQuoteChoice} href="/console/billing" className="underline underline-offset-4">Add credits</a> to generate.
    </p>
  );
  return (
    <div className="flex items-center gap-1.5">
      <Checkbox ref={focusQuoteChoice} id={consentId} checked={consent} onCheckedChange={(checked) => onConsentChange(checked === true)} />
      <Label htmlFor={consentId} className="flex min-h-11 items-center text-sm font-normal md:min-h-9 pointer-coarse:min-h-11">I agree to spend up to {price}.</Label>
    </div>
  );
}

export function useChatVideo({ wallet, balance, termsBlocked }: VideoOptions) {
  const workspace = useVideoWorkspace(wallet);
  const { attach, availability, age, busy, error, job, modelPicker, durationPicker, quote, requestQuote, submit } = workspace;
  const [consentedQuote, setConsentedQuote] = useState<VideoQuote>();
  const [submittedPrompt, setSubmittedPrompt] = useState("");
  const consent = quote !== undefined && consentedQuote === quote;
  const presentation = videoPresentation(workspace);

  function canSubmit(prompt: string) {
    const text = prompt.trim();
    return Boolean(wallet) && !termsBlocked && availability === "available" && age?.status === "confirmed" && busy === undefined &&
      job?.stage !== "pending" && quote !== undefined && balance !== undefined && balance >= quote.maxCharge &&
      consent && text.length > 0 && text.length <= maxVideoPrompt;
  }

  const tool: MediaComposerTool = {
    actionLabel: "Generate video",
    maxLength: maxVideoPrompt,
    canSubmit,
    submit: async (prompt) => {
      if (!canSubmit(prompt)) return false;
      setConsentedQuote(undefined);
      setSubmittedPrompt(prompt.trim());
      return submit(prompt);
    },
    controls: (
      <VideoControls
        wallet={wallet}
        balance={balance}
        termsBlocked={termsBlocked}
        workspace={workspace}
        consent={consent}
        onQuote={() => {
          setConsentedQuote(undefined);
          void requestQuote();
        }}
        onConsentChange={(accepted) => setConsentedQuote(accepted ? quote : undefined)}
      />
    ),
  };
  const result = (
    <>
      <p role="status" className="sr-only">
        {presentation?.kind === "pending" ? "Generating video" : presentation?.kind === "ready" ? "Video ready to play or download" : ""}
      </p>
      {(error || presentation) && (
        <article aria-label="Video generation" className="grid min-w-0 gap-2">
          {submittedPrompt && presentation && (
            <Bubble variant="secondary" className="justify-self-end">
              <BubbleContent asChild className="whitespace-pre-wrap"><p>{submittedPrompt}</p></BubbleContent>
            </Bubble>
          )}
          {error && <Alert variant="destructive">{error}</Alert>}
          {presentation && <VideoStudio {...presentation} />}
        </article>
      )}
    </>
  );
  const videoSelectors = (
    <>
      <ModelSelector label="Video model" {...modelPicker} />
      {durationPicker.selected !== undefined && (
        <Select
          aria-label="Clip length"
          value={durationPicker.selected}
          disabled={durationPicker.disabled}
          onChange={(event) => durationPicker.pick(Number(event.currentTarget.value))}
          className="w-auto min-h-11 shrink-0 py-1 ps-2 text-[13px] md:pointer-fine:min-h-8"
        >
          {durationPicker.choices.map((seconds) => <option key={seconds} value={seconds}>{seconds} sec</option>)}
        </Select>
      )}
    </>
  );
  return { tool, result, attach, videoSelectors, latestVideo: job?.stage === "ready" ? job.ref : undefined };
}
