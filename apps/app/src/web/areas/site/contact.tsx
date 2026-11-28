// spec/app/support.md, "Story: Open a request"
import { ArrowUpRight } from "lucide-react";
import { Card, SegmentedControl, SegmentedControlItem } from "@repo/ui";
import {
  ContactFields,
  SubmitButton,
  SupportFeedback,
  WalletGate,
  contactDestinations,
  mailtoFor,
  submitContactForm,
  useSupportRequest,
  type ContactTopicId,
} from "./contact-shared.tsx";

function isContactTopicId(value: string): value is ContactTopicId {
  return contactDestinations.some((destination) => destination.id === value);
}

const panelClass = "min-w-0 gap-3 p-4 shadow-none md:p-6";
const panelTitleClass = "text-lead font-strong text-foreground";
const resourceLinkClass = "flex min-h-11 items-center justify-between gap-2 border-t border-border py-2 text-ui font-medium text-foreground no-underline wrap-anywhere hover:underline hover:underline-offset-4 focus-visible:underline focus-visible:outline-none";

export function ContactPage() {
  const request = useSupportRequest();

  return (
    <div className="mx-auto w-[calc(100%_-_clamp(34px,6vw,96px))] max-w-[1140px] py-7 md:py-12">
      <header className="mb-5 md:mb-7">
        <h1 className="text-heading font-strong leading-heading tracking-heading text-balance md:text-title md:leading-title md:tracking-title">Contact Sonnely</h1>
        <p className="mt-2.5 max-w-[57ch] text-body leading-body text-foreground text-pretty">
          Get help with your workspace or billing, talk to us about serving models, or share feedback.
        </p>
      </header>

      <form className="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-6" noValidate onSubmit={(event) => submitContactForm(event, request)} aria-labelledby="cx-message-title">
        <Card className={panelClass}>
          <fieldset className="min-w-0 border-0 p-0" aria-describedby="cx-topic-summary">
            <legend className={panelTitleClass}>Choose a topic</legend>
            <SegmentedControl
              value={request.topicId}
              onValueChange={(value) => {
                if (isContactTopicId(value)) request.chooseTopic(value);
              }}
              aria-label="Choose a topic"
              className="mt-3 grid w-full grid-cols-2"
            >
              {contactDestinations.map((destination) => (
                <SegmentedControlItem value={destination.id} key={destination.id} className="min-h-11 justify-start">
                  {destination.shortName}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
            <p className="mt-3 text-ui leading-meta text-muted-foreground" id="cx-topic-summary">
              {request.destination.summary}.
            </p>
          </fieldset>
          <p className="text-ui leading-meta text-muted-foreground">
            No wallet?{" "}
            <a className="inline-flex min-h-11 items-center gap-1 align-middle font-medium text-foreground underline decoration-input underline-offset-4 hover:decoration-current" href={mailtoFor(request.destination)}>
              Email us instead <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </p>
        </Card>

        <Card className={panelClass} aria-labelledby="cx-message-title">
          <h2 id="cx-message-title" className={panelTitleClass}>Write your message</h2>
          <WalletGate request={request} />

          <ContactFields request={request} messageRows={4} />

          <SubmitButton request={request}>Send request</SubmitButton>
          <SupportFeedback request={request} />
        </Card>
      </form>

      <aside className="mt-8 grid gap-3" aria-labelledby="cx-resources-title">
        <h2 id="cx-resources-title" className={panelTitleClass}>Support resources</h2>
        <nav className="grid gap-x-6 md:grid-cols-2 lg:grid-cols-4" aria-labelledby="cx-resources-title">
          <a className={resourceLinkClass} href="/docs/troubleshooting">API troubleshooting <ArrowUpRight size={15} aria-hidden="true" /></a>
          <a className={resourceLinkClass} href="/console/billing">Billing history <ArrowUpRight size={15} aria-hidden="true" /></a>
          <a className={resourceLinkClass} href="/console/support">Track requests <ArrowUpRight size={15} aria-hidden="true" /></a>
          <a className={resourceLinkClass} href={mailtoFor(request.destination)}>sonnely@symbaiex.com <ArrowUpRight size={15} aria-hidden="true" /></a>
        </nav>
      </aside>
    </div>
  );
}
