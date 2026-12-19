import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { hashSessionId } from "../src/lib/password.ts";
import type { StoreData } from "../src/lib/store.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const JOB_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SHOT_IDS = [
  "cccccccc-cccc-4ccc-8ccc-cccccccccc00",
  "cccccccc-cccc-4ccc-8ccc-cccccccccc01",
  "cccccccc-cccc-4ccc-8ccc-cccccccccc02",
  "cccccccc-cccc-4ccc-8ccc-cccccccccc03",
  "cccccccc-cccc-4ccc-8ccc-cccccccccc04",
  "cccccccc-cccc-4ccc-8ccc-cccccccccc05",
] as const;

/** 1×1 JPEG so the result page can serve a stored frame. */
const TINY_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/aAAgBAQABPxD/2Q==",
  "base64",
);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(url: string, timeoutMs: number) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url, { redirect: "manual" });
      if (response.status > 0) return response;
    } catch {
      // Server is still starting.
    }
    await sleep(250);
  }
  throw new Error(`server did not start: ${url}`);
}

function cookieHeader(response: Response): string {
  const cookies = response.headers.getSetCookie?.() ?? [];
  return cookies.map((item) => item.split(";")[0]).join("; ");
}

function sidFromCookie(cookie: string): string {
  const match = cookie.match(/(?:^|;\s*)sid=([^;]+)/);
  if (!match?.[1]) throw new Error("sid cookie missing");
  return match[1];
}

async function freePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("no free port"));
        return;
      }
      const port = address.port;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
    server.on("error", reject);
  });
}

function writeReadyShot(dataDir: string, shotId: string) {
  const dir = path.join(dataDir, "jobs", JOB_ID, "shots");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${shotId}.jpg`), TINY_JPEG);
  writeFileSync(path.join(dir, `${shotId}.mime`), "image/jpeg");
}

function queuedShoot(sessionId: string, readyCount: number): StoreData {
  const titles = ["У окна", "В пиджаке", "На улице", "В свитере", "Крупный план", "Вечер"];
  const templateShotIds = ["window", "jacket", "street", "sweater", "close", "evening"];
  return {
    users: [],
    sessions: [{ id: sessionId, userId: null, createdAt: "2026-12-19T10:00:00.000Z" }],
    jobs: [
      {
        id: JOB_ID,
        sessionId,
        userId: null,
        templateSlug: "muzhskoy-den",
        templateTitle: "Один день",
        mode: "paid_photoshoot",
        status: "queued",
        tokensCharged: 60,
        watermark: false,
        editsUsed: 0,
        shots: titles.map((title, index) => ({
          id: SHOT_IDS[index] ?? SHOT_IDS[0],
          templateShotId: templateShotIds[index] ?? "window",
          title,
          seed: index + 1,
          ...(index < readyCount ? { ready: true } : {}),
        })),
        sourceFiles: [],
        createdAt: new Date().toISOString(),
        provider: "fal",
        falModel: "nano-banana-2",
        lockUntil: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        lockedShotId: SHOT_IDS[Math.min(readyCount, SHOT_IDS.length - 1)],
      },
    ],
  };
}

function shotSrc(shotId: string): RegExp {
  return new RegExp(`/api/jobs/${JOB_ID}/shots/${shotId}`);
}

test("очередь фотосессии отдаёт уже готовые кадры, а новый готовый кадр виден без ожидания всей сборки", async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "mojkadr-result-frames-"));
  const port = await freePort();
  const child: ChildProcess = spawn("npx", ["next", "dev", "--port", String(port), "--hostname", "127.0.0.1"], {
    cwd: root,
    env: {
      ...process.env,
      MOJKADR_DATA_DIR: dataDir,
      DATABASE_URL: "",
      IMAGE_PROVIDER: "fal",
      FAL_KEY: "",
      NODE_ENV: "development",
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  t.after(() => {
    if (!child.pid) return;
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  });

  const origin = `http://127.0.0.1:${port}`;
  const boot = await waitFor(`${origin}/login`, 60_000);
  const cookie = cookieHeader(boot);
  const sidHash = hashSessionId(sidFromCookie(cookie));

  writeReadyShot(dataDir, SHOT_IDS[0]);
  writeReadyShot(dataDir, SHOT_IDS[1]);
  writeFileSync(path.join(dataDir, "store.json"), JSON.stringify(queuedShoot(sidHash, 2), null, 2));

  let page = await fetch(`${origin}/g/${JOB_ID}`, { headers: { Cookie: cookie } });
  for (let attempt = 0; attempt < 8 && page.status !== 200; attempt += 1) {
    await sleep(400);
    page = await fetch(`${origin}/g/${JOB_ID}`, { headers: { Cookie: cookie } });
  }
  assert.equal(page.status, 200);
  const opened = await page.text();
  assert.match(opened, shotSrc(SHOT_IDS[0]));
  assert.match(opened, shotSrc(SHOT_IDS[1]));
  assert.doesNotMatch(opened, shotSrc(SHOT_IDS[2]));
  assert.match(opened, /Сейчас 2 из 6/);
  assert.match(opened, /Готово 2 из 6/);

  writeReadyShot(dataDir, SHOT_IDS[2]);
  writeFileSync(path.join(dataDir, "store.json"), JSON.stringify(queuedShoot(sidHash, 3), null, 2));

  const poll = await fetch(`${origin}/api/jobs/${JOB_ID}/generate`, {
    method: "POST",
    headers: { Origin: origin, Cookie: cookie },
  });
  const payload = (await poll.json()) as { status?: string; done?: number };
  assert.equal(poll.status, 200);
  assert.equal(payload.status, "queued");
  assert.equal(payload.done, 3);

  const refreshed = await fetch(`${origin}/g/${JOB_ID}`, { headers: { Cookie: cookie } });
  assert.equal(refreshed.status, 200);
  const afterReady = await refreshed.text();
  assert.match(afterReady, shotSrc(SHOT_IDS[0]));
  assert.match(afterReady, shotSrc(SHOT_IDS[1]));
  assert.match(afterReady, shotSrc(SHOT_IDS[2]));
  assert.match(afterReady, /Сейчас 3 из 6/);
});
