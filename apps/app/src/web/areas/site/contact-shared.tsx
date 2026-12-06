// spec/app/support.md, "Story: Open a request"
import { useId, useState, type FormEvent } from "react";
import type { LucideIcon } from "lucide-react";
import { Code2, CreditCard, Handshake, MessageSquare } from "lucide-react";
import { Button, Input, Textarea } from "@repo/ui";
import { useRemote } from "../../remote.ts";
import { supportTicketHref } from "../../routes.ts";
import { useSession } from "../../session.ts";
import { useBillingCluster, WalletControl } from "../console/wallet.tsx";

export type ContactTopicId = "workspace" | "billing" | "partnership" | "feedback";

export interface ContactDestination {
  id: ContactTopicId;
  topic: string;
  name: string;
  shortName: string;
  summary: string;
  evidence: string;
  prompt: string;
  route: readonly [string, string, string];
  Icon: LucideIcon;
}

export const contactDestinations: readonly [ContactDestination, ContactDestination, ContactDestination, ContactDestination] = [
  {
    id: "workspace",
    topic: "Workspace support",
    name: "Workspace & API",
    shortName: "Workspace",
    summary: "Sign-in, keys, API errors and model access",
    evidence: "Status code · model ID · approximate time",
    prompt: "What happened, which model, and when?",
    route: ["You", "Gateway", "Workspace support"],
    Icon: Code2,
  },
  {
    id: "billing",
    topic: "Billing",
    name: "Billing & credits",
    shortName: "Billing",
    summary: "Payments, balances and usage charges",
    evidence: "Payment reference or public transaction signature",
    prompt: "Which payment or charge should we inspect?",
    route: ["You", "Ledger", "Billing"],
    Icon: CreditCard,
  },
  {
    id: "partnership",
    topic: "Provider partnership",
    name: "Provider partnerships",
    shortName: "Providers",
    summary: "Serving inference through Sonnely, routing and integrations",
    evidence: "Models served · privacy tier · capacity · timeline",
    prompt: "What inference capacity or integration are you proposing?",
    route: ["You", "Routing desk", "Providers"],
    Icon: Handshake,
  },
  {
    id: "feedback",
    topic: "Product feedback",
    name: "Product feedback",
    shortName: "Feedback",
    summary: "Ideas, gaps and what Sonnely should build next",
    evidence: "Workflow · expected result · current workaround",
    prompt: "What should change, and what are you doing today?",
    route: ["You", "Product", "Feedback"],
    Icon: MessageSquare,
  },
];

export type ContactSessionState =
  | { kind: "checking" }
  | { kind: "disconnected" }
  | { kind: "ready"; wallet: string };

export type ContactSubmission =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "failed"; message: string }
  | { kind: "sent"; reference: string };

export interface ContactFieldErrors {
  email?: string;
  message?: string;
}

export interface SupportRequestController {
  destination: ContactDestination;
  topicId: ContactTopicId;
  email: string;
  message: string;
  drafts: Record<ContactTopicId, string>;
  fieldErrors: ContactFieldErrors;
  sessionState: ContactSessionState;
  submission: ContactSubmission;
  cluster: "mainnet" | "devnet";
  remoteError?: string;
  chooseTopic: (id: ContactTopicId) => void;
  updateEmail: (value: string) => void;
  updateMessage: (value: string) => void;
  submit: () => Promise<void>;
  signIn: (wallet: string) => Promise<boolean>;
  signOut: () => Promise<boolean>;
}

const emptyDrafts: Record<ContactTopicId, string> = { workspace: "", billing: "", partnership: "", feedback: "" };
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const feedbackActionClass = "inline-flex items-center min-h-[33px] p-[6px_10px] border border-border rounded-control bg-card text-foreground text-[12px] font-650 no-underline cursor-pointer hover:bg-secondary";

function destinationFor(topicId: ContactTopicId) {
  return contactDestinations.find((item) => item.id === topicId) ?? contactDestinations[0];
}

function recoverable(setSubmission: (value: ContactSubmission) => void) {
  setSubmission({
    kind: "failed",
    message: "The request could not be sent. Your draft is still here; check the connection and try again.",
  });
}

