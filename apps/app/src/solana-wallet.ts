// spec/app/teams.md, "An owner or admin can invite; only an owner may offer admin"; spec/app/session.md, "A challenge binds one wallet, site and expiry"
import bs58 from "bs58";

export type SolanaWalletAddress = string & { readonly __brand: "SolanaWalletAddress" };

export const solanaWalletAddressError = "Enter a valid Solana wallet address.";

/** @throws {never} */
export function isSolanaWalletAddress(input: unknown): input is SolanaWalletAddress {
  if (typeof input !== "string" || input.length < 32 || input.length > 44) return false;
  try {
    return bs58.decode(input).length === 32;
  } catch {
    return false;
  }
}
