import { affirmativeMatches } from './text.js';

const extremeDiscount = /\b(?:(?:9\d|100)\s*%\s*(?:off|discount)|(?:save|get)\s+(?:9\d|100)\s*%)/gi;
const prize = /\b(?:you(?:'ve| have)?\s+(?:won|been selected)|you are (?:a|the) winner|claim\s+(?:your|the)\s+(?:cash\s+)?(?:prize|lottery\s+winnings)|(?:prize|lottery)\s+winner)\b/gi;
const claimFee = /\b(?:(?:pay|send|transfer)\s+(?:(?:a|an|the|your)\s+)?(?:(?:up[-\s]?front|registration|processing|activation|release|claim)\s+)?fee|(?:up[-\s]?front|registration|processing|activation|release|claim)\s+(?:fee|payment))s?\b/gi;
const investment = /\b(?:guarantee(?:d|s)?\s+(?:(?:\d+(?:\.\d+)?%|daily|weekly|monthly|investment|fixed|high|risk[-\s]free)\s+){0,3}(?:returns?|profits?|earnings?)|(?:returns?|profits?|earnings?)\s+(?:(?:are|is)\s+)?guaranteed|(?:double|triple)\s+your\s+(?:money|investment)\s+(?:in|within)\s+\d{1,4}\s+(?:hours?|days?|weeks?)|risk[-\s]free\s+(?:investments?|profits?|returns?))\b/gi;
const offPlatform = /\b(?:(?:pay|send|transfer)\s+(?:(?:the|a|an|your)\s+)?(?:money|payment|fee|deposit|funds)\s+(?:only\s+)?(?:via|through|using|on)\s+(?:WhatsApp|Telegram|a\s+private\s+message)|(?:contact|message)\s+(?:us|me|our\s+agent)\s+only\s+(?:on|via|through)\s+(?:WhatsApp|Telegram))\b/gi;

const finding = (id, kind, severity, evidence, explanation) => ({ id, kind, severity, evidence, explanation });

export function inspectOffers(maskedText, original, hasStrongOffer) {
  const findings = [];
  for (const match of affirmativeMatches(maskedText, extremeDiscount)) {
    findings.push(finding('extreme-discount', 'offer', 'review', match[0],
      'A 90–100% discount is an unusually large claim. It can be legitimate, but verify the seller and the full terms independently before paying.'));
  }
  const claims = affirmativeMatches(maskedText, prize).filter(match =>
    /\b(?:prize|lottery|jackpot|winnings?|giveaway)\b/i.test(maskedText.slice(match.index, match.index + 160)));
  const fees = affirmativeMatches(maskedText, claimFee);
  if (claims.length) {
    const claim = claims[0];
    const fee = fees[0];
    const evidence = fee
      ? original.slice(Math.min(claim.index, fee.index), Math.max(claim.index + claim[0].length, fee.index + fee[0].length))
      : claim[0];
    findings.push(finding(fee ? 'prize-claim-fee' : 'prize-claim', 'offer', fee ? 'strong' : 'review', evidence,
      fee ? 'The message combines a prize claim with a fee before receiving it. Verify the organizer independently and do not pay to release an unexpected prize.'
        : 'An unexpected prize or winner claim needs independent verification. The wording alone does not prove that a prize is genuine or fake.'));
  }
  if (!hasStrongOffer) {
    for (const match of affirmativeMatches(maskedText, investment)) {
      findings.push(finding('investment-promise', 'offer', 'review', match[0],
        'Guaranteed or risk-free profit claims can conceal investment risk. Verify the provider and terms independently; this checker does not assess investments.'));
    }
  }
  for (const match of affirmativeMatches(maskedText, offPlatform)) {
    findings.push(finding('off-platform-contact', 'offer', 'review', match[0],
      'This directs payment or restricts contact to a messaging service. Legitimate businesses may use these services, so verify the seller through an independently known channel.'));
  }
  return findings;
}

function headerAddress(value) {
  const trimmed = value.trim();
  const angled = /^[^<>@]*<([^<>]+)>$/.exec(trimmed);
  const address = angled ? angled[1].trim() : trimmed;
  const match = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@([a-z0-9][a-z0-9.-]{0,251}[a-z0-9])\.?$/i.exec(address);
  if (!match) return null;
  const domain = match[1].toLowerCase().replace(/\.$/, '');
  const labels = domain.split('.');
  if (labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  return { evidence: address, domain };
}

const matchesDomain = (host, expected) => host === expected || host.endsWith('.' + expected);

export function inspectEmailHeaders(text, expected) {
  // Plain text headers only, ending at the first empty line. Never interpret
  // pasted HTML/MIME, quoted body headers, encoded display names, or attachments.
  const fromHeaders = [];
  const replyHeaders = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) break;
    const header = /^([a-z][a-z0-9-]*):[\t ]*(.*)$/i.exec(line);
    // A body line or folded/unsupported header makes this unsuitable for the
    // deliberately small metadata parser. The normal text checks still run.
    if (!header) return [];
    if (header[1].toLowerCase() === 'from') fromHeaders.push(header);
    if (header[1].toLowerCase() === 'reply-to') replyHeaders.push(header);
  }
  if (fromHeaders.length !== 1) return [];
  const from = headerAddress(fromHeaders[0][2]);
  if (!from) return [];
  const findings = [];
  if (expected && !matchesDomain(from.domain, expected)) {
    findings.push(finding('email-sender-domain', 'url', 'review', from.evidence,
      `The pasted sender domain is ${from.domain}, which does not match ${expected} or its subdomains. Verify the sender independently; pasted headers are not authenticated.`));
  }
  const reply = replyHeaders.length === 1 ? headerAddress(replyHeaders[0][2]) : null;
  if (reply && !matchesDomain(reply.domain, from.domain) && !matchesDomain(from.domain, reply.domain)
    && !(expected && matchesDomain(from.domain, expected) && matchesDomain(reply.domain, expected))) {
    findings.push(finding('email-reply-domain', 'url', 'review', reply.evidence,
      `The pasted Reply-To domain is ${reply.domain}, different from the sender domain ${from.domain}. Legitimate services may use different addresses; verify where a reply would go before sharing information.`));
  }
  return findings;
}
