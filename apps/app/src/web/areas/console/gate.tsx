import { Lock } from "lucide-react";
import { useConsoleShell } from "./frame.tsx";
import { useBillingCluster, WalletControl } from "../../shell/wallet.tsx";

export function SignInGate({ message }: { message: string }) {
  const shell = useConsoleShell();
  const cluster = useBillingCluster();
  return (
    <div data-empty="" data-panel="" data-workspace-signin="" >
      <span data-empty-icon="" >
        <Lock size={20} aria-hidden />
      </span>
      <h2>Workspace sign-in</h2>
      <p>{message}</p>
      <WalletControl cluster={cluster} onSignIn={shell.signIn} onSignOut={shell.signOut} />
      <p data-caption="" >Signing in proves control of a Solana wallet. It never sends a transaction or moves funds.</p>
    </div>
  );
}
