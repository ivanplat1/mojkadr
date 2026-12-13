import assert from "node:assert/strict";
import { test } from "node:test";

import {
  claimGuestJobs,
  fresherJob,
  packJobTickets,
  readPackedTicketJobs,
  readTicketJobs,
  resolveJob,
  signJobTicket,
  type TicketJob,
} from "../src/lib/job-ticket.ts";

const KEY = "test-fal-key";

function sampleJob(): TicketJob {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    sessionId: "a".repeat(64),
    userId: null,
    templateSlug: "svet-u-okna",
    templateTitle: "Свет у окна",
    mode: "trial_photo",
    status: "queued",
    tokensCharged: 0,
    watermark: true,
    editsUsed: 0,
    shots: [
      {
        id: "22222222-2222-4222-8222-222222222222",
        templateShotId: "window",
        title: "У окна",
        seed: 42,
        resultUrl: "https://v3.fal.media/files/shot.jpg",
      },
    ],
    sourceFiles: [{ name: "face.jpg", type: "image/jpeg", size: 128 }],
    sourceUrls: ["https://v3.fal.media/files/source.jpg"],
    createdAt: "2026-12-12T11:00:00.000Z",
    provider: "fal",
    falModel: "nano-banana",
  };
}

test("платный кадр не вытесняет пробный из сохранённой галереи", () => {
  const url = `https://v3.fal.media/files/rabbit/${"a".repeat(80)}.jpg`;
  const trial = sampleJob();
  trial.userId = "33333333-3333-4333-8333-333333333333";
  trial.status = "ready";
  trial.editsUsed = 2;
  trial.shots = [0, 1, 2].map((index) => ({
    id: `22222222-2222-4222-8222-22222222222${index}`,
    templateShotId: "window",
    title: `У окна · ${index + 1}`,
    seed: 40 + index,
    ready: true,
    resultUrl: url,
    falRequestId: "764cabcf-b745-4b3e-ae38-1200304cf45b",
    falSubmittedAt: "2026-12-12T12:00:00.000Z",
  }));
  trial.sourceUrls = [url, url];
  const paid = sampleJob();
  paid.id = "44444444-4444-4444-8444-444444444444";
  paid.userId = trial.userId;
  paid.mode = "paid_photo";
  paid.status = "ready";
  paid.watermark = false;
  paid.tokensCharged = 10;
  paid.shots[0].resultUrl = url;
  paid.sourceUrls = [url];

  const single = signJobTicket([paid, trial], KEY);
  assert.equal(readTicketJobs(single, KEY)?.some((job) => job.mode === "trial_photo"), false);

  const chunks = packJobTickets([paid, trial], KEY);
  const kept = readPackedTicketJobs(chunks, KEY);
  assert.equal(kept.some((job) => job.mode === "paid_photo"), true);
  assert.equal(kept.some((job) => job.mode === "trial_photo"), true);
  assert.equal(kept.find((job) => job.mode === "trial_photo")?.shots.length, 3);
});

test("уточнения к кадру сохраняются в билете и не раздувают пожелание", () => {
  const job = sampleJob();
  job.refine = { age: 40, smooth: true, wish: "Без очков" };
  const read = readTicketJobs(signJobTicket([job], KEY), KEY);
  assert.equal(read?.[0]?.refine?.age, 40);
  assert.equal(read?.[0]?.refine?.smooth, true);
  assert.equal(read?.[0]?.refine?.wish, "Без очков");

  const bloated = sampleJob();
  bloated.refine = { smooth: false, wish: "а".repeat(121) };
  assert.equal(readTicketJobs(signJobTicket([bloated], KEY), KEY)?.length ?? 0, 0);
  const childAge = sampleJob();
  childAge.refine = { age: 8, smooth: false };
  assert.equal(readTicketJobs(signJobTicket([childAge], KEY), KEY)?.length ?? 0, 0);
});

test("задание без локальной копии читается из подписанного билета, подделка отклоняется", () => {
  const job = sampleJob();
  const bytes = "IMAGEBYTES".repeat(40);
  const token = signJobTicket([{ ...job, bytes } as TicketJob], KEY);
  const viewer = { sid: job.sessionId, userId: null };
  const resolved = resolveJob({
    localJobs: [],
    token,
    falKey: KEY,
    viewer,
    jobId: job.id,
  });

  assert.ok(resolved);
  assert.equal(resolved.persist, true);
  assert.equal(resolved.job.id, job.id);
  assert.equal(resolved.job.sessionId, job.sessionId);
  assert.equal(resolved.job.sourceUrls?.[0], "https://v3.fal.media/files/source.jpg");
  assert.equal(resolved.job.shots[0]?.resultUrl, "https://v3.fal.media/files/shot.jpg");
  assert.equal(token.includes(KEY), false);
  assert.equal(token.includes(bytes), false);

  const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
  assert.equal(
    resolveJob({ localJobs: [], token: tampered, falKey: KEY, viewer, jobId: job.id }),
    null,
  );

  const otherSession = resolveJob({
    localJobs: [],
    token,
    falKey: KEY,
    viewer: { sid: "b".repeat(64), userId: null },
    jobId: job.id,
  });
  assert.equal(otherSession, null);
});

