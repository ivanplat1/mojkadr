import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  GENERATE_GLOBAL_RATE_LIMIT,
  GENERATE_POLL_MS,
  GENERATE_POLLS_PER_WINDOW,
  GENERATE_RATE_LIMIT,
  GENERATE_RATE_WINDOW_MS,
} from "../src/lib/generate-rate.ts";
import { hashSessionId } from "../src/lib/password.ts";
import type { StoreData } from "../src/lib/store.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const JOB_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LIMIT_MESSAGE = "Превышен лимит запросов. Попробуйте чуть позже.";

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

function queuedShoot(sessionId: string, readyCount: number, provider: "mock" | "fal"): StoreData {
  const shots = ["У окна", "В пиджаке", "На улице", "В свитере", "Крупный план", "Вечер"].map((title, index) => ({
    id: `cccccccc-cccc-4ccc-8ccc-cccccccccc0${index}`,
    templateShotId: ["window", "jacket", "street", "sweater", "close", "evening"][index] ?? "window",
    title,
    seed: index + 1,
    ...(index < readyCount
      ? { ready: true, resultUrl: `https://fal.media/files/ready-${index}.jpg` }
      : {}),
  }));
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
        shots,
        sourceFiles: [],
        createdAt: "2026-12-19T10:00:00.000Z",
        provider,
        ...(provider === "fal" ? { falModel: "nano-banana-2" as const } : {}),
      },
    ],
  };
}

test("лимит опроса generate покрывает обычное ожидание и не снимает защиту", () => {
  assert.equal(GENERATE_POLL_MS, 1_200);
  assert.equal(GENERATE_RATE_WINDOW_MS, 10 * 60 * 1000);
  assert.ok(GENERATE_POLLS_PER_WINDOW > 40);
  assert.ok(GENERATE_RATE_LIMIT > GENERATE_POLLS_PER_WINDOW);
  assert.ok(GENERATE_GLOBAL_RATE_LIMIT > GENERATE_RATE_LIMIT);
  assert.ok(Number.isFinite(GENERATE_RATE_LIMIT) && GENERATE_RATE_LIMIT < 10_000);
  assert.ok(Number.isFinite(GENERATE_GLOBAL_RATE_LIMIT) && GENERATE_GLOBAL_RATE_LIMIT < 50_000);
});

test("повторный опрос одной задачи не показывает ложный лимит, после обновления видны готовые кадры", async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "mojkadr-generate-poll-"));
  const port = await freePort();
  const child: ChildProcess = spawn("npx", ["next", "dev", "--port", String(port), "--hostname", "127.0.0.1"], {
    cwd: root,
    env: {
      ...process.env,
      MOJKADR_DATA_DIR: dataDir,
      DATABASE_URL: "",
      IMAGE_PROVIDER: "mock",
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
  writeFileSync(path.join(dataDir, "store.json"), JSON.stringify(queuedShoot(sidHash, 2, "fal"), null, 2));

  let page = await fetch(`${origin}/g/${JOB_ID}`, { headers: { Cookie: cookie } });
  for (let attempt = 0; attempt < 8 && page.status !== 200; attempt += 1) {
    await sleep(400);
    page = await fetch(`${origin}/g/${JOB_ID}`, { headers: { Cookie: cookie } });
  }
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Сейчас 2 из 6/);
  assert.doesNotMatch(html, /Сейчас 0 из 6/);
  assert.match(html, /Готово 2 из 6/);

  writeFileSync(path.join(dataDir, "store.json"), JSON.stringify(queuedShoot(sidHash, 2, "mock"), null, 2));

  const headers = { Origin: origin, Cookie: cookie };
  for (let i = 0; i < 50; i += 1) {
    const response = await fetch(`${origin}/api/jobs/${JOB_ID}/generate`, { method: "POST", headers });
    const payload = (await response.json()) as { status?: string; message?: string };
    assert.equal(response.status, 200, `poll ${i + 1} status`);
    assert.equal(payload.status, "ready");
    assert.equal(payload.message, undefined);
  }

  writeFileSync(
    path.join(dataDir, "rate-limits.json"),
    JSON.stringify({
      [`generate:sid:${sidHash}`]: { count: GENERATE_RATE_LIMIT, resetAt: Date.now() + GENERATE_RATE_WINDOW_MS },
      "generate:__global__": { count: 50, resetAt: Date.now() + GENERATE_RATE_WINDOW_MS },
    }),
  );
  const limited = await fetch(`${origin}/api/jobs/${JOB_ID}/generate`, { method: "POST", headers });
  const limitedPayload = (await limited.json()) as { message?: string };
  assert.equal(limited.status, 429);
  assert.equal(limitedPayload.message, LIMIT_MESSAGE);
});
