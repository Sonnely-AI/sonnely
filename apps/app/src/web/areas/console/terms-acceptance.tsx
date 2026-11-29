import { ArrowRight, FileCheck2 } from "lucide-react";
import { useState } from "react";
import { Button, Checkbox } from "@repo/ui";

export const termsVersion = "2026-11-21";

export function TermsAcceptance({ accept, inSetup = false }: { accept: () => Promise<boolean>; inSetup?: boolean }) {
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!accepted || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!(await accept())) setError("Could not save acceptance.");
    } catch {
      setError("Could not save acceptance.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-terms-banner="" data-setup-terms={inSetup ? "" : undefined} aria-label="Review the Sonnely terms">
      <div data-terms-banner-layout="">
        {!inSetup && (
          <div data-terms-banner-intro="">
            <span data-terms-banner-icon="" aria-hidden="true">
              <FileCheck2 size={20} />
            </span>
            <div>
              <h2 id="workspace-terms">Review the Sonnely terms</h2>
              <p>Accept to add credits and run live inference.</p>
            </div>
          </div>
        )}
        <form
          data-terms-banner-form=""
          aria-busy={busy}
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div data-terms-consent="">
            <label data-terms-checkbox="">
              <Checkbox
                aria-labelledby="workspace-terms-consent"
                checked={accepted}
                onCheckedChange={(next) => setAccepted(next === true)}
                disabled={busy}
                required
              />
            </label>
            <p id="workspace-terms-consent">
              I agree to the <a href="/terms">Terms of Service</a> and have read the <a href="/privacy">Privacy Notice</a>.
            </p>
          </div>
          <Button data-terms-accept="" type="submit" disabled={!accepted || busy}>
            {busy ? "Saving…" : "Accept terms"}
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
          {error && (
            <p data-error="" data-terms-banner-error="" role="alert">
              {error}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
