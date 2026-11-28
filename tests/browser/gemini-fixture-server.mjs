// Explicit TEST process only: real app and HTTP bridge, fictional Google replies.
// No production path imports this file or enables a simulated verdict.
import { once } from 'node:events';
process.env.PORT = '0'; process.env.SCAMSHIELD_HOST = '127.0.0.1';
process.env.GEMINI_API_KEY = 'fixture-server-only-key'; process.env.GEMINI_MODEL = 'gemini-test';
process.env.GEMINI_REQUESTS_PER_MINUTE = '60'; process.env.GEMINI_REQUESTS_PER_HOUR = '120';
globalThis.fetch = async (url, options) => {
  if (url !== 'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent') throw new Error('Unexpected fixture destination');
  const payload = JSON.parse(options.body);
  const input = JSON.parse(payload.contents[0].parts[0].text);
  const image = payload.contents[0].parts[1]?.inlineData;
  console.log('FIXTURE_CALL ' + JSON.stringify({ ...input, image: image ? { mimeType: image.mimeType, bytes: Buffer.from(image.data, 'base64').length } : null, instruction: payload.systemInstruction.parts[0].text }));
  if (input.text.includes('[quota]')) return new Response('Fictional quota exhausted', { status: 429 });
  if (input.text.includes('[malformed]')) return new Response('{invalid');
  if (input.text.includes('[delay]')) await new Promise((resolve, reject) => { const timer = setTimeout(resolve, 600); options.signal.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted','AbortError')); }, { once: true }); });
  const extractedText = image ? 'You have won a prize. Pay a processing fee.' : '';
  const source = input.text ? 'text' : image ? 'image' : 'url';
  const evidence = (input.text || extractedText || input.url).slice(0, 400);
  const level = 'review';
  const summary = payload.systemInstruction.parts[0].text.includes('in Sinhala') ? 'ස්වාධීනව තහවුරු කරන්න.' : payload.systemInstruction.parts[0].text.includes('in Tamil') ? 'சுயமாகச் சரிபார்க்கவும்.' : 'Fictional AI fixture: verify the content independently.';
  const assessment = { level, summary, extractedText, findings: [{ category: 'other', severity: 'review', source, evidence, explanation: summary }], nextSteps: [summary] };
  return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(assessment) }] } }] });
};
const { server } = await import('../../scripts/serve.js');
if (!server.listening) await once(server, 'listening');
process.env.GEMINI_ALLOWED_ORIGINS = `http://127.0.0.1:${server.address().port}`;
console.log('FIXTURE_READY ' + process.env.GEMINI_ALLOWED_ORIGINS);