export function useSupportRequest(): SupportRequestController {
  const session = useSession();
  const support = useRemote("support");
  const cluster = useBillingCluster();
  const [topicId, setTopicId] = useState<ContactTopicId>("workspace");
  const [email, setEmail] = useState("");
  const [drafts, setDrafts] = useState<Record<ContactTopicId, string>>(emptyDrafts);
  const [fieldErrors, setFieldErrors] = useState<ContactFieldErrors>({});
  const [submission, setSubmission] = useState<ContactSubmission>({ kind: "idle" });
  const destination = destinationFor(topicId);
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  const sessionState: ContactSessionState = wallet
    ? { kind: "ready", wallet }
    : session.state === undefined && !session.error
      ? { kind: "checking" }
      : { kind: "disconnected" };

  function clearRecoverable() {
    if (submission.kind === "failed") setSubmission({ kind: "idle" });
  }

  function chooseTopic(id: ContactTopicId) {
    setTopicId(id);
    setFieldErrors({});
    clearRecoverable();
  }

  function updateEmail(value: string) {
    setEmail(value);
    setFieldErrors((current) => ({ ...current, email: undefined }));
    clearRecoverable();
  }

  function updateMessage(value: string) {
    setDrafts((current) => ({ ...current, [topicId]: value }));
    setFieldErrors((current) => ({ ...current, message: undefined }));
    clearRecoverable();
  }

  async function signIn(signedWallet: string) {
    const state = await session.refresh();
    return state?.tag === "SignedIn" && state.wallet === signedWallet;
  }

  async function signOut() {
    return session.send({ type: "signOut" });
  }

  async function submit() {
    const cleanEmail = email.trim();
    const cleanMessage = drafts[topicId].trim();
    const errors: ContactFieldErrors = {};
    if (!cleanEmail) errors.email = "Enter the email we should answer.";
    else if (cleanEmail.length > 254) errors.email = "Keep the email under 254 characters.";
    else if (!emailPattern.test(cleanEmail)) errors.email = "Enter a valid email address.";
    if (!cleanMessage) errors.message = "Write a few details so the team can act.";
    else if (cleanMessage.length > 3000) errors.message = "Keep the message under 3,000 characters.";
    setFieldErrors(errors);
    if (errors.email || errors.message) return;
    if (!wallet) {
      setSubmission({ kind: "failed", message: "Connect a wallet first, or email sonnely@symbaiex.com instead." });
      return;
    }
    const reference = crypto.randomUUID();
    setSubmission({ kind: "sending" });
    const ok = await support.send({
      type: "open",
      id: reference,
      email: cleanEmail,
      topic: destination.topic,
      message: cleanMessage,
      wallet,
      now: Date.now(),
    });
    if (!ok) {
      recoverable(setSubmission);
      return;
    }
    setDrafts((current) => ({ ...current, [topicId]: "" }));
    setSubmission({ kind: "sent", reference });
  }

  return {
    destination,
    topicId,
    email,
    message: drafts[topicId],
    drafts,
    fieldErrors,
    sessionState,
    submission,
    cluster,
    remoteError: support.error,
    chooseTopic,
    updateEmail,
    updateMessage,
    submit,
    signIn,
    signOut,
  };
}

export function mailtoFor(destination: ContactDestination) {
  return `mailto:sonnely@symbaiex.com?subject=${encodeURIComponent(destination.topic)}`;
}

export function WalletGate({ sessionState, cluster, onSignIn, onSignOut, compact = false }: {
  sessionState: ContactSessionState;
  cluster: SupportRequestController["cluster"];
  onSignIn: SupportRequestController["signIn"];
  onSignOut: SupportRequestController["signOut"];
  compact?: boolean;
}) {
  const wallet = sessionState.kind === "ready" ? sessionState.wallet : undefined;
  return (
    <div className={"flex flex-wrap items-center gap-3 min-w-0 p-[11px_13px] border border-border rounded-sm bg-secondary/42 [&_[data-wallet-widget]]:[flex:0_0_auto]"} data-contact={compact ? "wallet wallet-compact" : "wallet"}>
      <WalletControl
        wallet={wallet}
        cluster={cluster}
        checkingAccount={sessionState.kind === "checking"}
        onSignIn={onSignIn}
        onSignOut={onSignOut}
      />
      <div className={"min-w-0 grid gap-0.5 [&>span:first-child]:text-foreground [&>span:first-child]:text-[13px] [&>span:first-child]:font-650 [&_small]:text-muted-foreground [&_small]:text-[12px] [&_small]:leading-[1.4]"} data-contact="wallet-copy">
        <span>
          {sessionState.kind === "ready"
            ? "Workspace attached"
            : sessionState.kind === "checking"
              ? "Checking workspace"
              : "Connect a wallet"}
        </span>
        <small>
          {sessionState.kind === "ready"
            ? "Your public key travels with the request"
            : sessionState.kind === "checking"
              ? "Restoring the current workspace session"
              : "Attach your workspace, or use the email fallback"}
        </small>
      </div>
    </div>
  );
}

