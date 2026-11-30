// spec/app/support.md, "Story: Open a request"
import { ArrowUpRight } from "lucide-react";
import { Input } from "@repo/ui";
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

export function ContactPage() {
  const request = useSupportRequest();

  return (
    <div className={siteContainer} data-contact="page">
      <header className="max-w-[720px] mb-[clamp(28px,_4vw,_44px)]" data-contact="head">
        <p data-contact="eyebrow">Sonnely support</p>
        <h1>
          Contact Sonnely<span aria-hidden="true">.</span>
        </h1>
        <p className="max-w-[52ch]" data-contact="lede">
          Choose the desk, attach your workspace and include the evidence that lets the first reply act.
        </p>
      </header>

      <div className="grid grid-cols-[minmax(0,_1fr)_minmax(250px,_330px)] gap-[clamp(18px,_3vw,_34px)] items-start" data-contact="layout">
        <form className="grid gap-[clamp(16px,_2vw,_22px)] p-[clamp(18px,_2.6vw,_30px)]" data-contact="panel form" noValidate onSubmit={(event) => submitContactForm(event, request)} aria-labelledby="cx-topics-title">
          <fieldset className="min-w-0 p-0" data-contact="topics">
            <legend id="cx-topics-title">Send this note to</legend>
            <div className="grid grid-cols-2 gap-2.5" data-contact="topic-grid">
              {contactDestinations.map((destination) => (
                <label data-contact="topic" data-active={request.topicId === destination.id} key={destination.id}>
                  <Input
                    type="radio"
                    name="correspondence-topic"
                    value={destination.id}
                    checked={request.topicId === destination.id}
                    onChange={() => request.chooseTopic(destination.id)}
                  />
                  <span className="grid place-items-center w-[34px] h-[34px]" data-contact="topic-icon" aria-hidden="true">
                    <destination.Icon size={16} />
                  </span>
                  <span className="grid gap-0.5 min-w-0" data-contact="topic-copy">
                    <strong>{destination.shortName}</strong>
                    <small>{destination.summary}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <WalletGate request={request} compact />

          <ContactFields request={request} messageRows={7} />

          <div className="flex items-center gap-4" data-contact="form-actions">
            <SubmitButton request={request}>Send the note</SubmitButton>
            <a className="inline-flex items-center gap-1.5 min-h-[24px]" data-contact="email-link" href={mailtoFor(request.destination)}>
              Write by email <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
          <SupportFeedback request={request} />
        </form>

        <aside className="min-w-0" data-contact="aside" aria-label="Before writing">
          <div className="p-[18px_20px_9px]" data-contact="guide">
            <span data-contact="aside-label">Before you write</span>
            <ul>
              <li><span className="pt-[3px]" data-contact="guide-index">01</span><p>Addressed to <strong>{request.destination.topic}</strong>.</p></li>
              <li><span className="pt-[3px]" data-contact="guide-index">02</span><p>Bring <strong>{request.destination.evidence.toLowerCase()}</strong> when relevant.</p></li>
              <li><span className="pt-[3px]" data-contact="guide-index">03</span><p>A reference is issued on receipt; quote it when you write again.</p></li>
              <li><span className="pt-[3px]" data-contact="guide-index">04</span><p>Leave API keys, recovery phrases and private prompt text out of the note.</p></li>
            </ul>
            <nav className="grid mt-4" data-contact="resources" aria-label="Related support resources">
              <a href="/docs/troubleshooting">API troubleshooting <ArrowUpRight size={13} aria-hidden="true" /></a>
              <a href="/console/billing">Billing history <ArrowUpRight size={13} aria-hidden="true" /></a>
              <a href="/console/support">Track requests <ArrowUpRight size={13} aria-hidden="true" /></a>
              <a href={mailtoFor(request.destination)}>sonnely@symbaiex.com <ArrowUpRight size={13} aria-hidden="true" /></a>
            </nav>
          </div>
        </aside>
      </div>
    </div>
  );
}
