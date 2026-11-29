"use client";

import { createClient } from "@solana/kit";
import { walletSigner } from "@solana/kit-plugin-wallet";
import {
  SolanaSignAndSendTransaction,
  SolanaSignIn,
  SolanaSignMessage,
  SolanaSignOffchainMessage,
} from "@solana/wallet-standard-features";

export function canAuthenticateWallet(wallet: { features: readonly string[] }) {
  return wallet.features.some(
    (feature) =>
      feature === SolanaSignIn || feature === SolanaSignOffchainMessage || feature === SolanaSignMessage,
  );
}

function createWalletClient(cluster: "mainnet" | "devnet") {
  return createClient().use(
    walletSigner({
      chain: `solana:${cluster}`,
      filter: (wallet) =>
        canAuthenticateWallet(wallet) || wallet.features.includes(SolanaSignAndSendTransaction),
      storageKey: `sonnely.wallet.${cluster}`,
    }),
  );
}

export const solanaWalletClients = {
  mainnet: createWalletClient("mainnet"),
  devnet: createWalletClient("devnet"),
};


export type BillingCluster = "mainnet" | "devnet";

let billingCluster: BillingCluster = "mainnet";
let billingClusterRequest: Promise<BillingCluster> | undefined;
const billingClusterListeners = new Set<() => void>();

export function getBillingCluster() {
  return billingCluster;
}

export function loadBillingCluster() {
  billingClusterRequest ??= fetch("/api/billing/config", { cache: "no-store" })
    .then((response) => (response.ok ? (response.json() as Promise<{ cluster?: string }>) : null))
    .then((config) => {
      billingCluster = config?.cluster === "devnet" ? "devnet" : "mainnet";
      for (const listener of billingClusterListeners) listener();
      return billingCluster;
    })
    .catch(() => billingCluster);
  return billingClusterRequest;
}

export function subscribeBillingCluster(notify: () => void) {
  billingClusterListeners.add(notify);
  void loadBillingCluster();
  return () => billingClusterListeners.delete(notify);
}

export const mobileAdapterName = "Mobile Wallet Adapter";

export function isMobileAdapter(name: string) {
  return name === mobileAdapterName || name === "Remote Mobile Wallet Adapter";
}

let mobileRegistration: Promise<void> | undefined;

export function registerMobileWallet() {
  if (!window.isSecureContext || !/Android/i.test(navigator.userAgent)) return;
  mobileRegistration ??= import("@solana-mobile/wallet-standard-mobile")
    .then(({ registerMwa, createDefaultAuthorizationCache }) => {
      registerMwa({
        appIdentity: { name: "Sonnely", uri: window.location.origin, icon: "/brand/sonnely-crimson-192.png" },
        chains: ["solana:mainnet", "solana:devnet"],
        authorizationCache: createDefaultAuthorizationCache(),
        chainSelector: {
          async select(chains) {
            const preferred = `solana:${await loadBillingCluster()}`;
            return chains.find((chain) => chain === preferred) ?? chains[0];
          },
        },
      });
    })
    .catch(() => {
      mobileRegistration = undefined;
    });
}

if (typeof window !== "undefined") registerMobileWallet();
