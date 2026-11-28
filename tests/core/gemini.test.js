import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createGeminiHandler, validateAiAssessment, validateAiInput } from '../../src/server/gemini.js';
import { AI_LIMITS } from '../../src/web/gemini-contract.js';

const origin = 'https://scamshield.example';
const env = { GEMINI_API_KEY: 'fictional-server-only-key', GEMINI_MODEL: 'gemini-test', GEMINI_ALLOWED_ORIGINS: origin };
const input = { consent: true, mode: 'text', language: 'en', text: 'Please send your OTP now.', url: '', expectedDomain: '' };
const assessment = () => ({ level: 'strong', summary: 'A credential request needs independent verification.', extractedText: '', findings: [{ category: 'credential', severity: 'strong', source: 'text', evidence: 'send your OTP', explanation: 'This requests a confidential code.' }], nextSteps: ['Contact the institution through its known official channel.'] });
const upstream = (value = assessment()) => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }] });
async function withServer(options, run) {
  const server = createServer(createGeminiHandler({ env, fetchImpl: async () => upstream(), ...options }));
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/gemini`;
  const call = (body = input, headers = {}, method = 'POST') => fetch(url, { method, headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, ...(method === 'GET' || method === 'OPTIONS' ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
  try { await run(call, url); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('Gemini bridge sends only the fixed provider request, with key in a header and no URL fetching', async () => {
  const calls = [];
  await withServer({ fetchImpl: async (url, options) => { calls.push({ url, options }); return upstream(); } }, async call => {
    const response = await call({ ...input, url: 'https://127.0.0.1/private' });
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(response.headers.get('access-control-allow-credentials'), null);
    const body = await response.json(); assert.deepEqual(body.assessment, assessment());
    assert.ok(!JSON.stringify(body).includes(env.GEMINI_API_KEY));
    assert.equal(calls.length, 1); assert.equal(calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    assert.equal(calls[0].options.headers['x-goog-api-key'], env.GEMINI_API_KEY);
    assert.equal(calls[0].options.redirect, 'error');
    const payload = JSON.parse(calls[0].options.body);
    assert.equal(payload.generationConfig.responseMimeType, 'application/json');
    assert.equal(payload.tools, undefined); assert.equal(payload.contents[0].parts.length, 1);
    assert.equal(JSON.parse(payload.contents[0].parts[0].text).url, 'https://127.0.0.1/private');
    assert.ok(!calls[0].options.body.includes(env.GEMINI_API_KEY));
  });
});

test('English, Sinhala and Tamil choices reach the provider instruction without translating evidence', async () => {
  const instructions = [];
  await withServer({ fetchImpl: async (_, options) => { instructions.push(JSON.parse(options.body).systemInstruction.parts[0].text); return upstream(); } }, async call => {
    for (const language of ['en','si','ta']) {
      const response = await call({ ...input, language }); assert.equal(response.status, 200);
      assert.equal((await response.json()).language, language);
    }
  });
  for (const [index, language] of ['English','Sinhala','Tamil'].entries()) assert.ok(instructions[index].includes(`in ${language}`));
});

test('normalized image requests are separate inline data with bounded, source-checked image evidence', async () => {
  const bytes = await readFile(new URL('./fixtures/ai-normalized.jpg', import.meta.url));
  const image = { mimeType: 'image/jpeg', data: bytes.toString('base64') };
  const value = { ...assessment(), extractedText: 'Please send your OTP now.', findings: [{ ...assessment().findings[0], source: 'image' }] };
  let payload;
  await withServer({ fetchImpl: async (_, options) => { payload = JSON.parse(options.body); return upstream(value); } }, async call => {
    const response = await call({ ...input, mode: 'image', text: '', image }); assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).assessment, value);
    assert.deepEqual(payload.contents[0].parts[1], { inlineData: image });
  });
  const tooWide = Buffer.from(bytes);
  for (let at = 2; at + 8 < tooWide.length; at++) if (tooWide[at] === 255 && [192,194].includes(tooWide[at+1])) { tooWide.writeUInt16BE(1601, at+7); break; }
  assert.throws(() => validateAiInput({ ...input, mode: 'image', image: { ...image, data: tooWide.toString('base64') } }), /1600/);
  const atLimit = Buffer.alloc(AI_LIMITS.imageBytes); bytes.copy(atLimit); atLimit.writeUInt16BE(0xffd9, atLimit.length-2);
  assert.ok(validateAiInput({ ...input, mode:'image', image:{...image,data:atLimit.toString('base64')} }).image);
  const overLimit=Buffer.concat([atLimit.subarray(0,-2),Buffer.from([0]),Buffer.from([255,217])]);
  assert.throws(()=>validateAiInput({...input,mode:'image',image:{...image,data:overLimit.toString('base64')}}),/2 MiB/);
});

test('invalid inputs and missing consent never reach the provider', async () => {
  let calls = 0;
  await withServer({ fetchImpl: async () => { calls++; return upstream(); } }, async call => {
    for (const body of [
      { ...input, consent: false }, { ...input, consent: undefined }, { ...input, language: 'fr' },
      { ...input, mode: 'attachment' }, { ...input, text: 'x'.repeat(AI_LIMITS.text+1) },
      { ...input, url: 'javascript:alert(1)' }, { ...input, url: 'https:/bank.example' },
      { ...input, expectedDomain: '*.bank.example' }, { ...input, text: '' }, { ...input, apiKey: 'not-allowed' },
      { ...input, mode: 'image', image: { mimeType:'image/svg+xml', data:'PHN2Zy8+' } },
      { ...input, mode: 'image', image: { mimeType:'image/jpeg', data:'not base64!' } },
      { ...input, mode: 'text', image: { mimeType:'image/jpeg', data:'AAAA' } },
    ]) { const response = await call(body); assert.equal(response.status, 400, JSON.stringify(body).slice(0,120)); }
    assert.equal(calls, 0);
  });
});

test('AI bounds accept exact-length source without truncation and keep non-English content', () => {
  const text = ' '.repeat(AI_LIMITS.text - 13) + 'Send your OTP';
  assert.equal(text.length, AI_LIMITS.text);
  assert.equal(validateAiInput({ ...input, text }).text, text);
  for (const text of ['ඔබගේ OTP අංකය එවන්න.', 'உங்கள் OTP குறியீட்டை அனுப்பவும்.']) assert.equal(validateAiInput({ ...input, text }).text, text);
});

test('request origin, method, content type and JSON errors are rejected before provider access', async () => {
  let calls = 0;
  await withServer({ fetchImpl: async () => { calls++; return upstream(); } }, async (call, url) => {
    const blocked = await call(input, { Origin:'https://other.example' }); assert.equal(blocked.status,403); assert.equal(blocked.headers.get('access-control-allow-origin'),null);
    assert.equal((await fetch(url, {method:'POST'})).status,403);
    const preflight = await call(undefined, {}, 'OPTIONS'); assert.equal(preflight.status,204); assert.equal(preflight.headers.get('access-control-allow-origin'),origin);
    assert.equal((await call(undefined, {}, 'GET')).status,405);
    assert.equal((await call(input, {'Content-Type':'text/plain'})).status,415);
    assert.equal((await call('{broken')).status,400);
    assert.equal(calls,0);
  });
});

test('oversized request bodies are rejected without sending content to Google', async () => {
  let calls=0;
  await withServer({fetchImpl:async()=>{calls++;return upstream();}},async call=>{
    assert.equal((await call('x'.repeat(AI_LIMITS.requestBytes+1))).status,413); assert.equal(calls,0);
  });
});

test('missing server key or explicit model reports configuration failure without provider access', async () => {
  for(const config of [{...env,GEMINI_API_KEY:''},{...env,GEMINI_MODEL:''},{...env,GEMINI_MODEL:'../private'}]) {
    let calls=0;
    await withServer({env:config,fetchImpl:async()=>{calls++;return upstream();}},async call=>{const response=await call();assert.equal(response.status,503);assert.equal((await response.json()).error.code,'not_configured');assert.equal(calls,0);});
  }
});

test('fabricated evidence, inconsistent risk, unexpected fields and oversized output fail closed', () => {
  for(const value of [
    {...assessment(),level:'low'}, {...assessment(),summary:''}, {...assessment(),extra:'ignored?'},
    {...assessment(),findings:[{...assessment().findings[0],evidence:'an invented quote'}]},
    {...assessment(),findings:[{...assessment().findings[0],source:'image'}]},
    {...assessment(),findings:[assessment().findings[0],assessment().findings[0]]},
    {...assessment(),nextSteps:[]}, {...assessment(),summary:'a'.repeat(1201)}, {...assessment(),extractedText:'unrequested'},
  ]) assert.throws(()=>validateAiAssessment(value,input),/usable assessment/);
});

test('provider quota, configuration, safety and invalid JSON do not create a verdict or expose errors', async () => {
  const scenarios=[
    [()=>new Response('private upstream '+env.GEMINI_API_KEY,{status:429}),429,'quota_exhausted'],
    [()=>new Response('private upstream',{status:403}),503,'provider_configuration'],
    [()=>new Response('private upstream',{status:503}),502,'provider_unavailable'],
    [()=>Response.json({candidates:[{finishReason:'SAFETY'}]}),422,'no_assessment'],
    [()=>Response.json({candidates:[{finishReason:'MAX_TOKENS'}]}),422,'no_assessment'],
    [()=>new Response('{broken'),502,'invalid_response'],
    [()=>upstream({...assessment(),findings:[]}),502,'invalid_response'],
    [()=>new Response('x'.repeat(AI_LIMITS.responseBytes+1)),502,'invalid_response'],
  ];
  for(const [reply,status,code] of scenarios) await withServer({fetchImpl:async()=>reply()},async call=>{
    const response=await call();assert.equal(response.status,status);const body=await response.json();assert.equal(body.error.code,code);assert.equal(body.assessment,undefined);assert.ok(!JSON.stringify(body).includes('private upstream'));assert.ok(!JSON.stringify(body).includes(env.GEMINI_API_KEY));
  });
});

test('provider network errors and timeouts return no assessment', async () => {
  await withServer({fetchImpl:async()=>{throw new Error('secret network detail');}},async call=>{const response=await call();assert.equal(response.status,502);assert.ok(!(await response.text()).includes('secret network detail'));});
  await withServer({timeoutMs:10,fetchImpl:async(_,options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))))},async call=>{const response=await call();assert.equal(response.status,504);assert.equal((await response.json()).error.code,'timeout');});
});

test('per-client and per-instance quotas stop extra calls and expire', async () => {
  let timestamp=0,calls=0;
  await withServer({now:()=>timestamp,fetchImpl:async()=>{calls++;return upstream();}},async call=>{
    for(let i=0;i<6;i++)assert.equal((await call()).status,200);
    const limited=await call();assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'60');assert.equal(calls,6);
    timestamp=60_001;assert.equal((await call()).status,200);
  });
  timestamp=0;calls=0;
  await withServer({env:{...env,VERCEL:'1'},now:()=>timestamp,fetchImpl:async()=>{calls++;return upstream();}},async call=>{
    for(let i=1;i<=60;i++)assert.equal((await call(input,{'x-vercel-forwarded-for':`192.0.2.${i}`})).status,200);
    assert.equal((await call(input,{'x-vercel-forwarded-for':'192.0.2.61'})).status,429);assert.equal(calls,60);
    timestamp=3_600_001;assert.equal((await call()).status,200);
  });
});

test('in-flight request cap rejects excess concurrency and releases slots', async () => {
  const waiting=[];
  await withServer({fetchImpl:async()=>new Promise(resolve=>waiting.push(()=>resolve(upstream())))},async call=>{
    const first=call(),second=call();
    for(let i=0;waiting.length<2&&i<100;i++)await delay(5);
    assert.equal(waiting.length,2);assert.equal((await call()).status,429);
    waiting.splice(0).forEach(resolve=>resolve());assert.equal((await first).status,200);assert.equal((await second).status,200);
    const third=call();for(let i=0;waiting.length<1&&i<100;i++)await delay(5);waiting.shift()();assert.equal((await third).status,200);
  });
});

test('client disconnect aborts its provider request', async () => {
  let started=false,aborted=false;
  await withServer({fetchImpl:async(_,options)=>new Promise((_,reject)=>{started=true;options.signal.addEventListener('abort',()=>{aborted=true;reject(new DOMException('Aborted','AbortError'));});})},async(_,url)=>{
    const controller=new AbortController();
    const request=fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(input),signal:controller.signal}).catch(error=>error);
    for(let i=0;!started&&i<100;i++)await delay(5);assert.ok(started);controller.abort();await request;
    for(let i=0;!aborted&&i<100;i++)await delay(5);assert.ok(aborted);
  });
});
