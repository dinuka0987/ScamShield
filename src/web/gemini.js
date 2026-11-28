import { AI_LIMITS, AI_LANGUAGES, AI_LEVELS } from './gemini-contract.js';
import { validateImage } from './image-ocr.js';

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function prepareImage(file) {
  await validateImage(file);
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, AI_LIMITS.imageEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .85));
    if (!blob || blob.size > AI_LIMITS.imageBytes) throw new Error('Crop or resize this image before AI analysis. The prepared image must be 2 MiB or less.');
    const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.onerror = () => reject(new Error('This image could not be prepared.')); reader.readAsDataURL(blob); });
    return { mimeType: 'image/jpeg', data };
  } finally { bitmap.close(); }
}

function configuredEndpoint() {
  const setting = document.querySelector('meta[name="scamshield-gemini-endpoint"]')?.content.trim();
  if (!setting) return null;
  try {
    const url = new URL(setting, location.origin);
    if (url.username || url.password || url.search || url.hash || (url.protocol !== 'https:' && !(url.origin === location.origin && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) return null;
    return url.href;
  } catch { return null; }
}

export function initializeGemini({ fields }) {
  const form = document.querySelector('#gemini-form');
  const consent = document.querySelector('#gemini-consent');
  const language = document.querySelector('#gemini-language');
  const imageChoice = document.querySelector('#gemini-include-image');
  const imageOption = document.querySelector('#gemini-image-option');
  const run = document.querySelector('#gemini-button');
  const cancel = document.querySelector('#gemini-cancel');
  const status = document.querySelector('#gemini-status');
  const output = document.querySelector('#gemini-result');
  const endpoint = configuredEndpoint();
  let controller, revision = 0;

  function busy(value) { run.disabled = value || !endpoint; cancel.hidden = !value; run.setAttribute('aria-busy', String(value)); }
  function reset() {
    revision++; controller?.abort(); controller = null; busy(false); consent.checked = false;
    output.replaceChildren(); output.hidden = true; status.textContent = '';
    if (document.querySelector('#result-content').hidden) document.querySelector('#empty-state').hidden = false;
    imageOption.hidden = document.querySelector('#check-form').dataset.inputMode !== 'image';
  }
  function render(data) {
    const assessment = data.assessment;
    if (!assessment || !Object.hasOwn(AI_LEVELS, assessment.level) || typeof assessment.summary !== 'string' || typeof assessment.extractedText !== 'string' || !Array.isArray(assessment.findings) || assessment.findings.length > 12 || !assessment.findings.every(f => typeof f.evidence === 'string' && typeof f.explanation === 'string') || !Array.isArray(assessment.nextSteps) || !assessment.nextSteps.every(step => typeof step === 'string')) throw new Error('The AI response could not be displayed. No AI verdict was produced.');
    output.replaceChildren(element('h3', 'Gemini assessment'));
    const risk = element('div', undefined, 'ai-risk'); risk.dataset.level = assessment.level;
    risk.append(element('p', 'AI assessment'), element('h4', AI_LEVELS[assessment.level])); output.append(risk, element('p', assessment.summary));
    if (assessment.extractedText) {
      const transcript = element('details'); transcript.append(element('summary', 'Image text reported by Gemini — review for mistakes'), element('pre', assessment.extractedText, 'ai-transcript')); output.append(transcript);
    }
    if (assessment.findings.length) {
      const list = element('ol');
      for (const finding of assessment.findings) {
        const item = element('li'); item.append(element('code', finding.evidence, 'evidence'), element('p', finding.explanation)); list.append(item);
      }
      output.append(element('h4', 'Evidence and explanation'), list);
    }
    const steps = element('ul'); for (const step of assessment.nextSteps) steps.append(element('li', step));
    output.append(element('h4', 'Suggested next steps'), steps, element('p', 'AI can make mistakes. This does not authenticate a sender, website, image or offer. Your independent local result is unchanged.', 'ai-disclaimer'));
    output.hidden = false; document.querySelector('#empty-state').hidden = true; output.focus({ preventScroll: true });
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!endpoint) { status.textContent = 'Gemini is not connected. You can still use the local checker.'; return; }
    if (!consent.checked) { status.textContent = 'Confirm that you want to send this content to Google before requesting AI analysis.'; consent.focus(); return; }
    if (document.querySelector('#extract-button').getAttribute('aria-busy') === 'true') { status.textContent = 'Finish or cancel local text extraction before requesting AI analysis.'; return; }
    revision++; const token = revision; controller?.abort(); controller = new AbortController();
    const currentController = controller;
    const signal = currentController.signal; const timeout = setTimeout(() => currentController.abort(), 30_000);
    output.replaceChildren(); output.hidden = true; busy(true); status.textContent = 'Preparing the content you approved…';
    try {
      const mode = document.querySelector('#check-form').dataset.inputMode ?? 'text';
      const input = { consent: true, mode, language: language.value };
      if (!Object.hasOwn(AI_LANGUAGES, input.language)) throw new Error('Choose a supported explanation language.');
      for (const [field, control] of Object.entries(fields)) {
        if (control.value.length > AI_LIMITS[field]) throw new Error(`Review ${field}: maximum ${AI_LIMITS[field].toLocaleString('en-US')} JavaScript string units. Nothing has been sent.`);
        input[field] = control.value;
      }
      if (input.url.trim()) { try { if (!['http:','https:'].includes(new URL(input.url).protocol)) throw new Error(); } catch { throw new Error('Use a complete HTTP or HTTPS website link. Nothing has been sent.'); } }
      if (mode === 'image' && imageChoice.checked) {
        const file = document.querySelector('#image-file').files[0];
        if (!file) throw new Error('Choose an image, or turn off image sharing to analyze the reviewed text only.');
        input.image = await prepareImage(file);
      }
      if (token !== revision || signal.aborted) return;
      if (!input.text.trim() && !input.url.trim() && !input.image) throw new Error('Add text, a website link, or an image before requesting AI analysis.');
      status.textContent = 'Gemini is analyzing the content you approved…';
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer' });
      const body = await response.text();
      if (body.length > AI_LIMITS.responseBytes) throw new Error('The AI response was too large. No AI verdict was produced.');
      let data; try { data = JSON.parse(body); } catch { throw new Error('The AI server returned an unreadable response. No AI verdict was produced.'); }
      if (token !== revision || signal.aborted) return;
      if (!response.ok) throw new Error(typeof data.error?.message === 'string' ? data.error.message : 'Gemini is unavailable. Use the local checker or try later.');
      render(data); status.textContent = `Gemini assessment ready. Explanation language: ${AI_LANGUAGES[input.language]}. Verify independently.`;
    } catch (error) {
      if (token !== revision) return;
      output.replaceChildren(); output.hidden = true;
      status.textContent = signal.aborted ? 'AI analysis was canceled or timed out. No AI verdict was produced.' : error instanceof TypeError ? 'The AI server could not be reached. Use the local checker or try later.' : error.message;
    } finally { clearTimeout(timeout); if (token === revision) { controller = null; busy(false); } }
  });
  cancel.addEventListener('click', () => { reset(); status.textContent = 'AI analysis canceled. Content already sent cannot be recalled from Google.'; });
  for (const control of Object.values(fields)) control.addEventListener('input', reset);
  document.querySelector('#check-form').addEventListener('reset', reset);
  document.querySelector('#image-file').addEventListener('change', reset);
  for (const button of document.querySelectorAll('[data-input-mode]')) button.addEventListener('click', reset);
  language.addEventListener('change', reset); imageChoice.addEventListener('change', reset);
  consent.addEventListener('change', () => { if (!consent.checked) reset(); });
  document.querySelector('#extract-button').addEventListener('click', reset);
  addEventListener('pagehide', reset);
  busy(false);
  if (!endpoint) document.querySelector('#gemini-availability').textContent = 'Gemini is not connected on this deployment. Local checking is available.';
}
