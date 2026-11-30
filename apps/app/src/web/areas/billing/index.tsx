// spec/app/billing/deposits.md, "Story: Open a payment intent"
import { FailureNotice } from "../../../components/FailureNotice.tsx";
import { CopyButton } from "../../../components/CopyButton.tsx";
import { ArrowUpRight, Wallet } from "lucide-react";
import QRCode from "qrcode";
import { Suspense, use, useState, type ReactNode } from "react";
import { z } from "zod";
import {
  getBase58Decoder,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  isTransactionSendingSigner,
} from "@solana/kit";
import { Select, Alert, Button, Card, Input, Label, cn } from "@repo/ui";
import type { Intent } from "../../../../gen/app__billing__deposits.ts";
import { balanceOf } from "../../../../gen/app__billing__ledger.ts";
import type { Page } from "../../../../gen/app__nav.ts";
import { useRemote } from "../../remote.ts";
import { ConsoleFrame, useWorkspaceSession } from "../console/frame.tsx";
import { solanaWalletClients } from "../console/solana-wallet.ts";
import {
  creditBalance,
  date,
  focusHeading,
  inferredSolPrice,
  intentFunds,
  isPast,
  parseCreditAmount,
  paymentUri,
  readPaymentMeta,
  shorten,
  solDecimal,
  writePaymentMeta,
  type FundingQuote,
  type IntentFund,
  type PaymentMeta,
} from "./shared.tsx";
import "./billing.css";

type PaymentMethod = "usdc" | "sol" | "other";
type BillingAction = "deposit" | "quote" | "prepare-swap" | "pay" | "confirm" | "resume";

type Opened = {
  intent: Intent;
  uri: string;
  qr: string | null;
  cluster: string;
  archivedAt?: number;
};

const configSchema = z.object({
  enabled: z.boolean(),
  cluster: z.string().optional(),
  recipient: z.string().optional(),
  mint: z.string().optional(),
});
type BillingConfig = z.infer<typeof configSchema>;

async function loadConfig(): Promise<BillingConfig> {
  try {
    const response = await fetch("/api/billing/config", { cache: "no-store" });
    return configSchema.parse(await response.json());
  } catch {
    return { enabled: false };
  }
}

let configPromise: Promise<BillingConfig> | undefined;
function billingConfig() {
  configPromise ??= loadConfig();
  return configPromise;
}

const depositStatusSchema = z.union([
  z.object({ tag: z.literal("Pending") }),
  z.object({ tag: z.literal("Finalized"), signature: z.string() }),
  z.object({ tag: z.literal("Expired") }),
]);
const intentSchema = z.object({
  reference: z.string(),
  wallet: z.string(),
  asset: z.enum(["SOL", "USDC"]),
  amount: z.number(),
  atomic: z.number(),
  createdAt: z.number(),
  expiresAt: z.number(),
  status: depositStatusSchema,
});
const openDepositSchema = z.object({
  ok: z.boolean(),
  error: z.string().optional(),
  intent: intentSchema.optional(),
  uri: z.string().optional(),
  qr: z.string().nullable().optional(),
});
const confirmDepositSchema = z.object({
  ok: z.boolean(),
  error: z.string().optional(),
  pending: z.boolean().optional(),
  signature: z.string().optional(),
  expired: z.boolean().optional(),
});
const prepareDepositSchema = z.object({
  transaction: z.string(),
  error: z.string().optional(),
});

async function postBilling<T extends { error?: string }>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error("The payment service returned an unreadable answer.");
  if (!response.ok) throw new Error(parsed.data.error || "The request failed.");
  return parsed.data;
}

async function payWithWallet(walletAddress: string, reference: string, cluster: string) {
  if (cluster !== "mainnet" && cluster !== "devnet") throw new Error("Unsupported Solana network.");
  const { wallet } = solanaWalletClients[cluster];
  await wallet.whenReady();
  const connected = wallet.getState().connected;
  if (connected?.account.address !== walletAddress || !connected.account.chains.includes(`solana:${cluster}`)) {
    throw new Error("Connect your signed-in wallet from the console header, or use the Solana Pay link.");
  }
  const { signer, supportedTransactionVersions } = connected;
  const version = ([1, 0] as const).find((candidate) => supportedTransactionVersions.has(candidate));
  if (!signer || !isTransactionSendingSigner(signer) || version === undefined) {
    throw new Error("Use a wallet that supports sending Solana v0 or v1 transactions.");
  }
  const { transaction } = await postBilling("/api/billing/deposits/prepare", { reference, version }, prepareDepositSchema);
  const current = wallet.getState().connected;
  if (current?.account !== connected.account || current.signer !== signer) {
    throw new Error("The wallet changed while preparing this transaction. Review it again before paying.");
  }
  const prepared = getTransactionDecoder().decode(getBase64Encoder().encode(transaction));
  const message = getCompiledTransactionMessageDecoder().decode(prepared.messageBytes);
  if (message.version !== version || message.staticAccounts[0] !== walletAddress) {
    throw new Error("The prepared transaction does not match the selected wallet or transaction version.");
  }
  const [signature] = await signer.signAndSendTransactions([prepared]);
  if (signature?.length !== 64) throw new Error("The wallet did not return a signature. Check the payment status.");
  return getBase58Decoder().decode(signature);
}

