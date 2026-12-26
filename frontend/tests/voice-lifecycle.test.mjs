import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as language from '../lib/voice-language.mjs';
import * as diagnostics from '../lib/voice-connection.mjs';

function harness(getUserMedia) {
  const timeouts = new Map(), intervals = new Map(), contexts = [], sockets = [], states = [];
  let timerId = 0;
  class Audio {
    constructor() { contexts.push(this); this.destination = {}; }
    async resume() {}
    async close() { this.closed = true; }
    createAnalyser() { return { connect() {} }; }
    audioWorklet = { addModule: async () => {} };
  }
  class Socket {
    static OPEN = 1;
    readyState = 1;
    sent = [];
    constructor(url) { this.url = url; sockets.push(this); }
    send(value) { this.sent.push(JSON.parse(value)); }
    close() { this.readyState = 3; this.onclose?.({ code:1000 }); }
  }
  const react = {
    useRef: value => ({ current:value }),
    useCallback: value => value,
    useEffect() {},
    useState: initial => { const index = states.length; states.push(initial); return [initial, value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }]; },
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(new URL('../lib/use-voice.ts',import.meta.url),'utf8'), { compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, {
    exports, process:{env:{}}, AudioContext:Audio, WebSocket:Socket,
    navigator:{mediaDevices:{getUserMedia}},
    window:{location:{origin:"http://localhost:3000"}},
    setTimeout: callback => { const id=++timerId; timeouts.set(id,callback); return id; },
    clearTimeout:id=>timeouts.delete(id),
    setInterval:callback=>{const id=++timerId;intervals.set(id,callback);return id;},
    clearInterval:id=>intervals.delete(id),
    require:name=> name==='react'?react : name.includes('api-client')?{createApiClient:()=>async()=>({ready:true,languages:['en-IN'],language:'en-IN'})} : name.includes('voice-language')?language : name.includes('voice-connection')?diagnostics : { clearScheduledPlayback() {}, acceptResponse:()=>true },
  });
  return { voice:exports.useVoice(), contexts,sockets,states,timeouts,intervals };
}

test('text startup opens the real transport path without requesting microphone or a worklet', async()=>{
  const h=harness(()=>{throw Error('microphone must not be requested');});
  await h.voice.startText();
  assert.equal(h.sockets.length,1);
  assert.match(h.sockets[0].url,/ws:\/\/localhost:3000\/ws\?language=en-IN/);
  h.sockets[0].onmessage({data:JSON.stringify({type:'ready',session_id:'synthetic'})});
  assert.equal(h.intervals.size,1);
  [...h.intervals.values()][0]();
  assert.equal(h.sockets[0].sent.at(-1).type,'ping');
  h.voice.text('Synthetic report');
  assert.equal(h.sockets[0].sent.at(-1).text,'Synthetic report');
  h.voice.end();
  assert.equal(h.intervals.size,0);
  assert.ok(h.contexts[0].closed);
});

test('ending while microphone permission is pending stops late tracks and never opens a socket', async()=>{
  let release, requested;
  const waiting=new Promise(resolve=>{requested=resolve;});
  const h=harness(()=>{requested();return new Promise(resolve=>{release=resolve;});});
  const starting=h.voice.start();
  await waiting;
  h.voice.end();
  let stopped=false;
  release({getTracks:()=>[{stop:()=>{stopped=true;}}]});
  await starting;
  assert.ok(stopped);
  assert.equal(h.sockets.length,0);
  assert.ok(h.contexts[0].closed);
});
