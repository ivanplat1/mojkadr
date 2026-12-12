import { createHash, timingSafeEqual } from "node:crypto";

import type { TokenPack } from "./pricing";
import { STUB_PACK_SITE_LIMIT } from "./spend-guards";

export function passwordsMatch(input: string, expected: string): boolean {
  if (!expected) return false;
  const left = createHash("sha256").update(input).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export function creditStubPack(
  user: { tokens: number; stubPacks?: string[] },
  pack: Pick<TokenPack, "id" | "tokens" | "title">,
  siteGrants: string[],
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
  siteGrants.push(pack.id);
  user.tokens += pack.tokens;
  return { status: 200, message: `На балансе ${user.tokens} токенов.` };
}
