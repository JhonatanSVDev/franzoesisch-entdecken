// npm run eval:prompt [-- workersAi|claude|gemini]
// Runs the 6 prompt cases against the REAL provider through the deployed Worker (POST /eval-prompt).
// Reads WORKER_URL and APP_SHARED_TOKEN from the environment, or from ../app/.env
// (EXPO_PUBLIC_WORKER_URL / EXPO_PUBLIC_APP_SHARED_TOKEN). Each case = 1 model call.
import { existsSync, readFileSync } from 'node:fs';

function readAppEnvironmentFile() {
  const appEnvironmentPath = new URL('../../app/.env', import.meta.url);
  if (!existsSync(appEnvironmentPath)) return {};
  const environmentValues = {};
  for (const environmentLine of readFileSync(appEnvironmentPath, 'utf8').split(/\r?\n/)) {
    const lineMatch = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(environmentLine);
    if (lineMatch) environmentValues[lineMatch[1]] = lineMatch[2].replace(/^["']|["']$/g, '');
  }
  return environmentValues;
}

const appEnvironment = readAppEnvironmentFile();
const workerUrl = (process.env.WORKER_URL ?? appEnvironment.EXPO_PUBLIC_WORKER_URL ?? '').replace(/\/+$/, '');
const appSharedToken = process.env.APP_SHARED_TOKEN ?? appEnvironment.EXPO_PUBLIC_APP_SHARED_TOKEN ?? '';
// npm run eval:prompt -- [provider] [--model=@cf/…]
const commandArguments = process.argv.slice(2);
const requestedProvider = commandArguments.find((argument) => !argument.startsWith('--'));
const requestedModel = commandArguments.find((argument) => argument.startsWith('--model='))?.slice('--model='.length);

/** Workers AI catalog prices (USD per million tokens, `wrangler ai models list`, Dec 2026). 1,000 Neurons = 0.011 USD. */
const WORKERS_AI_PRICES = {
  '@cf/mistralai/mistral-small-3.1-24b-instruct': { input: 0.351, output: 0.555 },
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': { input: 0.293, output: 2.253 },
  '@cf/openai/gpt-oss-120b': { input: 0.35, output: 0.75 },
  '@cf/openai/gpt-oss-20b': { input: 0.2, output: 0.3 },
  '@cf/google/gemma-4-26b-a4b-it': { input: 0.1, output: 0.3 },
};
const USD_PER_THOUSAND_NEURONS = 0.011;

if (!workerUrl || !appSharedToken) {
  console.error('Set WORKER_URL and APP_SHARED_TOKEN (or fill app/.env).');
  process.exit(1);
}

const evaluationParameters = new URLSearchParams();
if (requestedProvider) evaluationParameters.set('provider', requestedProvider);
if (requestedModel) evaluationParameters.set('model', requestedModel);
const evaluationUrl = `${workerUrl}/eval-prompt${evaluationParameters.size > 0 ? `?${evaluationParameters}` : ''}`;
const evaluationResponse = await fetch(evaluationUrl, { method: 'POST', headers: { 'X-App-Token': appSharedToken } });
const evaluationReport = await evaluationResponse.json();
if (!evaluationResponse.ok) {
  console.error(`HTTP ${evaluationResponse.status}`, evaluationReport);
  process.exit(1);
}

for (const caseResult of evaluationReport.caseResults) {
  const statusMark = caseResult.passed ? 'OK  ' : 'FAIL';
  console.log(`${statusMark} ${caseResult.caseName.padEnd(30)} [${caseResult.languageModelProvider ?? 'fallback'}, ${caseResult.languageModelMs} ms] «${caseResult.learnerTranscript}»`);
  console.log(`     → ${caseResult.feedback.resultType} | ${caseResult.feedback.praiseGerman}${caseResult.feedback.correctionGerman ? ` | ${caseResult.feedback.correctionGerman}` : ''}${caseResult.feedback.correctedSentence ? ` | „${caseResult.feedback.correctedSentence}“` : ''}`);
  for (const problem of caseResult.problems) console.log(`     ✗ ${problem}`);
  for (const providerFailure of caseResult.providerFailures) console.log(`     ! ${providerFailure.provider}: ${providerFailure.reason}`);
}
const totalInputTokens = evaluationReport.caseResults.reduce((tokenSum, caseResult) => tokenSum + (caseResult.tokenUsage?.inputTokens ?? 0), 0);
const totalOutputTokens = evaluationReport.caseResults.reduce((tokenSum, caseResult) => tokenSum + (caseResult.tokenUsage?.outputTokens ?? 0), 0);
console.log(`\n${evaluationReport.passedCases}/${evaluationReport.totalCases} cases passed — model ${evaluationReport.workersAiModel ?? '?'}`);
console.log(`tokens: ${totalInputTokens} in / ${totalOutputTokens} out`);
const modelPrice = WORKERS_AI_PRICES[evaluationReport.workersAiModel];
if (modelPrice) {
  const estimatedUsd = (totalInputTokens * modelPrice.input + totalOutputTokens * modelPrice.output) / 1_000_000;
  console.log(`≈ ${Math.round((estimatedUsd / USD_PER_THOUSAND_NEURONS) * 1000)} Neurons for this evaluation (free allocation: 10,000 Neurons/day)`);
}
process.exit(evaluationReport.passedCases === evaluationReport.totalCases ? 0 : 2);
