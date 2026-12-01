import { cn, Button, Checkbox } from "@repo/ui";
import { ArrowRight, FileCheck2 } from "lucide-react";
import { useState } from "react";

export { termsVersion } from "../../../../gen/app__admin__crm.ts";

/**
 * @model spec/app/admin/crm.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function TermsAcceptance({ onAccept, inSetup = false }: { onAccept: () => Promise<boolean>; inSetup?: boolean }) {
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    try {
      if (!(await onAccept())) setError("Could not save acceptance.");
    } catch {
      setError("Could not save acceptance.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={cn(([
      "[container-type:inline-size] min-w-0 border border-border rounded-xl [background:radial-gradient(ellipse_at_8%_0%,_var(--effect-haze),_transparent_56%),_var(--popover)] shadow-sm",
      "[&_h2]:text-[17px] [&_h2]:font-620 [&_h2]:tracking-tight",
    ].join(" ")), ([
      "[[data-onboarding-part='step']_&[data-terms-setup]]:m-0 [[data-onboarding-part='step']_&[data-terms-setup]]:p-0 [[data-onboarding-part='step']_&[data-terms-setup]]:bg-transparent [[data-onboarding-part='step']_&[data-terms-setup]]:border-0 [[data-onboarding-part='step']_&[data-terms-setup]]:shadow-none",
      "[&:is([data-onboarding-part='dialog'],_[data-terms='banner'])_form_label]:grid [&:is([data-onboarding-part='dialog'],_[data-terms='banner'])_form_label]:gap-1.5 [&:is([data-onboarding-part='dialog'],_[data-terms='banner'])_form_label]:min-w-0 [&:is([data-onboarding-part='dialog'],_[data-terms='banner'])_form_label]:text-[13px]",
    ].join(" ")))} data-terms="banner" data-terms-setup={inSetup || undefined} aria-label="Review the Sonnely terms">
      <div className={cn(([
        "grid items-center [gap:14px_20px] [padding:clamp(12px,_2.2cqi,_20px)]",
        "[@container(min-width:55rem)]:grid-cols-[minmax(0,_0.85fr)_minmax(0,_1.5fr)]",
      ].join(" ")), "[[data-onboarding-part='step']_[data-terms-setup]_&]:grid [[data-onboarding-part='step']_[data-terms-setup]_&]:grid-cols-[minmax(0,_1fr)]")} data-terms="layout">
        {!inSetup && (
          <div className={([
            "flex items-center gap-3 min-w-0",
            "[&_p]:mt-1 [&_p]:text-muted-foreground [&_p]:text-[13px]",
          ].join(" "))} data-terms="intro">
            <span className={"grid place-items-center [flex:0_0_42px] h-10.5 border border-solid border-ring/42 rounded-md bg-accent text-ring"} data-terms="icon" aria-hidden="true">
              <FileCheck2 size={20} />
            </span>
            <div>
              <h2 id="workspace-terms">Review the Sonnely terms</h2>
              <p>Accept to add credits and run live inference.</p>
            </div>
          </div>
        )}
        <form className={cn(([
          "grid items-center [gap:9px_12px] min-w-0",
          "[@container(min-width:34rem)]:grid-cols-[minmax(0,_1fr)_auto]",
        ].join(" ")), "[[data-onboarding-part='step']_[data-terms-setup]_&]:grid [[data-onboarding-part='step']_[data-terms-setup]_&]:grid-cols-[minmax(0,_1fr)]")}
          data-terms="form"
          aria-busy={busy}
          onSubmit={(event) => {
            event.preventDefault();
            if (accepted && !busy) void save();
          }}
        >
          <div className={([
            "flex items-center min-w-0 gap-0.5 [padding-inline-end:12px] border border-border rounded-sm bg-card",
            "[&_p]:[padding-block:8px] [&_p]:text-[13px] [&_p]:text-muted-foreground",
            "[&_a]:text-ring [&_a]:font-560 [&_a]:underline [&_a]:[text-underline-offset:0.18em]",
            "[&_a:hover]:text-foreground",
          ].join(" "))} data-terms="consent">
            <label className={([
              "grid place-items-center [flex:0_0_44px] min-h-11 cursor-pointer",
              "[&_[data-state='checked']]:bg-primary [&_[data-state='checked']]:border-primary [&_[data-state='checked']]:text-primary-foreground",
            ].join(" "))} data-terms="checkbox">
              <Checkbox className={"[[data-terms='checkbox']_&]:w-4.5 [[data-terms='checkbox']_&]:h-4.5 [[data-terms='checkbox']_&]:min-h-0 [[data-terms='checkbox']_&]:m-0 [[data-terms='checkbox']_&]:p-0 [[data-terms='checkbox']_&]:[cursor:inherit]"}
                data-terms="check-control"
                aria-labelledby="workspace-terms-consent"
                checked={accepted}
                onCheckedChange={(checked) => setAccepted(checked === true)}
                disabled={busy}
                required
              />
            </label>
            <p id="workspace-terms-consent">
              I agree to the <a href="/terms">Terms of Service</a> and have read the <a href="/privacy">Privacy Notice</a>.
            </p>
          </div>
          <Button type="submit" size="touch" className={cn("w-full px-3.5", "[[data-onboarding-part='step']_[data-terms-setup]_&]:[justify-self:start]")} data-terms="submit" disabled={!accepted || busy}>
            {busy ? "Saving…" : "Accept terms"}
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
          {error && (
            <p className={([
              "[grid-column:1_/_-1]",
              "[border:1px_solid] [padding:11px_14px] rounded-control [overflow-wrap:anywhere]",
              "[&:is(.error,_[data-terms='error'],_[data-onboarding-part='error'],_[data-wallet-error])]:text-destructive [&:is(.error,_[data-terms='error'],_[data-onboarding-part='error'],_[data-wallet-error])]:bg-destructive/13 [&:is(.error,_[data-terms='error'],_[data-onboarding-part='error'],_[data-wallet-error])]:border-destructive/42",
            ].join(" "))} role="alert" data-terms="error">
              {error}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