test("старая гостевая сессия не открывает кадр, уже привязанный к аккаунту", () => {
  const owned = sampleJob();
  owned.userId = "user-1";
  const guestCopy = sampleJob();
  const token = signJobTicket([guestCopy], KEY);
  const guest = { sid: owned.sessionId, userId: null };
  assert.equal(
    resolveJob({ localJobs: [owned], token, falKey: KEY, viewer: guest, jobId: owned.id }),
    null,
  );
  assert.equal(
    resolveJob({ localJobs: [], token: signJobTicket([owned], KEY), falKey: KEY, viewer: guest, jobId: owned.id }),
    null,
  );

  const owner = resolveJob({
    localJobs: [owned],
    token,
    falKey: KEY,
    viewer: { sid: "c".repeat(64), userId: "user-1" },
    jobId: owned.id,
  });
  assert.equal(owner?.job.userId, "user-1");
  assert.equal(owner?.job.id, owned.id);
});

test("после входа гостевой кадр открывается новой сессии и не чужому", () => {
  const guest = sampleJob();
  const userId = "33333333-3333-4333-8333-333333333333";
  const token = signJobTicket([guest], KEY);
  const claimed = claimGuestJobs(token, guest.sessionId, userId, KEY);
  assert.ok(claimed);
  const owner = { sid: "c".repeat(64), userId };
  const opened = resolveJob({
    localJobs: [guest],
    token: claimed,
    falKey: KEY,
    viewer: owner,
    jobId: guest.id,
  });
  assert.equal(opened?.job.userId, userId);
  assert.equal(opened?.job.watermark, false);
  assert.equal(opened?.persist, true);

  const stranger = resolveJob({
    localJobs: [],
    token: claimed,
    falKey: KEY,
    viewer: { sid: guest.sessionId, userId: null },
    jobId: guest.id,
  });
  assert.equal(stranger, null);
  assert.equal(claimGuestJobs(token, "b".repeat(64), userId, KEY), null);

  const repeat = claimGuestJobs(token, guest.sessionId, userId, KEY, Date.now(), true);
  assert.ok(repeat);
  assert.equal(readTicketJobs(repeat, KEY)?.[0]?.watermark, true);
});

test("номер запроса fal сохраняется и не стирается более старой копией", () => {
  const requestId = "764cabcf-b745-4b3e-ae38-1200304cf45b";
  const job = sampleJob();
  job.shots[0].falRequestId = requestId;
  job.shots[0].falSubmittedAt = "2026-12-12T12:00:00.000Z";
  const token = signJobTicket([job], KEY);
  const resolved = resolveJob({
    localJobs: [],
    token,
    falKey: KEY,
    viewer: { sid: job.sessionId, userId: null },
    jobId: job.id,
  });
  assert.equal(resolved?.job.shots[0]?.falRequestId, requestId);

  const older = sampleJob();
  older.shots[0].attempts = 1;
  const kept = fresherJob(older, job);
  assert.equal(kept.shots[0]?.falRequestId, requestId);
});

test("варианты одного кадра не вытесняют друг друга", () => {
  const first = sampleJob();
  first.shots[0].ready = true;
  first.shots[0].resultUrl = "https://v3.fal.media/files/one.jpg";
  const later = sampleJob();
  later.editsUsed = 2;
  later.shots = [
    { ...first.shots[0] },
    {
      id: "44444444-4444-4444-8444-444444444444",
      templateShotId: "window",
      title: "Вариант 2",
      seed: 2,
      ready: true,
      resultUrl: "https://v3.fal.media/files/two.jpg",
    },
    {
      id: "55555555-5555-4555-8555-555555555555",
      templateShotId: "window",
      title: "Вариант 3",
      seed: 3,
      ready: true,
      resultUrl: "https://v3.fal.media/files/three.jpg",
    },
  ];
  const merged = fresherJob(first, later);
  assert.equal(merged.shots.length, 3);
  assert.deepEqual(
    merged.shots.map((shot) => shot.resultUrl),
    [
      "https://v3.fal.media/files/one.jpg",
      "https://v3.fal.media/files/two.jpg",
      "https://v3.fal.media/files/three.jpg",
    ],
  );
  const token = signJobTicket([merged], KEY);
  assert.equal(readTicketJobs(token, KEY)?.[0]?.shots.length, 3);
});

test("удалённый кадр не возвращается из старой копии", () => {
  const full = sampleJob();
  full.shots.push({
    id: "44444444-4444-4444-8444-444444444444",
    templateShotId: "window",
    title: "Вариант 2",
    seed: 2,
    ready: true,
    resultUrl: "https://v3.fal.media/files/two.jpg",
  });
  const trimmed: TicketJob = { ...full, shots: [full.shots[0]], shotsRev: 1 };
  const kept = fresherJob(full, trimmed);
  assert.equal(kept.shots.length, 1);
  assert.equal(kept.shots[0]?.id, full.shots[0]?.id);
  assert.equal(kept.shotsRev, 1);
  const again = fresherJob(kept, full);
  assert.equal(again.shots.length, 1);
  assert.equal(again.shotsRev, 1);
  const token = signJobTicket([trimmed], KEY);
  assert.equal(readTicketJobs(token, KEY)?.[0]?.shotsRev, 1);
  assert.equal(readTicketJobs(token, KEY)?.[0]?.shots.length, 1);
});
