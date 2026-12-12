import "server-only";

import os from "node:os";
import path from "node:path";

import { directoryIsWritable, isInside, preferSharedDataDirs, selectWritableDataDir } from "./data-dir-select";

export { preparePrivateDir, writePrivateFile } from "./data-dir-select";

function safeHomeDir(): string | null {
  try {
    const home = os.homedir().trim();
    return home ? path.join(home, ".mojkadr") : null;
  } catch {
    return null;
  }
}

function safeTmpDir(): string | null {
  try {
    return path.join(os.tmpdir(), "mojkadr");
  } catch {
    return null;
  }
}

function runtimeDataDir(): string | null {
  const runtime = process.env.XDG_RUNTIME_DIR?.trim();
  return runtime ? path.join(runtime, "mojkadr") : null;
}

/**
 * Shared locations first. Runtime and process temp dirs are a last resort:
 * each instance of a published host has its own copy of those.
 */
function dataDirCandidates(): string[] {
  return preferSharedDataDirs({
    envDir: process.env.MOJKADR_DATA_DIR,
    sharedDirs: [safeHomeDir(), "/var/tmp/mojkadr", "/tmp/mojkadr"],
    privateDirs: [runtimeDataDir(), safeTmpDir(), "/dev/shm/mojkadr"],
  });
}

let cached: string | undefined;

/**
 * Runtime data lives outside the app tree so the host cannot serve it as a static file.
 * Every call in this process uses the same directory: `MOJKADR_DATA_DIR` when it is set,
 * otherwise the first shared directory this process can write.
 */
export function appDataDir(): string {
  if (cached) return cached;

  const candidates = dataDirCandidates();
  const chosen = selectWritableDataDir(candidates, process.cwd(), directoryIsWritable);
  if (chosen) {
    cached = chosen;
    return cached;
  }

  const root = path.resolve(process.cwd());
  const fallback = candidates.map((value) => path.resolve(value)).find((value) => !isInside(value, root));
  cached = fallback ?? path.resolve("/tmp/mojkadr");
  return cached;
}
