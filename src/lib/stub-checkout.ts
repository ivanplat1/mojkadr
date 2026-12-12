import { createHash, timingSafeEqual } from "node:crypto";

import type { TokenPack } from "./pricing";

export function passwordsMatch(input: string, expected: string): boolean {
  if (!expected) return false;
  const left = createHash("sha256").update(input).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export function creditStubPack(
  user: { tokens: number; stubPacks?: string[] },
  pack: Pick<TokenPack, "id" | "tokens" | "title">,
): { status: 200 | 409; message: string } {
  const granted = user.stubPacks ?? [];
  if (granted.includes(pack.id)) {
    return {
      status: 409,
      message: `Пакет «${pack.title}» уже начислен. На балансе ${user.tokens} токенов.`,
    };
  }
  user.stubPacks = [...granted, pack.id];
  user.tokens += pack.tokens;
  return { status: 200, message: `На балансе ${user.tokens} токенов.` };
}
