/** Bindings, variables and secrets available to the Worker (see wrangler.jsonc and README). */
export interface WorkerEnvironment {
  // Secrets (wrangler secret put …)
  AZURE_SPEECH_KEY: string;
  AZURE_SPEECH_REGION: string;
  GEMINI_API_KEY: string;
  APP_SHARED_TOKEN: string;
  /** Optional secret/var: custom Azure endpoint such as https://my-speech.cognitiveservices.azure.com */
  AZURE_SPEECH_ENDPOINT?: string;

  // Plain variables
  DAILY_REQUEST_LIMIT: string;
  GEMINI_MODEL: string;

  // KV namespace for the daily request counter
  RATE_LIMIT_KV: KVNamespace;
}
