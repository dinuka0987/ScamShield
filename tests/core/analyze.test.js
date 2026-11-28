import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze } from '../../src/analysis/analyze.js';

test('an explicit OTP request is a strong credential warning', () => {
  const result = analyze({ text: 'To continue, please Share your OTP with our agent.' });
  assert.equal(result.level, 'strong');
  assert.deepEqual(result.findings.map(({ kind, severity, evidence }) => ({ kind, severity, evidence })), [
    { kind: 'credential', severity: 'strong', evidence: 'Share your OTP' },
  ]);
  assert.match(result.nextStep, /official app/);
});

test('protective credential reminders produce no credential finding', () => {
  for (const text of [
    'Never share your OTP.',
    'Do not reveal your PIN or send your password.',
    'We will never ask you to send us your card security code.',
    'For your safety, share your OTP with no one.',
  ]) {
    const result = analyze({ text });
    assert.equal(result.level, 'low', text);
    assert.deepEqual(result.findings, [], text);
  }
});

test('protective wording does not suppress a separate credential request', () => {
  for (const text of [
    'Never share your OTP. Send us your password to continue.',
    'Never share your OTP, but send us your password to continue.',
    'Never share your OTP and please send us your password.',
  ]) {
    const result = analyze({ text });
    assert.equal(result.level, 'strong', text);
    assert.deepEqual(result.findings.map(finding => finding.evidence), [text.match(/send us your password/i)[0]]);
  }
});

test('PIN, password, and card security code requests are strong', () => {
  for (const text of ['Reveal your PIN.', 'Give us your password.', 'Reply with your card security code.']) {
    const result = analyze({ text });
    assert.equal(result.level, 'strong', text);
    assert.equal(result.findings[0].evidence, text.slice(0, -1));
  }
});

test('ordinary notifications have no obvious warning signs', () => {
  const result = analyze({ text: 'Your monthly statement is now available in the banking app.' });
  assert.equal(result.level, 'low');
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.inputIssues, []);
  assert.match(result.nextStep, /Verify .*independently/);
});

test('a domain mismatch is review evidence and names the actual hostname', () => {
  const url = 'https://customer-support.example/login';
  const result = analyze({ url, expectedDomain: 'bank.example' });
  assert.equal(result.level, 'review');
  assert.deepEqual(result.urls, [
    { original: url, hostname: 'customer-support.example', expectedDomainMatch: false },
  ]);
  assert.equal(result.findings[0].evidence, url);
  assert.match(result.findings[0].explanation, /customer-support\.example.*bank\.example/);
  assert.match(result.nextStep, /official service/);
});

test('an exact domain matches after normalizing the expected URL and hostname', () => {
  const result = analyze({ url: 'HTTPS://BANK.EXAMPLE/portal', expectedDomain: 'https://BANK.EXAMPLE./help' });
  assert.equal(result.level, 'low');
  assert.deepEqual(result.inputIssues, []);
  assert.equal(result.urls[0].hostname, 'bank.example');
  assert.equal(result.urls[0].expectedDomainMatch, true);
});

test('a legitimate subdomain matches the expected domain', () => {
  const result = analyze({ url: 'https://login.accounts.bank.example', expectedDomain: ' BANK.EXAMPLE ' });
  assert.equal(result.urls[0].expectedDomainMatch, true);
  assert.deepEqual(result.findings, []);
});

test('deceptive prefixes and suffixes do not match', () => {
  for (const host of ['bank.example.evil.example', 'notbank.example']) {
    const result = analyze({ url: 'https://' + host, expectedDomain: 'bank.example' });
    assert.equal(result.level, 'review');
    assert.equal(result.urls[0].hostname, host);
    assert.equal(result.urls[0].expectedDomainMatch, false);
  }
});

test('IPv4 and IPv6 hosts warrant review, independently of any domain mismatch', () => {
  const ipv4 = analyze({ url: 'http://192.0.2.10/claim', expectedDomain: 'bank.example' });
  assert.equal(ipv4.level, 'review');
  assert.equal(ipv4.urls[0].hostname, '192.0.2.10');
  assert.deepEqual(ipv4.findings.map(finding => finding.id), ['url-ip-host', 'url-domain-mismatch']);
  const ipv6 = analyze({ url: 'https://[2001:db8::1]/claim' });
  assert.equal(ipv6.level, 'review');
  assert.equal(ipv6.urls[0].hostname, '[2001:db8::1]');
  assert.equal(ipv6.urls[0].expectedDomainMatch, null);
  assert.deepEqual(ipv6.findings.map(finding => finding.id), ['url-ip-host']);
});

