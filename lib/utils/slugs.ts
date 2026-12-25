/**
 * Clean, human-readable, collision-safe URL slug helpers.
 * Supports full backwards compatibility with legacy UUID links.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return UUID_REGEX.test(value.trim());
}

export function slugifySegment(value: string, fallback = "item"): string {
  const cleaned = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");

  return cleaned || fallback;
}

function buildUniqueSlugMap<T extends { id: string }>(
  items: T[],
  getLabel: (item: T) => string,
  fallback: string,
): Map<string, string> {
  const map = new Map<string, string>();
  const usedCounts = new Map<string, number>();

  // Deterministic ordering by id guarantees stable slugs across reloads
  const sorted = [...items].sort((a, b) => a.id.localeCompare(b.id));
  for (const item of sorted) {
    const base = slugifySegment(getLabel(item), fallback);
    const seen = usedCounts.get(base) ?? 0;
    usedCounts.set(base, seen + 1);
    map.set(item.id, seen === 0 ? base : `${base}-${seen + 1}`);
  }

  return map;
}

export function getBoardSlug(
  board: { id: string; name: string },
  allBoards: Array<{ id: string; name: string }>,
): string {
  const map = buildUniqueSlugMap(allBoards, (b) => b.name, "board");
  return map.get(board.id) ?? slugifySegment(board.name, "board");
}

export function findBoardBySlugOrId<T extends { id: string; name: string }>(
  boards: T[],
  segment: string | null | undefined,
): T | undefined {
  if (!segment) return undefined;
  const decoded = decodeURIComponent(segment).trim().toLowerCase();

  const exactId = boards.find((b) => b.id.toLowerCase() === decoded);
  if (exactId) return exactId;

  const map = buildUniqueSlugMap(boards, (b) => b.name, "board");
  return boards.find((b) => map.get(b.id) === decoded);
}

export function getTaskSlug(
  task: { id: string; title: string },
  boardTasks: Array<{ id: string; title: string }>,
): string {
  const map = buildUniqueSlugMap(boardTasks, (t) => t.title, "task");
  return map.get(task.id) ?? slugifySegment(task.title, "task");
}

export function findTaskBySlugOrId<T extends { id: string; title: string }>(
  tasks: T[],
  segment: string | null | undefined,
): T | undefined {
  if (!segment) return undefined;
  const decoded = decodeURIComponent(segment).trim().toLowerCase();

  const exactId = tasks.find((t) => t.id.toLowerCase() === decoded);
  if (exactId) return exactId;

  const map = buildUniqueSlugMap(tasks, (t) => t.title, "task");
  return tasks.find((t) => map.get(t.id) === decoded);
}

export function getBoardHref<
  B extends { id: string; name: string },
  T extends { id: string; title: string; boardId: string },
>(
  board: B,
  allBoards: B[],
  task?: Pick<T, "id" | "title"> | null,
  allTasks?: T[],
): string {
  const boardSlug = getBoardSlug(board, allBoards);
  if (!task) return `/boards/${boardSlug}`;
  const boardTasks = (allTasks ?? []).filter((t) => t.boardId === board.id);
  const taskSlug = getTaskSlug(
    task,
    boardTasks.length > 0 ? boardTasks : [task],
  );
  return `/boards/${boardSlug}?task=${encodeURIComponent(taskSlug)}`;
}

export function getBoardHrefById<
  B extends { id: string; name: string },
  T extends { id: string; title: string; boardId: string },
>(
  boardId: string | null | undefined,
  allBoards: B[],
  taskId?: string | null,
  allTasks?: T[],
): string {
  if (!boardId) return "/workspace";
  const board = allBoards.find((b) => b.id === boardId);
  if (!board) return `/boards/${boardId}`;
  const task = taskId
    ? (allTasks ?? []).find((t) => t.id === taskId) ?? null
    : null;
  return getBoardHref(board, allBoards, task, allTasks);
}

export function getMeetingSlug(
  meeting: { id: string; title: string },
  allMeetings: Array<{ id: string; title: string }>,
): string {
  const map = buildUniqueSlugMap(allMeetings, (m) => m.title, "meeting");
  return map.get(meeting.id) ?? slugifySegment(meeting.title, "meeting");
}

export function findMeetingBySlugOrId<T extends { id: string; title: string }>(
  meetings: T[],
  segment: string | null | undefined,
): T | undefined {
  if (!segment) return undefined;
  const decoded = decodeURIComponent(segment).trim().toLowerCase();

  const exactId = meetings.find((m) => m.id.toLowerCase() === decoded);
  if (exactId) return exactId;

  const map = buildUniqueSlugMap(meetings, (m) => m.title, "meeting");
  return meetings.find((m) => map.get(m.id) === decoded);
}
