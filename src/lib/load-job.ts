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

/** Read one job from this instance, or from the signed cookie when the local store does not have it. */
export async function loadJobForViewer(jobId: string): Promise<Job | null> {
  const viewer = await readViewer();
  const shape = viewerShape(viewer);
  const token = await ticketToken();
  const key = falKey();
  const resolved = resolveJob({
    localJobs: readStore().jobs,
    token,
    falKey: key,
    viewer: shape,
    jobId,
  });
  if (!resolved) return null;
  if (resolved.persist) {
    try {
      await persistJobs([resolved.job]);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "job seed failed");
    }
  }
  return resolved.job;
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
  for (const id of ids) {
    const resolved = resolveJob({ localJobs, token, falKey: key, viewer: shape, jobId: id });
    if (!resolved) continue;
    visible.push(resolved.job);
    if (resolved.persist) pending.push(resolved.job);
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
export async function claimGuestJobsOnTicket(previousSessionId: string, userId: string): Promise<void> {
  const key = falKey();
  if (!key || !previousSessionId || !userId) return;
  const jar = await cookies();
  const existing = jar.get(JOB_TICKET_COOKIE)?.value ?? null;
  const next = claimGuestJobs(existing, previousSessionId, userId, key);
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
