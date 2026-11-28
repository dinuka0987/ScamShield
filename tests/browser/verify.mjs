// Dependency-free real-browser checks using Chromium's DevTools protocol.
// Start `npm start`, then run `node tests/browser/verify.mjs` (Node >=22).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { INPUT_LIMITS } from '../../src/analysis/analyze.js';

const configuredUrl = new URL(process.env.SCAMSHIELD_URL ?? 'http://127.0.0.1:3000/');
const applicationRoot = new URL(process.env.SCAMSHIELD_BASE_PATH ?? '/', configuredUrl);
assert.equal(applicationRoot.origin, configuredUrl.origin, 'Use the same local origin for both pages');
assert.ok(applicationRoot.pathname.endsWith('/'), 'The application base path must end in /');
const checkerPath = new URL('fraud-checker', applicationRoot).pathname;
const base = configuredUrl.pathname === applicationRoot.pathname || configuredUrl.pathname === new URL('index.html', applicationRoot).pathname
  ? new URL('fraud-checker', applicationRoot).href : configuredUrl.href;
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname), 'Use a local test server');
assert.equal((await fetch(base)).status, 200, 'Start the documented local server first');
const profile = await mkdtemp(join(tmpdir(), 'scamshield-browser-'));
const artifacts = await mkdtemp(join(tmpdir(), 'scamshield-evidence-'));
const browser = spawn(process.env.CHROMIUM_BIN ?? 'chromium', [
  '--headless', '--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking',
  '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

let socket;
let serial = 0;
const pending = new Map();
const requests = [];
const consoleCalls = [];
const runtimeErrors = [];
const dialogs = [];
const storageWrites = [];
const requestMethods = [];
const attachmentChecks = new Set();
let passed = 0;

async function until(check, label, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(50);
  }
  throw new Error(`Timed out: ${label}`);
}

function send(method, params = {}, sessionId) {
  const id = ++serial;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 10_000);
    pending.set(id, {
      resolve: value => { clearTimeout(timer); resolve(value); },
      reject: error => { clearTimeout(timer); reject(error); },
    });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  assert.ok(!response.exceptionDetails, JSON.stringify(response.exceptionDetails));
  return response.result.value;
}

async function fill({ text = '', url = '', expectedDomain = '' } = {}) {
  await evaluate(`(() => {
    const values = ${JSON.stringify({ message: text, website: url, 'expected-domain': expectedDomain })};
    for (const [id, value] of Object.entries(values)) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
  })()`);
}

async function check(input) {
  await fill(input);
  await evaluate("document.querySelector('#check-button').click()");
  return state();
}

// Native browser insertion exercises actual control length behavior; assigning
// .value alone would not detect accidental maxlength clipping of pasted input.
async function insertText(id, text) {
  await evaluate(`document.getElementById(${JSON.stringify(id)}).focus()`);
  await send('Input.insertText', { text });
}

function state() {
  return evaluate(`(() => ({
    level: document.querySelector('.concern')?.dataset.level ?? null,
    result: document.querySelector('#result-content').textContent,
    evidence: [...document.querySelectorAll('.evidence')].map(e => e.textContent),
    sections: [...document.querySelectorAll('#result-content h3')].map(e => e.textContent),
    errors: [...document.querySelectorAll('.field-error:not([hidden]), .validation-summary:not([hidden])')].map(e => e.textContent),
    hostnames: [...document.querySelectorAll('.hostname')].map(e => e.textContent),
    values: [...document.querySelectorAll('#check-form input:not([type=file]), #check-form textarea')].map(e => e.value),
    links: document.querySelectorAll('#result-content a').length,
    announcement: document.querySelector('#announcements').textContent,
    outputHidden: document.querySelector('#result-content').hidden,
    focus: document.activeElement.id,
  }))()`);
}

async function test(label, run) {
  await run();
  passed++;
  console.log(`PASS ${label}`);
}

async function key(key, code, virtualKey) {
  const params = { key, code, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey };
  const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined;
  await send('Input.dispatchKeyEvent', { ...params, type: 'keyDown', text, unmodifiedText: text });
  await send('Input.dispatchKeyEvent', { ...params, type: 'keyUp' });
}

async function screenshot(name, viewportOnly = false) {
  // Wait for page-entry and hover effects, without waiting on ambient loops.
  await evaluate(`Promise.all(document.getAnimations()
    .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
    .map(animation => animation.finished.catch(() => {})))`);
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !viewportOnly });
  await writeFile(join(artifacts, name), Buffer.from(data, 'base64'));
}

