/** Bindings, variables and secrets available to the Worker (see wrangler.jsonc and README). */
export interface WorkerEnvironment {
  // Secrets (wrangler secret put …)
  AZURE_SPEECH_KEY: string;
  AZURE_SPEECH_REGION: string;
  APP_SHARED_TOKEN: string;
  /** Optional: only needed when "gemini" is in LANGUAGE_MODEL_CHAIN. */
  GEMINI_API_KEY?: string;
  /** Optional: Claude is skipped silently when missing. */
  ANTHROPIC_API_KEY?: string;
  /** Optional secret/var: custom Azure endpoint such as https://my-speech.cognitiveservices.azure.com */
  AZURE_SPEECH_ENDPOINT?: string;

  // Plain variables
  DAILY_REQUEST_LIMIT: string;
  /** Comma-separated provider order, e.g. "workersAi" (default) or "workersAi,claude". */
  LANGUAGE_MODEL_CHAIN?: string;
  WORKERS_AI_MODEL?: string;
  WORKERS_AI_DAILY_REQUEST_LIMIT?: string;
  CLAUDE_MODEL?: string;
  CLAUDE_DAILY_REQUEST_LIMIT?: string;
  GEMINI_MODEL?: string;
  /** Azure neural voice per character, e.g. fr-FR-DeniseNeural. */
  TTS_VOICE_CLAIRE?: string;
  TTS_VOICE_NARRATOR?: string;
  /** «Lies deine Rede vor!»: share of matching words (0–1) below which the reading is not evaluated; default 0.35. */
  READ_ALOUD_MINIMUM_SIMILARITY?: string;
  /** Optional JSON that overrides parts of GET /config (thresholds, function words). */
  APP_CONFIG_OVERRIDES?: string;

  // Bindings
  RATE_LIMIT_KV: KVNamespace;
  /** Workers AI binding ("ai" in wrangler.jsonc). */
  AI?: Ai;
  /** R2 bucket francais-entdecken-content — ONLY cached TTS audio, never learner audio. */
  CONTENT_BUCKET?: R2Bucket;
}
