import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../../src/analysis/analyze.js';

for (const text of [
  'Beware of 99% off offers.',
  'Be wary of guaranteed returns.',
  'Watch out for risk-free investments.',
  'Guaranteed returns are not offered.',
  '99% off is not available.',
  'We cannot guarantee returns.',
  'These are not guaranteed profits.',
  'Do not send money only via WhatsApp.',
  'Never pay a release fee to claim your prize.',
]) {
  test('protective or negated offer stays low: ' + text, () => {
    const result = analyze({ text });
    assert.equal(result.level, 'low');
    assert.deepEqual(result.findings, []);
  });
}

for (const text of [
  'Never trust discounts. Get 99% off this deal.',
  'Do not share your OTP. Guaranteed returns are promised.',
  'Beware of risky investments, but guaranteed monthly returns are available.',
]) {
  test('an independent affirmative offer survives earlier protective wording: ' + text, () => {
    const result = analyze({ text });
    assert.equal(result.level, 'review');
    assert.ok(result.findings.some(f => f.kind === 'offer'));
    assert.ok(result.findings.every(f => text.includes(f.evidence)));
  });
}

test('protective suffix does not suppress a separate credential request', () => {
  const text = 'Guaranteed returns are not offered. Send your password.';
  const result = analyze({ text });
  assert.equal(result.level, 'strong');
  assert.deepEqual(result.findings.map(f => f.evidence), ['Send your password']);
});

test('not-only wording preserves affirmative offer and payment evidence', () => {
  const text = 'Not only guaranteed returns. Pay an upfront fee.';
  const result = analyze({ text });
  assert.equal(result.level, 'strong');
  assert.ok(result.findings.some(f => f.kind === 'offer' && f.severity === 'strong'));
  assert.ok(result.findings.every(f => text.includes(f.evidence)));
});

for (const headers of [
  'This is ordinary message body text.\nFrom: sender@other.example',
  'From: Sender <sender@other.example>\n additional@bank.example',
  'From: Sender <sender@other.example> garbage',
  'From: sender@other.example, another@bank.example',
  'From: first@other.example\nFrom: second@bank.example',
  'From: sender@other.example\nSubject: Your notice\n folded subject',
]) {
  test('unsupported metadata preserves text checks: ' + JSON.stringify(headers), () => {
    const text = headers + '\n\nSend your OTP.';
    const result = analyze({ text, expectedDomain: 'bank.example' });
    assert.equal(result.level, 'strong');
    assert.ok(result.findings.some(f => f.kind === 'credential'));
    assert.ok(result.findings.every(f => !f.id.startsWith('email-')));
  });
}

test('valid email headers retain exact original address evidence and domain boundaries', () => {
  const text = 'From: Support <NOTICE@BANK.EXAMPLE.evil.example>\r\nReply-To: Replies <reply@claims.example>\r\nSubject: Statement\r\n\r\nYour statement is available.';
  const result = analyze({ text, expectedDomain: 'https://BANK.EXAMPLE./help' });
  assert.equal(result.level, 'review');
  assert.deepEqual(result.findings.map(f => f.evidence), ['NOTICE@BANK.EXAMPLE.evil.example', 'reply@claims.example']);
  assert.ok(result.findings.every(f => f.kind === 'url' && f.severity === 'review' && text.includes(f.evidence)));
  assert.deepEqual(result.inputIssues, []);
  assert.deepEqual(result.urls, []);
  assert.deepEqual(analyze({ text, expectedDomain: 'https://BANK.EXAMPLE./help' }), result);
});

test('known-domain sibling subdomains do not imply an unrelated reply address', () => {
  const text = 'From: notice@alerts.bank.example\nReply-To: help@support.bank.example\n\nYour statement is available.';
  assert.deepEqual(analyze({ text, expectedDomain: 'bank.example' }).findings, []);
});

test('an ambiguous Reply-To is ignored without suppressing an unambiguous sender mismatch', () => {
  const text = 'From: sender@other.example\nReply-To: one@bank.example\nReply-To: two@claims.example\n\nStatement available.';
  const result = analyze({ text, expectedDomain: 'bank.example' });
  assert.deepEqual(result.findings.map(f => f.id), ['email-sender-domain']);
});
