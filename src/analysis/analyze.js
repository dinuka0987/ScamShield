import { inspectUrls } from './urls.js';
import { inspectText } from './text.js';

const fields = ['text', 'url', 'expectedDomain'];
const steps = {
  credential: "Use the institution's official app or contact it through a channel you already know.",
  offer: 'Verify the offer or payment request independently before paying.',
  url: 'Find the official service independently before opening the submitted link.',
  low: 'Verify the sender or offer independently before clicking, sharing information, or paying.',
  input: 'Enter a message, ad, or complete HTTP or HTTPS URL to check.',
};

export function analyze(input = {}) {
  const inputIssues = [];
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    inputIssues.push({ field: 'input', message: 'Submit the message, URL, or expected domain as text fields.' });
    return { level: 'low', findings: [], nextStep: steps.input, inputIssues, urls: [] };
  }

  const values = {};
  for (const field of fields) {
    const value = input[field];
    values[field] = typeof value === 'string' ? value : '';
    if (value !== undefined && typeof value !== 'string') {
      inputIssues.push({ field, message: 'Enter a text value for this field.' });
    }
  }

  const urlResult = inspectUrls(values);
  const textFindings = inspectText(urlResult.textWithoutLinks, values.text);
  inputIssues.push(...urlResult.inputIssues);

  const uniqueFindings = new Map();
  for (const finding of [...textFindings, ...urlResult.findings]) {
    const key = JSON.stringify([finding.id, finding.evidence]);
    if (!uniqueFindings.has(key)) uniqueFindings.set(key, finding);
  }
  const findings = [...uniqueFindings.values()];

  const hasInput = urlResult.hasText || urlResult.urls.length > 0;
  if (!hasInput) {
    inputIssues.push({ field: 'input', message: 'Enter a message, ad, or complete HTTP or HTTPS URL.' });
  }

  const level = findings.some(finding => finding.severity === 'strong') ? 'strong'
    : findings.some(finding => finding.severity === 'review') ? 'review'
      : 'low';
  const nextStepKind = ['credential', 'offer', 'url'].find(kind => (
    findings.some(finding => finding.kind === kind)
  ));
  return {
    level,
    findings,
    nextStep: steps[hasInput ? nextStepKind ?? 'low' : 'input'],
    inputIssues,
    urls: urlResult.urls,
  };
}
