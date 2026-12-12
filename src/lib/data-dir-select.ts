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

/**
 * `MOJKADR_DATA_DIR`, then directories processes on one machine can share,
 * then per-process temp dirs. A private temp dir is not chosen while a shared one is writable.
 */
export function preferSharedDataDirs(input: {
  envDir?: string | null;
  sharedDirs: readonly (string | null | undefined)[];
  privateDirs: readonly (string | null | undefined)[];
}): string[] {
  const ordered: string[] = [];
  const push = (value: string | null | undefined) => {
    if (!value?.trim()) return;
    ordered.push(value);
  };
  push(input.envDir);
  for (const dir of input.sharedDirs) push(dir);
  for (const dir of input.privateDirs) push(dir);
  return ordered;
}

/** Matches the store write: create the directory, write a file, then rename it. chmod is optional. */
export function directoryIsWritable(dir: string): boolean {
  const probe = path.join(dir, `.write-probe-${process.pid}-${Math.random().toString(16).slice(2)}`);
  const renamed = `${probe}.moved`;
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(probe, "1");
    fs.renameSync(probe, renamed);
    try {
      fs.chmodSync(dir, 0o700);
      fs.chmodSync(renamed, 0o600);
    } catch {
      // A failed chmod must not hide a directory that accepted the write.
    }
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

/** Write a file. A host that rejects chmod can still keep the bytes. */
export function writePrivateFile(file: string, data: string | Buffer): void {
  try {
    fs.writeFileSync(file, data, { mode: 0o600 });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "EPERM" && code !== "EACCES") throw error;
    fs.writeFileSync(file, data);
  }
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // A failed chmod must not abort the save.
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
