/**
 * Local configuration for content:build, read from tools/.env.local (git-ignored, never committed):
 *   AZURE_SPEECH_KEY=…            same Azure Speech resource as the Worker
 *   AZURE_SPEECH_REGION=westeurope
 *   AZURE_SPEECH_ENDPOINT=…       optional custom endpoint
 * Real environment variables win over the file.
 */
import { existsSync, readFileSync } from 'node:fs';

export interface AzureCredentials {
  subscriptionKey: string;
  region: string;
  customEndpoint?: string;
}

export function parseEnvironmentFile(fileText: string): Record<string, string> {
  const environmentValues: Record<string, string> = {};
  for (const environmentLine of fileText.split(/\r?\n/)) {
    const lineMatch = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(environmentLine);
    if (lineMatch?.[1]) environmentValues[lineMatch[1]] = (lineMatch[2] ?? '').replace(/^["']|["']$/g, '');
  }
  return environmentValues;
}

export function readAzureCredentials(environmentFilePath: string): AzureCredentials | null {
  const fileValues = existsSync(environmentFilePath) ? parseEnvironmentFile(readFileSync(environmentFilePath, 'utf8')) : {};
  const readValue = (name: string) => (process.env[name] ?? fileValues[name] ?? '').trim();
  const subscriptionKey = readValue('AZURE_SPEECH_KEY');
  const region = readValue('AZURE_SPEECH_REGION');
  const customEndpoint = readValue('AZURE_SPEECH_ENDPOINT');
  if (!subscriptionKey || (!region && !customEndpoint)) return null;
  return { subscriptionKey, region, ...(customEndpoint ? { customEndpoint } : {}) };
}
