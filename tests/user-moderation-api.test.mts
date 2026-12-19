import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { hashPassword } from "../src/lib/password.ts";
import type { StoreData } from "../src/lib/store.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const ANNA = "11111111-1111-4111-8111-111111111111";
const BORIS = "22222222-2222-4222-8222-222222222222";
const ADMIN_PASSWORD = "moderator-test-pass";
const USER_PASSWORD = "password1";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(url: string, timeoutMs: number) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url, { redirect: "manual" });
      if (response.status > 0) return;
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

function readStore(dir: string): StoreData {
  return JSON.parse(readFileSync(path.join(dir, "store.json"), "utf8")) as StoreData;
}

test("API блокировки требует модератора и confirm, затем блокирует, открывает и удаляет", async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "mojkadr-moderation-"));
  const passwordHash = hashPassword(USER_PASSWORD);
  const seed: StoreData = {
    users: [
      {
        id: ANNA,
        email: "anna@example.com",
        passwordHash,
        tokens: 10,
        createdAt: "2026-12-02T10:00:00.000Z",
        emailVerifiedAt: "2026-12-02T10:00:00.000Z",
      },
      {
        id: BORIS,
        email: "boris@example.com",
        passwordHash,
        tokens: 10,
        createdAt: "2026-12-03T10:00:00.000Z",
        emailVerifiedAt: "2026-12-03T10:00:00.000Z",
      },
    ],
    sessions: [],
    jobs: [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        sessionId: "seed",
        userId: ANNA,
        templateSlug: "svet-u-okna",
        templateTitle: "Свет у окна",
        mode: "paid_photo",
        status: "ready",
        tokensCharged: 10,
        watermark: false,
        editsUsed: 0,
        shots: [],
        sourceFiles: [],
        createdAt: "2026-12-04T10:00:00.000Z",
      },
    ],
  };
  writeFileSync(path.join(dataDir, "store.json"), JSON.stringify(seed, null, 2));

  const port = 34567;
  const child: ChildProcess = spawn("npx", ["next", "dev", "--port", String(port), "--hostname", "127.0.0.1"], {
    cwd: root,
    env: {
      ...process.env,
      MOJKADR_DATA_DIR: dataDir,
      ADMIN_PASSWORD,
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
  await waitFor(`${origin}/login`, 60_000);

  const guest = await fetch(`${origin}/api/moderator/users/${ANNA}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ action: "block", confirm: true }),
  });
  assert.equal(guest.status, 401);
  assert.equal(readStore(dataDir).users.find((user) => user.id === ANNA)?.blockedAt, undefined);

  const login = await fetch(`${origin}/api/moderator/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  assert.equal(login.status, 200);
  const moderatorCookie = cookieHeader(login);
  assert.match(moderatorCookie, /mj_mod=/);

  const unconfirmed = await fetch(`${origin}/api/moderator/users/${ANNA}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Cookie: moderatorCookie },
    body: JSON.stringify({ action: "block" }),
  });
  assert.equal(unconfirmed.status, 400);
  assert.equal(readStore(dataDir).users.find((user) => user.id === ANNA)?.blockedAt, undefined);
  assert.equal(readStore(dataDir).users.length, 2);

  const blocked = await fetch(`${origin}/api/moderator/users/${ANNA}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Cookie: moderatorCookie },
    body: JSON.stringify({ action: "block", confirm: true }),
  });
  assert.equal(blocked.status, 200);
  assert.equal(typeof readStore(dataDir).users.find((user) => user.id === ANNA)?.blockedAt, "string");

  const blockedLogin = await fetch(`${origin}/api/auth/login`, {
    method: "POST",
    headers: { Origin: origin },
    body: (() => {
      const form = new FormData();
      form.set("mode", "login");
      form.set("email", "anna@example.com");
      form.set("password", USER_PASSWORD);
      return form;
    })(),
  });
  assert.equal(blockedLogin.status, 403);
  const blockedPayload = (await blockedLogin.json()) as { message?: string };
  assert.match(blockedPayload.message ?? "", /заблокирован/);

  const unconfirmedDelete = await fetch(`${origin}/api/moderator/users/${BORIS}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Cookie: moderatorCookie },
    body: JSON.stringify({ action: "delete", confirm: false }),
  });
  assert.equal(unconfirmedDelete.status, 400);
  assert.equal(readStore(dataDir).users.some((user) => user.id === BORIS), true);

  const opened = await fetch(`${origin}/api/moderator/users/${ANNA}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Cookie: moderatorCookie },
    body: JSON.stringify({ action: "unblock", confirm: true }),
  });
  assert.equal(opened.status, 200);
  assert.equal(readStore(dataDir).users.find((user) => user.id === ANNA)?.blockedAt, undefined);

  const removed = await fetch(`${origin}/api/moderator/users/${ANNA}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Cookie: moderatorCookie },
    body: JSON.stringify({ action: "delete", confirm: true }),
  });
  assert.equal(removed.status, 200);
  const after = readStore(dataDir);
  assert.equal(after.users.some((user) => user.id === ANNA), false);
  assert.equal(after.users.some((user) => user.email === "anna@example.com"), false);
  assert.equal(after.jobs[0]?.userId, ANNA);
  assert.equal(after.deletedUserIds?.includes(ANNA), true);
});
