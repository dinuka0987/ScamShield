const credentialRequest = /\b(?:share|send|reveal|provide|give|tell|text|forward|submit|reply\s+with)\s+(?:(?:us|me|them)\s+)?(?:(?:your|the|a|this)\s+)?(?:(?:account|login|bank(?:ing)?|card)\s+)?(?:OTPs?|PINs?|passwords?|one[-\s]time\s+(?:password|passcode|(?:security\s+)?code)|card\s+security\s+code|CVV2?|CVC2?)\b/gi;
const urgency = /\b(?:urgent(?:ly)?|immediately|right\s+now|act\s+now|hurry|as\s+soon\s+as\s+possible|limited[-\s]time|last\s+chance|time\s+is\s+running\s+out|within\s+\d+\s+minutes?)\b/gi;
const guarantee = /\b(?:guarantee(?:d|s)?\s+(?:(?:\d+(?:\.\d+)?%|daily|weekly|monthly|investment|fixed|high|risk[-\s]free)\s+){0,3}(?:returns?|profits?|earnings?)|(?:returns?|profits?|earnings?)\s+(?:(?:are|is)\s+)?guaranteed)\b/gi;
const upfrontFee = /\b(?:up[-\s]?front\s+(?:(?:registration|processing|activation)\s+)?(?:fees?|payments?|deposits?)|(?:fees?|payments?|deposits?)\s+(?:(?:are|is|paid|required)\s+){0,2}(?:up[-\s]?front|in\s+advance))\b/gi;
const paymentRequest = /\b(?:pay|send|transfer|wire|deposit)\s+(?:(?:us|me|them)\s+)?(?:[$€£]\s*\d[\d,.]*|(?:USD|LKR|RS\.?)\s*\d[\d,.]*|\d[\d,.]*\s*(?:USD|LKR|rupees)\b|(?:(?:us|me|them|the|a|an|your)\s+)?(?:(?:up[-\s]?front|registration|processing|activation)\s+)?(?:fees?|deposits?|money|funds|balance|payment|in\s+full)\b)|\b(?:make|complete|submit)\s+(?:(?:a|the|your)\s+)?payment\b|\b(?:payment|fee)\s+(?:is\s+)?(?:due|required)\b|\bpay(?=\s+(?:now|right\s+now|immediately)\b)/gi;
const paymentDeadline = /\b(?:pay|send|transfer|wire|deposit)\b.{0,90}?\s((?:right\s+)?now)\b/gi;
const protectivePrefix = /\b(?:never(?:\s+ever)?|cannot|not(?!\s+only\b)|(?:do|does|did|should|must|will|can)\s+not|(?:do|does|did|should|must|wo|ca)n['’]t|(?:no\s+need|required\s+not)\s+to|avoid|refrain\s+from|beware(?:\s+of)?|be\s+wary\s+of|watch\s+out\s+for|without|no)(?:\s+(?:\w+['’]?\w*)){0,7}\s*$/i;
const protectiveSuffix = /^\s+(?:(?:is|are|was|were)\s+(?:not|never)\s+(?:required|requested|offered|available|promised|guaranteed|needed)|(?:is|are)\s+(?:impossible|unrealistic))\b/i;
const protectiveEnding = /^\s+(?:with|to)\s+(?:no\s+one|nobody)\b/i;
// Start at a whitespace run's first character to avoid retrying its full length.
const clauseBreak = /[!?;:\r\n]+|(?<!\bRs)(?:(?<!\d)\.|\.(?!\d))|,(?!\d)\s*|(?<!\s)\s+(?:but|however|yet|instead|then|whereas)\s+|(?<!\s)\s+and\s+(?=please\b)/gi;

export function affirmativeMatches(text, pattern) {
  const matches = [];
  let start = 0;
  // Restrict protective context to its own clause, including callers that pass
  // a complete email or advertisement rather than one pre-split clause.
  for (const separator of [...text.matchAll(clauseBreak), { index: text.length, 0: '' }]) {
    const clause = text.slice(start, separator.index);
    for (const match of clause.matchAll(pattern)) {
      const before = clause.slice(Math.max(0, match.index - 160), match.index);
      const after = clause.slice(match.index + match[0].length, match.index + match[0].length + 64);
      if (!protectivePrefix.test(before) && !protectiveEnding.test(after) && !protectiveSuffix.test(after)) {
        match.index += start;
        matches.push(match);
      }
    }
    start = separator.index + separator[0].length;
  }
  return matches;
}

function makeFinding(id, kind, severity, evidence, explanation) {
  return { id, kind, severity, evidence, explanation };
}

function combinedEvidence(text, first, second) {
  const start = Math.min(first.index, second.index);
  const end = Math.max(first.index + first[0].length, second.index + second[0].length);
  return text.slice(start, end);
}

export function inspectText(text, original) {
  const findings = [];
  const signals = { guarantee: [], fee: [], payment: [], urgency: [] };
  let start = 0;
  for (const separator of [...text.matchAll(clauseBreak), { index: text.length, 0: '' }]) {
    const clause = text.slice(start, separator.index);
    for (const match of affirmativeMatches(clause, credentialRequest)) {
      findings.push(makeFinding('credential-request', 'credential', 'strong', match[0],
        'The message asks you to share a confidential sign-in or payment credential.'));
    }

    for (const [kind, pattern] of [
      ['guarantee', guarantee], ['fee', upfrontFee], ['payment', paymentRequest], ['urgency', urgency],
    ]) {
      for (const match of affirmativeMatches(clause, pattern)) {
        signals[kind].push({ 0: match[0], index: start + match.index });
      }
    }

    for (const match of affirmativeMatches(clause, paymentDeadline)) {
      signals.urgency.push({ 0: match[1], index: start + match.index + match[0].length - match[1].length });
    }
    start = separator.index + separator[0].length;
  }

  for (const match of signals.urgency) {
    findings.push(makeFinding('urgency', 'urgency', 'info', match[0],
      'The wording pressures you to act quickly, which can make it harder to verify the request.'));
  }

  if (signals.guarantee.length && signals.fee.length) {
    findings.push(makeFinding('guaranteed-return-upfront-fee', 'offer', 'strong',
      combinedEvidence(original, signals.guarantee[0], signals.fee[0]),
      'The offer promises a guaranteed return while asking for a fee before you receive it.'));
  }

  if (signals.payment.length && signals.urgency.length) {
    findings.push(makeFinding('pressured-payment', 'offer', 'strong',
      combinedEvidence(original, signals.payment[0], signals.urgency[0]),
      'The message asks for payment and pressures you to act before you have time to verify it.'));
  }
  return findings;
}
