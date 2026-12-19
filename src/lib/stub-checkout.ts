import { createHash, timingSafeEqual } from "node:crypto";

import type { TokenPack } from "./pricing";
import { STUB_PACK_SITE_LIMIT } from "./spend-guards";

/** Read at runtime. A direct process.env.NAME is frozen into the build and ignores a later change. */
export function readStubCheckoutPassword(env: Record<string, string | undefined> = process.env): string {
  const raw = env["STUB_CHECKOUT_PASSWORD"];
  if (!raw) return "";
  let text = raw.replace(/[\r\n]+/g, "").trim();
  if (text.length >= 2) {
    const quote = text[0];
    if ((quote === '"' || quote === "'") && text.endsWith(quote)) text = text.slice(1, -1).trim();
  }
  return text;
}

export function passwordsMatch(input: string, expected: string): boolean {
  if (!expected) return false;
  const left = createHash("sha256").update(input).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export function creditStubPack(
  user: { tokens: number; stubPacks?: string[]; stubPackAt?: Record<string, string> },
  pack: Pick<TokenPack, "id" | "tokens" | "title">,
  siteGrants: string[],
  paidAt = new Date().toISOString(),
): { status: 200 | 403 | 409; message: string } {
  const granted = user.stubPacks ?? [];
  if (granted.includes(pack.id)) {
    return {
      status: 409,
      message: `Пакет «${pack.title}» уже начислен. На балансе ${user.tokens} токенов.`,
    };
  }
  if (siteGrants.filter((id) => id === pack.id).length >= STUB_PACK_SITE_LIMIT) {
    return {
      status: 403,
      message: `Пакет «${pack.title}» через заглушку уже выдан.`,
    };
  }
  user.stubPacks = [...granted, pack.id];
  user.stubPackAt = { ...(user.stubPackAt ?? {}), [pack.id]: paidAt };
  siteGrants.push(pack.id);
  user.tokens += pack.tokens;
  return { status: 200, message: `На балансе ${user.tokens} токенов.` };
}
