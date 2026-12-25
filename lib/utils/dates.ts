import type { TaskStatus } from "@/types/domain";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function toIsoDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateOnly(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const [, y, m, d] = match;
  return new Date(Number(y), Number(m) - 1, Number(d));
}

export function formatShortDate(value: string | null | undefined): string {
  const parsed = parseDateOnly(value);
  if (!parsed) return "";
  return `${MONTHS[parsed.getMonth()]} ${parsed.getDate()}`;
}

export function formatDateRangePill(dates: Array<string | null | undefined>): string {
  const parsed = dates
    .map((d) => parseDateOnly(d))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime());

  if (parsed.length === 0) return "-";
  const first = parsed[0];
  const last = parsed[parsed.length - 1];
  if (first.getTime() === last.getTime()) {
    return `${MONTHS[first.getMonth()]} ${first.getDate()}`;
  }
  if (first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear()) {
    return `${MONTHS[first.getMonth()]} ${first.getDate()} - ${last.getDate()}`;
  }
  return `${MONTHS[first.getMonth()]} ${first.getDate()} - ${MONTHS[last.getMonth()]} ${last.getDate()}`;
}

export function isTaskOverdue(
  dueDate: string | null | undefined,
  status: TaskStatus,
  referenceDate: Date = new Date(),
): boolean {
  if (!dueDate || status === "done") return false;
  const due = parseDateOnly(dueDate);
  if (!due) return false;
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  return due.getTime() < today.getTime();
}

export function isTaskDueToday(
  dueDate: string | null | undefined,
  referenceDate: Date = new Date(),
): boolean {
  const due = parseDateOnly(dueDate);
  if (!due) return false;
  return (
    due.getFullYear() === referenceDate.getFullYear() &&
    due.getMonth() === referenceDate.getMonth() &&
    due.getDate() === referenceDate.getDate()
  );
}

export function isTaskUpcoming(
  dueDate: string | null | undefined,
  status: TaskStatus,
  daysAhead: number = 7,
  referenceDate: Date = new Date(),
): boolean {
  if (!dueDate || status === "done") return false;
  const due = parseDateOnly(dueDate);
  if (!due) return false;
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const end = new Date(today);
  end.setDate(end.getDate() + daysAhead);
  return due.getTime() >= today.getTime() && due.getTime() <= end.getTime();
}

export function formatRelativeTimestamp(
  isoString: string,
  referenceDate: Date = new Date(),
): string {
  const target = new Date(isoString);
  if (Number.isNaN(target.getTime())) return "Just now";
  const diffSeconds = Math.floor((referenceDate.getTime() - target.getTime()) / 1000);
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return `${MONTHS[target.getMonth()]} ${target.getDate()}`;
}
