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
export type ModeratorSortDir = "asc" | "desc";

export function emptyLookStat(): LookStat {
  return { jobs: 0, photos: 0, users: 0, guestJobs: 0, guestPhotos: 0 };
}

/** Default direction for each sort key (matches previous fixed behaviour). */
export function defaultSortDir(sort: ModeratorSort): ModeratorSortDir {
  return sort === "catalog" ? "asc" : "desc";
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

const CATALOG_STAMP_MS = Date.parse("2026-12-14T12:00:00.000+05:00");

function timeValue(value: string | null): number {
  if (!value) return CATALOG_STAMP_MS;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : CATALOG_STAMP_MS;
}

export function sortModeratorLooks(
  items: ModeratorLookItem[],
  sort: ModeratorSort,
  direction: ModeratorSortDir = defaultSortDir(sort),
): ModeratorLookItem[] {
  const copy = [...items];
  const dir = direction === "asc" ? 1 : -1;
  copy.sort((a, b) => {
    let primary = 0;
    switch (sort) {
      case "jobs":
        primary = a.jobs - b.jobs;
        break;
      case "users":
        primary = a.users - b.users;
        break;
      case "added":
        primary = timeValue(a.addedAt) - timeValue(b.addedAt);
        break;
      case "changed":
        primary = timeValue(a.changedAt) - timeValue(b.changedAt);
        break;
      case "catalog":
      default:
        primary = a.catalogIndex - b.catalogIndex;
        break;
    }
    return dir * primary || a.catalogIndex - b.catalogIndex;
  });
  return copy;
}
