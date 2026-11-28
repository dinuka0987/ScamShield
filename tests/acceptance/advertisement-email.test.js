import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../../src/analysis/analyze.js';

function checked(input) {
  const result = analyze(input);
  for (const finding of result.findings) {
    assert.ok((input.text ?? '').includes(finding.evidence) || (input.url ?? '').includes(finding.evidence));
    assert.ok(finding.explanation.trim());
    assert.ok(['credential', 'urgency', 'url', 'offer'].includes(finding.kind));
  }
  assert.ok(result.nextStep.trim());
  return result;
}

test('a 99% discount is a review signal, not proof of a fake advertisement', () => {
  const result = checked({ text: '99% off every laptop at our store.' });
  assert.equal(result.level, 'review');
  assert.ok(result.findings.some(f => f.kind === 'offer' && f.evidence === '99% off'));
});

test('an ordinary 20% discount does not create an offer finding', () => {
  const result = checked({ text: 'The campus bookshop has 20% off notebooks this week.' });
  assert.equal(result.level, 'low');
  assert.ok(!result.findings.some(f => f.kind === 'offer'));
});

test('a prize claim requiring a processing fee is a strong warning', () => {
  const result = checked({ text: 'You have won a prize. Pay a processing fee to receive it.' });
  assert.equal(result.level, 'strong');
  assert.ok(result.findings.some(f => f.kind === 'offer' && f.severity === 'strong' && /processing fee/.test(f.evidence)));
});

test('a prize claim without a payment request is review, not strong', () => {
  assert.equal(checked({ text: 'You have won a prize in our draw.' }).level, 'review');
});

test('a guaranteed investment return merits review without an upfront fee', () => {
  assert.equal(checked({ text: 'Guaranteed 40% return on your investment.' }).level, 'review');
});

test('protective advice does not become an investment or discount warning', () => {
  const result = checked({ text: 'Never trust guaranteed returns. Do not believe 99% off claims.' });
  assert.ok(!result.findings.some(f => f.kind === 'offer'));
});

test('an off-platform payment instruction is review evidence', () => {
  const result = checked({ text: 'Send money only via WhatsApp to reserve your order.' });
  assert.equal(result.level, 'review');
  assert.ok(result.findings.some(f => f.kind === 'offer' && /WhatsApp/.test(f.evidence)));
});

test('ordinary contact information alone is not a warning', () => {
  const result = checked({ text: 'For library hours, email help@campus.example or call 011 234 5678.' });
  assert.equal(result.level, 'low');
  assert.equal(result.findings.length, 0);
});

test('email From domain outside the expected boundary is review evidence', () => {
  const text = 'From: Campus Bank <notice@bank.example.evil.example>\nSubject: Statement ready\n\nYour statement is ready.';
  const result = checked({ text, expectedDomain: 'bank.example' });
  assert.equal(result.level, 'review');
  assert.ok(result.findings.some(f => f.evidence === 'notice@bank.example.evil.example'));
  assert.match(result.nextStep, /sender.*before replying/);
});

test('email From and Reply-To mismatch merits review', () => {
  const text = 'From: staff@bank.example\nReply-To: agent@claims.example\nSubject: Notification\n\nHere is your notice.';
  const result = checked({ text });
  assert.equal(result.level, 'review');
  assert.ok(result.findings.some(f => f.evidence === 'agent@claims.example'));
});

test('matching sender/subdomain and reply address do not create email warnings', () => {
  const text = 'From: staff@help.bank.example\nReply-To: help@bank.example\nSubject: Statement ready\n\nYour statement is available in the app.';
  const result = checked({ text, expectedDomain: 'https://bank.example/help' });
  assert.equal(result.level, 'low');
  assert.deepEqual(result.findings, []);
});

test('email checks retain valid credential evidence and malformed URL issues', () => {
  const text = 'From: notice@other.example\nSubject: Account notice\n\nPlease send your OTP now.';
  const result = checked({ text, url: 'not a valid website link', expectedDomain: 'bank.example' });
  assert.equal(result.level, 'strong');
  assert.ok(result.findings.some(f => f.kind === 'credential' && f.evidence === 'send your OTP'));
  assert.ok(result.inputIssues.some(i => i.field === 'url'));
});
