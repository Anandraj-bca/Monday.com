import type { ConfidenceLabel } from "@/types/meetings";

function getGeminiKey(): string {
  return (process.env.GEMINI_API_KEY ?? "").replace(/\\n/g, "").trim();
}

function getGeminiModel(): string {
  return (process.env.AI_MODEL ?? "").replace(/\\n/g, "").trim() || "gemini-3.5-flash-lite";
}

export interface GeneratedTranscriptSegment {
  segmentIndex: number;
  speakerLabel: string;
  startMs: number;
  endMs: number;
  text: string;
}

export interface GeneratedMeetingMinutes {
  executiveSummary: string;
  discussionTopics: string[];
  keyPoints: string[];
  unresolvedQuestions: string[];
  followUpRecommendations: string[];
  decisions: Array<{
    statement: string;
    sourceSegmentIndices: number[];
    confidenceLabel: ConfidenceLabel;
    status: "active" | "unresolved";
  }>;
  actionItems: Array<{
    title: string;
    description: string;
    suggestedOwnerName: string;
    suggestedPriority: "low" | "medium" | "high" | "critical";
    suggestedDueDate: string | null;
    sourceSegmentIndices: number[];
    confidenceLabel: ConfidenceLabel;
  }>;
  modelUsed: string;
}

function extractJsonBlock(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start >= 0 && end > start) return raw.slice(start, end + 1);
  return raw.trim();
}

export function parsePlainTranscriptIntoSegments(
  transcriptText: string,
): GeneratedTranscriptSegment[] {
  const lines = transcriptText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, idx) => {
    const match = line.match(/^(?:\[(\d{1,2}):(\d{2})\]\s*)?([A-Za-z][A-Za-z0-9 ._-]{0,36}):\s*(.+)$/);
    if (match) {
      const mins = Number(match[1] ?? Math.floor((idx * 15) / 60));
      const secs = Number(match[2] ?? (idx * 15) % 60);
      const startMs = (mins * 60 + secs) * 1000;
      return {
        segmentIndex: idx,
        speakerLabel: match[3].trim(),
        startMs,
        endMs: startMs + 14000,
        text: match[4].trim(),
      };
    }
    const startMs = idx * 15000;
    return {
      segmentIndex: idx,
      speakerLabel: "Speaker 1",
      startMs,
      endMs: startMs + 14000,
      text: line,
    };
  });
}

