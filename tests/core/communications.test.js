import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, INPUT_LIMITS } from '../../src/analysis/analyze.js';

test('routine selection and game notifications are not prize warnings', () => {
  for (const text of ['You have been selected for an interview.', 'You have won the chess match.']) {
    assert.equal(analyze({ text }).level, 'low');
  }
});

test('negated off-platform payment advice is not an instruction', () => {
  assert.deepEqual(analyze({ text: 'Do not send money only via WhatsApp.' }).findings, []);
});

test('prize-fee evidence preserves accepted source across sentences and URLs', () => {
  const text = 'You have won a prize. See https://draw.example/. Pay a processing fee to receive it.';
  const result = analyze({ text });
  assert.equal(result.level, 'strong');
  const offer = result.findings.find(f => f.kind === 'offer' && f.severity === 'strong');
  assert.ok(text.includes(offer.evidence));
  assert.match(offer.evidence, /You have won.*processing fee/);
});

test('protected fee wording does not turn a prize claim into a strong warning', () => {
  const result = analyze({ text: 'You have won a prize. Never pay a processing fee.' });
  assert.equal(result.level, 'review');
  assert.ok(!result.findings.some(f => f.severity === 'strong'));
});

test('a sender-looking line in the body is not treated as an authenticated header', () => {
  const result = analyze({ text: 'Subject: Your note\n\nFrom: agent@other.example', expectedDomain: 'bank.example' });
  assert.deepEqual(result.findings, []);
});

test('ambiguous or duplicated sender headers are not used to infer sender identity', () => {
  for (const text of [
    'From: first@bank.example, second@other.example\n\nYour statement is ready.',
    'From: first@bank.example\nFrom: second@other.example\n\nYour statement is ready.',
  ]) assert.deepEqual(analyze({ text, expectedDomain: 'bank.example' }).findings, []);
});

test('invalid expected-domain input leaves email domain comparison unknown', () => {
  const result = analyze({ text: 'From: notice@other.example\n\nYour statement is ready.', expectedDomain: '*.bank.example' });
  assert.ok(result.inputIssues.some(i => i.field === 'expectedDomain'));
  assert.deepEqual(result.findings, []);
});

test('oversized email headers are skipped with the entire rejected text field', () => {
  const text = 'From: notice@other.example\n\n' + 'x'.repeat(INPUT_LIMITS.text);
  const result = analyze({ text, expectedDomain: 'bank.example', url: 'https://bank.example' });
  assert.equal(result.inputIssues[0].field, 'text');
  assert.deepEqual(result.findings, []);
  assert.equal(result.urls[0].expectedDomainMatch, true);
});

test('offer words in a URL are not treated as advertisement text', () => {
  assert.deepEqual(analyze({ text: 'Read https://offers.example/99%25-off' }).findings, []);
});

test('email and advertisement results remain deterministic and preserve every evidence substring', () => {
  const text = 'From: alerts@other.example\nReply-To: agent@claims.example\n\n99% off. You have won a prize. Pay a processing fee.';
  const input = { text, expectedDomain: 'bank.example' };
  const first = analyze(input);
  assert.deepEqual(analyze(input), first);
  assert.ok(first.findings.every(f => text.includes(f.evidence)));
});
