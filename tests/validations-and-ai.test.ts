import { describe, expect, it } from "vitest";
import { executeWorkspaceAiAction } from "@/lib/services/ai-service";
import { createInitialWorkspaceState } from "@/lib/services/local-seed";
import {
  createBoardSchema,
  createTaskSchema,
  inviteMemberSchema,
} from "@/lib/validations/schemas";

describe("validations and AI setup boundary", () => {
  it("validates board, task, and member invite payloads", () => {
    expect(createBoardSchema.safeParse({ name: "" }).success).toBe(false);
    expect(
      createBoardSchema.safeParse({ name: "Q2 Brand Launch" }).success,
    ).toBe(true);

    expect(
      createTaskSchema.safeParse({
        boardId: "b1",
        groupId: "g1",
        title: "Design poster",
        status: "working_on_it",
      }).success,
    ).toBe(true);

    expect(
      inviteMemberSchema.safeParse({
        fullName: "Neha",
        email: "not-an-email",
        department: "Ops",
        designation: "Lead",
      }).success,
    ).toBe(false);
  });

  it("never returns fake AI responses when provider keys are unconfigured", async () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevOpenAi = process.env.OPENAI_API_KEY;
    const prevAnthropic = process.env.ANTHROPIC_API_KEY;

    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    try {
      const state = createInitialWorkspaceState();
      const result = await executeWorkspaceAiAction({
        action: "daily_work",
        prompt: "What is due today?",
        state,
      });
      expect(result.configured).toBe(false);
      expect(result.answer).toBeNull();
      expect(result.provider).toBeNull();
    } finally {
      if (prevGemini) process.env.GEMINI_API_KEY = prevGemini;
      if (prevOpenAi) process.env.OPENAI_API_KEY = prevOpenAi;
      if (prevAnthropic) process.env.ANTHROPIC_API_KEY = prevAnthropic;
    }
  });
});
