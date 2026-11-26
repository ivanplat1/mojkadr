export function canAccessJob(
  job: { sessionId: string; userId: string | null },
  viewer: { sid: string | null; userId: string | null },
): boolean {
  if (viewer.sid && job.sessionId === viewer.sid) return true;
  if (viewer.userId && job.userId === viewer.userId) return true;
  return false;
}
