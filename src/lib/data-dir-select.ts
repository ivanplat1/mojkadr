import fs from "node:fs";
import path from "node:path";

/** True when `child` is the app root or a path inside it. */
export function isInside(child: string, parent: string): boolean {
  const relative = path.relative(parent, child);
  if (relative === "") return true;
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/**
 * First candidate that sits outside the served app and accepts a create/write/rename.
 * Published hosts often give the process a home or app directory it cannot write;
 * callers pass later candidates the host keeps for the process, such as its temp dir.
 */
export function selectWritableDataDir(
  candidates: readonly (string | null | undefined)[],
  appRoot: string,
  canWrite: (dir: string) => boolean,
): string | null {
  const root = path.resolve(appRoot);
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (!candidate?.trim()) continue;
    const resolved = path.resolve(candidate);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    if (isInside(resolved, root)) continue;
    try {
      if (!canWrite(resolved)) continue;
    } catch {
      continue;
    }
    return resolved;
  }
  return null;
}

/** Matches the store write: create the directory, write a private file, then rename it. */
export function directoryIsWritable(dir: string): boolean {
  const probe = path.join(dir, `.write-probe-${process.pid}-${Math.random().toString(16).slice(2)}`);
  const renamed = `${probe}.moved`;
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(probe, "1", { mode: 0o600 });
    fs.renameSync(probe, renamed);
    return true;
  } catch {
    return false;
  } finally {
    try {
      fs.rmSync(probe, { force: true });
      fs.rmSync(renamed, { force: true });
    } catch {
      // Cleanup must not hide the writability result.
    }
  }
}

/** Create a private directory. A host that rejects chmod can still store the file. */
export function preparePrivateDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(dir, 0o700);
  } catch {
    // Published sandboxes often allow the write and then reject chmod with EPERM.
  }
}
