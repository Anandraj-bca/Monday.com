import { describe, expect, it } from "vitest";
import {
  findBoardBySlugOrId,
  findMeetingBySlugOrId,
  findTaskBySlugOrId,
  getBoardHref,
  getBoardHrefById,
  getBoardSlug,
  getMeetingSlug,
  slugifySegment,
} from "@/lib/utils/slugs";

describe("clean URL slugs", () => {
  const boards = [
    { id: "22222222-2222-4222-8222-222222222221", name: "board" },
    { id: "22222222-2222-4222-8222-222222222222", name: "Brand & Events Pipeline" },
    { id: "22222222-2222-4222-8222-222222222223", name: "Brand & Events Pipeline" },
  ];

  const tasks = [
    {
      id: "44444444-4444-4444-8444-444444444401",
      boardId: boards[0].id,
      title: "Launch Q1 Campaign",
    },
    {
      id: "44444444-4444-4444-8444-444444444402",
      boardId: boards[0].id,
      title: "Launch Q1 Campaign",
    },
  ];

  it("slugifies special characters and ampersands cleanly", () => {
    expect(slugifySegment("Brand & Events Pipeline")).toBe(
      "brand-and-events-pipeline",
    );
    expect(slugifySegment("   !!!  ", "board")).toBe("board");
  });

  it("handles duplicate board names deterministically", () => {
    expect(getBoardSlug(boards[0], boards)).toBe("board");
    expect(getBoardSlug(boards[1], boards)).toBe("brand-and-events-pipeline");
    expect(getBoardSlug(boards[2], boards)).toBe("brand-and-events-pipeline-2");
  });

  it("resolves boards by either clean slug or legacy UUID", () => {
    expect(findBoardBySlugOrId(boards, "brand-and-events-pipeline")?.id).toBe(
      boards[1].id,
    );
    expect(findBoardBySlugOrId(boards, "brand-and-events-pipeline-2")?.id).toBe(
      boards[2].id,
    );
    expect(findBoardBySlugOrId(boards, boards[0].id)?.id).toBe(boards[0].id);
  });

  it("builds clean board and task URLs and resolves duplicate task titles", () => {
    expect(getBoardHref(boards[0], boards)).toBe("/boards/board");
    expect(getBoardHrefById(boards[0].id, boards, tasks[0].id, tasks)).toBe(
      "/boards/board?task=launch-q1-campaign",
    );
    expect(getBoardHrefById(boards[0].id, boards, tasks[1].id, tasks)).toBe(
      "/boards/board?task=launch-q1-campaign-2",
    );
    expect(findTaskBySlugOrId(tasks, "launch-q1-campaign-2")?.id).toBe(
      tasks[1].id,
    );
    expect(findTaskBySlugOrId(tasks, tasks[0].id)?.id).toBe(tasks[0].id);
  });

  it("builds and resolves clean meeting slugs", () => {
    const meetings = [
      { id: "99999999-9999-4999-8999-999999999901", title: "Weekly Sync" },
    ];
    expect(getMeetingSlug(meetings[0], meetings)).toBe("weekly-sync");
    expect(findMeetingBySlugOrId(meetings, "weekly-sync")?.id).toBe(
      meetings[0].id,
    );
    expect(findMeetingBySlugOrId(meetings, meetings[0].id)?.id).toBe(
      meetings[0].id,
    );
  });
});