async function qrFor(uri: string) {
  try {
    return await QRCode.toDataURL(uri, { margin: 2, width: 220 });
  } catch {
    return null;
  }
}

const atomicString = z.string().regex(/^\d+$/);

async function quoteFunding(
  wallet: string,
  input: { asset: IntentFund; amount: string; refundTo?: string; prepare?: boolean },
): Promise<FundingQuote> {
  if (!wallet) throw new Error("Connect your Solana wallet to quote a swap.");
  const response = await fetch("/api/billing/intents/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });
  const parsed = z
    .object({
      amountOut: atomicString.optional(),
      minAmountOut: atomicString.optional(),
      depositAddress: z.string().optional(),
      depositMemo: z.string().optional(),
      deadline: z.string().optional(),
      recipient: z.string().optional(),
      refundTo: z.string().optional(),
      error: z.string().optional(),
    })
    .safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error("The quote service returned an unreadable answer.");
  const data = parsed.data;
  if (!response.ok) throw new Error(data.error || "No quote was available. Check the amount and try again.");
  if (!data.amountOut || !data.minAmountOut || !data.deadline || !data.recipient || !data.refundTo) {
    throw new Error("NEAR Intents returned inconsistent swap details. Request a new quote.");
  }
  return {
    amountOut: data.amountOut,
    minAmountOut: data.minAmountOut,
    deadline: data.deadline,
    recipient: data.recipient,
    refundTo: data.refundTo,
    ...(input.prepare ? { depositAddress: data.depositAddress, depositMemo: data.depositMemo } : {}),
  };
}

function isIntentFund(value: string): value is IntentFund {
  return Object.prototype.hasOwnProperty.call(intentFunds, value);
}

function usePaymentMeta(config: BillingConfig, cluster: string) {
  const [meta, setMeta] = useState<Record<string, PaymentMeta>>(() => readPaymentMeta());

  function saveMeta(reference: string, payment: PaymentMeta) {
    const next = { ...readPaymentMeta(), [reference]: payment };
    writePaymentMeta(next);
    setMeta(next);
  }

  function rememberPayment(opened: Opened) {
    saveMeta(opened.intent.reference, {
      uri: opened.uri,
      qr: opened.qr,
      cluster: opened.cluster,
      ...(opened.archivedAt === undefined ? {} : { archivedAt: opened.archivedAt }),
    });
  }

  function presentPayment(item: Intent): Opened {
    const saved = meta[item.reference];
    const uri = saved?.uri ?? (config.recipient && config.mint ? paymentUri(item, config.recipient, config.mint) : "");
    return {
      intent: item,
      uri,
      qr: saved?.qr ?? null,
      cluster: saved?.cluster ?? cluster,
      ...(saved?.archivedAt === undefined ? {} : { archivedAt: saved.archivedAt }),
    };
  }

  return { meta, presentPayment, rememberPayment, saveMeta };
}

function useBillingState(wallet: string | undefined) {
  const config = use(billingConfig());
  const ledger = useRemote("billing-ledger");
  const deposits = useRemote("billing-deposits");
  const [dollars, setDollars] = useState("5");
  const [method, setMethod] = useState<PaymentMethod>("usdc");
  const [fund, setFund] = useState<IntentFund>("sol");
  const [fundAmount, setFundAmount] = useState("0.1");
  const [refundTo, setRefundTo] = useState("");
  const [intent, setIntent] = useState<FundingQuote | null>(null);
  const [openedOrder, setOpenedOrder] = useState<Opened | null>(null);
  const [submittedSignature, setSubmittedSignature] = useState("");
  const [signature, setSignature] = useState("");
  const [pending, setPending] = useState<BillingAction | "">("");
  const [archive, setArchive] = useState("");
  const [failure, setFailure] = useState<{ action: BillingAction; message: string }>();
  const [status, setStatus] = useState("");

  const order = openedOrder?.intent.wallet === wallet ? openedOrder : null;
  const balance = ledger.state && wallet ? balanceOf(ledger.state, wallet) : 0;
  const profile = wallet ? { wallet, balance } : null;
  const cluster = config.cluster ?? "devnet";
  const billingEnabled = config.enabled;
  const paymentVerificationEnabled = config.enabled;
  const showSol = Boolean(billingEnabled && cluster === "mainnet");
  const showOther = cluster === "mainnet";
  const mine = deposits.state?.intents.filter((item) => item.wallet === wallet) ?? [];
  const paymentHistory = mine.map((item) => ({ item, time: item.createdAt })).sort((left, right) => right.time - left.time);
  const fundingDetails = intent?.recipient === wallet ? intent : null;
  const swapAsset = intentFunds[fund];
  const quoting = pending === "quote" || pending === "prepare-swap";
  const archived = order?.archivedAt !== undefined;
  const quoteExpired = Boolean(order?.intent.expiresAt && isPast(order.intent.expiresAt));
  const reference = order?.intent.reference;
  const liveStatus = (reference ? mine.find((item) => item.reference === reference)?.status : undefined) ?? order?.intent.status;
  const finalizedSignature = liveStatus?.tag === "Finalized" ? liveStatus.signature : undefined;
  const submitted = Boolean(submittedSignature) && !finalizedSignature;
  const { meta, presentPayment, rememberPayment, saveMeta } = usePaymentMeta(config, cluster);

  function openPayment(payment: Opened) {
    setOpenedOrder(payment);
    setSignature("");
    setSubmittedSignature("");
  }

  async function resumePayment(referenceValue: string) {
    const item = mine.find((candidate) => candidate.reference === referenceValue);
    if (!item) throw new Error("Payment request unavailable.");
    const presented = presentPayment(item);
    if (!presented.qr && presented.uri) presented.qr = await qrFor(presented.uri);
    setMethod(item.asset === "SOL" ? "sol" : "usdc");
    openPayment(presented);
    rememberPayment(presented);
  }

  async function run(action: BillingAction, work: () => Promise<void>) {
    setPending(action);
    setFailure(undefined);
    setStatus("");
    try {
      await work();
    } catch (error) {
      setFailure({ action, message: error instanceof Error ? error.message : "The request failed." });
    } finally {
      setPending("");
    }
  }

  function finishPayment(clusterName: string) {
    setStatus(clusterName === "mainnet" ? "Payment confirmed. Credits added." : "Devnet payment verified.");
    setFailure(undefined);
    setOpenedOrder(null);
    setSignature("");
    setSubmittedSignature("");
  }

  function chooseMethod(next: PaymentMethod) {
    if (method === next) return;
    setMethod(next);
    setIntent(null);
    setFailure(undefined);
  }

  function changeDollars(value: string) {
    setDollars(value);
    if (failure?.action === "deposit" || failure?.action === "pay") setFailure(undefined);
  }

  function chooseFund(value: string) {
    if (!isIntentFund(value)) return;
    setFund(value);
    setIntent(null);
  }

  function changeFundAmount(value: string) {
    setFundAmount(value);
    setIntent(null);
  }

  function changeRefundTo(value: string) {
    setRefundTo(value);
    setIntent(null);
  }

  async function submitDirectDeposit() {
    await run("deposit", async () => {
      if (!wallet) throw new Error("Connect your Solana wallet in the header to buy credits.");
      const amount = parseCreditAmount(dollars);
      if (amount === null) throw new Error("Enter a positive amount with up to six decimal places.");
      if (order?.intent.amount === amount && Boolean(order.intent.asset === "SOL") === (method === "sol") && !quoteExpired && !archived) return;
      const existing = mine.find(
        (item) =>
          item.status.tag === "Pending" &&
          meta[item.reference]?.archivedAt === undefined &&
          item.amount === amount &&
          (item.asset === "SOL") === (method === "sol") &&
          !isPast(item.expiresAt),
      );
      if (existing) {
        await resumePayment(existing.reference);
        return;
      }
      const answer = await postBilling(
        "/api/billing/deposits",
        { wallet, asset: method === "sol" ? "SOL" : "USDC", amount },
        openDepositSchema,
      );
      if (!answer.ok || answer.intent?.wallet !== wallet || !answer.uri) throw new Error(answer.error ?? "The payment could not be opened.");
      const opened: Opened = { intent: answer.intent, uri: answer.uri, qr: answer.qr ?? null, cluster };
      openPayment(opened);
      rememberPayment(opened);
    });
  }

  async function requestSwapQuote() {
    setIntent(null);
    await run("quote", async () => {
      if (!wallet) throw new Error("Connect your Solana wallet to start a swap.");
      setIntent(
        await quoteFunding(wallet, {
          asset: fund,
          amount: fundAmount.trim(),
          ...(fund !== "sol" ? { refundTo: refundTo.trim() } : {}),
        }),
      );
    });
  }

  async function prepareSwap() {
    await run("prepare-swap", async () => {
      if (!wallet) throw new Error("Connect your Solana wallet to start a swap.");
      setIntent(
        await quoteFunding(wallet, {
          asset: fund,
          amount: fundAmount.trim(),
          ...(fund !== "sol" ? { refundTo: refundTo.trim() } : {}),
          prepare: true,
        }),
      );
    });
  }

  async function payOrder(current: Opened) {
    await run("pay", async () => {
      if (!profile) throw new Error("Connect your signed-in wallet from the console header, or use the Solana Pay link.");
      const sent = await payWithWallet(profile.wallet, current.intent.reference, current.cluster);
      setSignature(sent);
      setSubmittedSignature(sent);
    });
  }

  async function confirmOrder(current: Opened) {
    await run("confirm", async () => {
      const result = await postBilling(
        "/api/billing/deposits/confirm",
        { reference: current.intent.reference, signature: signature.trim() || undefined },
        confirmDepositSchema,
      );
      if (result.ok && result.signature) finishPayment(current.cluster);
      else setStatus("Waiting for a matching, finalized payment.");
    });
  }

  async function resume(referenceValue: string) {
    await run("resume", () => resumePayment(referenceValue));
  }

  function askArchive(referenceValue: string) {
    setArchive(referenceValue);
  }

  function cancelArchive() {
    setArchive("");
  }

  function archivePayment(item: Intent) {
    const archivedAt = Date.now();
    const current = presentPayment(item);
    const opened = { ...current, archivedAt, uri: "", qr: null };
    saveMeta(item.reference, { uri: "", qr: null, cluster: opened.cluster, archivedAt });
    if (order?.intent.reference === item.reference) setOpenedOrder(opened);
    setArchive("");
    setStatus("Payment request archived on this device. You can still check for a finalized transfer.");
  }

  return {
    archive,
    archived,
    billingEnabled,
    cancelArchive,
    changeDollars,
    changeFundAmount,
    changeRefundTo,
    chooseFund,
    chooseMethod,
    cluster,
    confirmOrder,
    deposits,
    dollars,
    failure,
    finalizedSignature,
    fund,
    fundAmount,
    fundingDetails,
    historyError: deposits.error,
    meta,
    method,
    mine,
    order,
    paymentHistory,
    paymentVerificationEnabled,
    payOrder,
    pending,
    prepareSwap,
    profile,
    quoteExpired,
    quoting,
    refundTo,
    requestSwapQuote,
    resume,
    archivePayment,
    askArchive,
    showOther,
    showSol,
    signature,
    setSignature,
    status,
    submitDirectDeposit,
    submitted,
    swapAsset,
    wallet,
  };
}

type BillingStore = ReturnType<typeof useBillingState>;
type PaymentMethodPickerProps = Pick<
  BillingStore,
  "chooseMethod" | "method" | "pending" | "showOther" | "showSol" | "submitted"
>;
type DirectDepositPanelProps = Pick<
  BillingStore,
  "billingEnabled" | "changeDollars" | "dollars" | "failure" | "method" | "pending" | "profile" | "submitDirectDeposit" | "submitted"
>;
type SwapPanelProps = Pick<
  BillingStore,
  | "billingEnabled"
  | "changeFundAmount"
  | "changeRefundTo"
  | "chooseFund"
  | "failure"
  | "fund"
  | "fundAmount"
  | "fundingDetails"
  | "pending"
  | "prepareSwap"
  | "profile"
  | "quoting"
  | "refundTo"
  | "requestSwapQuote"
  | "swapAsset"
>;
type PaymentCheckoutProps = Pick<
  BillingStore,
  | "archived"
  | "billingEnabled"
  | "confirmOrder"
  | "failure"
  | "finalizedSignature"
  | "paymentVerificationEnabled"
  | "payOrder"
  | "pending"
  | "quoteExpired"
  | "setSignature"
  | "signature"
  | "submitted"
> & { order: Opened };
type PaymentHistoryProps = Pick<
  BillingStore,
  | "archive"
  | "archivePayment"
  | "askArchive"
  | "cancelArchive"
  | "cluster"
  | "deposits"
  | "historyError"
  | "meta"
  | "paymentHistory"
  | "pending"
  | "profile"
  | "resume"
>;

const captionClass = "text-sm text-muted-foreground";
const sectionTitleClass = "text-base font-semibold";
const linkClass = "inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline";
const checkoutClass = "grid gap-3 rounded-md border border-primary/20 bg-primary/5 p-4";
const alertClass = "bg-secondary";
const tableHeadCellClass = "px-3 py-2 text-left font-medium whitespace-nowrap";
const tableCellClass = "border-t border-border px-3 py-3 align-top whitespace-nowrap";
const gridClass = "grid items-start gap-4 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] [@media(width<=600px)]:[&_button]:min-h-11 [@media(width<=600px)]:[&_input]:min-h-11 [@media(width<=600px)]:[&_input]:[font-size:1rem]";

function BillingHeading() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-md border border-primary/30 bg-primary/10 text-primary">
          <Wallet size={21} aria-hidden="true" />
        </span>
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-4xl">Billing</h1>
          <p className="max-w-prose text-sm text-muted-foreground sm:text-base">Add compute credits, check your balance, and track wallet payments.</p>
        </div>
      </div>
    </header>
  );
}

