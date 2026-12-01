// spec/app/gateway/index.md, "Story: Generate a private video with credits"
import { useId } from "react";
import { Download, Film, ShieldCheck } from "lucide-react";
import { Alert, Button, Card, Checkbox, EmptyState, Label, Spinner, Textarea, cn } from "@repo/ui";
import { creditBalance as formatCreditBalance } from "../console/bits.tsx";

type VideoStudioStatus =
  | { kind: "live" }
  | { kind: "pending" }
  | { kind: "ready"; videoUrl: string }
  | { kind: "error"; message: string }
  | { kind: "unavailable"; reason: string };

type VideoStudioControls = {
  prompt: string;
  quoteMicros: number | null;
  creditBalanceMicros: number | null;
  authenticated: boolean;
  consent: boolean;
  quotePending?: boolean;
  onQuote?: () => void;
  onPromptChange: (prompt: string) => void;
  onConsentChange: (consent: boolean) => void;
  onGenerate: () => void;
};

export type VideoStudioProps = VideoStudioControls & VideoStudioStatus;

function StudioOutput({ state }: { state: VideoStudioStatus }) {
  switch (state.kind) {
    case "live":
      return <EmptyState className="m-auto" title="Your video appears here" icon={<Film size={32} aria-hidden="true" />} />;
    case "pending":
      return (
        <div className="m-auto flex flex-col items-center gap-4 text-center">
          <Spinner size="lg" label="Generating video" />
          <p className="text-sm font-medium text-muted-foreground">Generating video</p>
        </div>
      );
    case "ready":
      return (
        <div className="flex w-full flex-col gap-4">
          <video className="aspect-video w-full rounded-control bg-background" controls preload="metadata" src={state.videoUrl} aria-label="Generated video">
            <a href={state.videoUrl}>Download the video</a>
          </video>
          <div className="flex justify-end">
            <Button asChild variant="outline">
              <a href={state.videoUrl} download="sonnely-video.mp4">
                <Download size={16} aria-hidden="true" /> Download
              </a>
            </Button>
          </div>
        </div>
      );
    case "error":
      return <Alert variant="destructive" className="m-auto w-full">{state.message}</Alert>;
    case "unavailable":
      return <Alert variant="warn" className="m-auto w-full">{state.reason}</Alert>;
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}

/**
 * @model spec/app/gateway/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function VideoStudio(props: VideoStudioProps) {
  const {
    prompt,
    quoteMicros,
    creditBalanceMicros,
    authenticated,
    consent,
    quotePending,
    onQuote,
    onPromptChange,
    onConsentChange,
    onGenerate,
  } = props;
  const promptId = useId();
  const consentId = useId();
  const blockerId = useId();
  const titleId = useId();

  const available = props.kind !== "unavailable";
  const pending = props.kind === "pending";
  const promptReady = prompt.trim().length > 0;
  const quoteReady = quoteMicros !== null;
  const fundsReady = quoteMicros !== null && creditBalanceMicros !== null && creditBalanceMicros >= quoteMicros;
  const canGenerate = promptReady && quoteReady && authenticated && fundsReady && available && consent && !pending;
  const consentReady = quoteReady && authenticated && fundsReady && available && !pending;

  let blocker: string | null = null;
  if (!available) blocker = "Video generation is unavailable.";
  else if (pending) blocker = "Generation is in progress.";
  else if (!authenticated) blocker = "Sign in to generate.";
  else if (!quoteReady) blocker = onQuote ? "Check the price before generating." : null;
  else if (creditBalanceMicros === null) blocker = "Checking your credit balance…";
  else if (!fundsReady) blocker = "Add credits to generate.";
  else if (!consent) blocker = "Agree to the upper-bound price.";
  else if (!promptReady) blocker = "Describe the video.";

  return (
    <section aria-labelledby={titleId} className="mx-auto grid w-full max-w-6xl gap-6 p-4 sm:p-6">
      <header>
        <h1 id={titleId} className="text-3xl font-semibold tracking-compact-heading">Video</h1>
        <p className="mt-1 text-sm text-muted-foreground">5 seconds · 720p</p>
      </header>
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (canGenerate) onGenerate();
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor={promptId}>Prompt</Label>
              <Textarea
                id={promptId}
                rows={5}
                maxLength={2500}
                value={prompt}
                disabled={pending || !available}
                placeholder="A lighthouse beam sweeping over the sea at dusk"
                onChange={(event) => onPromptChange(event.currentTarget.value)}
              />
            </div>
            <div className="flex gap-2 rounded-control bg-muted p-3 text-sm text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
              <p>
                LongCat uses provider-backed private processing. Download your clip before its link expires.
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-muted-foreground">Maximum price</dt>
                <dd className="mt-1 text-lg font-semibold tracking-numeric-value">
                  {quoteMicros !== null ? formatCreditBalance(quoteMicros)
                    : authenticated && available && onQuote ? (
                      <Button type="button" variant="outline" size="sm" loading={quotePending} disabled={pending} onClick={() => onQuote()}>Check price</Button>
                    ) : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Credit balance</dt>
                <dd className={cn("mt-1 text-lg font-semibold tracking-numeric-value", quoteReady && !fundsReady && creditBalanceMicros !== null && "text-destructive")}>
                  {creditBalanceMicros === null ? "—" : formatCreditBalance(creditBalanceMicros)}
                </dd>
              </div>
            </dl>
            <div className="flex items-start gap-2">
              <Checkbox
                id={consentId}
                checked={consent}
                disabled={!consentReady}
                onCheckedChange={(checked) => onConsentChange(checked === true)}
              />
              <Label htmlFor={consentId} className="text-sm font-normal leading-6">
                I agree to spend {quoteMicros === null ? "the quoted price" : `up to ${formatCreditBalance(quoteMicros)}`}.
              </Label>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={pending} disabled={!canGenerate} aria-describedby={blocker === null ? undefined : blockerId}>
              Generate video
            </Button>
            {blocker !== null && <p id={blockerId} className="text-sm text-muted-foreground">{blocker}</p>}
          </form>
        </Card>
        <Card className="min-h-80 justify-center lg:col-span-3" aria-live="polite">
          <StudioOutput state={props} />
        </Card>
      </div>
    </section>
  );
}
