const completeWebUrl = /^https?:\/\/[^/?#\\\s]/i;
const linkPattern = /\b(?:https?:|[a-z][a-z0-9+.-]*:\/\/)[^\s<>"'“”‘’]*/gi;
const domainLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

function parseWebUrl(value) {
  if (!completeWebUrl.test(value) || /[\\\s\u0000-\u001f\u007f]/u.test(value)) return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function isIp(hostname) {
  return hostname.startsWith('[') || /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
}

function withoutRootDot(hostname) {
  return hostname.replace(/\.$/, '');
}

export function parseExpectedDomain(value) {
  if (!value) return null;
  const isUrl = /^https?:/i.test(value);
  if (!isUrl && /[/:?#@%\\]/u.test(value)) return null;
  const parsed = parseWebUrl(isUrl ? value : 'https://' + value);
  if (!parsed || parsed.username || parsed.password || isIp(parsed.hostname)) return null;

  const hostname = withoutRootDot(parsed.hostname);
  const labels = hostname.split('.');
  return hostname.length <= 253 && labels.length > 1 && labels.every(label => domainLabel.test(label))
    ? hostname
    : null;
}

function trimLinkPunctuation(value) {
  const openings = { ')': '(', ']': '[', '}': '{' };
  const balance = { '(': 0, '[': 0, '{': 0 };
  for (const character of value) {
    if (Object.hasOwn(balance, character)) balance[character]++;
    else if (Object.hasOwn(openings, character)) balance[openings[character]]--;
  }

  let end = value.length;
  while (end > 0) {
    const character = value[end - 1];
    if (/[.,!?;:]/.test(character)) {
      end--;
    } else if (Object.hasOwn(openings, character) && balance[openings[character]] < 0) {
      balance[openings[character]]++;
      end--;
    } else {
      break;
    }
  }
  return value.slice(0, end) || value;
}

export function inspectUrls({ text, url, expectedDomain }) {
  const inputIssues = [];
  const findings = [];
  const urls = [];
  const expected = parseExpectedDomain(expectedDomain.trim());
  if (expectedDomain.trim() && !expected) {
    inputIssues.push({ field: 'expectedDomain', message: 'Enter a domain such as bank.example or its complete HTTP or HTTPS URL.' });
  }

  const candidates = new Map();
  if (url.trim()) candidates.set(url.trim(), 'url');
  let cursor = 0;
  const textParts = [];
  for (const link of text.matchAll(linkPattern)) {
    const original = trimLinkPunctuation(link[0]);
    if (!candidates.has(original)) candidates.set(original, 'text');
    textParts.push(text.slice(cursor, link.index), '\n' + ' '.repeat(original.length - 1));
    cursor = link.index + original.length;
  }
  textParts.push(text.slice(cursor));
  const textWithoutLinks = textParts.join('');
  const hasText = cursor === 0 ? Boolean(text.trim()) : /[^\s\p{P}\p{S}]/u.test(textWithoutLinks);

  const invalidFields = new Set();
  for (const [original, field] of candidates) {
    const parsed = parseWebUrl(original);
    if (!parsed) {
      invalidFields.add(field);
      continue;
    }

    const hostname = parsed.hostname;
    const comparableHost = withoutRootDot(hostname);
    const expectedDomainMatch = expected === null ? null
      : comparableHost === expected || comparableHost.endsWith('.' + expected);
    urls.push({ original, hostname, expectedDomainMatch });

    if (isIp(hostname)) {
      findings.push({
        id: 'url-ip-host', kind: 'url', severity: 'review', evidence: original,
        explanation: 'This link uses the IP address ' + hostname + ' instead of a named domain.',
      });
    }
    if (expectedDomainMatch === false) {
      findings.push({
        id: 'url-domain-mismatch', kind: 'url', severity: 'review', evidence: original,
        explanation: 'The link hostname is ' + hostname + ', which does not match ' + expected + ' or one of its subdomains.',
      });
    }
  }

  for (const field of invalidFields) {
    const message = field === 'url'
      ? 'Enter a complete URL starting with https:// or http://.'
      : 'One or more links in the text are malformed or use an unsupported scheme. Only complete HTTP and HTTPS URLs are supported.';
    inputIssues.push({ field, message });
  }

  return { findings, inputIssues, urls, textWithoutLinks, hasText };
}