function BalanceCard({ balance, signedIn }: { balance: number; signedIn: boolean }) {
  return (
    <Card className="gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className={sectionTitleClass}>Compute balance</h2>
        <Wallet className="text-primary" size={21} aria-hidden="true" />
      </div>
      <p className="font-mono text-3xl font-medium tracking-tight tabular-nums sm:text-4xl">{signedIn ? creditBalance(balance) : "—"}</p>
      <p className={captionClass}>Available for inference.</p>
      {signedIn && balance > 0 && (
        <a className={linkClass} href="/console/chat">
          Send a prompt <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      )}
      <a className={linkClass} href="/models">
        View token rates <ArrowUpRight size={16} aria-hidden="true" />
      </a>
    </Card>
  );
}

function PaymentMethodPicker({ chooseMethod, method, pending, showOther, showSol, submitted }: PaymentMethodPickerProps) {
  const methods = [
    { id: "usdc", label: "USDC", available: true },
    { id: "sol", label: "SOL", available: showSol },
    { id: "other", label: "Other crypto", available: showOther },
  ] as const;
  return (
    <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0">
      <legend className="mb-2 text-sm font-medium text-foreground">Payment method</legend>
      <div data-billing="payment-options" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-1 rounded-md border border-border bg-secondary/70 p-1">
        {methods
          .filter(({ available }) => available)
          .map(({ id, label }) => (
            <Button
              key={id}
              type="button"
              variant="ghost"
              className={cn(
                "w-full",
                method === id ? "bg-card text-primary shadow-sm hover:bg-card" : "text-muted-foreground hover:text-foreground",
              )}
              aria-pressed={method === id}
              disabled={pending !== "" || submitted}
              onClick={() => chooseMethod(id)}
            >
              {label}
            </Button>
          ))}
      </div>
    </fieldset>
  );
}

