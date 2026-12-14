import type { LookStat } from "./catalog-edit";
import type { Audience, TemplateKind } from "./templates";

export type ModeratorLookItem = {
  slug: string;
  title: string;
  kind: TemplateKind;
  audience: Audience;
  gender?: "male" | "female";
  trend: boolean;
  shotCount: number;
  catalogIndex: number;
  jobs: number;
  users: number;
  photos: number;
  addedAt: string | null;
  changedAt: string | null;
};

export type ModeratorSort = "catalog" | "jobs" | "users" | "added" | "changed";

export function emptyLookStat(): LookStat {
  return { jobs: 0, photos: 0, users: 0, guestJobs: 0, guestPhotos: 0 };
}

export function filterModeratorLooks(
  items: ModeratorLookItem[],
  filters: {
    kind?: TemplateKind;
    audience?: Audience;
    gender?: "male" | "female";
    trend?: boolean;
  },
): ModeratorLookItem[] {
  return items.filter((item) => {
    if (filters.kind && item.kind !== filters.kind) return false;
    if (filters.audience && item.audience !== filters.audience) return false;
    if (filters.gender && item.gender !== filters.gender) return false;
    if (filters.trend && !item.trend) return false;
    return true;
  });
}

function timeValue(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function sortModeratorLooks(items: ModeratorLookItem[], sort: ModeratorSort): ModeratorLookItem[] {
  const copy = [...items];
  copy.sort((a, b) => {
    switch (sort) {
      case "jobs":
        return b.jobs - a.jobs || a.catalogIndex - b.catalogIndex;
      case "users":
        return b.users - a.users || a.catalogIndex - b.catalogIndex;
      case "added":
        // Looks without a DB timestamp fall back to catalog order (later in file = newer).
        return (
          timeValue(b.addedAt, 1_000_000 + b.catalogIndex) - timeValue(a.addedAt, 1_000_000 + a.catalogIndex) ||
          a.catalogIndex - b.catalogIndex
        );
      case "changed":
        return (
          timeValue(b.changedAt, b.catalogIndex) - timeValue(a.changedAt, a.catalogIndex) ||
          a.catalogIndex - b.catalogIndex
        );
      case "catalog":
      default:
        return a.catalogIndex - b.catalogIndex;
    }
  });
  return copy;
}
