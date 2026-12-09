import "server-only";

import os from "node:os";
import path from "node:path";

function isInside(child: string, parent: string): boolean {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

/** Runtime data lives outside the app tree so the host cannot serve it as a static file. */
export function appDataDir(): string {
  const appRoot = path.resolve(process.cwd());
  const fromEnv = process.env.MOJKADR_DATA_DIR?.trim();
  const candidates = [fromEnv, path.join(os.homedir(), ".mojkadr"), path.join(os.tmpdir(), "mojkadr")].filter(
    (value): value is string => Boolean(value),
  );

  for (const candidate of candidates) {
    const resolved = path.resolve(candidate);
    if (!isInside(resolved, appRoot)) return resolved;
  }

  return path.join(os.tmpdir(), "mojkadr");
}
