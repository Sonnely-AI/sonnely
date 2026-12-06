import { Schema } from "effect";
import { generateKeyPairSigner } from "@solana/kit";
import { sessionDigest } from "../src/api/session/signin.ts";

const decodeChallenge = Schema.decodeUnknownSync(Schema.Struct({ message: Schema.String }));

function responseCookie(response: Response, name: string) {
  const cookie = response.headers.getSetCookie().find((row) => row.startsWith(`${name}=`))?.split(";")[0];
  if (!cookie) throw new Error(`Expected ${name} cookie`);
  return cookie;
}

export async function signIn(origin: string) {
  const signer = await generateKeyPairSigner();
  const challenge = await fetch(`${origin}/api/session/challenge`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ wallet: signer.address }),
  });
  if (challenge.status !== 200) throw new Error(`Challenge refused with ${challenge.status}`);
  const { message } = decodeChallenge(await challenge.json());
  const [signed] = await signer.signMessages([{ content: new TextEncoder().encode(message), signatures: {} }]);
  const signature = signed?.[signer.address];
  if (!signature) throw new Error("Expected a signed challenge");
  const verified = await fetch(`${origin}/api/session/verify`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie: responseCookie(challenge, "sonnely_challenge") },
    body: JSON.stringify({ wallet: signer.address, signature: [...signature] }),
  });
  if (verified.status !== 200) throw new Error(`Verify refused with ${verified.status}`);
  const cookie = responseCookie(verified, "sonnely_session");
  const token = cookie.slice("sonnely_session=".length);
  return { wallet: signer.address, cookie, digest: sessionDigest(token) };
}
