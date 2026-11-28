import { analyze, INPUT_LIMITS } from '../analysis/analyze.js';
import { initializeInputModes } from './input-modes.js';

const form = document.querySelector('#check-form');
const fields = {
  text: document.querySelector('#message'),
  url: document.querySelector('#website'),
  expectedDomain: document.querySelector('#expected-domain'),
};
const errors = {
  text: document.querySelector('#message-error'),
  url: document.querySelector('#website-error'),
  expectedDomain: document.querySelector('#domain-error'),
  input: document.querySelector('#input-error'),
};
const output = document.querySelector('#result-content');
const empty = document.querySelector('#empty-state');
const announcements = document.querySelector('#announcements');
const resultsTitle = document.querySelector('#results-title');

const limitHints = {
  text: document.querySelector('#message-limit'),
  url: document.querySelector('#website-limit'),
  expectedDomain: document.querySelector('#domain-limit'),
};
for (const [field, hint] of Object.entries(limitHints)) {
  hint.textContent = `Up to ${INPUT_LIMITS[field].toLocaleString('en-US')} characters. Some symbols, including emoji, count as more than one character.`;
}
// Preserve pasted content: the core reports oversized fields without truncation
// and can still analyze valid companion input. Do not set HTML maxlength here.

const levels = {
  strong: 'Strong warning signs',
  review: 'Review recommended',
  low: 'No obvious warning signs found. Verify independently.',
};
const examples = {
  message: { text: 'Your account will be blocked. Send your OTP to our agent immediately.' },
  website: { url: 'https://bank.example.evil.example/login', expectedDomain: 'bank.example' },
  advertisement: { text: 'Guaranteed 40% return. Pay an upfront registration fee today.' },
};

// User input and core output are always rendered as text, never as HTML or links.
function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function resetOutput() {
  output.replaceChildren();
  output.hidden = true;
  empty.hidden = false;
  for (const error of Object.values(errors)) {
    error.textContent = '';
    error.hidden = true;
  }
  for (const field of Object.values(fields)) field.removeAttribute('aria-invalid');
  announcements.textContent = '';
}

function showIssues(issues) {
  for (const issue of issues) {
    const error = errors[issue.field] ?? errors.input;
    error.textContent += `${error.textContent ? ' ' : ''}${issue.message}`;
    error.hidden = false;
    fields[issue.field]?.setAttribute('aria-invalid', 'true');
  }
}

function section(title, className = '') {
  const block = node('section', undefined, `result-section ${className}`.trim());
  block.append(node('h3', title));
  return block;
}

function showResult(result) {
  const concern = node('div', undefined, 'concern');
  concern.dataset.level = result.level;
  concern.append(node('p', 'Concern level'), node('h3', levels[result.level]));
  output.append(concern);

  const evidence = section('What we spotted');
  const explanations = section('Why it matters');
  if (result.findings.length) {
    const quotes = node('ol');
    const reasons = node('ol');
    for (const finding of result.findings) {
      const quote = node('li');
      quote.append(node('code', finding.evidence, 'evidence'));
      quotes.append(quote);
      reasons.append(node('li', finding.explanation));
    }
    evidence.append(quotes);
    explanations.append(reasons);
  } else {
    evidence.append(node('p', 'No obvious warning signs in the submitted content. This does not prove safety.'));
    explanations.append(node('p', 'These checks cover a limited set of English-language patterns. A convincing scam may contain none of them.'));
  }
  const next = section('What to do next', 'next-step');
  next.append(node('p', result.nextStep));
  output.append(evidence, explanations, next);

  if (result.urls.length) {
    const domains = section('The link, at a glance');
    for (const url of result.urls) {
      const card = node('div', undefined, 'domain-card');
      card.append(node('p', 'Actual hostname'), node('code', url.hostname, 'hostname'));
      card.append(node('p', 'Submitted link'), node('code', url.original));
      const comparison = url.expectedDomainMatch === true
        ? 'Matches the domain you entered (or one of its subdomains).'
        : url.expectedDomainMatch === false
          ? 'Does not match the domain you entered or its subdomains.'
          : 'No valid expected domain supplied; no domain comparison made.';
      card.append(node('p', comparison, 'comparison'));
      if (url.expectedDomainMatch !== null) {
        card.append(node('p', 'Expected domain you entered: ' + fields.expectedDomain.value));
      }
      domains.append(card);
    }
    domains.append(node('p', 'A match does not establish that a domain is official. The website itself has not been verified.'));
    output.append(domains);
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  resetOutput();
  let result;
  try {
    result = analyze(Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.value])));
  } catch {
    // Fail closed without logging submitted content or substituting a verdict.
    showIssues([{ field: 'input', message: 'The check could not finish. Clear the fields and try again; no result has been produced.' }]);
    announcements.textContent = errors.input.textContent;
    fields.text.focus();
    return;
  }
  showIssues(result.inputIssues);
  empty.hidden = true;
  output.hidden = false;
  // The core reports an input-level issue when nothing can be analyzed.
  // Never present its low level as a reassuring verdict for such submissions.
  const invalidInput = result.inputIssues.some(issue => issue.field === 'input');
  if (invalidInput) {
    const guidance = section('Check your input');
    guidance.append(node('p', result.nextStep));
    output.append(guidance);
  } else {
    showResult(result);
  }
  const issueCount = result.inputIssues.length;
  announcements.textContent = `${invalidInput ? 'Check your input.' : `Check complete. ${levels[result.level]}`} ${issueCount ? `${issueCount} input issue${issueCount === 1 ? '' : 's'} to review.` : ''}`.trim();
  if (issueCount) {
    const issueField = result.inputIssues.find(issue => fields[issue.field]);
    (fields[issueField?.field] ?? fields.text).focus();
  } else {
    resultsTitle.focus({ preventScroll: true });
    if (window.matchMedia('(max-width: 720px)').matches) resultsTitle.scrollIntoView({ block: 'start' });
  }
});

for (const field of Object.values(fields)) {
  field.addEventListener('input', resetOutput);
}

document.querySelector('#clear-button').addEventListener('click', () => {
  form.reset();
  resetOutput();
  fields.text.focus();
  announcements.textContent = 'All fields and results cleared.';
});

for (const button of document.querySelectorAll('[data-example]')) {
  button.addEventListener('click', () => {
    form.reset();
    resetOutput();
    const example = examples[button.dataset.example];
    for (const [key, value] of Object.entries(example)) fields[key].value = value;
    (example.text ? fields.text : fields.url).focus();
    announcements.textContent = `Fictional ${button.dataset.example} example loaded. Choose Check for warning signs to analyze it.`;
  });
}

initializeInputModes({ fields, resetOutput });
document.querySelector('#check-button').disabled = false;
