import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, INPUT_LIMITS } from '../../src/analysis/analyze.js';

test('a message at the text limit is checked through its final character', () => {
  const ending = 'Send your OTP';
  const text = ' '.repeat(INPUT_LIMITS.text - ending.length) + ending;
  const result = analyze({ text });
  assert.equal(result.level, 'strong');
  assert.deepEqual(result.inputIssues, []);
  assert.equal(result.findings[0].evidence, ending);
});

test('long whitespace preserves the boundary between protective wording and a separate request', () => {
  const prefix = 'Never share your OTP';
  const ending = 'but send your password';
  const text = prefix + ' '.repeat(INPUT_LIMITS.text - prefix.length - ending.length) + ending;
  const result = analyze({ text });
  assert.equal(result.level, 'strong');
  assert.deepEqual(result.inputIssues, []);
  assert.deepEqual(result.findings.map(finding => finding.evidence), ['send your password']);
});

test('oversized text produces validation instead of a verdict on a truncated prefix', () => {
  const text = 'A'.repeat(INPUT_LIMITS.text) + '. Send your OTP';
  const result = analyze({ text });
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.urls, []);
  assert.deepEqual(result.inputIssues.map(issue => issue.field), ['text', 'input']);
  assert.match(result.inputIssues[0].message, /20,000/);
});

test('an explicit URL at its limit is accepted and one unit beyond is skipped', () => {
  const prefix = 'https://bank.example/';
  const url = prefix + 'a'.repeat(INPUT_LIMITS.url - prefix.length);
  const accepted = analyze({ url, expectedDomain: 'bank.example' });
  assert.deepEqual(accepted.inputIssues, []);
  assert.deepEqual(accepted.urls, [
    { original: url, hostname: 'bank.example', expectedDomainMatch: true },
  ]);

  const rejected = analyze({ url: url + 'a', expectedDomain: 'bank.example' });
  assert.deepEqual(rejected.urls, []);
  assert.deepEqual(rejected.inputIssues.map(issue => issue.field), ['url', 'input']);
});

test('expected-domain URLs at the limit work and oversized ones leave comparison unknown', () => {
  const prefix = 'https://bank.example/';
  const expectedDomain = prefix + 'a'.repeat(INPUT_LIMITS.expectedDomain - prefix.length);
  const accepted = analyze({ url: 'https://help.bank.example', expectedDomain });
  assert.deepEqual(accepted.inputIssues, []);
  assert.equal(accepted.urls[0].expectedDomainMatch, true);

  const rejected = analyze({ url: 'https://other.example', expectedDomain: expectedDomain + 'a' });
  assert.deepEqual(rejected.inputIssues.map(issue => issue.field), ['expectedDomain']);
  assert.equal(rejected.urls[0].expectedDomainMatch, null);
  assert.deepEqual(rejected.findings, []);
});

test('oversized companion fields do not suppress a valid credential finding', () => {
  const result = analyze({
    text: 'Please send your OTP.',
    url: 'https://bank.example/' + 'a'.repeat(INPUT_LIMITS.url),
    expectedDomain: 'a'.repeat(INPUT_LIMITS.expectedDomain + 1),
  });
  assert.equal(result.level, 'strong');
  assert.equal(result.findings[0].evidence, 'send your OTP');
  assert.deepEqual(result.inputIssues.map(issue => issue.field), ['url', 'expectedDomain']);
  assert.deepEqual(result.urls, []);
});

test('a valid companion URL is still checked when the message is oversized', () => {
  const url = 'https://bank.example.evil.example/login';
  const result = analyze({
    text: 'a'.repeat(INPUT_LIMITS.text + 1),
    url,
    expectedDomain: 'bank.example',
  });
  assert.equal(result.level, 'review');
  assert.deepEqual(result.inputIssues.map(issue => issue.field), ['text']);
  assert.equal(result.findings[0].evidence, url);
  assert.equal(result.urls[0].expectedDomainMatch, false);
});

test('size validation counts whitespace and UTF-16 units consistently with HTML controls', () => {
  const accepted = analyze({ text: '😀'.repeat(INPUT_LIMITS.text / 2) });
  assert.deepEqual(accepted.inputIssues, []);
  const rejected = analyze({ text: '😀'.repeat(INPUT_LIMITS.text / 2) + ' ' });
  assert.deepEqual(rejected.inputIssues.map(issue => issue.field), ['text', 'input']);
});

test('size validation is deterministic and cannot be changed through the shared limits export', () => {
  assert.equal(Object.isFrozen(INPUT_LIMITS), true);
  assert.throws(() => { INPUT_LIMITS.text = Infinity; }, TypeError);
  const input = { text: 'a'.repeat(INPUT_LIMITS.text + 1), url: 'https://bank.example' };
  assert.deepEqual(analyze(input), analyze(input));
});
