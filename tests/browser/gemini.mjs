// Real UI + HTTP bridge, with explicitly simulated Google replies in a separate
// loopback-only fixture process. This does NOT establish live Gemini quality.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const fixture = spawn(process.execPath, ['tests/browser/gemini-fixture-server.mjs'], { stdio: ['ignore','pipe','pipe'] });
const providerCalls = [], requests = [], runtimeErrors = [], dialogs = [];
let socket, browser, profile, serial = 0, passed = 0;
const pending = new Map();
const artifacts = await mkdtemp(join(tmpdir(), 'scamshield-gemini-evidence-'));
async function until(check, label, timeout = 10000) { const end = Date.now()+timeout; while(Date.now()<end){if(await check())return;await delay(40);}throw new Error('Timed out: '+label); }
function send(method, params={}) {const id=++serial;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+' timed out'));},10000);pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}});socket.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression) {const data=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});assert.ok(!data.exceptionDetails,JSON.stringify(data.exceptionDetails));return data.result.value;}
async function test(name,run){await run();passed++;console.log('PASS '+name);}
async function fill(text,url='',domain='') {await evaluate(`(()=>{for(const [id,value] of Object.entries(${JSON.stringify({message:text,website:url,'expected-domain':domain})})){const field=document.getElementById(id);field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));}})()`);}
async function approve(){await evaluate("if(!document.querySelector('#gemini-consent').checked)document.querySelector('#gemini-consent').click()");}
async function analyze(){await approve();await evaluate("document.querySelector('#gemini-form').requestSubmit()");await until(()=>evaluate("document.querySelector('#gemini-button').getAttribute('aria-busy')==='false'"),'AI completion');}
async function screenshot(name){await evaluate(`Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})))`);const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(join(artifacts,name),Buffer.from(data,'base64'));}
const aiRequests=()=>requests.filter(request=>new URL(request.url).pathname==='/api/gemini');

