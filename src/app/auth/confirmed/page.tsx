import type { Metadata } from "next";
import Link from "next/link";

import { confirmedScreen, generatedFreePhoto } from "@/lib/confirmed";
import { loadJobsForViewer } from "@/lib/load-job";

export const metadata: Metadata = { title: "Почта подтверждена" };

type Props = { searchParams: Promise<{ status?: string; gift?: string }> };

export default async function ConfirmedPage({ searchParams }: Props) {
  const params = await searchParams;
  const status = params.status === "ok" || params.status === "taken" ? params.status : "bad";
  const freePhoto = status === "ok" ? generatedFreePhoto(await loadJobsForViewer()) : false;
  const screen = confirmedScreen({ status, gift: params.gift, freePhoto });

  return (
    <div className="container auth-wrap">
      <div className="auth-card">
        <p className="page-eyebrow">Аккаунт МойКадр</p>
        <h1 className="display-title" style={{ fontSize: "2rem", marginBottom: 10 }}>
          {screen.title}
        </h1>
        <p className="muted" style={{ marginTop: 0 }}>
          {screen.text}
        </p>
        <div className="action-bar" style={{ marginBottom: 0 }}>
          {screen.actions.map((action) => (
            <Link
              key={`${action.href}:${action.label}`}
              className={action.variant === "primary" ? "btn btn-rose btn-lg" : "btn btn-outline btn-lg"}
              href={action.href}
            >
              {action.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