function DirectDepositPanel({
  billingEnabled,
  changeDollars,
  dollars,
  failure,
  method,
  pending,
  profile,
  submitDirectDeposit,
  submitted,
}: DirectDepositPanelProps) {
  return (
    <>
      <p className={captionClass}>
        {profile
          ? method === "sol"
            ? "Enter the USD credit amount. You’ll review a time-limited SOL quote before you pay."
            : "Credits post after your public USDC transfer finalizes."
          : "Connect your Solana wallet in the header to buy credits."}
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submitDirectDeposit();
        }}
      >
        <div className="grid min-w-32 flex-1 gap-2">
          <Label htmlFor="billing-credit-amount">{method === "sol" ? "Credits in USD" : "Amount in USDC"}</Label>
          <Input
            id="billing-credit-amount"
            type="number"
            min="0.000001"
            step="0.000001"
            inputMode="decimal"
            required
            value={dollars}
            onChange={(event) => changeDollars(event.target.value)}
          />
        </div>
        <Button type="submit" loading={pending === "deposit"} disabled={!profile || !billingEnabled || pending !== "" || submitted}>
          {pending === "deposit" ? "Preparing…" : "Continue to payment"}
        </Button>
      </form>
      {failure?.action === "deposit" && <FailureNotice className="bg-secondary" message={failure.message} />}
    </>
  );
}

