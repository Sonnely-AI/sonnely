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

export function ContactPage() {
  const request = useSupportRequest();

  return (
    <div data-container="site" data-contact="page">
      <header data-contact="head">
        <p data-contact="eyebrow">Sonnely support</p>
        <h1>
          Contact Sonnely<span aria-hidden="true">.</span>
        </h1>
        <p data-contact="lede">
          Choose the desk, attach your workspace and include the evidence that lets the first reply act.
        </p>
      </header>

      <div data-contact="layout">
        <form data-contact="panel form" noValidate onSubmit={(event) => submitContactForm(event, request)} aria-labelledby="cx-topics-title">
          <fieldset data-contact="topics">
            <legend id="cx-topics-title">Send this note to</legend>
            <div data-contact="topic-grid">
              {contactDestinations.map((destination) => (
                <label data-contact="topic" data-active={request.topicId === destination.id} key={destination.id}>
                  <Input
                    type="radio"
                    name="correspondence-topic"
                    value={destination.id}
                    checked={request.topicId === destination.id}
                    onChange={() => request.chooseTopic(destination.id)}
                  />
                  <span data-contact="topic-icon" aria-hidden="true">
                    <destination.Icon size={16} />
                  </span>
                  <span data-contact="topic-copy">
                    <strong>{destination.shortName}</strong>
                    <small>{destination.summary}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <WalletGate request={request} compact />

          <ContactFields request={request} messageRows={7} />

          <div data-contact="form-actions">
            <SubmitButton request={request}>Send the note</SubmitButton>
            <a data-contact="email-link" href={mailtoFor(request.destination)}>
              Write by email <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
          <SupportFeedback request={request} />
        </form>

        <aside data-contact="aside" aria-label="Before writing">
          <div data-contact="guide">
            <span data-contact="aside-label">Before you write</span>
            <ul>
              <li><span data-contact="guide-index">01</span><p>Addressed to <strong>{request.destination.topic}</strong>.</p></li>
              <li><span data-contact="guide-index">02</span><p>Bring <strong>{request.destination.evidence.toLowerCase()}</strong> when relevant.</p></li>
              <li><span data-contact="guide-index">03</span><p>A reference is issued on receipt; quote it when you write again.</p></li>
              <li><span data-contact="guide-index">04</span><p>Leave API keys, recovery phrases and private prompt text out of the note.</p></li>
            </ul>
            <nav data-contact="resources" aria-label="Related support resources">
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