export function ContactFields({ topicId, email, message, fieldErrors, onEmailChange, onMessageChange, messageRows = 6 }: {
  topicId: ContactTopicId;
  email: string;
  message: string;
  fieldErrors: ContactFieldErrors;
  onEmailChange: SupportRequestController["updateEmail"];
  onMessageChange: SupportRequestController["updateMessage"];
  messageRows?: number;
}) {
  const destination = destinationFor(topicId);
  const id = useId();
  const emailErrorId = `${id}-email-error`;
  const messageErrorId = `${id}-message-error`;
  const messageHelpId = `${id}-message-help`;
  return (
    <>
      <label className="grid gap-2 [&>span:first-child]:text-muted-foreground [&>span:first-child]:font-mono [&>span:first-child]:font-550 [&>span:first-child]:text-[11px] [&>span:first-child]:leading-normal [&>span:first-child]:tracking-eyebrow-wide [&>span:first-child]:uppercase" data-contact="field">
        <span>Email</span>
        <Input
          className="min-h-11 bg-background placeholder:opacity-75"
          name="email"
          type="email"
          maxLength={254}
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          invalid={Boolean(fieldErrors.email)}
          aria-describedby={fieldErrors.email ? emailErrorId : undefined}
          onChange={(event) => onEmailChange(event.currentTarget.value)}
        />
        {fieldErrors.email && (
          <span className="text-destructive text-[12px] leading-[1.35]" role="alert" data-contact="field-error" id={emailErrorId}>{fieldErrors.email}</span>
        )}
      </label>
      <label className="grid gap-2 [&>span:first-child]:text-muted-foreground [&>span:first-child]:font-mono [&>span:first-child]:font-550 [&>span:first-child]:text-[11px] [&>span:first-child]:leading-normal [&>span:first-child]:tracking-eyebrow-wide [&>span:first-child]:uppercase" data-contact="field message-field">
        <span>Message</span>
        <Textarea
          className="min-h-42 bg-background py-2.5 leading-relaxed placeholder:opacity-75"
          name="message"
          rows={messageRows}
          maxLength={3000}
          placeholder={destination.prompt}
          value={message}
          invalid={Boolean(fieldErrors.message)}
          aria-describedby={`${messageHelpId}${fieldErrors.message ? ` ${messageErrorId}` : ""}`}
          onChange={(event) => onMessageChange(event.currentTarget.value)}
        />
        <span className="text-muted-foreground text-[12px] leading-[1.45]" data-contact="safety" id={messageHelpId}>
          {destination.evidence}. Keep API keys, wallet recovery phrases and private prompt text out of the request.
        </span>
        {fieldErrors.message && (
          <span className="text-destructive text-[12px] leading-[1.35]" role="alert" data-contact="field-error" id={messageErrorId}>{fieldErrors.message}</span>
        )}
      </label>
    </>
  );
}

export function SubmitButton({ state, children = "Submit request" }: { state: "ready" | "wallet-required" | "sending"; children?: string }) {
  const sending = state === "sending";
  return (
    <Button
      className={"min-h-[43px] rounded-control px-[17px] py-[9px] active:translate-y-px shadow-primary-highlight motion-reduce:transition-none"} type="submit"
      size="touch"
      loading={sending}
      disabled={state === "wallet-required"}
      data-contact="submit"
    >
      {sending ? "Sending…" : children}
    </Button>
  );
}

export function SupportFeedback({ submission, emailFallback, onRetry, remoteError }: {
  submission: ContactSubmission;
  emailFallback: string;
  onRetry: SupportRequestController["submit"];
  remoteError?: string;
}) {
  if (submission.kind === "failed") {
    return (
      <div className={"p-[12px_14px] text-destructive border border-destructive/34 bg-destructive/10 rounded-sm text-[13px] leading-[1.5] wrap-anywhere [&_p]:font-650 [&_small]:block [&_small]:mt-0.5 [&_small]:text-muted-foreground"} role="alert" data-contact="error">
        <p>{submission.message}</p>
        <small>Nothing was lost. The message above is still editable.</small>
        <div className="flex gap-2 mt-2.5" data-contact="error-actions">
          <Button variant="ghost" size="auto" className={feedbackActionClass} type="button" data-contact="error-action" onClick={() => void onRetry()}>Try again</Button>
          <a className={feedbackActionClass} data-contact="error-action" href={emailFallback}>Email instead</a>
        </div>
      </div>
    );
  }
  if (submission.kind === "sent") {
    return (
      <div className={"grid gap-[9px] p-3.5 border border-ok/34 rounded-sm bg-ok/8 wrap-anywhere [&_h3]:text-ok [&_h3]:text-[14px] [&_h3]:font-650 [&_h3]:tracking-label-tight [&_p]:text-muted-foreground [&_p]:text-[13px] [&_p]:leading-[1.5]"} role="status" data-contact="confirmation">
        <h3>Request received</h3>
        <p>Follow replies in Support, or quote this reference if you write by email.</p>
        <code className={"inline-flex w-fit max-w-full p-[5px_9px] border border-border rounded-compact bg-background text-foreground font-mono text-[11px] wrap-anywhere"} data-contact="reference">{submission.reference}</code>
        <div className="flex gap-2" data-contact="confirmation-actions">
          <a className={feedbackActionClass} data-contact="confirmation-action" href={supportTicketHref(submission.reference)}>Open your request</a>
        </div>
      </div>
    );
  }
  if (remoteError) {
    return (
      <div className={"p-[12px_14px] text-destructive border border-destructive/34 bg-destructive/10 rounded-sm text-[13px] leading-[1.5] wrap-anywhere [&_p]:font-650 [&_small]:block [&_small]:mt-0.5 [&_small]:text-muted-foreground"} role="alert" data-contact="error">
        <p>{remoteError}</p>
        <small>Use the email fallback if the support channel stays unavailable.</small>
      </div>
    );
  }
  return null;
}

export function submitContactForm(event: FormEvent<HTMLFormElement>, request: SupportRequestController) {
  event.preventDefault();
  void request.submit();
}