function SwapQuoteDetails({
  billingEnabled,
  failure,
  fundAmount,
  fundingDetails,
  pending,
  prepareSwap,
  swapAsset,
}: Pick<SwapPanelProps, "billingEnabled" | "failure" | "fundAmount" | "fundingDetails" | "pending" | "prepareSwap" | "swapAsset">) {
  if (!fundingDetails) return null;
  return (
    <section className={checkoutClass} aria-label="Swap details">
      <Alert className={alertClass}>{creditBalance(Number(fundingDetails.amountOut))} estimated · {creditBalance(Number(fundingDetails.minAmountOut))} minimum</Alert>
      {fundingDetails.depositAddress ? (
        <>
          <p className="text-sm">
            Send exactly{" "}
            <strong>
              {fundAmount.trim()} {swapAsset.symbol}
            </strong>{" "}
            on <strong>{swapAsset.network} mainnet</strong> to the address below before{" "}
            {new Date(fundingDetails.deadline).toLocaleTimeString([], { timeZoneName: "short" })}. Save the address and transaction ID.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton persistent value={fundingDetails.depositAddress} label="Copy swap deposit address" />
            <code className="break-all font-mono text-sm">{fundingDetails.depositAddress}</code>
          </div>
          {fundingDetails.depositMemo && (
            <>
              <p className="text-sm">Include this memo with your transfer.</p>
              <div className="flex flex-wrap items-center gap-2">
                <CopyButton persistent value={fundingDetails.depositMemo} label="Copy deposit memo" />
                <code className="break-all font-mono text-sm">{fundingDetails.depositMemo}</code>
              </div>
            </>
          )}
          <p className={captionClass}>
            Solana USDC goes to {shorten(fundingDetails.recipient)}. Refunds go to {shorten(fundingDetails.refundTo)} on {swapAsset.network}.
            Once USDC arrives in your wallet, select USDC to finish paying for credits.
          </p>
        </>
      ) : (
        <Button type="button" loading={pending === "prepare-swap"} disabled={pending !== "" || !billingEnabled} onClick={() => void prepareSwap()}>
          {pending === "prepare-swap" ? "Preparing…" : "Get swap deposit address"}
        </Button>
      )}
      {failure?.action === "prepare-swap" && <FailureNotice className="bg-secondary" message={failure.message} />}
    </section>
  );
}

