import { INPUT_LIMITS } from '../analysis/analyze.js';
import { validateImage, extractImageText } from './image-ocr.js';

export function initializeInputModes({ fields, resetOutput }) {
  const form = document.querySelector('#check-form');
  const imagePanel = document.querySelector('#image-panel');
  const emailPanel = document.querySelector('#email-panel');
  const label = document.querySelector('label[for=message]');
  const fileInput = document.querySelector('#image-file');
  const preview = document.querySelector('#image-preview');
  const extract = document.querySelector('#extract-button');
  const cancel = document.querySelector('#cancel-ocr');
  const status = document.querySelector('#image-status');
  const error = document.querySelector('#image-error');
  const progress = document.querySelector('#ocr-progress');
  const check = document.querySelector('#check-button');
  const modes = [...document.querySelectorAll('[data-input-mode]')];
  let selectedFile;
  let previewUrl;
  let controller;
  let revision = 0;

  function busy(value) {
    extract.disabled = value || !selectedFile;
    cancel.hidden = !value;
    progress.hidden = !value;
    extract.setAttribute('aria-busy', String(value));
    check.disabled = value;
    fields.text.readOnly = value;
  }
  function stop() {
    revision++;
    controller?.abort();
    controller = null;
    busy(false);
  }
  function removeImage(clearInput = true) {
    stop();
    selectedFile = undefined;
    if (clearInput !== false) fileInput.value = '';
    fileInput.removeAttribute('aria-invalid');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
    preview.removeAttribute('src');
    preview.hidden = true;
    error.textContent = '';
    error.hidden = true;
    status.textContent = '';
    extract.disabled = true;
    progress.value = 0;
  }
  function setMode(mode) {
    stop();
    resetOutput();
    imagePanel.hidden = mode !== 'image';
    emailPanel.hidden = mode !== 'email';
    form.dataset.inputMode = mode;
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.inputMode === mode));
    label.textContent = mode === 'image' ? 'Extracted text — review and edit' : mode === 'email' ? 'Paste email headers and message' : 'Paste message or ad';
    fields.text.placeholder = mode === 'image' ? 'Extracted text will appear here. Review and correct it before checking.'
      : mode === 'email' ? 'From: …\nReply-To: …\nSubject: …\n\nPaste the plain-text email message…'
        : 'Paste the words that made you pause…';
    if (mode !== 'image') status.textContent = '';
  }
  for (const button of modes) button.addEventListener('click', () => setMode(button.dataset.inputMode));
  form.addEventListener('reset', () => { removeImage(); setMode('text'); });
  addEventListener('pagehide', removeImage);

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    removeImage(false);
    resetOutput();
    if (!file) return;
    const token = revision;
    status.textContent = 'Reading the selected image locally…';
    try {
      const dimensions = await validateImage(file);
      if (token !== revision) return;
      selectedFile = file;
      previewUrl = URL.createObjectURL(file);
      preview.src = previewUrl;
      preview.hidden = false;
      status.textContent = `Image ready (${dimensions.width} × ${dimensions.height}). Choose Extract text. The current text will be replaced after recognition.`;
      extract.disabled = false;
    } catch (failure) {
      if (token !== revision) return;
      status.textContent = '';
      error.textContent = failure.message;
      error.hidden = false;
      fileInput.setAttribute('aria-invalid', 'true');
    }
  });

  extract.addEventListener('click', async () => {
    if (!selectedFile) return;
    stop();
    const token = revision;
    controller = new AbortController();
    resetOutput();
    fields.text.value = '';
    error.textContent = '';
    error.hidden = true;
    status.textContent = 'Preparing local text recognition…';
    progress.value = 0;
    busy(true);
    let lastAnnouncement = '';
    try {
      const result = await extractImageText(selectedFile, {
        signal: controller.signal,
        onProgress: message => {
          if (token !== revision) return;
          const percent = typeof message.progress === 'number' ? Math.max(0, Math.min(100, message.progress)) : 0;
          progress.value = percent;
          const announcement = message.progress === null ? message.status : `${message.status}: ${Math.floor(percent / 10) * 10}%.`;
          if (announcement !== lastAnnouncement) status.textContent = announcement;
          lastAnnouncement = announcement;
        },
      });
      if (token !== revision) return;
      fields.text.value = result.text;
      fields.text.scrollTop = 0;
      fields.text.setSelectionRange(0, 0);
      if (!result.text.trim()) {
        error.textContent = 'No readable English text was found. Try a clearer crop or paste the text yourself.';
        error.hidden = false;
        status.textContent = '';
      } else {
        status.textContent = result.text.length > INPUT_LIMITS.text
          ? `Text extracted in full. Shorten it to ${INPUT_LIMITS.text.toLocaleString('en-US')} characters before checking, or check a valid companion link.`
          : result.confidence < 50
            ? 'Text recognition was uncertain. Correct the extracted text before checking; warnings may have been missed.'
            : 'Text extracted locally. Review and correct it, then choose Check for warning signs.';
        fields.text.focus();
      }
    } catch (failure) {
      if (token !== revision || failure.name === 'AbortError') return;
      error.textContent = failure.message;
      error.hidden = false;
      status.textContent = '';
    } finally {
      if (token === revision) { controller = null; busy(false); }
    }
  });
  cancel.addEventListener('click', () => {
    stop();
    status.textContent = 'Text recognition canceled. No extracted result was applied.';
    extract.focus();
  });
  document.querySelector('#email-example').addEventListener('click', () => {
    form.reset();
    setMode('email');
    fields.text.value = 'From: Campus Bank <alerts@bank.example.evil.example>\nReply-To: agent@claims.example\nSubject: Urgent account notice\n\nYour account will be blocked. Send your OTP to our agent immediately. Visit https://bank.example.evil.example/login';
    fields.expectedDomain.value = 'bank.example';
    fields.text.scrollTop = 0;
    fields.text.setSelectionRange(0, 0);
    fields.text.focus();
  });
}
