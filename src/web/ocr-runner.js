import Tesseract from './vendor/ocr/tesseract.esm.min.js';

// This document owns the OCR worker. Removing it on Cancel/Clear also removes
// the worker's document owner, including during engine initialization.
const origin = location.origin;
const localAssets = new URL('./vendor/ocr/', import.meta.url).href;
let started = false;
const send = payload => parent.postMessage({ source: 'scamshield-ocr', ...payload }, origin);
const stages = {
  'loading tesseract core': 'Loading the local recognition engine',
  'initializing tesseract': 'Preparing the recognition engine',
  'loading language traineddata': 'Loading the local English model',
  'initializing api': 'Preparing English recognition',
  'recognizing text': 'Reading text from the image',
};

addEventListener('message', async event => {
  if (event.source !== parent || event.origin !== origin || event.data?.type !== 'recognize' || started) return;
  started = true;
  let worker;
  try {
    worker = await Tesseract.createWorker('eng', 1, {
      workerPath: localAssets + 'worker.min.js',
      corePath: localAssets,
      langPath: localAssets.replace(/\/$/, ''),
      workerBlobURL: false,
      cacheMethod: 'none',
      gzip: true,
      logging: false,
      logger: message => send({
        type: 'progress',
        status: stages[message.status] ?? 'Preparing local text recognition',
        progress: message.status === 'recognizing text' ? Math.round(message.progress * 100) : null,
      }),
      errorHandler: () => send({ type: 'error' }),
    });
    await worker.setParameters({ user_defined_dpi: '300' });
    const bitmap = await createImageBitmap(event.data.file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    // Normalize supported browser raster formats to PNG for the OCR engine.
    const { data } = await worker.recognize(canvas, {}, { text: true });
    send({ type: 'result', text: data.text, confidence: data.confidence });
  } catch {
    send({ type: 'error' });
  } finally {
    await worker?.terminate();
  }
});
send({ type: 'ready' });