function SwapPanel({
  billingEnabled,
  changeFundAmount,
  changeRefundTo,
  chooseFund,
  failure,
  fund,
  fundAmount,
  fundingDetails,
  pending,
  prepareSwap,
  profile,
  quoting,
  refundTo,
  requestSwapQuote,
  swapAsset,
}: SwapPanelProps) {
  return (
    <div className="grid gap-4">
      <p className={captionClass}>NEAR Intents converts your funds to USDC in your wallet. Then pay with USDC to add credits.</p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void requestSwapQuote();
        }}
      >
        <div className="grid min-w-44 flex-1 gap-2">
          <Label htmlFor="billing-source-asset">Source asset</Label>
          <Select id="billing-source-asset"  value={fund} disabled={quoting} onChange={(event) => chooseFund(event.target.value)}>
            {Object.entries(intentFunds).map(([id, asset]) => (
              <option key={id} value={id}>
                {asset.symbol} on {asset.network}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid min-w-36 flex-1 gap-2">
          <Label htmlFor="billing-source-amount">Amount in {swapAsset.symbol}</Label>
          <Input
            id="billing-source-amount"
            inputMode="decimal"
            autoComplete="off"
            required
            maxLength={37}
            disabled={quoting}
            value={fundAmount}
            onChange={(event) => changeFundAmount(event.target.value)}
          />
        </div>
        {fund !== "sol" && (
          <div className="grid min-w-52 flex-1 gap-2">
            <Label htmlFor="billing-refund-wallet">Refund wallet on {swapAsset.network}</Label>
            <Input
              id="billing-refund-wallet"
              autoComplete="off"
              spellCheck={false}
              placeholder="0x…"
              required
              maxLength={42}
              disabled={quoting}
              value={refundTo}
              onChange={(event) => changeRefundTo(event.target.value)}
            />
          </div>
        )}
        <Button type="submit" variant="outline" loading={pending === "quote"} disabled={!profile || !billingEnabled || pending !== ""}>
          {pending === "quote" ? "Quoting…" : "Get quote"}
        </Button>
      </form>
      {failure?.action === "quote" && <FailureNotice className="bg-secondary" message={failure.message} />}
      <SwapQuoteDetails
        billingEnabled={billingEnabled}
        failure={failure}
        fundAmount={fundAmount}
        fundingDetails={fundingDetails}
        pending={pending}
        prepareSwap={prepareSwap}
        swapAsset={swapAsset}
      />
    </div>
  );
}

function PaymentCheckout({
  archived,
  billingEnabled,
  confirmOrder,
  failure,
  finalizedSignature,
  order,
  paymentVerificationEnabled,
  payOrder,
  pending,
  quoteExpired,
  setSignature,
  signature,
  submitted,
}: PaymentCheckoutProps) {
  const title = archived
    ? "Archived payment"
    : order.intent.asset === "SOL"
      ? "Pay " + solDecimal(order.intent.atomic) + " SOL"
      : "Pay " + creditBalance(order.intent.amount) + " in USDC";
  return (
    <section className={checkoutClass} aria-label={archived ? "Archived payment" : "Review transfer"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 tabIndex={-1} ref={focusHeading} className="text-base font-semibold focus:outline-none">
          {title}
        </h2>
        <span className="inline-flex rounded-full border border-border bg-secondary px-2.5 py-1 font-mono text-xs text-secondary-foreground">
          {order.cluster}
        </span>
      </div>
      <p className={captionClass}>
        {archived
          ? "If you already sent this transfer, you can still check for confirmation and receive credits."
          : order.intent.asset === "SOL"
            ? `${creditBalance(order.intent.amount)} in credits at $${inferredSolPrice(order.intent)} per SOL. Quote expires at ${new Date(order.intent.expiresAt).toLocaleTimeString()}. Network fees are separate.`
            : "Your wallet shows the transfer before you approve. A small SOL fee and token account setup may apply."}
      </p>
      {finalizedSignature ? (
        <Alert variant="ok" className={alertClass}>Payment confirmed. Credits added to your balance.</Alert>
      ) : submitted ? (
        <Alert className={alertClass}>Payment submitted. Waiting for Solana finality — usually under a minute.</Alert>
      ) : archived ? null : quoteExpired ? (
        <p role="status" className="text-sm text-warn">
          SOL quote expired. Continue to payment to request a new quote.
        </p>
      ) : (
        <>
          <div>
            <Button type="button" loading={pending === "pay"} disabled={!billingEnabled || pending !== ""} onClick={() => void payOrder(order)}>
              {pending === "pay" ? "Waiting for wallet…" : "Pay with connected wallet"}
            </Button>
          </div>
          {failure?.action === "pay" && <FailureNotice className="bg-secondary" message={failure.message} />}
          <details className="grid gap-2">
            <summary className="min-h-9 cursor-pointer rounded-sm py-1 text-sm font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring">Use a Solana Pay link or QR code</summary>
            <div className="flex flex-wrap items-center gap-4 py-2">
              {order.qr && (
                <img
                  className="block size-44 rounded-md border border-border bg-primary-foreground p-2 shadow-sm"
                  src={order.qr}
                  width={176}
                  height={176}
                  alt="Scan with a Solana Pay wallet"
                />
              )}
              <div className="grid min-w-52 flex-1 gap-3">
                <p className="text-sm">Open the payment in a compatible wallet on {order.cluster}.</p>
                <div className="flex flex-wrap gap-2">
                  {order.uri && (
                    <Button asChild variant="outline" size="sm">
                      <a href={order.uri}>
                        Open in wallet <ArrowUpRight size={16} aria-hidden="true" />
                      </a>
                    </Button>
                  )}
                  {order.uri && <CopyButton persistent value={order.uri} label="Copy payment link" />}
                </div>
              </div>
            </div>
          </details>
        </>
      )}
      <details key={order.intent.reference} open={archived || undefined} className="border-t border-border pt-3">
        <summary className="min-h-9 cursor-pointer rounded-sm py-1 text-sm font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring">Check payment status</summary>
        <form
          className="flex flex-wrap items-end gap-3 pt-2"
          onSubmit={(event) => {
            event.preventDefault();
            void confirmOrder(order);
          }}
        >
          <div className="grid min-w-52 flex-1 gap-2">
            <Label htmlFor="billing-payment-signature">Transaction signature (optional)</Label>
            <Input
              id="billing-payment-signature"
              minLength={64}
              maxLength={88}
              value={signature}
              onChange={(event) => setSignature(event.target.value)}
            />
          </div>
          <Button type="submit" variant="outline" loading={pending === "confirm"} disabled={!paymentVerificationEnabled || pending !== ""}>
            {pending === "confirm" ? "Checking…" : "Check now"}
          </Button>
        </form>
        {failure?.action === "confirm" && <FailureNotice className="bg-secondary" message={failure.message} />}
      </details>
    </section>
  );
}

function FinalizedPaymentStatus({ cluster, item }: { cluster: string; item: Intent }) {
  if (item.status.tag !== "Finalized") return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        className={linkClass}
        href={"https://explorer.solana.com/tx/" + item.status.signature + (cluster === "devnet" ? "?cluster=devnet" : "")}
      >
        Finalized <ArrowUpRight size={13} aria-hidden="true" />
      </a>
      <CopyButton persistent
        value={`Sonnely ${item.asset === "SOL" ? "SOL" : "USDC"} receipt ${creditBalance(item.amount)} ${cluster} ${item.status.signature}`}
        label="Copy receipt"
      />
    </div>
  );
}

function ArchiveConfirmation({
  archivePayment,
  cancelArchive,
  item,
  pending,
}: Pick<PaymentHistoryProps, "archivePayment" | "cancelArchive" | "pending"> & { item: Intent }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={captionClass}>Archive this payment request on this device?</span>
      <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={pending !== ""} onClick={() => archivePayment(item)}>
        Confirm archive
      </Button>
      <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" disabled={pending !== ""} onClick={cancelArchive}>
        Keep
      </Button>
    </div>
  );
}

