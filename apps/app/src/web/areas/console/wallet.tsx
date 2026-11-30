import { parseWalletChallenge } from "../../../session-view.vibe";
import { browserJson } from "../../browser-transport.vibe";
import { cn, Button, textLinkClass } from "@repo/ui";
// spec/app/session.md, "Story: Sign in with a wallet"
import { useId, useRef, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import { address } from "@solana/kit";
import { supportsSignInWithOffchainMessage } from "@solana/kit-plugin-wallet";
import { useConnectedWallet, useIsWalletReady, useWallets } from "@solana/kit-plugin-wallet/react";
import { useAction } from "@solana/react";
import {
  SolanaSignAndSendTransaction,
  SolanaSignIn,
  SolanaSignMessage,
  SolanaSignOffchainMessage,
  SolanaSignTransaction,
  type SolanaSignInOutput,
} from "@solana/wallet-standard-features";
import { ChevronDown, Wallet as WalletIcon } from "lucide-react";
import { shorten } from "./bits.tsx";
import { notifySessionChange } from "../../session.ts";
import { canAuthenticateWallet, isMobileAdapter, mobileAdapterName, registerMobileWallet, solanaWalletClients } from "./solana-wallet.ts";

async function postSession(task: "challenge" | "verify", data: unknown, signal: AbortSignal): Promise<unknown> {
  const response = await browserJson("/api/session/" + task, { method: "POST", value: data, signal });
  if (!response.ok) {
    const error = z.object({ error: z.string().optional() }).safeParse(response.value);
    throw new Error(error.data?.error || "The wallet request failed.");
  }
  return response.value;
}

type BillingCluster = "mainnet" | "devnet";

type BillingClusterRead =
  | { status: "idle"; cluster: BillingCluster }
  | { status: "reading"; cluster: BillingCluster; controller: AbortController; result: Promise<BillingCluster | undefined> }
  | { status: "settled"; cluster: BillingCluster };

const billingConfigSchema = z.union([
  z.object({ cluster: z.enum(["mainnet", "devnet"]) }),
  z.object({ enabled: z.literal(false) }),
]);
const billingClusterListeners = new Set<() => void>();
let billingClusterRead: BillingClusterRead = { status: "idle", cluster: "mainnet" };

async function loadBillingCluster(signal: AbortSignal): Promise<BillingCluster | undefined> {
  const response = await browserJson("/api/billing/config", { method: "GET", signal });
  if (!response.ok) return undefined;
  const config = billingConfigSchema.safeParse(response.value);
  if (!config.success) return undefined;
  return "cluster" in config.data ? config.data.cluster : "mainnet";
}

function startBillingClusterRead() {
  if (billingClusterRead.status === "settled") return Promise.resolve(billingClusterRead.cluster);
  if (billingClusterRead.status === "reading") return billingClusterRead.result;
  const controller = new AbortController();
  const result = loadBillingCluster(controller.signal)
    .catch(() => undefined)
    .then((cluster) => {
      const current = billingClusterRead;
      if (current.status !== "reading" || current.controller !== controller) return;
      if (cluster === undefined) {
        billingClusterRead = { status: "idle", cluster: current.cluster };
        return;
      }
      billingClusterRead = { status: "settled", cluster };
      for (const listener of billingClusterListeners) listener();
      return cluster;
    });
  billingClusterRead = { status: "reading", cluster: billingClusterRead.cluster, controller, result };
  return result;
}

function subscribeBillingCluster(listener: () => void) {
  billingClusterListeners.add(listener);
  void startBillingClusterRead();
  return () => {
    billingClusterListeners.delete(listener);
    if (billingClusterListeners.size === 0 && billingClusterRead.status === "reading") {
      billingClusterRead.controller.abort();
      billingClusterRead = { status: "idle", cluster: billingClusterRead.cluster };
    }
  };
}

function readBillingCluster() {
  return billingClusterRead.cluster;
}

async function mobileBillingCluster() {
  const cluster = await startBillingClusterRead();
  if (cluster === undefined) throw new Error("Could not read the Solana network. Try again.");
  return cluster;
}

registerMobileWallet(async () => `solana:${await mobileBillingCluster()}`);

export function useBillingCluster() {
  return useSyncExternalStore(subscribeBillingCluster, readBillingCluster, readBillingCluster);
}

/**
 * @model spec/app/session.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function WalletControl({
  wallet: signedInWallet,
  cluster: displayedCluster,
  checkingAccount = false,
  onSignIn,
  onSignOut,
}: {
  wallet?: string;
  cluster: "mainnet" | "devnet";
  checkingAccount?: boolean;
  onSignIn: (wallet: string) => Promise<boolean>;
  onSignOut: () => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const client = solanaWalletClients[displayedCluster];
  const ready = useIsWalletReady(client);
  const connected = useConnectedWallet(client);
  const wallets = useWallets(client).filter((wallet) =>
    signedInWallet
      ? wallet.features.includes(SolanaSignAndSendTransaction) ||
        (wallet.features.includes(SolanaSignTransaction) && wallet.features.includes(SolanaSignMessage))
      : canAuthenticateWallet(wallet),
  );

  function closeWallet() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  const connect = useAction(async (abortSignal, wallet: (typeof wallets)[number]) => {
    const cluster = isMobileAdapter(wallet.name) ? await mobileBillingCluster() : displayedCluster;
    abortSignal.throwIfAborted();
    const walletClient = solanaWalletClients[cluster];
    const options = { abortSignal };
    const accounts = await walletClient.wallet.connect(wallet, options);
    abortSignal.throwIfAborted();
    const chainAccounts = accounts.filter((account) => account.chains.includes(`solana:${cluster}`));
    if (signedInWallet) {
      const account = chainAccounts.find((item) => item.address === signedInWallet);
      if (!account) throw new Error("Select the same account and network you used to sign in.");
      walletClient.wallet.selectAccount(account);
      closeWallet();
      return;
    }
    const account = chainAccounts[0];
    if (!account) throw new Error(`Select an account that supports Solana ${cluster}.`);
    walletClient.wallet.selectAccount(account);
    const challenge = parseWalletChallenge(await postSession("challenge", { wallet: account.address }, abortSignal));
    if (!challenge || challenge.input.address !== account.address) throw new Error("The wallet challenge was invalid.");
    const { input, message } = challenge;
    let signature: readonly number[];
    let signedMessage: readonly number[] | undefined;
    let signedMessageFormat: SolanaSignInOutput["signedMessageFormat"];
    const nativeSignIn = wallet.features.includes(SolanaSignIn) && !isMobileAdapter(wallet.name);
    const offchainSignIn = nativeSignIn && supportsSignInWithOffchainMessage(wallet);
    const canSignOffchain = account.features.includes(SolanaSignOffchainMessage);
    if (nativeSignIn && (offchainSignIn || !canSignOffchain)) {
      const output = await walletClient.wallet.signIn(
        wallet,
        offchainSignIn ? { ...input, useOffchainMessage: { messageVersion: 1 } } : input,
        options,
      );
      if (output.account.address !== account.address) throw new Error("The wallet signed in with a different address.");
      signature = [...output.signature];
      signedMessage = [...output.signedMessage];
      if (output.signedMessageFormat?.kind === "offchainMessage") signedMessageFormat = output.signedMessageFormat;
    } else {
      if (walletClient.wallet.getState().connected?.account.address !== account.address) {
        throw new Error("The wallet changed while preparing this sign-in. Try again.");
      }
      if (canSignOffchain) {
        const envelope = await walletClient.wallet.signOffchainMessage({ message, version: 1 }, options);
        const detachedSignature = envelope.signatures[address(account.address)];
        if (!detachedSignature) throw new Error("The wallet did not return an off-chain signature.");
        signature = [...detachedSignature];
        signedMessage = [...envelope.content];
        signedMessageFormat = { kind: "offchainMessage", messageVersion: 1 };
      } else if (account.features.includes(SolanaSignMessage)) {
        signature = [...(await walletClient.wallet.signMessage(new TextEncoder().encode(message), options))];
      } else {
        throw new Error("This account does not support signing in.");
      }
    }
    abortSignal.throwIfAborted();
    await postSession("verify", { wallet: account.address, signature, signedMessage, signedMessageFormat }, abortSignal);
    notifySessionChange();
    if (!(await onSignIn(account.address))) throw new Error("The workspace session refused this wallet.");
    closeWallet();
  });

  const disconnect = useAction(async (abortSignal) => {
    await onSignOut();
    await client.wallet.disconnect(undefined, { abortSignal }).catch(() => {});
    closeWallet();
  });
  const busy = connect.isRunning || disconnect.isRunning;
  const error = disconnect.error ?? connect.error;
  const failure = busy || !error ? "" : error instanceof Error ? error.message : "Wallet action failed.";
  const walletLabel = signedInWallet ? shorten(signedInWallet) : checkingAccount ? "Checking wallet…" : "Connect wallet";

  return (
    <div className={cn("relative shrink-0", "[[data-onboarding-part='step']_&]:[width:fit-content]")}
      data-wallet-widget=""
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        closeWallet();
      }}
    >
      <Button className={cn("[@media(width<=365px)]:[[data-console-part='console-bar']_&]:gap-[5px] [@media(width<=365px)]:[[data-console-part='console-bar']_&]:[padding-inline:8px] [@media(width<=365px)]:[[data-console-part='console-bar']_&]:text-[12px]", "[@media(width<=440px)]:[[data-console-part='console-bar']_&]:w-11 [@media(width<=440px)]:[[data-console-part='console-bar']_&]:min-h-11 [@media(width<=440px)]:[[data-console-part='console-bar']_&]:p-0")}
        type="button"
        ref={triggerRef}
        data-wallet-button=""
        variant="outline"
        size="touch"
        aria-label={signedInWallet ? `${walletLabel}, wallet options` : walletLabel}
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        disabled={checkingAccount}
        aria-disabled={busy || undefined}
        onClick={() => {
          if (busy) return;
          connect.reset();
          disconnect.reset();
          setOpen(!open);
        }}
      >
        <WalletIcon size={16} aria-hidden="true" />
        <span className={"[@media(width<=440px)]:[[data-wallet-button]_&:is([data-wallet-button-label],_[data-wallet-button-chevron])]:hidden"} data-wallet-button-label="">{walletLabel}</span>
        <ChevronDown className={"[@media(width<=440px)]:[[data-wallet-button]_&:is([data-wallet-button-label],_[data-wallet-button-chevron])]:hidden"} size={14} data-wallet-button-chevron="" aria-hidden="true" />
      </Button>
      {open && (
        <div className={cn(([
          "absolute z-10 right-0 [top:calc(100%_+_8px)] [width:min(245px,_80vw)] p-3.5 grid gap-[9px] shadow-sm animate-surface-enter [transform-origin:top_right]",
          "[&_p]:text-[13px] [&_p]:text-muted-foreground",
          "[&:is([data-admin-access],_[data-wallet-pop])]:bg-card [&:is([data-admin-access],_[data-wallet-pop])]:border [&:is([data-admin-access],_[data-wallet-pop])]:border-border [&:is([data-admin-access],_[data-wallet-pop])]:[border-radius:var(--radius)] [&:is([data-admin-access],_[data-wallet-pop])]:shadow-sm",
          "rounded-xl",
          "[@media(width<=600px)]:[max-width:calc(100vw_-_26px)]",
        ].join(" ")), ([
          "[&:is([data-chat-part='composer'],_[data-admin-access],_[data-wallet-pop])]:shadow-none",
          "[[data-onboarding-part='step']_&]:static [[data-onboarding-part='step']_&]:mt-[0.55rem] [[data-onboarding-part='step']_&]:max-w-full [[data-onboarding-part='step']_&]:w-[19rem]",
        ].join(" ")))} id={panelId} data-wallet-pop="">
          <strong>{signedInWallet ? "Wallet connection" : "Solana wallets"}</strong>
          {signedInWallet && connected?.account.address === signedInWallet && <p>Connected to {connected.wallet.name}</p>}
          {!ready ? (
            <p role="status">Looking for Solana wallets…</p>
          ) : wallets.length ? (
            wallets.map((wallet) => (
              <Button
                data-wallet-action="" variant="outline" size="touch" className="w-full"
                type="button"
                key={wallet.name}
                onClick={() => {
                  disconnect.reset();
                  connect.dispatch(wallet);
                }}
                disabled={busy}
              >
                {wallet.name === mobileAdapterName ? "Solana mobile wallet" : wallet.name}
              </Button>
            ))
          ) : (
            <>
              <p>Open this page in your Solana wallet’s browser on mobile. On Seeker, use Chrome.</p>
              <a className={textLinkClass} data-wallet-guide="" href="/docs/quickstart#set-up-your-workspace">
                Wallet setup guide
              </a>
            </>
          )}
          {signedInWallet && (
            <Button
              data-wallet-action="" variant="outline" size="touch" className="w-full"
              type="button"
              disabled={busy}
              onClick={() => {
                connect.reset();
                disconnect.dispatch();
              }}
            >
              Sign out
            </Button>
          )}
          {busy && <p role="status">Waiting for wallet or server…</p>}
          {failure && (
            <p className={([
              "[&:is(.error,_[data-onboarding-part='error'],_[data-wallet-error])]:[border:1px_solid] [&:is(.error,_[data-onboarding-part='error'],_[data-wallet-error])]:[padding:11px_14px] [&:is(.error,_[data-onboarding-part='error'],_[data-wallet-error])]:rounded-control [&:is(.error,_[data-onboarding-part='error'],_[data-wallet-error])]:[overflow-wrap:anywhere]",
              "[&:is(.error,_[data-terms='error'],_[data-onboarding-part='error'],_[data-wallet-error])]:text-destructive [&:is(.error,_[data-terms='error'],_[data-onboarding-part='error'],_[data-wallet-error])]:bg-destructive/13 [&:is(.error,_[data-terms='error'],_[data-onboarding-part='error'],_[data-wallet-error])]:border-destructive/42",
            ].join(" "))} role="alert" data-wallet-error="">
              {failure}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
