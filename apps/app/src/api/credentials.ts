// spec/app/keys.md, "Endpoint scopes form a capability matrix"
import { createHash } from "node:crypto";

/** @throws {never} */
export function bearerTokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
