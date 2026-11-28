import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../../src/analysis/analyze.js';

// Independent acceptance tests: import the real core, never a stub or fallback.
// A missing core must fail this suite rather than create a false passing run.
function check(input) {
  const result = analyze(input);
  assert.ok(result && typeof result === 'object');
  assert.ok(['strong', 'review', 'low'].includes(result.level));
  assert.equal(typeof result.nextStep, 'string');
  assert.ok(result.nextStep.trim(), 'Provide an actionable next step');
  for (const key of ['findings', 'inputIssues', 'urls']) {
    assert.ok(Array.isArray(result[key]), `${key} must be an array`);
  }
  const source = `${input?.text ?? ''}\n${input?.url ?? ''}`;
  for (const finding of result.findings) {
    assert.equal(typeof finding.id, 'string');
    assert.ok(finding.id.trim());
    assert.ok(['credential', 'urgency', 'url', 'offer'].includes(finding.kind));
    assert.ok(['strong', 'review', 'info'].includes(finding.severity));
    assert.equal(typeof finding.evidence, 'string');
    assert.ok(finding.evidence.trim(), 'Findings need observable evidence');
    assert.ok(source.includes(finding.evidence), 'Evidence must be an exact input substring');
    assert.equal(typeof finding.explanation, 'string');
    assert.ok(finding.explanation.trim());
  }
  for (const issue of result.inputIssues) {
    assert.ok(['text', 'url', 'expectedDomain', 'input'].includes(issue.field));
    assert.equal(typeof issue.message, 'string');
    assert.ok(issue.message.trim());
  }
  for (const url of result.urls) {
    assert.equal(typeof url.original, 'string');
    assert.equal(typeof url.hostname, 'string');
    assert.ok(url.hostname);
    assert.ok([true, false, null].includes(url.expectedDomainMatch));
  }
  return result;
}

function strongCredential(result) {
  assert.equal(result.level, 'strong');
  assert.ok(result.findings.some(f => f.kind === 'credential' && f.severity === 'strong'));
}

test('a direct OTP request produces strong credential evidence', () => {
  const result = check({ text: 'Please send your OTP now.' });
  strongCredential(result);
  assert.ok(result.findings.some(f => f.kind === 'credential' && /OTP/i.test(f.evidence)));
});

test('a protective OTP reminder is not a credential request', () => {
  const result = check({ text: 'Never share your OTP.' });
  assert.ok(!result.findings.some(f => f.kind === 'credential'));
  assert.notEqual(result.level, 'strong');
});

test('a protective reminder does not hide a separate password request', () => {
  const result = check({ text: 'Never share your OTP. Send your password to our agent.' });
  strongCredential(result);
  assert.ok(result.findings.some(f => f.kind === 'credential' && /password/i.test(f.evidence)));
});

test('an ordinary fictional notification does not receive a strong warning', () => {
  const result = check({ text: 'Your library book is ready for collection at the campus desk.' });
  assert.notEqual(result.level, 'strong');
  assert.ok(!result.findings.some(f => f.severity === 'strong'));
});

test('the exact expected hostname matches', () => {
  const result = check({ url: 'https://bank.example/login', expectedDomain: 'bank.example' });
  assert.ok(result.urls.some(u => u.hostname === 'bank.example' && u.expectedDomainMatch === true));
  assert.equal(result.inputIssues.length, 0);
});

test('a genuine subdomain matches the expected domain boundary', () => {
  const result = check({ url: 'https://help.bank.example/login', expectedDomain: 'bank.example' });
  assert.ok(result.urls.some(u => u.hostname === 'help.bank.example' && u.expectedDomainMatch === true));
});

test('an expected domain embedded in a deceptive hostname does not match', () => {
  const url = 'https://bank.example.evil.example/login';
  const result = check({ url, expectedDomain: 'bank.example' });
  assert.ok(result.urls.some(u => u.hostname === 'bank.example.evil.example' && u.expectedDomainMatch === false));
  assert.equal(result.level, 'review');
  assert.ok(result.findings.some(f => f.kind === 'url'));
});

test('an invalid standalone URL produces a field issue', () => {
  const result = check({ url: 'not a valid website link' });
  assert.ok(result.inputIssues.some(i => i.field === 'url'));
  assert.equal(result.urls.length, 0);
});

test('an invalid URL does not suppress a valid OTP request', () => {
  const result = check({ text: 'Please send your OTP now.', url: 'not a valid website link' });
  assert.ok(result.inputIssues.some(i => i.field === 'url'));
  strongCredential(result);
});

test('a guaranteed return with an upfront fee produces a strong offer warning', () => {
  const result = check({ text: 'Guaranteed 40% return. Pay an upfront registration fee today.' });
  assert.equal(result.level, 'strong');
  assert.ok(result.findings.some(f => f.kind === 'offer' && f.severity === 'strong'));
});

test('empty input produces actionable validation', () => {
  const result = check({});
  assert.ok(result.inputIssues.length > 0);
  assert.equal(result.findings.length, 0);
});

test('the default call follows the contract and validates missing input', () => {
  assert.ok(check().inputIssues.length > 0);
});

test('urgency alone never produces a strong warning', () => {
  const result = check({ text: 'Please respond immediately. This is urgent.' });
  assert.notEqual(result.level, 'strong');
  assert.ok(!result.findings.some(f => f.severity === 'strong'));
});

test('the fictional message example produces a strong credential warning', () => {
  strongCredential(check({ text: 'Your account will be blocked. Send your OTP to our agent immediately.' }));
});

test('identical input returns deterministic, deduplicated findings', () => {
  const input = { text: 'Please send your OTP now. Please send your OTP now.' };
  const first = check(input);
  assert.deepEqual(check(input), first);
  const fingerprints = first.findings.map(({ kind, severity, evidence, explanation }) =>
    JSON.stringify({ kind, severity, evidence, explanation }));
  assert.equal(new Set(fingerprints).size, fingerprints.length);
});
