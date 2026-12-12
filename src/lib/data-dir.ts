import "server-only";

import os from "node:os";
import path from "node:path";

import { directoryIsWritable, isInside, selectWritableDataDir } from "./data-dir-select";

export { preparePrivateDir } from "./data-dir-select";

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

/** Candidates in preference order. Later ones are locations a host keeps for the process. */
function dataDirCandidates(): string[] {
  const fromEnv = process.env.MOJKADR_DATA_DIR?.trim() || null;
  return [fromEnv, safeHomeDir(), runtimeDataDir(), safeTmpDir(), "/tmp/mojkadr", "/var/tmp/mojkadr", "/dev/shm/mojkadr"].filter(
    (value): value is string => Boolean(value),
  );
}

let cached: string | undefined;

/**
 * Runtime data lives outside the app tree so the host cannot serve it as a static file.
 * The first preference this process can write is the one that is used.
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
