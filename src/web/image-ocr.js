export const IMAGE_LIMITS = Object.freeze({ bytes: 8 * 1024 * 1024, pixels: 12_000_000 });
const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);

export async function validateImage(file) {
  if (!allowedTypes.has(file.type)) throw new Error('Choose a PNG, JPEG or WebP image. SVG, GIF, PDF and email attachments are not supported.');
  if (!file.size) throw new Error('The image file is empty. Choose another image.');
  if (file.size > IMAGE_LIMITS.bytes) throw new Error('Choose an image of 8 MB or less.');
  const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const matchesType = file.type === 'image/png'
    ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => signature[index] === byte)
    : file.type === 'image/jpeg'
      ? signature[0] === 255 && signature[1] === 216 && signature[2] === 255
      : String.fromCharCode(...signature.slice(0, 4)) === 'RIFF' && String.fromCharCode(...signature.slice(8, 12)) === 'WEBP';
  if (!matchesType) throw new Error('This image could not be read as a PNG, JPEG or WebP. Choose an actual raster image.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > IMAGE_LIMITS.pixels) {
      throw new Error('Choose an image of 12 megapixels or less. Crop or resize the screenshot first.');
    }
    return { width: bitmap.width, height: bitmap.height };
  } catch (error) {
    if (bitmap) throw error;
    throw new Error('This image could not be read. Try a different PNG, JPEG or WebP file.');
  } finally {
    bitmap?.close();
  }
}

export function extractImageText(file, { signal, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException('Canceled', 'AbortError')); return; }
    const frame = document.createElement('iframe');
    frame.className = 'visually-hidden';
    frame.title = 'Local image text recognition';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    let finished = false;
    const cleanup = () => {
      clearTimeout(timer);
      removeEventListener('message', receive);
      signal?.removeEventListener('abort', abort);
      frame.remove();
    };
    const finish = (error, result) => {
      if (finished) return;
      finished = true;
      cleanup();
      if (error) reject(error); else resolve(result);
    };
    const abort = () => finish(new DOMException('Canceled', 'AbortError'));
    const receive = event => {
      if (event.source !== frame.contentWindow || event.origin !== location.origin || event.data?.source !== 'scamshield-ocr') return;
      const message = event.data;
      if (message.type === 'ready') frame.contentWindow.postMessage({ type: 'recognize', file }, location.origin);
      if (message.type === 'progress') onProgress?.(message);
      if (message.type === 'result') finish(null, { text: message.text, confidence: message.confidence });
      if (message.type === 'error') finish(new Error('Text recognition could not finish. Try a clearer image, or paste its text below. No verdict was produced by OCR.'));
    };
    const timer = setTimeout(() => finish(new Error('Text recognition took too long. Try a smaller, clearer screenshot or paste the text instead.')), 60_000);
    addEventListener('message', receive);
    signal?.addEventListener('abort', abort, { once: true });
    frame.src = new URL('./ocr-frame.html', import.meta.url).href;
    document.body.append(frame);
  });
}