export async function transcribeAudioWithGemini(params: {
  base64Audio: string;
  mimeType: string;
}): Promise<{ segments: GeneratedTranscriptSegment[]; fullText: string; modelUsed: string }> {
  const apiKey = getGeminiKey();
  const model = getGeminiModel();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: [
                "Transcribe this meeting recording accurately with approximate timestamps and generic speaker labels (Speaker 1, Speaker 2, etc.).",
                "Do NOT invent real names unless clearly spoken in the audio.",
                'Return strict JSON only in this format: { "segments": [{ "speakerLabel": "Speaker 1", "startMs": 0, "endMs": 12000, "text": "..." }] }',
              ].join("\n"),
            },
            {
              inlineData: {
                mimeType: params.mimeType || "audio/webm",
                data: params.base64Audio,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini transcription error (${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  const parsed = JSON.parse(extractJsonBlock(rawText)) as {
    segments?: Array<{
      speakerLabel?: string;
      startMs?: number;
      endMs?: number;
      text?: string;
    }>;
  };

  const segments: GeneratedTranscriptSegment[] = (parsed.segments ?? [])
    .filter((s) => Boolean(s.text?.trim()))
    .map((s, idx) => ({
      segmentIndex: idx,
      speakerLabel: s.speakerLabel?.trim() || "Speaker 1",
      startMs: Math.max(0, Number(s.startMs ?? idx * 10000)),
      endMs: Math.max(0, Number(s.endMs ?? idx * 10000 + 9000)),
      text: s.text!.trim(),
    }));

  if (segments.length === 0) {
    throw new Error("Transcription returned no spoken segments.");
  }

  const fullText = segments
    .map((s) => `${s.speakerLabel}: ${s.text}`)
    .join("\n");

  return { segments, fullText, modelUsed: model };
}

export async function generateMeetingMinutesWithGemini(params: {
  title: string;
  participants: string[];
  segments: GeneratedTranscriptSegment[];
}): Promise<GeneratedMeetingMinutes> {
  const apiKey = getGeminiKey();
  const model = getGeminiModel();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const indexedTranscript = params.segments
    .map((s) => `[#${s.segmentIndex} | ${s.speakerLabel}] ${s.text}`)
    .join("\n");

  const systemPrompt = [
    "You are Vimi Meeting Intelligence, an accurate internal executive meeting analyst for Vimi Magic.",
    "Distinguish clearly between 'confirmed' statements explicitly agreed in the transcript and 'ai_suggested' inferences.",
    "Reference source segment indices in sourceSegmentIndices.",
    "Never invent names, dates, or decisions not supported by the transcript.",
    "Respond strictly with valid JSON matching this schema:",
    `{
      "executiveSummary": "string",
      "discussionTopics": ["string"],
      "keyPoints": ["string"],
      "unresolvedQuestions": ["string"],
      "followUpRecommendations": ["string"],
      "decisions": [{ "statement": "string", "sourceSegmentIndices": [0], "confidenceLabel": "confirmed" | "ai_suggested", "status": "active" | "unresolved" }],
      "actionItems": [{ "title": "string", "description": "string", "suggestedOwnerName": "string", "suggestedPriority": "low" | "medium" | "high" | "critical", "suggestedDueDate": "YYYY-MM-DD" | null, "sourceSegmentIndices": [0], "confidenceLabel": "confirmed" | "ai_suggested" }]
    }`,
  ].join("\n");

  const userPrompt = `Meeting Title: ${params.title}\nParticipants: ${params.participants.join(", ") || "Unknown"}\n\nTranscript:\n${indexedTranscript}`;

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
    throw new Error(`Gemini summary error (${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  const parsed = JSON.parse(extractJsonBlock(raw)) as Partial<GeneratedMeetingMinutes>;

  return {
    executiveSummary: parsed.executiveSummary?.trim() || "Summary generated.",
    discussionTopics: Array.isArray(parsed.discussionTopics) ? parsed.discussionTopics : [],
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
    unresolvedQuestions: Array.isArray(parsed.unresolvedQuestions)
      ? parsed.unresolvedQuestions
      : [],
    followUpRecommendations: Array.isArray(parsed.followUpRecommendations)
      ? parsed.followUpRecommendations
      : [],
    decisions: Array.isArray(parsed.decisions)
      ? parsed.decisions.map((d) => ({
          statement: String(d.statement ?? "").trim(),
          sourceSegmentIndices: Array.isArray(d.sourceSegmentIndices)
            ? d.sourceSegmentIndices.map(Number).filter((n) => !Number.isNaN(n))
            : [],
          confidenceLabel: d.confidenceLabel === "confirmed" ? "confirmed" : "ai_suggested",
          status: d.status === "unresolved" ? "unresolved" : "active",
        }))
      : [],
    actionItems: Array.isArray(parsed.actionItems)
      ? parsed.actionItems.map((a) => ({
          title: String(a.title ?? "Follow-up task").trim(),
          description: String(a.description ?? "").trim(),
          suggestedOwnerName: String(a.suggestedOwnerName ?? "").trim(),
          suggestedPriority:
            a.suggestedPriority === "low" ||
            a.suggestedPriority === "high" ||
            a.suggestedPriority === "critical"
              ? a.suggestedPriority
              : "medium",
          suggestedDueDate:
            typeof a.suggestedDueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.suggestedDueDate)
              ? a.suggestedDueDate
              : null,
          sourceSegmentIndices: Array.isArray(a.sourceSegmentIndices)
            ? a.sourceSegmentIndices.map(Number).filter((n) => !Number.isNaN(n))
            : [],
          confidenceLabel: a.confidenceLabel === "confirmed" ? "confirmed" : "ai_suggested",
        }))
      : [],
    modelUsed: model,
  };
}

export async function searchMeetingsWithGemini(params: {
  query: string;
  meetingsContext: Array<{
    id: string;
    title: string;
    createdAt: string;
    summary: string;
    decisions: string[];
    actionItems: string[];
    transcriptExcerpt: string;
  }>;
}): Promise<{ answer: string; modelUsed: string }> {
  const apiKey = getGeminiKey();
  const model = getGeminiModel();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const systemPrompt = [
    "You are Vimi Meeting Intelligence Search Assistant.",
    "Answer ONLY using the authorized meeting context provided below.",
    "Cite exact meeting titles and clearly note when information is unavailable or unresolved.",
  ].join("\n");

  const userPrompt = `Question: ${params.query}\n\nAuthorized Meetings Context:\n${JSON.stringify(params.meetingsContext, null, 2)}`;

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
    throw new Error(`Gemini search error (${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  return {
    answer:
      data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      "No relevant information found in authorized meetings.",
    modelUsed: model,
  };
}
