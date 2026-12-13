import "server-only";

import { cookies } from "next/headers";

import {
  JOB_TICKET_COOKIE,
  jobTicketCookieOptions,
  claimGuestJobs,
  fresherJob,
  readTicketJobs,
  removeJobTicket,
  resolveJob,
  upsertJobTicket,
  type TicketJob,
} from "./job-ticket";
import { canAccessJob } from "./ownership";
import { readStore, updateStore, type Job } from "./store";
import { readViewer } from "./viewer";

function falKey(): string | null {
  const value = process.env.FAL_KEY?.trim();
  return value ? value : null;
}

async function ticketToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(JOB_TICKET_COOKIE)?.value ?? null;
}

function viewerShape(viewer: { sid: string | null; user: { id: string } | null }) {
  return { sid: viewer.sid, userId: viewer.user?.id ?? null };
}

async function persistJobs(jobs: TicketJob[]): Promise<void> {
  if (jobs.length === 0) return;
  await updateStore((draft) => {
    for (const job of jobs) {
      const index = draft.jobs.findIndex((item) => item.id === job.id);
      if (index === -1) draft.jobs.push(job);
      else draft.jobs[index] = fresherJob(draft.jobs[index], job);
    }
  });
}

function withoutStaleTrialMark(job: TicketJob, pool: readonly TicketJob[], userId: string | null): TicketJob {
  if (!userId || job.userId !== userId || job.mode !== "trial_photo" || !job.watermark) return job;
  const alreadyClean = pool.some(
    (item) => item.id !== job.id && item.userId === userId && item.mode === "trial_photo" && !item.watermark,
  );
  if (alreadyClean) return job;
  return { ...job, watermark: false };
}

/** Read one job from this instance, or from the signed cookie when the local store does not have it. */
export async function loadJobForViewer(jobId: string): Promise<Job | null> {
  const viewer = await readViewer();
  const shape = viewerShape(viewer);
  const token = await ticketToken();
  const key = falKey();
  const localJobs = readStore().jobs;
  const ticketJobs = token && key ? (readTicketJobs(token, key) ?? []) : [];
  const resolved = resolveJob({
    localJobs,
    token,
    falKey: key,
    viewer: shape,
    jobId,
  });
  if (!resolved) return null;
  const job = withoutStaleTrialMark(resolved.job, [...localJobs, ...ticketJobs], shape.userId);
  const changed = job !== resolved.job;
  if (resolved.persist || changed) {
    try {
      await persistJobs([job]);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "job seed failed");
    }
  }
  if (changed) await rememberJob(job);
  return job;
}

export async function loadJobsForViewer(): Promise<Job[]> {
  const viewer = await readViewer();
  const shape = viewerShape(viewer);
  const token = await ticketToken();
  const key = falKey();
  const localJobs = readStore().jobs;
  const ticketJobs = token && key ? (readTicketJobs(token, key) ?? []) : [];
  const ids = new Set<string>();
  for (const job of localJobs) {
    if (canAccessJob(job, shape)) ids.add(job.id);
  }
  for (const job of ticketJobs) {
    if (canAccessJob(job, shape)) ids.add(job.id);
  }

  const visible: Job[] = [];
  const pending: TicketJob[] = [];
  const pool = [...localJobs, ...ticketJobs];
  for (const id of ids) {
    const resolved = resolveJob({ localJobs, token, falKey: key, viewer: shape, jobId: id });
    if (!resolved) continue;
    const shown = withoutStaleTrialMark(resolved.job, pool, shape.userId);
    if (shown !== resolved.job) {
      const index = pool.findIndex((item) => item.id === shown.id);
      if (index >= 0) pool[index] = shown;
    }
    visible.push(shown);
    if (resolved.persist || shown !== resolved.job) pending.push(shown);
    if (shown !== resolved.job) {
      try {
        await rememberJob(shown);
      } catch (error) {
        console.error(error instanceof Error ? error.message : "job ticket update failed");
      }
    }
  }
  if (pending.length > 0) {
    try {
      await persistJobs(pending);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "job seed failed");
    }
  }
  return visible;
}

/** After sign-in, the new session can open the guest trial that lived only in the signed cookie. */
export async function claimGuestJobsOnTicket(
  previousSessionId: string,
  userId: string,
  alreadyClean = false,
): Promise<void> {
  const key = falKey();
  if (!key || !previousSessionId || !userId) return;
  const jar = await cookies();
  const existing = jar.get(JOB_TICKET_COOKIE)?.value ?? null;
  const next = claimGuestJobs(existing, previousSessionId, userId, key, Date.now(), alreadyClean);
  if (!next) return;
  jar.set(JOB_TICKET_COOKIE, next, jobTicketCookieOptions());
}

/** Remember the job for the next instance. The cookie holds metadata and fal URLs, never image bytes. */
export async function rememberJob(job: Job): Promise<void> {
  const key = falKey();
  if (!key) return;
  const jar = await cookies();
  const existing = jar.get(JOB_TICKET_COOKIE)?.value ?? null;
  const token = upsertJobTicket(existing, job, key);
  if (!token) return;
  jar.set(JOB_TICKET_COOKIE, token, jobTicketCookieOptions());
}

export async function forgetJob(jobId: string): Promise<void> {
  const key = falKey();
  if (!key) return;
  const jar = await cookies();
  const existing = jar.get(JOB_TICKET_COOKIE)?.value ?? null;
  const next = removeJobTicket(existing, jobId, key);
  if (next === null) return;
  if (next === "") {
    jar.set(JOB_TICKET_COOKIE, "", { ...jobTicketCookieOptions(), maxAge: 0 });
    return;
  }
  jar.set(JOB_TICKET_COOKIE, next, jobTicketCookieOptions());
}
