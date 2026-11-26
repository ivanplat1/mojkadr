import { randomInt } from "node:crypto";

import { NextResponse } from "next/server";

import { editErrorMessage } from "@/lib/messages";
import { canAccessJob } from "@/lib/ownership";
import { decideEdit } from "@/lib/policy";
import { updateStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  const { id } = await context.params;
  const viewer = await readViewer();

  try {
    const result = await updateStore((draft) => {
      const job = draft.jobs.find((item) => item.id === id);
      if (!job || !canAccessJob(job, { sid: viewer.sid, userId: viewer.user?.id ?? null })) {
        return { status: 404 as const, message: "Результат не найден." };
      }
      const decision = decideEdit(job);
      if (!decision.ok) {
        return { status: 400 as const, message: editErrorMessage(decision.reason) };
      }
      const shot = job.shots[0];
      if (!shot) return { status: 500 as const, message: "У пробного фото нет кадра." };
      shot.seed = randomInt(1, 1_000_000_000);
      job.editsUsed += 1;
      return { status: 200 as const, message: "Готово." };
    });
    return NextResponse.json({ message: result.message }, { status: result.status });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ message: "Не получилось собрать новый вариант." }, { status: 500 });
  }
}