try {
  const base = await new Promise((resolve,reject)=>{
    let buffered='';const timer=setTimeout(()=>reject(new Error('Fixture server startup timed out')),10000);
    fixture.once('error',reject);fixture.once('exit',code=>{clearTimeout(timer);reject(new Error('Fixture server exited '+code));});
    fixture.stdout.on('data',chunk=>{buffered+=chunk;while(buffered.includes('\n')){const end=buffered.indexOf('\n'),line=buffered.slice(0,end);buffered=buffered.slice(end+1);if(line.startsWith('FIXTURE_CALL '))providerCalls.push(JSON.parse(line.slice(13)));if(line.startsWith('FIXTURE_READY ')){clearTimeout(timer);resolve(line.slice(14));}}});
    fixture.stderr.on('data',data=>process.stderr.write(data));
  });
  profile=await mkdtemp(join(tmpdir(),'scamshield-gemini-browser-'));
  browser=spawn(process.env.CHROMIUM_BIN??'chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
  const endpoint=await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(new Error('Chromium startup')),10000);browser.once('error',reject);browser.stderr.on('data',data=>{output+=data;const match=output.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(new URL(match[1]));}});});
  const targets=await(await fetch(`http://${endpoint.host}/json/list`)).json();
  socket=new WebSocket(targets.find(target=>target.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage=event=>{const message=JSON.parse(event.data);const handler=pending.get(message.id);if(handler){pending.delete(message.id);message.error?handler.reject(new Error(message.error.message)):handler.resolve(message.result);}if(message.method==='Network.requestWillBeSent')requests.push(message.params.request);if(message.method==='Runtime.exceptionThrown')runtimeErrors.push(message.params.exceptionDetails);if(message.method==='Page.javascriptDialogOpening'){dialogs.push(message.params);send('Page.handleJavaScriptDialog',{accept:false}).catch(()=>{});}};
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:base+'/fraud-checker'});
  await until(()=>evaluate("document.querySelector('#check-button')?.disabled===false"),'application ready');
  await evaluate("document.querySelector('#gemini-panel').open=true");

  await test('local checks and opening the AI panel send no content without consent',async()=>{
    await fill('Please send your OTP now.');await evaluate("document.querySelector('#check-button').click();document.querySelector('#gemini-form').requestSubmit()");
    assert.equal(await evaluate("document.querySelector('.concern').dataset.level"),'strong');
    assert.equal(providerCalls.length,0);assert.equal(aiRequests().length,0);
    assert.match(await evaluate("document.querySelector('#gemini-status').textContent"),/Confirm/);
    assert.equal(await evaluate("document.querySelector('#gemini-consent').checked"),false);
  });
  await test('consented AI request crosses the real bridge and preserves the independent local result',async()=>{
    await analyze();assert.equal(providerCalls.length,1);assert.equal(providerCalls[0].text,'Please send your OTP now.');
    assert.equal(await evaluate("document.querySelector('.ai-risk').dataset.level"),'review');
    assert.equal(await evaluate("document.querySelector('.concern').dataset.level"),'strong');
    const request=aiRequests().at(-1);assert.equal(request.method,'POST');assert.equal(new URL(request.url).search,'');
    assert.equal(JSON.parse(request.postData).consent,true);assert.ok(!JSON.stringify(request).includes('fixture-server-only-key'));
    await screenshot('gemini-desktop-result.png');
  });
  await test('Sinhala and Tamil output selection reaches the backend and renders Unicode',async()=>{
    for(const [language,expected] of [['si','ස්වාධීනව'],['ta','சுயமாக']]){
      await evaluate(`document.querySelector('#gemini-language').value='${language}';document.querySelector('#gemini-language').dispatchEvent(new Event('change'))`);
      assert.equal(await evaluate("document.querySelector('#gemini-consent').checked"),false);
      await analyze();assert.ok((await evaluate("document.querySelector('#gemini-result').textContent")).includes(expected));
      assert.ok(providerCalls.at(-1).instruction.includes(language==='si'?'in Sinhala':'in Tamil'));
    }
  });
  await test('email mode sends only the approved pasted headers/body and supplied domain',async()=>{
    await evaluate("document.querySelector('[data-input-mode=email]').click();document.querySelector('#email-example').click()");
    await analyze();assert.equal(providerCalls.at(-1).mode,'email');assert.match(providerCalls.at(-1).text,/From: Campus Bank/);assert.equal(providerCalls.at(-1).expectedDomain,'bank.example');assert.equal(providerCalls.at(-1).image,null);
  });
  await test('direct image analysis normalizes a real PNG to JPEG without requiring local OCR',async()=>{
    await evaluate("document.querySelector('#clear-button').click();document.querySelector('[data-input-mode=image]').click()");
    const data=await evaluate(`(()=>{const canvas=document.createElement('canvas');canvas.width=1800;canvas.height=500;const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,1800,500);context.fillStyle='#000';context.font='42px sans-serif';context.fillText('You have won a prize. Pay a processing fee.',45,90);return canvas.toDataURL('image/png').split(',')[1];})()`);
    const file=join(artifacts,'fictional-ad.png');await writeFile(file,Buffer.from(data,'base64'));
    const {root}=await send('DOM.getDocument');const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#image-file'});await send('DOM.setFileInputFiles',{nodeId,files:[file]});
    await until(()=>evaluate("!document.querySelector('#extract-button').disabled"),'image validation');
    await analyze();assert.equal(providerCalls.at(-1).image.mimeType,'image/jpeg');assert.ok(providerCalls.at(-1).image.bytes<=2*1024*1024);assert.equal(providerCalls.at(-1).text,'');
    assert.match(await evaluate("document.querySelector('.ai-transcript').textContent"),/processing fee/);
    assert.equal(await evaluate("document.querySelector('#message').value"),'');
  });
  await test('turning off image sharing sends reviewed text only',async()=>{
    await fill('Never share your OTP.');await evaluate("document.querySelector('#gemini-include-image').click()");await analyze();assert.equal(providerCalls.at(-1).image,null);assert.equal(providerCalls.at(-1).text,'Never share your OTP.');
  });
  await test('quota and malformed provider replies display no AI verdict while local checks remain usable',async()=>{
    await evaluate("document.querySelector('[data-input-mode=text]').click()");
    for(const marker of ['[quota]','[malformed]']){await fill('Please send your OTP. '+marker);await analyze();assert.equal(await evaluate("document.querySelector('#gemini-result').hidden"),true);assert.match(await evaluate("document.querySelector('#gemini-status').textContent"),marker==='[quota]'?/quota/:/unreadable/);await evaluate("document.querySelector('#check-button').click()");assert.equal(await evaluate("document.querySelector('.concern').dataset.level"),'strong');}
  });
  await test('oversized content is retained and rejected before any API request',async()=>{
    const previous=providerCalls.length;await fill('x'.repeat(20001));await analyze();assert.equal(providerCalls.length,previous);assert.equal(await evaluate("document.querySelector('#message').value.length"),20001);assert.match(await evaluate("document.querySelector('#gemini-status').textContent"),/Nothing has been sent/);
  });
  await test('cancel, edits, mode changes and Clear suppress late AI results and revoke consent',async()=>{
    for(const action of ["document.querySelector('#gemini-cancel').click()","document.querySelector('#message').dispatchEvent(new Event('input',{bubbles:true}))","document.querySelector('[data-input-mode=email]').click()","document.querySelector('#clear-button').click()"]){
      await fill('Please send your OTP. [delay]');await approve();const previous=providerCalls.length;await evaluate("document.querySelector('#gemini-form').requestSubmit()");await until(()=>providerCalls.length>previous,'delayed provider request');await evaluate(action);await delay(750);assert.equal(await evaluate("document.querySelector('#gemini-result').hidden"),true);assert.equal(await evaluate("document.querySelector('#gemini-consent').checked"),false);
    }
  });
  await test('AI evidence is rendered as literal text without injected HTML or dialogs',async()=>{
    await fill('<img src=x onerror=alert(1)> Please send your OTP.');await analyze();assert.equal(await evaluate("document.querySelectorAll('#gemini-result img,#gemini-result script').length"),0);assert.ok((await evaluate("document.querySelector('#gemini-result').textContent")).includes('<img src=x'));assert.deepEqual(dialogs,[]);
  });
  await test('expanded AI controls and output fit phone, tablet and PC widths with keyboard focus',async()=>{
    for(const width of [320,375,768,1366,1920]){await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<720});assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'overflow at '+width);}
    await send('Emulation.setDeviceMetricsOverride',{width:375,height:900,deviceScaleFactor:1,mobile:true});
    await evaluate("document.querySelector('#gemini-language').focus()");
    for(let i=0;i<2;i++){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,nativeVirtualKeyCode:9});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,nativeVirtualKeyCode:9});}
    assert.equal(await evaluate('document.activeElement.id'),'gemini-button');assert.equal(await evaluate('getComputedStyle(document.activeElement).outlineStyle'),'solid');await screenshot('gemini-mobile-result.png');
  });
  await test('API key stays off the client, local data is not persisted, and reload resets AI consent/results',async()=>{
    assert.ok(requests.every(request=>new URL(request.url).origin===base||request.url.startsWith('blob:')));
    assert.ok(!JSON.stringify(requests).includes('fixture-server-only-key'));
    assert.deepEqual(runtimeErrors,[]);
    assert.deepEqual(await evaluate('(async()=>[localStorage.length,sessionStorage.length,document.cookie,await indexedDB.databases(),await caches.keys()])()'),[0,0,'',[],[]]);
    const previous=await evaluate('performance.timeOrigin');await send('Page.reload',{ignoreCache:true});await until(()=>evaluate(`performance.timeOrigin!==${previous}&&document.querySelector('#check-button')?.disabled===false`),'reload');
    assert.equal(await evaluate("document.querySelector('#gemini-consent').checked"),false);assert.equal(await evaluate("document.querySelector('#gemini-result').hidden"),true);assert.equal(await evaluate("document.querySelector('#message').value"),'');
  });
  await writeFile(join(artifacts,'results.json'),JSON.stringify({passed,provider:'SIMULATED GOOGLE REPLIES, not live Gemini',providerCalls:providerCalls.length,runtimeErrors,requestCount:requests.length},null,2));
  console.log(`${passed} Gemini integration browser checks passed. Artifacts: ${artifacts}`);
} finally {socket?.close();browser?.kill('SIGTERM');fixture.kill('SIGTERM');await delay(250);if(profile)await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});}
