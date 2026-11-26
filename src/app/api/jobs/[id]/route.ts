import { NextResponse } from "next/server";

import { canAccessJob } from "@/lib/ownership";
import { updateStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  const viewer = await readViewer();
  const removed = await updateStore((draft) => {
    const job = draft.jobs.find((item) => item.id === id);
    if (!job || !canAccessJob(job, { sid: viewer.sid, userId: viewer.user?.id ?? null })) {
      return false;
    }
    draft.jobs = draft.jobs.filter((item) => item.id !== id);
    return true;
  });

  if (!removed) {
    return NextResponse.json({ message: "Результат не найден." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
