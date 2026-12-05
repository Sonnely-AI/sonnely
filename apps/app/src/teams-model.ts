// spec/app/teams.md, "Solana wallet syntax is parsed outside the model"
import { opaque } from "../gen/app__teams.ts";
import { isSolanaWalletAddress } from "./solana-wallet.ts";

opaque.solanaWallet = isSolanaWalletAddress;
