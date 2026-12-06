// spec/app/admin/index.md, "What the admin reads elsewhere"
import { browserJson } from "../../browser-transport.vibe";
import { useSession as useCookieSession } from "../../session.ts";
import { useRemote } from "../../remote.ts";
import { apiErrorMessage } from "../../api-error.ts";

export function useAdmin() {
  return useRemote("admin");
}

export function useSession() {
  return useCookieSession();
}

export async function revokeCustomerKey(command: { account: string; id: string }): Promise<void> {
  const response = await browserJson("/api/admin/revoke-key", { method: "POST", value: command });
  if (response.ok) return;
  throw new Error(apiErrorMessage(response.value) ?? "The key could not be revoked.");
}
