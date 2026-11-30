// spec/app/site/index.md, "Story: Check the service status"
import { ArrowUpRight, Fingerprint, ShieldCheck } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { cn, Button, Input, Textarea } from "@repo/ui";
import type { ReceiptEnvelope } from "./receipt.ts";
import {
  compareReceiptBytes,
  maxReceiptBytes,
  parseReceiptInput,
  verifyReceiptEvidence,
} from "./receipt.ts";
import { creditBalance, providerNames, providerOfSlug } from "./data.ts";
import { CorrespondenceHero, correspondenceAction, correspondenceHeading, correspondenceLabel, correspondencePage, correspondenceSheet, correspondenceSheetHeading, correspondenceStamp } from "./CorrespondenceHero.tsx";
import { monoSm, textLink } from "./ui.ts";

const verificationSheet = cn(
  correspondenceSheet,
  "grid content-start gap-4 p-[clamp(15px,3vw,30px)]",
  "[&>*:not([data-cor-sheet-head])]:mx-[clamp(18px,3vw,26px)] [&>*:last-child]:mb-[clamp(18px,3vw,26px)] [&>[data-cor-sheet-head]+*]:mt-[clamp(16px,2.4vw,24px)]",
  "[&_textarea]:field-sizing-fixed [&_input[type=file]]:min-h-11 [&_input[type=file]]:content-center",
  "[&_input[type=file]]:file:mr-2.5 [&_input[type=file]]:file:rounded-compact [&_input[type=file]]:file:border [&_input[type=file]]:file:border-border [&_input[type=file]]:file:bg-card [&_input[type=file]]:file:px-2.5 [&_input[type=file]]:file:py-1.5 [&_input[type=file]]:file:text-foreground",
);

const nearDocs = "https://docs.near.ai/cloud/verification/cloud-api/response-signatures";
const phalaDocs = "https://phala.com/confidential-ai-models/verification";
const tinfoilDocs = "https://docs.tinfoil.sh/guides/verification-center";

type Inspection = ReceiptEnvelope & {
  evidence: Awaited<ReturnType<typeof verifyReceiptEvidence>>;
  requestMatch?: boolean;
  responseMatch?: boolean;
};

