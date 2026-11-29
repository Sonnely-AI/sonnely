// spec/app/admin/index.md, "What the admin reads elsewhere": the machines the admin
// views read and the session the operator signs in with.
import type { Registry } from "../../../../gen/app__admin.ts";
import { useSession as useCookieSession } from "../../session.ts";
import { useRemote } from "../../remote.ts";

export function useAdmin() {
  return useRemote<Registry>("admin");
}

export function useSession() {
  return useCookieSession();
}

export async function revokeCustomerKey(command: { account: string; id: string }): Promise<void> {
  const response = await fetch("/api/admin/revoke-key", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(command),
  });
  if (response.ok) return;
  const body: unknown = await response.json().catch(() => undefined);
  const reason = typeof body === "object" && body !== null && "error" in body ? body.error : undefined;
  throw new Error(typeof reason === "string" ? reason : "The key could not be revoked.");
}