try {
  const endpoint = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error('Chromium did not start')), 10_000);
    browser.once('error', reject);
    browser.once('exit', code => { clearTimeout(timer); reject(new Error(`Chromium exited ${code}`)); });
    browser.stderr.on('data', data => {
      stderr += data.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolve(new URL(match[1])); }
    });
  });
  let target;
  await until(async () => {
    const targets = await (await fetch(`http://${endpoint.host}/json/list`)).json();
    target = targets.find(item => item.type === 'page');
    return Boolean(target);
  }, 'Chromium page target');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const handler = pending.get(message.id);
      if (!handler) return;
      pending.delete(message.id);
      if (message.error) handler.reject(new Error(message.error.message));
      else handler.resolve(message.result);
    }
    if (message.method === 'Network.requestWillBeSent') {
      const requestUrl = message.params.request.url;
      requests.push(requestUrl.startsWith('data:') ? requestUrl.slice(0, requestUrl.indexOf(',') + 1) + '[inline bytes omitted]' : requestUrl);
      requestMethods.push({ method: message.params.request.method, hasPostData: Boolean(message.params.request.hasPostData) });
    }
    if (message.method === 'Target.attachedToTarget') {
      const session = message.params.sessionId;
      const targetId = message.params.targetInfo.targetId;
      const attachment = (async () => {
        await send('Network.enable', {}, session);
        await send('Runtime.enable', {}, session);
        await send('Runtime.runIfWaitingForDebugger', {}, session);
      })().catch(async failure => {
        // Cancel/Clear may terminate this worker while monitoring is attaching.
        // Ignore a closed-session protocol error only after confirming that
        // exact target no longer exists; application exceptions still fail.
        if (/session.*not found|target closed/i.test(failure.message)) {
          const { targetInfos } = await send('Target.getTargets');
          if (!targetInfos.some(target => target.targetId === targetId)) return;
        }
        runtimeErrors.push(failure.message);
      });
      attachmentChecks.add(attachment);
      attachment.finally(() => attachmentChecks.delete(attachment));
    }
    if (message.method === 'Runtime.consoleAPICalled') consoleCalls.push(message.params.type);
    if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.text);
    if (message.method === 'Page.javascriptDialogOpening') {
      dialogs.push(message.params.type);
      send('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
    }
    if (message.method === 'DOMStorage.domStorageItemAdded' || message.method === 'DOMStorage.domStorageItemUpdated') storageWrites.push(message.method);
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('DOMStorage.enable');
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false });
  const version = await send('Browser.getVersion');
  console.log(`Browser: ${version.product}`);
  await test('homepage opens first and its CTA navigates to the checker with a working home link', async () => {
    await send('Page.navigate', { url: applicationRoot.href });
    await until(() => evaluate("document.querySelector('#checker-link') !== null"), 'homepage startup');
    assert.equal(await evaluate("document.querySelector('#checker-link').getAttribute('href')"), checkerPath);
    await evaluate("document.querySelector('#checker-link').click()");
    await until(() => evaluate("document.querySelector('#check-button')?.disabled === false"), 'checker navigation');
    assert.ok(await evaluate(`location.pathname.startsWith(${JSON.stringify(checkerPath)})`));
    assert.equal(await evaluate("document.querySelector('.wordmark').getAttribute('href')"), applicationRoot.pathname);
    await evaluate("document.querySelector('.wordmark').click()");
    await until(() => evaluate(`location.pathname === ${JSON.stringify(applicationRoot.pathname)} && document.querySelector('#checker-link') !== null`), 'home navigation');
    await evaluate("document.querySelector('#checker-link').click()");
    await until(() => evaluate("document.querySelector('#check-button')?.disabled === false"), 'return to checker');
  });
  await screenshot('desktop-empty.png');
  const initialRequests = requests.length;

  await test('optional Gemini panel requires consent and opening it never transmits content', async () => {
    const before = requests.length;
    await evaluate("document.querySelector('#gemini-panel').open = true");
    assert.equal(await evaluate("document.querySelector('#gemini-consent').checked"), false);
    if (!await evaluate("document.querySelector('meta[name=scamshield-gemini-endpoint]').content")) {
      assert.equal(await evaluate("document.querySelector('#gemini-button').disabled"), true);
      assert.match(await evaluate("document.querySelector('#gemini-availability').textContent"), /not connected/);
    }
    assert.equal(requests.length, before);
    await evaluate("document.querySelector('#gemini-panel').open = false");
  });

  await test('message-only: real credential evidence, ordered result sections, live announcement', async () => {
    const result = await check({ text: 'Please send your OTP now.' });
    assert.equal(result.level, 'strong');
    assert.ok(result.evidence.includes('send your OTP'));
    assert.deepEqual(result.sections.slice(1, 4), ['What we spotted', 'Why it matters', 'What to do next']);
    assert.match(result.announcement, /Strong warning signs/);
    assert.match(result.result, /official app/);
  });
  await test('standalone deceptive URL: actual hostname, mismatch, no clickable URL', async () => {
    const result = await check({ url: 'https://bank.example.evil.example/login', expectedDomain: 'bank.example' });
    assert.equal(result.level, 'review');
    assert.deepEqual(result.hostnames, ['bank.example.evil.example']);
    assert.match(result.result, /Does not match/);
    assert.match(result.result, /The website itself has not been verified\./);
    assert.equal(result.links, 0);
  });
  await test('advertisement-only: strong offer result', async () => {
    const result = await check({ text: 'Guaranteed 40% return. Pay an upfront registration fee today.' });
    assert.equal(result.level, 'strong');
    assert.match(result.result, /before paying/);
  });
  await test('protective reminder: no credential warning or claim of safety', async () => {
    const result = await check({ text: 'Never share your OTP.' });
    assert.equal(result.level, 'low');
    assert.deepEqual(result.evidence, []);
    assert.match(result.result, /This does not prove safety/);
  });
  await test('separate password request survives protective reminder', async () => {
    const result = await check({ text: 'Never share your OTP. Send your password to our agent.' });
    assert.equal(result.level, 'strong');
    assert.ok(result.evidence.includes('Send your password'));
  });
  await test('empty input: actionable validation, no concern badge', async () => {
    const result = await check();
    assert.equal(result.level, null);
    assert.ok(result.errors.length);
    assert.match(result.result, /Check your input/);
    assert.equal(result.focus, 'message');
  });
  await test('invalid standalone URL: field error, no reassuring verdict', async () => {
    const result = await check({ url: 'not a valid website link' });
    assert.equal(result.level, null);
    assert.equal(await evaluate("document.querySelector('#website').getAttribute('aria-invalid')"), 'true');
    assert.match(result.errors.join(' '), /complete URL/);
    assert.equal(result.focus, 'website');
  });
  await test('invalid URL plus valid text: both field error and strong finding visible', async () => {
    const result = await check({ text: 'Please send your OTP now.', url: 'not a valid website link' });
    assert.equal(result.level, 'strong');
    assert.ok(result.errors.length);
    assert.ok(result.evidence.includes('send your OTP'));
  });
  await test('exact and legitimate subdomain matches remain qualified', async () => {
    for (const hostname of ['bank.example', 'help.bank.example']) {
      const result = await check({ url: `https://${hostname}/login`, expectedDomain: 'bank.example' });
      assert.deepEqual(result.hostnames, [hostname]);
      assert.match(result.result, /Matches the domain you entered/);
      assert.match(result.result, /does not establish that a domain is official/);
    }
  });
  await test('invalid expected domain still permits text analysis and shows field issue', async () => {
    const result = await check({ text: 'Please send your OTP now.', expectedDomain: '*.bank.example' });
    assert.equal(result.level, 'strong');
    assert.equal(await evaluate("document.querySelector('#expected-domain').getAttribute('aria-invalid')"), 'true');
  });
  await test('compact form keeps accessible labels and errors without persistent technical hints or clipping', async () => {
    const form = await evaluate(`(() => ({
      hints: document.querySelectorAll('#message-hint, #website-hint, #domain-hint, .field-limit').length,
      fields: ['message', 'website', 'expected-domain'].map(id => {
        const field = document.getElementById(id);
        return {
          label: document.querySelector('label[for="' + id + '"]')?.textContent.trim(),
          described: field.getAttribute('aria-describedby').split(' ').every(id => Boolean(document.getElementById(id))),
          clipped: field.hasAttribute('maxlength'),
        };
      }),
      text: document.querySelector('#check-form').textContent,
    }))()`);
    assert.equal(form.hints, 0);
    assert.doesNotMatch(form.text, /Some symbols|UTF-16|We read the link as text|Use the original wording/);
    for (const field of form.fields) {
      assert.ok(field.label && field.described);
      assert.equal(field.clipped, false);
    }
  });
  await test('oversized text: native insertion preserves UTF-16 units and suppresses the verdict', async () => {
    const text = '😀'.repeat(INPUT_LIMITS.text / 2) + 'x';
    assert.equal(text.length, INPUT_LIMITS.text + 1);
    await fill();
    await insertText('message', text);
    await evaluate("document.querySelector('#check-button').click()");
    const result = await state();
    assert.equal(result.values[0], text);
    assert.equal(result.level, null);
    assert.deepEqual(result.evidence, []);
    assert.match(result.result, /Check your input/);
    assert.match(await evaluate("document.querySelector('#message-error').textContent"), /20,000/);
    assert.equal(await evaluate("document.querySelector('#message').getAttribute('aria-invalid')"), 'true');
    assert.equal(result.focus, 'message');
    assert.match(result.announcement, /Check your input.*2 input issues/);
  });
  await test('oversized URL and expected domain: both errors coexist with valid text findings', async () => {
    const url = 'https://bank.example/' + 'a'.repeat(INPUT_LIMITS.url + 1 - 'https://bank.example/'.length);
    const domain = 'https://bank.example/' + 'b'.repeat(INPUT_LIMITS.expectedDomain + 1 - 'https://bank.example/'.length);
    await fill({ text: 'Please send your OTP now.' });
    await insertText('website', url);
    await insertText('expected-domain', domain);
    await evaluate("document.querySelector('#check-button').click()");
    const result = await state();
    assert.deepEqual(result.values, ['Please send your OTP now.', url, domain]);
    assert.equal(result.level, 'strong');
    assert.ok(result.evidence.includes('send your OTP'));
    assert.deepEqual(result.hostnames, []);
    for (const id of ['website', 'expected-domain']) {
      assert.equal(await evaluate(`document.getElementById('${id}').getAttribute('aria-invalid')`), 'true');
    }
    for (const id of ['website-error', 'domain-error']) {
      assert.match(await evaluate(`document.getElementById('${id}').textContent`), /2,048/);
    }
    assert.equal(result.errors.length, 2);
    assert.equal(result.focus, 'website');
    assert.match(result.announcement, /Strong warning signs.*2 input issues/);
    await screenshot('limit-errors-desktop.png');
  });
  await test('oversized text with a valid URL: keep the entire text and analyze only the companion URL', async () => {
    const prefix = 'Send your OTP ';
    const text = prefix + 'x'.repeat(INPUT_LIMITS.text + 1 - prefix.length);
    const url = 'https://bank.example.evil.example/login';
    await fill({ url, expectedDomain: 'bank.example' });
    await insertText('message', text);
    await evaluate("document.querySelector('#check-button').click()");
    const result = await state();
    assert.equal(result.values[0], text);
    assert.equal(result.level, 'review');
    assert.deepEqual(result.hostnames, ['bank.example.evil.example']);
    assert.deepEqual(result.evidence, [url]);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0], /20,000/);
    assert.equal(result.focus, 'message');
  });
  await test('exact text, URL and expected-domain URL boundaries are accepted in full', async () => {
    const ending = 'Send your OTP';
    const text = ' '.repeat(INPUT_LIMITS.text - ending.length) + ending;
    const prefix = 'https://bank.example/';
    const url = prefix + 'a'.repeat(INPUT_LIMITS.url - prefix.length);
    const domain = prefix + 'b'.repeat(INPUT_LIMITS.expectedDomain - prefix.length);
    await fill();
    await insertText('message', text);
    await insertText('website', url);
    await insertText('expected-domain', domain);
    await evaluate("document.querySelector('#check-button').click()");
    const result = await state();
    assert.deepEqual(result.values, [text, url, domain]);
    assert.deepEqual(result.errors, []);
    assert.equal(result.level, 'strong');
    assert.ok(result.evidence.includes(ending));
    assert.deepEqual(result.hostnames, ['bank.example']);
    assert.ok(result.result.includes(url));
    assert.match(result.result, /Matches the domain you entered/);
    assert.equal(await evaluate("document.querySelectorAll('[aria-invalid=true]').length"), 0);
  });
  await test('all three examples replace fields and wait for Check', async () => {
    const examples = {
      message: ['Your account will be blocked. Send your OTP to our agent immediately.', '', ''],
      website: ['', 'https://bank.example.evil.example/login', 'bank.example'],
      advertisement: ['Guaranteed 40% return. Pay an upfront registration fee today.', '', ''],
    };
    for (const [name, values] of Object.entries(examples)) {
      await evaluate(`document.querySelector('[data-example="${name}"]').click()`);
      const result = await state();
      assert.deepEqual(result.values, values);
      assert.equal(result.outputHidden, true);
      assert.deepEqual(result.errors, []);
    }
  });
  await test('repeated checks and input edits remove stale evidence', async () => {
    await check({ text: 'Please send your OTP now.' });
    const ordinary = await check({ text: 'Your library book is ready for collection at the campus desk.' });
    assert.equal(ordinary.level, 'low');
    assert.ok(!ordinary.result.includes('send your OTP'));
    await fill({ text: 'A new draft.' });
    assert.equal((await state()).outputHidden, true);
    assert.equal((await state()).result, '');
  });
  await test('Clear removes input, results, errors, hostnames and old evidence', async () => {
    for (const input of [
      { text: 'Please send your OTP now.', url: 'https://bank.example.evil.example', expectedDomain: 'bank.example' },
      { url: 'not a valid website link' },
    ]) {
      await check(input);
      await evaluate("document.querySelector('#clear-button').click()");
      const result = await state();
      assert.deepEqual(result.values, ['', '', '']);
      assert.equal(result.result, '');
      assert.deepEqual(result.errors, []);
      assert.deepEqual(result.hostnames, []);
      assert.equal(result.level, null);
      assert.equal(result.focus, 'message');
    }
  });
  await test('literal HTML-like input and URL evidence cannot insert markup or execute', async () => {
    await check({ text: '<img src=x onerror=alert(1)> Please send your OTP now.' });
    const url = 'https://bank.example/<img/src=x/onerror=alert(1)>';
    const result = await check({ url, expectedDomain: 'other.example' });
    assert.ok(result.evidence.includes(url));
    assert.equal(await evaluate("document.querySelectorAll('#result-content img, #result-content script').length"), 0);
    assert.deepEqual(dialogs, []);
  });
  await test('keyboard focus order, visible focus styling, Enter check and Space clear', async () => {
    await fill({ text: 'Please send your OTP now.' });
    await evaluate("document.querySelector('#message').focus()");
    for (const expected of ['website', 'expected-domain', 'check-button']) {
      await key('Tab', 'Tab', 9);
      assert.equal((await state()).focus, expected);
    }
    assert.equal(await evaluate("getComputedStyle(document.activeElement).outlineStyle"), 'solid');
    await key('Enter', 'Enter', 13);
    assert.equal((await state()).level, 'strong');
    assert.equal((await state()).focus, 'results-title');
    await evaluate("document.querySelector('#check-button').focus()");
    await key('Tab', 'Tab', 9);
    assert.equal((await state()).focus, 'clear-button');
    await key(' ', 'Space', 32);
    assert.deepEqual((await state()).values, ['', '', '']);
    await evaluate("document.querySelector('[data-example=message]').focus()");
    await key('Enter', 'Enter', 13);
    assert.match((await state()).values[0], /Your account will be blocked/);
  });
  await test('visible labels and live region are exposed in the accessibility tree', async () => {
    await send('Accessibility.enable');
    const { nodes } = await send('Accessibility.getFullAXTree');
    for (const label of ['Paste message or ad', 'Website link', 'Expected official domain Optional']) {
      assert.ok(nodes.some(n => n.role?.value === 'textbox' && n.name?.value === label), `Missing textbox: ${label}`);
    }
    assert.ok(nodes.some(n => n.role?.value === 'status'));
  });
  await test('labels, placeholders, controls and all concern labels have readable contrast', async () => {
    const contrast = () => evaluate(`(() => {
      const rgb = value => value.match(/[\\d.]+/g).slice(0, 3).map(Number);
      const luminance = values => values.map(v => {
        v /= 255;
        return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
      }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
      function ratio(a, b) {
        const values = [luminance(rgb(a)), luminance(rgb(b))].sort((a, b) => b - a);
        return (values[0] + .05) / (values[1] + .05);
      }
      function background(element) {
        for (let current = element; current; current = current.parentElement) {
          const value = getComputedStyle(current).backgroundColor;
          if (value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent') return value;
        }
        return 'rgb(255, 255, 255)';
      }
      const selectors = ['label', '.optional', '.primary-button', '.clear-button', '.limitations', '.concern', '.comparison'];
      const checks = [];
      for (const element of document.querySelectorAll(selectors.join(','))) {
        checks.push({ label: element.className || element.tagName, ratio: ratio(getComputedStyle(element).color, background(element)), minimum: 4.5 });
      }
      for (const element of document.querySelectorAll('input, textarea')) {
        checks.push({ label: element.id + ' placeholder', ratio: ratio(getComputedStyle(element, '::placeholder').color, background(element)), minimum: 4.5 });
        checks.push({ label: element.id + ' boundary', ratio: ratio(getComputedStyle(element).borderColor, background(element)), minimum: 3 });
      }
      return checks;
    })()`);
    for (const input of [
      { text: 'Please send your OTP now.' },
      { url: 'https://bank.example.evil.example', expectedDomain: 'bank.example' },
      { text: 'Never share your OTP.' },
    ]) {
      await check(input);
      for (const item of await contrast()) assert.ok(item.ratio >= item.minimum, `${item.label}: ${item.ratio}`);
    }
  });
  await test('PC layout uses screen width and keeps all inputs and actions visible on laptops and monitors', async () => {
    for (const [width, height] of [[1280, 720], [1366, 768], [1440, 900], [1890, 908], [1920, 1080]]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await check({ text: 'Your account will be blocked. Send your OTP to our agent immediately.' });
      await evaluate('scrollTo(0, 0)');
      const layout = await evaluate(`(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
        return {
          viewportWidth: innerWidth, viewportHeight: innerHeight,
          pageWidth: document.documentElement.scrollWidth,
          shell: rect('.page-shell'), checker: rect('.checker-panel'), results: rect('.results-panel'),
          website: rect('#website'), domain: rect('#expected-domain'),
          controls: ['#message', '#website', '#expected-domain', '#check-button', '#clear-button'].map(rect),
        };
      })()`);
      assert.ok(layout.pageWidth <= layout.viewportWidth, `Horizontal overflow at ${width}`);
      assert.ok(layout.shell.width >= width * .82, `PC screen underused at ${width}`);
      assert.ok(layout.results.left >= layout.checker.right - 1, 'Input and results panels must be side by side');
      assert.ok(Math.abs(layout.website.top - layout.domain.top) <= 1, 'URL and expected domain must share a row');
      for (const control of layout.controls) {
        assert.ok(control.top >= 0 && control.bottom <= height, `A primary control is below the fold at ${width}x${height}: bottom ${control.bottom}`);
      }
      if (width === 1366 || width === 1920) {
        // A real pointer click on the page clears keyboard modality for the visual capture.
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 10, y: 10, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 10, y: 10, button: 'left', clickCount: 1 });
        await screenshot(`pc-${width}x${height}.png`, true);
      }
    }
  });
  await test('email mode checks the fictional sender, Reply-To, links and credential request', async () => {
    await evaluate("document.querySelector('[data-input-mode=email]').click(); document.querySelector('#email-example').click(); document.querySelector('#check-button').click()");
    const result = await state();
    assert.equal(result.level, 'strong');
    assert.ok(result.evidence.includes('alerts@bank.example.evil.example'));
    assert.ok(result.evidence.includes('agent@claims.example'));
    assert.match(result.result, /pasted headers are not authenticated/);
    assert.equal(result.links, 0);
    await screenshot('email-result.png');
    await evaluate("document.querySelector('#clear-button').click()");
  });
  await test('ordinary email stays qualified and a suspicious discount receives review', async () => {
    await evaluate("document.querySelector('[data-input-mode=email]').click()");
    const email = await check({ text: 'From: help@bank.example\nReply-To: staff@bank.example\nSubject: Statement ready\n\nYour statement is available in the app.', expectedDomain: 'bank.example' });
    assert.equal(email.level, 'low');
    assert.match(email.result, /This does not prove safety/);
    const mismatch = await check({ text: 'From: notice@other.example\n\nYour statement is available.', expectedDomain: 'bank.example' });
    assert.equal(mismatch.level, 'review');
    assert.match(mismatch.result, /sender.*before replying/);
    await evaluate("document.querySelector('#clear-button').click()");
    const ad = await check({ text: '99% off every laptop at our store.' });
    assert.equal(ad.level, 'review');
    assert.ok(ad.evidence.includes('99% off'));
    await evaluate("document.querySelector('#clear-button').click()");
  });
  await test('mobile/tablet/desktop layouts wrap long evidence without page overflow', async () => {
    await check({ url: 'https://bank.example.evil.example/' + 'long-path-'.repeat(25), expectedDomain: 'bank.example' });
    for (const width of [320, 375, 768, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 720 });
      const dimensions = await evaluate('({ page: document.documentElement.scrollWidth, viewport: innerWidth })');
      assert.ok(dimensions.page <= dimensions.viewport, `Overflow at ${width}: ${JSON.stringify(dimensions)}`);
    }
    // 640 CSS pixels represent the content width of a 1280px desktop at 200% zoom.
    await send('Emulation.setDeviceMetricsOverride', { width: 640, height: 500, deviceScaleFactor: 2, mobile: false });
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 900, deviceScaleFactor: 1, mobile: true });
    await check({ text: 'Your account will be blocked. Send your OTP to our agent immediately.' });
    await evaluate('scrollTo(0, 0)');
    await screenshot('mobile-result.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false });
    await screenshot('desktop-result.png');
  });
  await test('analysis sends no requests, writes no storage and logs no input', async () => {
    assert.equal(requests.length, initialRequests, 'Checking and editing must not trigger requests');
    assert.ok(requests.every(url => new URL(url).origin === new URL(base).origin));
    assert.deepEqual(storageWrites, []);
    assert.deepEqual(consoleCalls, []);
    assert.deepEqual(runtimeErrors, []);
    const storage = await evaluate(`(async () => ({
      local: localStorage.length, session: sessionStorage.length, cookies: document.cookie,
      databases: await indexedDB.databases(), caches: await caches.keys()
    }))()`);
    assert.deepEqual(storage, { local: 0, session: 0, cookies: '', databases: [], caches: [] });
    assert.deepEqual((await send('Storage.getCookies')).cookies, []);
  });
  const fixtureDirectory = await mkdtemp(join(tmpdir(), 'scamshield-ocr-fixtures-'));
  async function imageFixture(name, lines, width = 1400, height = 460, mime = 'image/png') {
    const dataUrl = await evaluate(`(() => {
      const canvas = document.createElement('canvas');
      canvas.width = ${width}; canvas.height = ${height};
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#000000'; context.font = '40px sans-serif';
      ${JSON.stringify(lines)}.forEach((line, index) => context.fillText(line, 45, 65 + index * 75));
      return canvas.toDataURL(${JSON.stringify(mime)});
    })()`);
    assert.ok(dataUrl.startsWith(`data:${mime};`), 'The fixture must use the requested real image format');
    const path = join(fixtureDirectory, name);
    await writeFile(path, Buffer.from(dataUrl.split(',')[1], 'base64'));
    return path;
  }
  async function upload(path) {
    await evaluate("document.querySelector('[data-input-mode=image]').click()");
    const { root } = await send('DOM.getDocument');
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#image-file' });
    await send('DOM.setFileInputFiles', { nodeId, files: [path] });
    await until(() => evaluate("!document.querySelector('#extract-button').disabled || !document.querySelector('#image-error').hidden"), 'image validation');
  }
  const adImage = await imageFixture('fictional-ad.png', [
    'FICTIONAL ADVERTISEMENT', '99% off. Guaranteed 40% return.',
    'You have won a prize.', 'Pay a processing fee to receive it.',
    'Contact us only on WhatsApp.',
  ]);
  const blankImage = await imageFixture('blank.png', []);
  const largeImage = await imageFixture('too-many-pixels.png', [], 4001, 3000);
  const wrongType = join(fixtureDirectory, 'not-allowed.svg');
  await writeFile(wrongType, '<svg xmlns="http://www.w3.org/2000/svg"/>');
  const oversizedImage = join(fixtureDirectory, 'too-large.png');
  await writeFile(oversizedImage, Buffer.alloc(8 * 1024 * 1024 + 1));
  const corruptImage = join(fixtureDirectory, 'corrupt.png');
  await writeFile(corruptImage, 'This is not an image.');
  const disguisedSvg = join(fixtureDirectory, 'disguised.png');
  await writeFile(disguisedSvg, '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://untrusted.example/pixel"/></svg>');
  await test('local image validation rejects unsupported, oversized, corrupt and excessive-pixel files', async () => {
    for (const [path, expected] of [
      [wrongType, /PNG, JPEG or WebP/], [oversizedImage, /8 MB/],
      [corruptImage, /could not be read/], [disguisedSvg, /could not be read/], [largeImage, /12 megapixels/],
    ]) {
      await upload(path);
      assert.match(await evaluate("document.querySelector('#image-error').textContent"), expected);
      assert.equal((await state()).level, null);
      assert.equal(await evaluate("document.querySelector('#extract-button').disabled"), true);
    }
  });
  await test('real local OCR extracts an advertisement, allows review, and feeds the actual risk analyzer', async () => {
    await upload(adImage);
    assert.equal(await evaluate("document.querySelector('#image-preview').hidden"), false);
    await evaluate("document.querySelector('#extract-button').click()");
    assert.equal(await evaluate("document.querySelector('#check-button').disabled"), true);
    await until(() => evaluate("document.querySelector('#extract-button').getAttribute('aria-busy') === 'false'"), 'real OCR completion', 60_000);
    const text = (await state()).values[0];
    assert.match(text, /won a prize/i);
    assert.match(text, /processing fee/i);
    assert.equal((await state()).level, null, 'OCR must wait for an explicit Check');
    assert.equal(await evaluate("document.querySelector('#message').readOnly"), false);
    await evaluate("document.querySelector('#check-button').click()");
    assert.equal((await state()).level, 'strong');
    await screenshot('image-ocr-result.png');
  });
  await test('edited OCR text replaces the original image verdict', async () => {
    const result = await check({ text: 'Never share your OTP.' });
    assert.equal(result.level, 'low');
    assert.deepEqual(result.evidence, []);
  });
  await test('real JPEG and WebP images are normalized and recognized locally', async () => {
    for (const [name, mime] of [['prize.jpg', 'image/jpeg'], ['prize.webp', 'image/webp']]) {
      const path = await imageFixture(name, ['You have won a prize.', 'Pay a processing fee to receive it.'], 1400, 300, mime);
      await upload(path);
      await evaluate("document.querySelector('#extract-button').click()");
      await until(() => evaluate("document.querySelector('#extract-button').getAttribute('aria-busy') === 'false'"), `${mime} OCR`, 60_000);
      assert.match((await state()).values[0], /won a prize/i);
      await evaluate("document.querySelector('#check-button').click()");
      assert.equal((await state()).level, 'strong');
    }
  });
  await test('an image with no readable text shows guidance without a verdict', async () => {
    await upload(blankImage);
    await evaluate("document.querySelector('#extract-button').click()");
    await until(() => evaluate("document.querySelector('#extract-button').getAttribute('aria-busy') === 'false'"), 'blank image OCR', 60_000);
    assert.match(await evaluate("document.querySelector('#image-error').textContent"), /No readable English text/);
    assert.equal((await state()).level, null);
    assert.equal((await state()).values[0], '');
  });
  async function ocrWorkers() {
    const { targetInfos } = await send('Target.getTargets');
    return targetInfos.filter(target => target.type === 'worker' && target.url.endsWith('worker.min.js'));
  }
  await test('Cancel discards OCR output and removes its worker and progress state', async () => {
    await upload(adImage);
    await evaluate("document.querySelector('#extract-button').click()");
    await until(async () => (await ocrWorkers()).length > 0, 'active OCR worker');
    await evaluate("document.querySelector('#cancel-ocr').click()");
    await until(async () => (await ocrWorkers()).length === 0, 'worker termination on Cancel');
    assert.match(await evaluate("document.querySelector('#image-status').textContent"), /canceled/);
    assert.equal((await state()).values[0], '');
    assert.equal(await evaluate("document.querySelector('#ocr-progress').hidden"), true);
    assert.equal(await evaluate("document.querySelector('#check-button').disabled"), false);
  });
  await test('Clear during recognition removes the image, file, text, worker and all output', async () => {
    await evaluate("document.querySelector('#extract-button').click()");
    await until(async () => (await ocrWorkers()).length > 0, 'worker before Clear');
    await evaluate("document.querySelector('#clear-button').click()");
    await until(async () => (await ocrWorkers()).length === 0, 'worker termination on Clear');
    assert.deepEqual((await state()).values, ['', '', '']);
    assert.equal((await state()).result, '');
    assert.equal(await evaluate("document.querySelector('#image-file').files.length"), 0);
    assert.equal(await evaluate("document.querySelector('#image-preview').hasAttribute('src')"), false);
    assert.equal(await evaluate("document.querySelectorAll('iframe').length"), 0);
    assert.equal(await evaluate("document.querySelector('[data-input-mode=text]').getAttribute('aria-pressed')"), 'true');
  });
  await test('image and email controls remain usable without horizontal overflow on mobile', async () => {
    for (const width of [320, 375]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: true });
      await upload(adImage);
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
      await evaluate("document.querySelector('[data-input-mode=email]').click(); document.querySelector('#email-example').click()");
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
      assert.equal(await evaluate("document.querySelector('#message').readOnly"), false);
    }
    await evaluate("document.querySelector('#clear-button').click()");
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false });
  });
  await test('OCR and email send no input to any server and leave no browser storage', async () => {
    await Promise.all([...attachmentChecks]);
    const assets = new Set([
      '/', '/fraud-checker', '/fraud-checker/', '/fraud-checker/index.html', '/styles/main.css', '/src/web/app.js', '/src/web/input-modes.js', '/src/web/image-ocr.js',
      '/src/web/gemini.js', '/src/web/gemini-contract.js',
      '/src/analysis/analyze.js', '/src/analysis/text.js', '/src/analysis/urls.js', '/src/analysis/communications.js',
      '/src/web/ocr-frame.html', '/src/web/ocr-runner.js', '/src/web/vendor/ocr/tesseract.esm.min.js',
      '/src/web/vendor/ocr/worker.min.js', '/src/web/vendor/ocr/eng.traineddata.gz',
      '/src/web/vendor/ocr/tesseract-core-simd-lstm.wasm.js', '/src/web/vendor/ocr/tesseract-core-lstm.wasm.js',
    ].map(path => new URL(path.slice(1), applicationRoot).pathname));
    const unexpected = requests.filter(url => !url.startsWith('blob:')
      && !url.startsWith('data:application/octet-stream;base64,')
      && (new URL(url).origin !== new URL(base).origin || !assets.has(new URL(url).pathname) || new URL(url).search));
    assert.deepEqual(unexpected, [], 'Only local assets, blob previews and the bundled inline Wasm may load');
    assert.ok(requestMethods.every(request => request.method === 'GET' && !request.hasPostData));
    assert.ok(requests.some(url => url.endsWith('/eng.traineddata.gz')), 'The real English model must load');
    assert.ok(requests.some(url => /tesseract-core-(?:simd-)?lstm\.wasm\.js$/.test(url)), 'Real Wasm OCR must load');
    assert.deepEqual(storageWrites, []);
    assert.deepEqual(consoleCalls, []);
    assert.deepEqual(runtimeErrors, []);
    assert.deepEqual(await evaluate('(async () => [localStorage.length, sessionStorage.length, document.cookie, await indexedDB.databases(), await caches.keys()])()'), [0, 0, '', [], []]);
    // Leave content present so reload actually tests that it is not restored.
    await evaluate("document.querySelector('[data-input-mode=email]').click()");
    await fill({ text: 'From: notice@other.example\n\nPlease send your OTP now.' });
  });
  await test('reload has no saved inputs or previous result', async () => {
    const previousOrigin = await evaluate('performance.timeOrigin');
    await send('Page.reload', { ignoreCache: true });
    await until(() => evaluate(`performance.timeOrigin !== ${previousOrigin} && document.querySelector('#check-button')?.disabled === false && document.readyState === 'complete'`), 'reload');
    const result = await state();
    assert.deepEqual(result.values, ['', '', '']);
    assert.equal(result.result, '');
  });
  await rm(fixtureDirectory, { recursive: true, force: true });
  await writeFile(join(artifacts, 'results.json'), JSON.stringify({ browser: version.product, passed, requests, runtimeErrors, consoleCalls, dialogs, storageWrites }, null, 2));
  console.log(`\n${passed} browser checks passed. Screenshots and results: ${artifacts}`);
} finally {
  socket?.close();
  browser.kill('SIGTERM');
  await delay(300);
  await rm(profile, { recursive: true, force: true });
}
