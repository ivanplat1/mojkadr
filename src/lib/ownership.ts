export function canAccessJob(
  job: { sessionId: string; userId: string | null },
  viewer: { sid: string | null; userId: string | null },
): boolean {
  if (job.userId !== null) {
    return viewer.userId === job.userId;
  }
  return Boolean(viewer.sid && job.sessionId === viewer.sid);
}
