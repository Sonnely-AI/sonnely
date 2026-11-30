// spec/app/support.md, "Story: Open a request"
import { ArrowUpRight } from "lucide-react";
import { cn, Input } from "@repo/ui";
import {
  ContactFields,
  SubmitButton,
  SupportFeedback,
  WalletGate,
  contactDestinations,
  mailtoFor,
  submitContactForm,
  useSupportRequest,
} from "./contact-shared.tsx";
import { siteContainer } from "./ui.ts";

const guideItemClass = "grid grid-cols-[20px_minmax(0,1fr)] gap-2.25 text-[13px]/[1.5] text-muted-foreground";
const guideEmphasisClass = "font-semibold text-foreground";

/**
 * @model spec/app/support.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function ContactPage() {
  const request = useSupportRequest();
  const submitState = request.submission.kind === "sending" ? "sending" : request.sessionState.kind === "ready" ? "ready" : "wallet-required";
  const emailFallback = mailtoFor(request.destination);

  return (
    <div className={cn(siteContainer, "p-[clamp(34px,5vw,60px)_0_clamp(72px,9vw,110px)] [&_:is(h1,h2,h3,p)]:m-0")} data-contact="page">
      <header className={"max-w-[720px] mb-[clamp(28px,_4vw,_44px)]"} data-contact="head">
        <p className="mb-3 text-ring font-mono font-550 text-[11px] leading-normal tracking-eyebrow-wide uppercase" data-contact="eyebrow">Sonnely support</p>
        <h1 className="text-[clamp(46px,6vw,84px)]/[1.02] font-650 tracking-hero-heading">
          Contact Sonnely<span className="text-ring" aria-hidden="true">.</span>
        </h1>
        <p className={"max-w-[52ch] mt-3.5 text-muted-foreground text-[clamp(15px,1.4vw,18px)] leading-[1.55] text-pretty"} data-contact="lede">
          Choose the desk, attach your workspace and include the evidence that lets the first reply act.
        </p>
      </header>

      <div className={"grid grid-cols-[minmax(0,_1fr)_minmax(250px,_330px)] gap-[clamp(18px,_3vw,_34px)] items-start [@media(width<=900px)]:grid-cols-1"} data-contact="layout">
        <form className={"grid gap-[clamp(16px,_2vw,_22px)] p-[clamp(18px,_2.6vw,_30px)] border border-border rounded-lg bg-card shadow-panel-depth"} data-contact="panel form" noValidate onSubmit={(event) => submitContactForm(event, request)} aria-labelledby="cx-topics-title">
          <fieldset className={"min-w-0 p-0 m-0 border-0"} data-contact="topics">
            <legend className="pb-2.5 font-mono text-[11px]/normal font-550 tracking-eyebrow-wide text-muted-foreground uppercase" id="cx-topics-title">Send this note to</legend>
            <div className={"grid grid-cols-2 gap-2.5 [@media(width<=560px)]:grid-cols-1"} data-contact="topic-grid">
              {contactDestinations.map((destination) => (
                <label className="relative flex items-start gap-3 min-w-0 [padding:12px_13px] border border-border rounded-sm bg-secondary/42 cursor-pointer [transition:border-color_var(--duration-base)_var(--ease-standard),background_var(--duration-base)_var(--ease-standard)] hover:border-input forced-colors:hover:[border-color:ButtonText] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring forced-colors:focus-within:[outline-color:Highlight] data-[active=true]:border-ring/60 data-[active=true]:bg-accent/52 motion-reduce:transition-none" data-contact="topic" data-active={request.topicId === destination.id} key={destination.id}>
                  <Input
                    className="pointer-events-none absolute opacity-0" type="radio"
                    name="correspondence-topic"
                    value={destination.id}
                    checked={request.topicId === destination.id}
                    onChange={() => request.chooseTopic(destination.id)}
                  />
                  <span className={"grid place-items-center w-[34px] h-[34px] [flex:0_0_auto] rounded-control bg-accent text-ring"} data-contact="topic-icon" aria-hidden="true">
                    <destination.Icon size={16} />
                  </span>
                  <span className={"grid gap-0.5 min-w-0"} data-contact="topic-copy">
                    <strong className="text-sm/[1.3] font-650 text-foreground">{destination.shortName}</strong>
                    <small className="text-xs/[1.4] text-muted-foreground">{destination.summary}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <WalletGate sessionState={request.sessionState} cluster={request.cluster} onSignIn={request.signIn} onSignOut={request.signOut} compact />

          <ContactFields topicId={request.topicId} email={request.email} message={request.message} fieldErrors={request.fieldErrors} onEmailChange={request.updateEmail} onMessageChange={request.updateMessage} messageRows={7} />

          <div className={"flex items-center gap-4 [@media(width<=560px)]:flex-col [@media(width<=560px)]:items-stretch [@media(width<=560px)]:gap-2.5"} data-contact="form-actions">
            <SubmitButton state={submitState}>Send the note</SubmitButton>
            <a className={"inline-flex items-center gap-1.5 min-h-[24px] text-ring text-[13px] font-560 no-underline hover:underline hover:underline-offset-4 [@media(width<=560px)]:justify-center [@media(width<=560px)]:min-h-9"} data-contact="email-link" href={emailFallback}>
              Write by email <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
          <SupportFeedback submission={request.submission} emailFallback={emailFallback} onRetry={request.submit} remoteError={request.remoteError} />
        </form>

        <aside className="min-w-0" data-contact="aside" aria-label="Before writing">
          <div className={"p-[18px_20px_9px] border border-border rounded-lg bg-card shadow-edge-highlight"} data-contact="guide">
            <span className="text-muted-foreground font-mono font-550 text-[11px] leading-normal tracking-eyebrow-wide uppercase" data-contact="aside-label">Before you write</span>
            <ul className="mt-3.75 grid list-none gap-3 p-0">
              <li className={guideItemClass}><span className={"pt-[3px] text-ring font-mono font-550 text-[10.5px] leading-normal tracking-meta"} data-contact="guide-index">01</span><p>Addressed to <strong className={guideEmphasisClass}>{request.destination.topic}</strong>.</p></li>
              <li className={guideItemClass}><span className={"pt-[3px] text-ring font-mono font-550 text-[10.5px] leading-normal tracking-meta"} data-contact="guide-index">02</span><p>Bring <strong className={guideEmphasisClass}>{request.destination.evidence.toLowerCase()}</strong> when relevant.</p></li>
              <li className={guideItemClass}><span className={"pt-[3px] text-ring font-mono font-550 text-[10.5px] leading-normal tracking-meta"} data-contact="guide-index">03</span><p>A reference is issued on receipt; quote it when you write again.</p></li>
              <li className={guideItemClass}><span className={"pt-[3px] text-ring font-mono font-550 text-[10.5px] leading-normal tracking-meta"} data-contact="guide-index">04</span><p>Leave API keys, recovery phrases and private prompt text out of the note.</p></li>
            </ul>
            <nav className={"grid mt-4 [border-top:1px_solid_var(--border)] [&_a]:flex [&_a]:items-center [&_a]:justify-between [&_a]:gap-2.5 [&_a]:min-h-11 [&_a]:py-2.25 [&_a]:[border-bottom:1px_solid_var(--border)] [&_a]:text-foreground [&_a]:text-[13px] [&_a]:font-560 [&_a]:no-underline [&_a]:wrap-anywhere [&_a:last-child]:border-b-0 [&_a_svg]:[flex:0_0_auto] [&_a_svg]:text-muted-foreground [&_a_svg]:[transition:color_var(--duration-base)_var(--ease-standard)] [&_a:hover_svg]:text-ring [&_a:focus-visible_svg]:text-ring motion-reduce:[&_a_svg]:transition-none"} data-contact="resources" aria-label="Related support resources">
              <a href="/docs/troubleshooting">API troubleshooting <ArrowUpRight size={13} aria-hidden="true" /></a>
              <a href="/console/billing">Billing history <ArrowUpRight size={13} aria-hidden="true" /></a>
              <a href="/console/support">Track requests <ArrowUpRight size={13} aria-hidden="true" /></a>
              <a href={emailFallback}>sonnely@symbaiex.com <ArrowUpRight size={13} aria-hidden="true" /></a>
            </nav>
          </div>
        </aside>
      </div>
    </div>
  );
}
