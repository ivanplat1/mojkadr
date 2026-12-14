import "server-only";

import { passwordsMatch } from "./stub-checkout";

/** Read at runtime so a later secret is not frozen into the build. */
export function readAdminPassword(): string {
  const raw = process.env["ADMIN_PASSWORD"];
  if (typeof raw !== "string") return "";
  let text = raw.replace(/[\r\n]+/g, "").trim();
  if (text.length >= 2) {
    const quote = text[0];
    if ((quote === '"' || quote === "'") && text.endsWith(quote)) text = text.slice(1, -1).trim();
  }
  return text;
}

export function adminPasswordMatches(input: string): boolean {
  const expected = readAdminPassword();
  if (!expected) return false;
  return passwordsMatch(input, expected);
}