function Details({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-2.5 rounded-md border border-border bg-secondary p-4">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 text-sm">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className={monoSm + " break-all text-end"}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function EvidenceSummary({ receipt, evidence }: Pick<Inspection, "receipt" | "evidence">) {
  let label: string;
  let description: string;
  let source: string;
  let details: [string, ReactNode][] = [];

  if (receipt.provider === "near-ai") {
    source = nearDocs;
    description =
      "Hardware binding requires a verified preflight attestation with the matching signer and algorithm, retained before inference.";
    switch (evidence) {
      case "signature_matched":
        label = "Signed hashes and declared signer match";
        break;
      case "invalid_signature":
        label = "Signature or signer does not match";
        break;
      case "payload_mismatch":
        label = "Signed payload does not match";
        break;
      default:
        label = "Response signature unavailable";
    }
    if (receipt.evidence.status === "signature_matched") {
      details = [
        ["Declared signer", receipt.evidence.signing_address],
        ["Signing algorithm", "ECDSA"],
        [
          "Signed scope",
          receipt.evidence.signature_kind === "provider_tee" ? "Model and hashes" : "Gateway hashes",
        ],
      ];
    }
  } else if (receipt.provider === "phala") {
    source = phalaDocs;
    label = "Phala ACI payload match reported";
    description =
      "Sonnely compared upstream hashes, the selected route, and session evidence retrieved over authenticated HTTPS. Independent attestation requires the provider artifacts and a verified connection.";
    details = [
      ["ACI receipt", receipt.evidence.aci_receipt_id],
      ["Operator route", receipt.evidence.operator_route],
      ["Upstream session", receipt.evidence.upstream_session_id],
      ["Workload keyset digest", receipt.evidence.aci_keyset_digest],
    ];
  } else {
    source = tinfoilDocs;
    label = "Tinfoil router verification reported";
    description =
      "Sonnely’s Tinfoil client verified the router release before sending the request. The receipt identifies that router release. A model execution claim requires evidence specific to the model workload.";
    details = [
      ["Configuration repository", receipt.evidence.config_repo],
      ["Router release digest", receipt.evidence.release_digest],
    ];
  }

  const provider = providerOfSlug[receipt.provider];
  return (
    <div className="grid gap-4 rounded-md border border-border bg-secondary p-4">
      <div className="flex gap-3">
        <Fingerprint size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
        <div>
          <strong className="text-sm font-medium">{label}</strong>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      {details.length > 0 && <Details rows={details} />}
      <a className={textLink} href={source}>
        Read {provider ? providerNames[provider] : receipt.provider} verification guidance{" "}
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </div>
  );
}

function Comparison({ name, digest, match }: { name: string; digest: string; match?: boolean }) {
  return (
    <div className="grid gap-2 rounded-md border border-border p-4">
      <div className="flex items-center justify-between">
        <strong className="text-sm font-medium">{name}</strong>
        <span className={monoSm + " text-muted-foreground"}>SHA-256</span>
      </div>
      <code className={monoSm + " break-all text-muted-foreground"}>{digest}</code>
      {match !== undefined && (
        <p data-result={match ? "match" : "mismatch"} className={match ? "text-ok text-sm" : "text-warn text-sm"}>
          {match ? "File matches the receipt hash" : "File does not match the receipt hash"}
        </p>
      )}
    </div>
  );
}

function ReceiptGuide() {
  return (
    <div className="grid gap-5">
      <div className="[&+[data-verify-note]]:[border-top:1px_solid_var(--border)] [&+[data-verify-note]]:pt-4.5" data-verify-note="">
        <h3 className="text-sm font-medium">Get a receipt in three steps</h3>
        <ol className="grid gap-1.75 [margin:6px_0_0] ps-[1.35rem] text-muted-foreground text-[13px] leading-[1.55] [list-style:decimal] [&_li::marker]:text-ring [&_li::marker]:font-[640]" data-verify-steps="">
          <li>
            Enable <strong className="text-foreground">Include verification receipt</strong>{" "}
            in Playground, or send <code className={monoSm}>X-Sonnely-Receipt: v1</code>{" "}
            with an API Chat Completions request.
          </li>
          <li>
            Copy the <code className={monoSm}>sonnely_receipt</code> object from the JSON
            completion, save the response, or keep the stream events.
          </li>
          <li>Paste it or choose the file here. Inspection runs entirely in this browser.</li>
        </ol>
        <a className={textLink + " mt-2"} href="/docs/attestation#completion-receipts">
          Read the receipt guide <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
      <div className="[&+[data-verify-note]]:[border-top:1px_solid_var(--border)] [&+[data-verify-note]]:pt-4.5" data-verify-note="">
        <h3 className="text-sm font-medium">What inspection checks</h3>
        <ul className="grid gap-1.75 [margin:6px_0_0] ps-[1.35rem] text-muted-foreground text-[13px] leading-[1.55] [list-style:disc] [&_li::marker]:text-ring" data-verify-checks="">
          <li>The receipt is a supported Sonnely v1 receipt for a known provider route.</li>
          <li>
            NEAR AI signatures are verified locally against the declared signer and the
            request and response hashes.
          </li>
          <li>
            Phala and Tinfoil evidence identifies the verified router release or session the
            route reported.
          </li>
          <li>
            Optional upstream files are hashed in this browser and compared with the receipt
            digests.
          </li>
        </ul>
      </div>
      <div className="[&+[data-verify-note]]:[border-top:1px_solid_var(--border)] [&+[data-verify-note]]:pt-4.5" data-verify-note="">
        <h3 className="text-sm font-medium">Gateway boundary</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Sonnely reads the request at its HTTPS gateway. The provider’s trusted execution
          environment serves the model. A receipt is evidence about the route, not proof of
          end-to-end encryption.
        </p>
      </div>
    </div>
  );
}

function ReceiptInspector() {
  const [receiptText, setReceiptText] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | undefined>();
  const [requestFile, setRequestFile] = useState<File | undefined>();
  const [responseFile, setResponseFile] = useState<File | undefined>();
  const [busy, setBusy] = useState(false);
  const [inspection, setInspection] = useState<Inspection>();
  const [error, setError] = useState("");

  function clearResult() {
    setInspection(undefined);
    setError("");
  }

  async function inspect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    clearResult();
    try {
      if (receiptFile && receiptFile.size > maxReceiptBytes)
        throw new Error("Choose a receipt or response smaller than 4 MB.");
      if (receiptText.trim() && receiptFile)
        throw new Error("Use either the pasted receipt or the selected file.");
      const envelope = parseReceiptInput(receiptFile ? await receiptFile.text() : receiptText);
      const [evidence, requestMatch, responseMatch] = await Promise.all([
        verifyReceiptEvidence(envelope.receipt),
        requestFile && compareReceiptBytes(requestFile, envelope.receipt.upstream_request_sha256),
        responseFile &&
          compareReceiptBytes(responseFile, envelope.receipt.upstream_response_sha256),
      ]);
      setInspection({ ...envelope, evidence, requestMatch, responseMatch });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not inspect the receipt.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-[clamp(16px,2.5vw,28px)] items-start [margin-block:2rem_clamp(3rem,7vw,6rem)] [@media(width>=850px)]:grid-cols-2" data-verify-grid="">
      <form data-cor-sheet="" data-verify-panel="" className={verificationSheet} onSubmit={(event) => void inspect(event)}>
        <header className={correspondenceSheetHeading} data-cor-sheet-head="">
          <div className="grid gap-1.5">
            <span className={correspondenceLabel}>Completion receipt</span>
            <h2 className={correspondenceHeading}>Inspect a receipt</h2>
          </div>
          <span className={correspondenceStamp} data-cor-stamp="" aria-hidden="true"><Fingerprint size={20} /></span>
        </header>
        <p className="my-0 text-muted-foreground text-[0.9rem] leading-[1.55]" data-verify-panel-lede="">Use a receipt, a JSON completion response, or a stream containing a receipt.</p>
        <fieldset className="grid gap-4 disabled:opacity-60" disabled={busy}>
          <div className="grid gap-1.5">
            <label htmlFor="receipt-json" className="text-sm font-medium">
              Paste receipt or response
            </label>
            <Textarea
              id="receipt-json"
              rows={7}
              autoComplete="off"
              spellCheck={false}
              value={receiptText}
              onChange={(event) => {
                setReceiptText(event.target.value);
                clearResult();
              }}
              placeholder='{"sonnely_receipt": {…}}'
              className={monoSm}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="receipt-file" className="text-sm font-medium">
              Or choose a receipt file
            </label>
            <Input
              id="receipt-file"
              type="file"
              onChange={(event) => {
                setReceiptFile(event.target.files?.[0]);
                clearResult();
              }}
            />
          </div>
          <details className="grid gap-3 [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)] [padding:14px_0] [&_summary]:flex [&_summary]:items-center [&_summary]:gap-2 [&_summary]:cursor-pointer [&_summary]:text-[14px] [&_summary]:font-[620] [&_summary::before]:[content:'+'] [&_summary::before]:w-3.5 [&_summary::before]:text-muted-foreground [&_summary::before]:font-mono [&[open]_summary::before]:[content:'−']" data-verify-files="">
            <summary className="cursor-pointer text-sm font-medium">
              Compare exact upstream files
            </summary>
            <p className="text-sm text-muted-foreground">
              Use the original bytes exchanged between Sonnely and the provider. The gateway
              rewrites API responses and stream events before returning them to you.
            </p>
            <div className="grid gap-1.5">
              <label htmlFor="upstream-request" className="text-sm font-medium">
                Upstream request body
              </label>
              <Input
                id="upstream-request"
                type="file"
                onChange={(event) => {
                  setRequestFile(event.target.files?.[0]);
                  clearResult();
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="upstream-response" className="text-sm font-medium">
                Upstream response body
              </label>
              <Input
                id="upstream-response"
                type="file"
                onChange={(event) => {
                  setResponseFile(event.target.files?.[0]);
                  clearResult();
                }}
              />
            </div>
          </details>
          <div data-verify-actions="" className={cn("flex flex-wrap gap-3", "mt-1")}>
            <Button size="touch" type="submit">
              {busy ? "Inspecting…" : "Inspect receipt"}
            </Button>
            <Button
              size="touch" variant="outline"
              type="reset"
              onClick={() => {
                setReceiptText("");
                setReceiptFile(undefined);
                setRequestFile(undefined);
                setResponseFile(undefined);
                clearResult();
              }}
            >
              Clear
            </Button>
          </div>
        </fieldset>
        {error && (
          <p className="rounded-md border border-warn/40 bg-warn/10 p-3.5 text-sm text-warn" role="alert">
            {error}
          </p>
        )}
        <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <ShieldCheck size={16} aria-hidden="true" /> The receipt and files stay in this browser.
        </p>
      </form>
      <section data-cor-sheet="" data-verify-panel="" className={verificationSheet} aria-labelledby="verification-result">
        <header className={correspondenceSheetHeading} data-cor-sheet-head="">
          <div className="grid gap-1.5">
            <span className={correspondenceLabel}>Inspection results</span>
            <h2 className={correspondenceHeading} id="verification-result">What the receipt shows</h2>
          </div>
          <span className={correspondenceStamp} data-cor-stamp="" aria-hidden="true"><ShieldCheck size={20} /></span>
        </header>
        <p className="my-0 text-muted-foreground text-[0.9rem] leading-[1.55]" role="status" data-verify-panel-lede="">
          {inspection
            ? "Receipt format validated."
            : busy
              ? "Checking receipt evidence…"
              : "Results appear after inspection."}
        </p>
        {inspection ? (
          <>
            <EvidenceSummary receipt={inspection.receipt} evidence={inspection.evidence} />
            <Details
              rows={[
                [
                  "Provider",
                  providerOfSlug[inspection.receipt.provider]
                    ? providerNames[providerOfSlug[inspection.receipt.provider]!]
                    : inspection.receipt.provider,
                ],
                ["Model ID", inspection.receipt.requested_model],
                ...(inspection.receipt.reported_model
                  ? ([["Reported model", inspection.receipt.reported_model]] satisfies [
                      string,
                      ReactNode,
                    ][])
                  : []),
                ...(inspection.requestId
                  ? ([
                      [
                        "Sonnely request",
                        <a
                          key="request"
                          className={textLink}
                          href={
                            "/console/logs?request=" + encodeURIComponent(inspection.requestId)
                          }
                        >
                          {inspection.requestId}
                        </a>,
                      ],
                    ] satisfies [string, ReactNode][])
                  : []),
                ["Provider completion", inspection.receipt.provider_completion_id],
                ["Charge in receipt", creditBalance(inspection.receipt.charged_microusd)],
              ]}
            />
            <div className="grid gap-3">
              <Comparison
                name="Upstream request"
                digest={inspection.receipt.upstream_request_sha256}
                match={inspection.requestMatch}
              />
              <Comparison
                name="Upstream response"
                digest={inspection.receipt.upstream_response_sha256}
                match={inspection.responseMatch}
              />
            </div>
          </>
        ) : (
          <ReceiptGuide />
        )}
      </section>
    </div>
  );
}

export function VerifyPage() {
  return (
    <div className={correspondencePage} data-cor-page="">
      <CorrespondenceHero
        eyebrow="Receipt verification · Sonnely"
        title="Check the evidence yourself."
        description="Review what the serving route reported and verify supported signatures and file hashes on this device — nothing leaves the browser."
        brief={{
          title: "Inspection",
          rows: [
            ["Receipt format", "Sonnely v1"],
            ["Runs in", "This browser"],
            ["Signatures", "NEAR AI local"],
          ],
        }}
        actionsLabel="Verification actions"
        asideLabel="Inspection"
      >
        <a className={correspondenceAction} href="/docs/attestation">
          Attestation guide <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </CorrespondenceHero>
      <ReceiptInspector />
    </div>
  );
}
