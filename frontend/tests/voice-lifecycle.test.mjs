import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as language from '../lib/voice-language.mjs';
import * as diagnostics from '../lib/voice-connection.mjs';

function harness(getUserMedia, health = {}) {
  const timeouts = new Map(), intervals = new Map(), contexts = [], sockets = [], states = [];
  let timerId = 0;
  class Audio {
    constructor() { contexts.push(this); this.destination = {}; }
    async resume() {}
    async close() { this.closed = true; }
    createAnalyser() { return { connect() {} }; }
    createMediaStreamSource() { return { connect() {} }; }
    currentTime = 0;
    notes = 0;
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { this.notes += 1; return { frequency: {}, connect: next => next, start() {}, stop() {} }; }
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
    AudioWorkletNode: class { port = {}; connect() {} disconnect() {} },
    navigator:{mediaDevices:{getUserMedia}},
    window:{location:{origin:"http://localhost:3000"}},
    setTimeout: callback => { const id=++timerId; timeouts.set(id,callback); return id; },
    clearTimeout:id=>timeouts.delete(id),
    setInterval:callback=>{const id=++timerId;intervals.set(id,callback);return id;},
    clearInterval:id=>intervals.delete(id),
    require:name=> name==='react'?react : name.includes('api-client')?{createApiClient:()=>async()=>({ready:true,busy:false,languages:['en-IN'],language:'en-IN',...health})} : name.includes('voice-language')?language : name.includes('voice-connection')?diagnostics : { clearScheduledPlayback() {}, acceptResponse:()=>true },
  });
  return { voice:exports.useVoice(), contexts,sockets,states,timeouts,intervals };
}

const track = { stop() {} };
const media = async () => ({ getTracks: () => [track], getAudioTracks: () => [track] });
const caller = { name: 'Ravi', phone: '9876543210' };

test('a call introduces the caller in its first message, never in the address', async()=>{
  const h=harness(media);
  await h.voice.start('acme-1',caller);
  assert.equal(h.sockets.length,1);
  assert.equal(h.sockets[0].url,'ws://localhost:3000/ws?language=en-IN&company=acme-1');
  h.sockets[0].onopen();
  assert.deepEqual(h.sockets[0].sent,[{type:'hello',...caller}]);
  h.sockets[0].onmessage({data:JSON.stringify({type:'ready',session_id:'synthetic'})});
  [...h.intervals.values()][0]();
  assert.equal(h.sockets[0].sent.at(-1).type,'ping');
  h.voice.end();
  assert.equal(h.intervals.size,0);
  assert.ok(h.contexts[0].closed);
});

test('the caller hears a sound when the call connects, not before', async()=>{
  const h=harness(media);
  await h.voice.start('acme-1',caller);
  assert.equal(h.contexts[0].notes,0);
  h.sockets[0].onopen();
  h.sockets[0].onmessage({data:JSON.stringify({type:'ready',event_seq:1,session_id:'s'})});
  assert.equal(h.contexts[0].notes,2);
});


test('busy lines are explained before the microphone is requested', async()=>{
  const h=harness(()=>{throw Error('microphone must not be requested');},{busy:true});
  await h.voice.start('acme-1',caller);
  assert.ok(h.states.includes('busy'));
  assert.equal(h.sockets.length,0);
});

test('ending while microphone permission is pending stops late tracks and never opens a socket', async()=>{
  let release, requested;
  const waiting=new Promise(resolve=>{requested=resolve;});
  const h=harness(()=>{requested();return new Promise(resolve=>{release=resolve;});});
  const starting=h.voice.start('acme-1',caller);
  await waiting;
  h.voice.end();
  let stopped=false;
  release({getTracks:()=>[{stop:()=>{stopped=true;}}]});
  await starting;
  assert.ok(stopped);
  assert.equal(h.sockets.length,0);
  assert.ok(h.contexts[0].closed);
});
