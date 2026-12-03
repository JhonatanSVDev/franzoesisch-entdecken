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
const requestedProvider = process.argv[2];

if (!workerUrl || !appSharedToken) {
  console.error('Set WORKER_URL and APP_SHARED_TOKEN (or fill app/.env).');
  process.exit(1);
}

const evaluationUrl = `${workerUrl}/eval-prompt${requestedProvider ? `?provider=${encodeURIComponent(requestedProvider)}` : ''}`;
const evaluationResponse = await fetch(evaluationUrl, { method: 'POST', headers: { 'X-App-Token': appSharedToken } });
const evaluationReport = await evaluationResponse.json();
if (!evaluationResponse.ok) {
  console.error(`HTTP ${evaluationResponse.status}`, evaluationReport);
  process.exit(1);
}

for (const caseResult of evaluationReport.caseResults) {
  const statusMark = caseResult.passed ? 'OK  ' : 'FAIL';
  console.log(`${statusMark} ${caseResult.caseName.padEnd(22)} [${caseResult.languageModelProvider ?? 'fallback'}, ${caseResult.languageModelMs} ms] «${caseResult.learnerTranscript}»`);
  console.log(`     → ${caseResult.feedback.resultType} | ${caseResult.feedback.praiseGerman}${caseResult.feedback.correctionGerman ? ` | ${caseResult.feedback.correctionGerman}` : ''}${caseResult.feedback.correctedSentence ? ` | „${caseResult.feedback.correctedSentence}“` : ''}`);
  for (const problem of caseResult.problems) console.log(`     ✗ ${problem}`);
  for (const providerFailure of caseResult.providerFailures) console.log(`     ! ${providerFailure.provider}: ${providerFailure.reason}`);
}
console.log(`\n${evaluationReport.passedCases}/${evaluationReport.totalCases} cases passed`);
process.exit(evaluationReport.passedCases === evaluationReport.totalCases ? 0 : 2);