test('an invalid, schemeless, or unsupported standalone URL produces issues', () => {
  for (const url of ['https://', 'bank.example/login', 'https:/bank.example', 'ftp://bank.example']) {
    const result = analyze({ url });
    assert.equal(result.level, 'low');
    assert.deepEqual(result.urls, []);
    assert.deepEqual(result.inputIssues.map(issue => issue.field), ['url', 'input']);
    assert.match(result.inputIssues[0].message, /https:\/\/.*http:\/\//);
  }
});

test('malformed URLs do not prevent companion text from being checked', () => {
  const result = analyze({ url: 'https://', text: 'Send your OTP to continue.' });
  assert.equal(result.level, 'strong');
  assert.equal(result.findings[0].evidence, 'Send your OTP');
  assert.deepEqual(result.inputIssues.map(issue => issue.field), ['url']);
});

test('an unsupported or malformed embedded URL is reported', () => {
  const result = analyze({ text: '(ftp://bank.example).' });
  assert.deepEqual(result.urls, []);
  assert.deepEqual(result.inputIssues.map(issue => issue.field), ['text', 'input']);
});

test('invalid expected domains leave the match unknown and still allow URL analysis', () => {
  for (const expectedDomain of ['bank..example', '*.bank.example', 'bank.example/path', '-bank.example', '192.0.2.10']) {
    const result = analyze({ url: 'https://bank.example', expectedDomain });
    assert.equal(result.urls[0].expectedDomainMatch, null, expectedDomain);
    assert.deepEqual(result.inputIssues.map(issue => issue.field), ['expectedDomain']);
  }
});

test('guaranteed returns combined with an upfront fee show both phrases', () => {
  const text = 'Guaranteed 12.5% returns! Read https://offers.example. An upfront registration fee is required.';
  const result = analyze({ text });
  assert.equal(result.level, 'strong');
  const finding = result.findings.find(finding => finding.kind === 'offer');
  assert.equal(finding.evidence, 'Guaranteed 12.5% returns! Read https://offers.example. An upfront registration fee');
  assert.match(result.nextStep, /before paying/);
  assert.equal(analyze({ text: 'No guaranteed returns. An upfront fee is required.' }).level, 'low');
});

test('a payment request combined with immediate pressure is strong', () => {
  for (const text of [
    'Pay the fee immediately to claim the prize.',
    'Pay $12.50 now to claim the prize.',
    'Send Rs. 5,000 right now to claim the prize.',
    'Transfer 5,000 LKR right now to claim the prize.',
  ]) {
    const result = analyze({ text });
    assert.equal(result.level, 'strong', text);
    assert.equal(result.findings.find(finding => finding.kind === 'offer').evidence, text.split(' to ')[0]);
    assert.match(result.nextStep, /before paying/);
  }
  assert.equal(analyze({ text: 'Do not pay the fee immediately.' }).level, 'low');
});

test('empty, entirely invalid, and domain-only inputs return issues', () => {
  for (const input of [undefined, { text: ' \t' }, { expectedDomain: 'bank.example' }, null, 7, []]) {
    const result = analyze(input);
    assert.equal(result.level, 'low');
    assert.deepEqual(result.findings, []);
    assert.deepEqual(result.urls, []);
    assert.ok(result.inputIssues.some(issue => issue.field === 'input'));
  }
  assert.deepEqual(analyze({ text: false }).inputIssues.map(issue => issue.field), ['text', 'input']);
});

test('links are extracted from text, preserving their exact text and handling punctuation', () => {
  const result = analyze({ text: 'See (https://login.bank.example/path_(one)), then “HTTP://other.example/”.',
    expectedDomain: 'bank.example' });
  assert.equal(result.level, 'review');
  assert.deepEqual(result.urls, [
    { original: 'https://login.bank.example/path_(one)', hostname: 'login.bank.example', expectedDomainMatch: true },
    { original: 'HTTP://other.example/', hostname: 'other.example', expectedDomainMatch: false },
  ]);
  assert.deepEqual(result.inputIssues, []);
});

test('urgency alone is informational and cannot produce strong', () => {
  const result = analyze({ text: 'Urgent: act now to read the announcement.' });
  assert.equal(result.level, 'low');
  assert.ok(result.findings.length > 0);
  assert.ok(result.findings.every(finding => finding.kind === 'urgency' && finding.severity === 'info'));
});

test('deterministic output deduplicates findings and preserves evidence', () => {
  const url = 'https://fake.example/';
  const text = 'Share your OTP. Share your OTP. Visit ' + url + ' or ' + url;
  const inputs = { text, url, expectedDomain: 'bank.example' };
  const result = analyze(inputs);
  assert.deepEqual(result, analyze(inputs));
  assert.equal(result.urls.length, 1);
  assert.deepEqual(result.findings.map(finding => finding.evidence), ['Share your OTP', url]);
  assert.ok(result.findings.every(finding => text.includes(finding.evidence) || url.includes(finding.evidence)));
  assert.ok(result.findings.every(finding => finding.explanation.trim()));
  assert.match(result.nextStep, /official app/);
});