function OpenPaymentStatus({
  archivePayment,
  askArchive,
  cancelArchive,
  archive,
  item,
  meta,
  pending,
  resume,
}: Pick<PaymentHistoryProps, "archive" | "archivePayment" | "askArchive" | "cancelArchive" | "meta" | "pending" | "resume"> & { item: Intent }) {
  if (archive === item.reference) {
    return <ArchiveConfirmation archivePayment={archivePayment} cancelArchive={cancelArchive} item={item} pending={pending} />;
  }
  const locallyArchived = meta[item.reference]?.archivedAt !== undefined;
  const expired = item.status.tag === "Expired" || isPast(item.expiresAt);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={captionClass}>{locallyArchived ? "Archived" : expired ? "Expired" : "Awaiting payment"}</span>
      {item.status.tag !== "Expired" && !isPast(item.expiresAt) && (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-primary"
            aria-label={locallyArchived ? "Check archived payment" : "Resume payment"}
            disabled={pending !== ""}
            onClick={() => void resume(item.reference)}
          >
            {locallyArchived ? "Check status" : "Resume"}
          </Button>
          {!locallyArchived && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive"
              disabled={pending !== ""}
              onClick={() => askArchive(item.reference)}
            >
              Archive on this device
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function PaymentHistoryRow({
  archive,
  archivePayment,
  askArchive,
  cancelArchive,
  cluster,
  item,
  meta,
  pending,
  resume,
}: Pick<PaymentHistoryProps, "archive" | "archivePayment" | "askArchive" | "cancelArchive" | "cluster" | "meta" | "pending" | "resume"> & {
  item: Intent;
}) {
  const rowCluster = meta[item.reference]?.cluster ?? cluster;
  return (
    <tr>
      <td className={tableCellClass} data-label="Date (UTC)">{date(item.createdAt)}</td>
      <td className={tableCellClass} data-label="Network">{rowCluster}</td>
      <td className={tableCellClass} data-label="Credits">{creditBalance(item.amount)}</td>
      <td className={tableCellClass} data-label="Paid with">{item.asset === "SOL" ? solDecimal(item.atomic) + " SOL" : "USDC"}</td>
      <td className={tableCellClass} data-label="Status">
        {item.status.tag === "Finalized" ? (
          <FinalizedPaymentStatus cluster={rowCluster} item={item} />
        ) : (
          <OpenPaymentStatus
            archive={archive}
            archivePayment={archivePayment}
            askArchive={askArchive}
            cancelArchive={cancelArchive}
            item={item}
            meta={meta}
            pending={pending}
            resume={resume}
          />
        )}
      </td>
      <td className={tableCellClass + " text-right"} data-label="Reference">
        <CopyButton persistent value={item.reference} label="Copy payment reference" />
      </td>
    </tr>
  );
}

function PaymentHistory({
  archive,
  archivePayment,
  askArchive,
  cancelArchive,
  cluster,
  deposits,
  historyError,
  meta,
  paymentHistory,
  pending,
  profile,
  resume,
}: PaymentHistoryProps) {
  return (
    <Card asChild>
      <section data-billing="history" className="lg:col-span-full" aria-labelledby="payment-history">
        <h2 id="payment-history" tabIndex={-1} className={sectionTitleClass}>
          Payment history
        </h2>
        {profile && paymentHistory.length > 0 ? (
          <div
            data-billing="history-table"
            role="region"
            aria-labelledby="payment-history"
            tabIndex={0}
            className="w-full overflow-x-auto rounded-md border border-border focus-visible:ring-2 focus-visible:ring-ring"
          >
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-secondary font-mono text-xs uppercase tracking-wider text-secondary-foreground">
                <tr>
                  <th className={tableHeadCellClass}>Date (UTC)</th>
                  <th className={tableHeadCellClass}>Network</th>
                  <th className={tableHeadCellClass}>Credits</th>
                  <th className={tableHeadCellClass}>Paid with</th>
                  <th className={tableHeadCellClass}>Status</th>
                  <th className={tableHeadCellClass + " text-right"}>Reference</th>
                </tr>
              </thead>
              <tbody>
                {paymentHistory.map(({ item }) => (
                  <PaymentHistoryRow
                    key={item.reference}
                    archive={archive}
                    archivePayment={archivePayment}
                    askArchive={askArchive}
                    cancelArchive={cancelArchive}
                    cluster={cluster}
                    item={item}
                    meta={meta}
                    pending={pending}
                    resume={resume}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={captionClass} role="status">
            {!profile
              ? "Connect a wallet to view payment history."
              : historyError
                ? "Payment history is unavailable."
                : deposits.state
                  ? "No payments to show."
                  : "Loading payment history…"}
          </p>
        )}
      </section>
    </Card>
  );
}

function BillingConsole() {
  const { state } = useWorkspaceSession();
  const wallet = state?.tag === "SignedIn" ? state.wallet : undefined;
  const login = state?.tag === "SignedIn" ? state.sessions?.find((session) => session.current && session.state === "LoginActive")?.digest : undefined;
  return <BillingWorkspace key={wallet ? wallet + ":" + (login ?? "") : "signed-out"} wallet={wallet} />;
}

function BillingWorkspace({ wallet }: { wallet: string | undefined }) {
  const billing = useBillingState(wallet);
  const globalFailure = billing.failure && !["deposit", "pay", "confirm"].includes(billing.failure.action) ? billing.failure.message : billing.historyError;
  return (
    <div data-billing="area" className="isolate grid min-w-0 gap-4 pb-7 text-foreground">
      <BillingHeading />
      <FailureNotice className="bg-secondary" message={globalFailure} />
      {billing.status ? <Alert className={alertClass}>{billing.status}</Alert> : <p role="status" className="sr-only">{billing.status}</p>}
      <div data-billing="grid" className={gridClass}>
        <BalanceCard balance={billing.profile?.balance ?? 0} signedIn={Boolean(billing.profile)} />
        <Card asChild>
          <section id="buy-credits">
            <div className="flex items-center justify-between gap-3">
              <h2 className={sectionTitleClass}>Buy credits</h2>
              <span className="inline-flex rounded-full border border-border bg-secondary px-2.5 py-1 font-mono text-xs text-secondary-foreground">
                {billing.billingEnabled ? billing.cluster : "Solana Pay"}
              </span>
            </div>
            {(billing.showSol || billing.showOther) && (
              <PaymentMethodPicker
                chooseMethod={billing.chooseMethod}
                method={billing.method}
                pending={billing.pending}
                showOther={billing.showOther}
                showSol={billing.showSol}
                submitted={billing.submitted}
              />
            )}
            {(billing.method === "usdc" || billing.method === "sol") && (
              <DirectDepositPanel
                billingEnabled={billing.billingEnabled}
                changeDollars={billing.changeDollars}
                dollars={billing.dollars}
                failure={billing.failure}
                method={billing.method}
                pending={billing.pending}
                profile={billing.profile}
                submitDirectDeposit={billing.submitDirectDeposit}
                submitted={billing.submitted}
              />
            )}
            {billing.method === "other" && billing.showOther && (
              <SwapPanel
                billingEnabled={billing.billingEnabled}
                changeFundAmount={billing.changeFundAmount}
                changeRefundTo={billing.changeRefundTo}
                chooseFund={billing.chooseFund}
                failure={billing.failure}
                fund={billing.fund}
                fundAmount={billing.fundAmount}
                fundingDetails={billing.fundingDetails}
                pending={billing.pending}
                prepareSwap={billing.prepareSwap}
                profile={billing.profile}
                quoting={billing.quoting}
                refundTo={billing.refundTo}
                requestSwapQuote={billing.requestSwapQuote}
                swapAsset={billing.swapAsset}
              />
            )}
            {billing.order && billing.profile && billing.method === (billing.order.intent.asset === "SOL" ? "sol" : "usdc") && (
              <PaymentCheckout
                archived={billing.archived}
                billingEnabled={billing.billingEnabled}
                confirmOrder={billing.confirmOrder}
                failure={billing.failure}
                finalizedSignature={billing.finalizedSignature}
                order={billing.order}
                paymentVerificationEnabled={billing.paymentVerificationEnabled}
                payOrder={billing.payOrder}
                pending={billing.pending}
                quoteExpired={billing.quoteExpired}
                setSignature={billing.setSignature}
                signature={billing.signature}
                submitted={billing.submitted}
              />
            )}
          </section>
        </Card>
        <PaymentHistory
          archive={billing.archive}
          archivePayment={billing.archivePayment}
          askArchive={billing.askArchive}
          cancelArchive={billing.cancelArchive}
          cluster={billing.cluster}
          deposits={billing.deposits}
          historyError={billing.historyError}
          meta={billing.meta}
          paymentHistory={billing.paymentHistory}
          pending={billing.pending}
          profile={billing.profile}
          resume={billing.resume}
        />
      </div>
    </div>
  );
}

function BillingFallback() {
  return (
    <div data-billing="area" className="isolate grid min-w-0 gap-4 pb-7 text-foreground">
      <BillingHeading />
      <div data-billing="grid" className={gridClass}>
        <BalanceCard balance={0} signedIn={false} />
        <Card asChild>
          <section data-billing="history" className="lg:col-span-full">
            <h2 className={sectionTitleClass}>Payment history</h2>
            <p className={captionClass} role="status">
              Loading payment history…
            </p>
          </section>
        </Card>
      </div>
    </div>
  );
}

export function render(page: Page): ReactNode {
  if (page.tag !== "Console" || page.section !== "Billing") return null;
  return (
    <ConsoleFrame section="Billing">
      <Suspense fallback={<BillingFallback />}>
        <BillingConsole />
      </Suspense>
    </ConsoleFrame>
  );
}
