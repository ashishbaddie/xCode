export interface AppConfig {
  port: number;
  databaseUrl: string;
  publicAppUrl: string;
  isProduction: boolean;
  sessionTtlMs: number;
  /** Server-side only. Never sent to the browser or included in logs. */
  assemblyAiApiKey?: string;
  /** Server-side only. Never sent to the browser or included in logs. */
  geminiApiKey?: string;
  geminiModel: string;
}

const DEFAULT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const parsePort = (value: string | undefined): number => {
  const port = Number(value ?? "3001");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${String(value)}`);
  }
  return port;
};

const parseUrl = (name: string, value: string): string => {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("unsupported protocol");
    }
    return parsed.origin;
  } catch {
    throw new Error(`Invalid ${name}: ${value}`);
  }
};

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig => {
  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required (PostgreSQL connection string)");
  }

  return {
    port: parsePort(env.PORT),
    databaseUrl,
    publicAppUrl: parseUrl("PUBLIC_APP_URL", env.PUBLIC_APP_URL ?? "http://localhost:5173"),
    isProduction: env.NODE_ENV === "production",
    sessionTtlMs: DEFAULT_SESSION_TTL_MS,
    assemblyAiApiKey: (env.ASSEMBLYAI_API_KEY)?.trim() || undefined,
    geminiApiKey: (env.GEMINI_API_KEY || env.LLM_API_KEY)?.trim() || undefined,
    geminiModel: env.LLM_MODEL?.trim() || "gemini-2.5-flash",
  };
};
