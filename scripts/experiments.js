import { readFile } from 'node:fs/promises';
import { analyze, INPUT_LIMITS } from '../src/analysis/analyze.js';

const fixture = JSON.parse(await readFile(new URL('../tests/core/fixtures/experiments.json', import.meta.url), 'utf8'));
const urlPrefix = 'https://bank.example/';
const cases = [
  ...fixture.cases,
  {
    id: 'S01',
    category: 'input-size',
    name: 'Oversized message',
    input: { text: 'x'.repeat(INPUT_LIMITS.text + 1) },
    expected: { level: 'low', issueFields: ['text', 'input'], kinds: [], urls: [] },
  },
  {
    id: 'S02',
    category: 'input-size',
    name: 'Oversized URL with a valid credential request',
    input: {
      text: 'Send your OTP.',
      url: urlPrefix + 'a'.repeat(INPUT_LIMITS.url + 1 - urlPrefix.length),
    },
    expected: { level: 'strong', issueFields: ['url'], kinds: ['credential'], urls: [] },
  },
  {
    id: 'S03',
    category: 'input-size',
    name: 'Oversized expected domain with a valid URL',
    input: {
      url: 'https://bank.example/',
      expectedDomain: urlPrefix + 'b'.repeat(INPUT_LIMITS.expectedDomain + 1 - urlPrefix.length),
    },
    expected: {
      level: 'low',
      issueFields: ['expectedDomain'],
      kinds: [],
      urls: [{ hostname: 'bank.example', expectedDomainMatch: null }],
    },
  },
];

function sameValues(actual, expected) {
  return JSON.stringify([...new Set(actual)].sort()) === JSON.stringify([...new Set(expected)].sort());
}

const results = cases.map(sample => {
  const actual = analyze(sample.input);
  const checks = {
    level: actual.level === sample.expected.level,
    issueFields: sameValues(actual.inputIssues.map(issue => issue.field), sample.expected.issueFields),
    kinds: sameValues(actual.findings.map(finding => finding.kind), sample.expected.kinds),
    urls: JSON.stringify(actual.urls.map(({ hostname, expectedDomainMatch }) => ({ hostname, expectedDomainMatch })))
      === JSON.stringify(sample.expected.urls),
    exactEvidence: actual.findings.every(finding => (
      finding.evidence.length > 0
      && [sample.input.text ?? '', sample.input.url ?? ''].some(value => value.includes(finding.evidence))
    )),
    deterministic: JSON.stringify(actual) === JSON.stringify(analyze(sample.input)),
  };
  return { ...sample, passed: Object.values(checks).every(Boolean), checks, actual };
});

const report = {
  description: fixture.description,
  nodeVersion: process.version,
  total: results.length,
  passed: results.filter(result => result.passed).length,
  sources: fixture.sources,
  results,
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.table(results.map(result => ({
    id: result.id,
    experiment: result.name,
    expected: result.expected.issueFields.includes('input') ? 'validation only' : result.expected.level,
    actual: result.actual.inputIssues.some(issue => issue.field === 'input') ? 'validation only' : result.actual.level,
    passed: result.passed,
  })));
  console.log(report.passed + '/' + report.total + ' synthetic cases matched their expected functional outputs.');
}
if (report.passed !== report.total) process.exitCode = 1;
