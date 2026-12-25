import { getAiConfigurationStatus, type AiProviderId } from "@/lib/supabase/config";
import type { AiActionType, WorkspaceState } from "@/types/domain";

export interface AiExecutionResult {
  configured: boolean;
  provider: AiProviderId | null;
  answer: string | null;
  suggestedTask?: {
    title: string;
    description: string;
    dueDate: string | null;
    ownerName: string | null;
  };
  setup: ReturnType<typeof getAiConfigurationStatus>;
  error?: string;
}

function buildContextSnapshot(
  state: WorkspaceState,
  action: AiActionType,
  boardId?: string,
  taskId?: string,
): string {
  const activeBoard = state.boards.find((b) => b.id === boardId) ?? state.boards[0];
  const boardTasks = activeBoard
    ? state.tasks.filter((t) => t.boardId === activeBoard.id)
    : state.tasks;

  const profileMap = new Map(state.profiles.map((p) => [p.id, p]));
  const selectedTask = taskId ? state.tasks.find((t) => t.id === taskId) : undefined;

  return JSON.stringify(
    {
      action,
      organization: "Vimi Magic",
      workspace: state.workspace.name,
      board: activeBoard ? { id: activeBoard.id, name: activeBoard.name } : null,
      selectedTask: selectedTask
        ? {
            id: selectedTask.id,
            title: selectedTask.title,
            description: selectedTask.description,
            status: selectedTask.status,
            priority: selectedTask.priority,
            dueDate: selectedTask.dueDate,
            comments: state.comments
              .filter((c) => c.taskId === selectedTask.id)
              .map((c) => c.body),
          }
        : null,
      team: state.profiles.map((p) => ({
        id: p.id,
        name: p.fullName,
        department: p.department,
        role: p.role,
      })),
      tasks: boardTasks.slice(0, 50).map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate,
        owner: t.ownerId ? profileMap.get(t.ownerId)?.fullName ?? "Unassigned" : "Unassigned",
      })),
    },
    null,
    2,
  );
}

function normalizeKey(value: string | undefined): string {
  return (value ?? "").replace(/\\n/g, "").trim();
}

async function callGemini(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = normalizeKey(process.env.GEMINI_API_KEY);
  const model = normalizeKey(process.env.AI_MODEL) || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return (
    data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
    "No response content returned by Gemini."
  );
}

async function callOpenAi(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = normalizeKey(process.env.OPENAI_API_KEY);
  const model = normalizeKey(process.env.AI_MODEL) || "gpt-4o-mini";

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.2,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content?.trim() || "No response returned by OpenAI.";
}

async function callAnthropic(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = normalizeKey(process.env.ANTHROPIC_API_KEY);
  const model = normalizeKey(process.env.AI_MODEL) || "claude-3-5-sonnet-latest";

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 800,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Anthropic API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ text?: string }>;
  };
  return data.content?.[0]?.text?.trim() || "No response returned by Anthropic.";
}

export async function executeWorkspaceAiAction(params: {
  action: AiActionType;
  prompt: string;
  state: WorkspaceState;
  boardId?: string;
  taskId?: string;
}): Promise<AiExecutionResult> {
  const setup = getAiConfigurationStatus();

  // Strict unconfigured check: never fabricate AI responses when no API key is configured.
  if (!setup.configured || !setup.activeProvider) {
    return {
      configured: false,
      provider: null,
      answer: null,
      setup,
    };
  }

  const contextJson = buildContextSnapshot(
    params.state,
    params.action,
    params.boardId,
    params.taskId,
  );

  const systemPrompt =
    "You are Vimi Sidekick, a concise internal work assistant for Vimi Magic. Base your answers strictly on the provided workspace JSON data. Keep formatting clean and practical.";
  const userPrompt = `Action: ${params.action}\nRequest: ${params.prompt}\n\nWorkspace Context:\n${contextJson}`;

  try {
    let answer = "";
    if (setup.activeProvider === "gemini") {
      answer = await callGemini(systemPrompt, userPrompt);
    } else if (setup.activeProvider === "openai") {
      answer = await callOpenAi(systemPrompt, userPrompt);
    } else {
      answer = await callAnthropic(systemPrompt, userPrompt);
    }

    return {
      configured: true,
      provider: setup.activeProvider,
      answer,
      setup,
    };
  } catch (error) {
    return {
      configured: true,
      provider: setup.activeProvider,
      answer: null,
      setup,
      error: error instanceof Error ? error.message : "Failed to query AI provider.",
    };
  }
}
