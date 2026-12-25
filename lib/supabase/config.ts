export type AiProviderId = "gemini" | "openai" | "anthropic";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && anon && url.startsWith("http"));
}

export function isServiceRoleConfigured(): boolean {
  return Boolean(
    isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

export interface AiConfigurationStatus {
  configured: boolean;
  activeProvider: AiProviderId | null;
  availableProviders: Array<{
    id: AiProviderId;
    label: string;
    configured: boolean;
    envVar: string;
  }>;
}

function cleanEnvValue(value: string | undefined): string {
  return (value ?? "").replace(/\\n/g, "").trim();
}

export function getAiConfigurationStatus(): AiConfigurationStatus {
  const geminiConfigured = Boolean(cleanEnvValue(process.env.GEMINI_API_KEY));
  const openaiConfigured = Boolean(cleanEnvValue(process.env.OPENAI_API_KEY));
  const anthropicConfigured = Boolean(cleanEnvValue(process.env.ANTHROPIC_API_KEY));

  const requested = cleanEnvValue(process.env.AI_PROVIDER).toLowerCase() as
    | AiProviderId
    | undefined;

  let activeProvider: AiProviderId | null = null;
  if (requested === "gemini" && geminiConfigured) activeProvider = "gemini";
  else if (requested === "openai" && openaiConfigured) activeProvider = "openai";
  else if (requested === "anthropic" && anthropicConfigured)
    activeProvider = "anthropic";
  else if (geminiConfigured) activeProvider = "gemini";
  else if (openaiConfigured) activeProvider = "openai";
  else if (anthropicConfigured) activeProvider = "anthropic";

  return {
    configured: activeProvider !== null,
    activeProvider,
    availableProviders: [
      {
        id: "gemini",
        label: "Google Gemini",
        configured: geminiConfigured,
        envVar: "GEMINI_API_KEY",
      },
      {
        id: "openai",
        label: "OpenAI",
        configured: openaiConfigured,
        envVar: "OPENAI_API_KEY",
      },
      {
        id: "anthropic",
        label: "Anthropic Claude",
        configured: anthropicConfigured,
        envVar: "ANTHROPIC_API_KEY",
      },
    ],
  };
}
