import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import {
  acceptResponse,
  pcmPacket,
  clearScheduledPlayback,
} from "../lib/ordering.mjs";
test("response epochs reject stale and future chunks", () => {
  assert.equal(acceptResponse(4, 3), false);
  assert.equal(acceptResponse(4, 4), true);
  assert.equal(acceptResponse(4, 5), false);
});
test("PCM packet uses explicit little endian fields", () => {
  const view = new DataView(pcmPacket(new Int16Array(512).buffer, 17));
  assert.equal(view.byteLength, 1036);
  assert.equal(view.getUint32(4, true), 17);
  assert.equal(view.getUint32(8, true), 16000);
});
for (const rate of [16000, 44100, 48000]) {
  test(`worklet emits continuous 16 kHz PCM from ${rate} Hz`, () => {
    let Processor;
    const frames = [];
    vm.runInNewContext(fs.readFileSync("public/pcm-worklet.js", "utf8"), {
      AudioWorkletProcessor: class {
        port = { postMessage: (b) => frames.push(new Int16Array(b)) };
      },
      sampleRate: rate,
      registerProcessor: (_, cls) => {
        Processor = cls;
      },
    });
    const processor = new Processor();
    for (let start = 0; start < rate; start += 128) {
      const input = Float32Array.from(
        { length: Math.min(128, rate - start) },
        (_, i) => Math.sin((2 * Math.PI * 440 * (start + i)) / rate) * 0.5,
      );
      processor.process([[input]]);
    }
    assert.equal(frames.length, 31);
    const pcm = frames.flatMap((f) => [...f]);
    const rms =
      Math.sqrt(
        pcm.slice(512).reduce((n, x) => n + x * x, 0) / (pcm.length - 512),
      ) / 32768;
    assert.ok(Math.abs(rms - 0.3535) < 0.015);
  });
}

test("barge-in stops every scheduled source and invalidates playback callbacks", () => {
  const stopped = [];
  const nodes = [0, 1, 2].map((index) => ({
    onended: () => {
      throw new Error("Stale completion callback");
    },
    stop: () => {
      stopped.push(index);
      if (index === 1) throw new Error("Already ended");
    },
  }));
  const sources = new Set(nodes);
  const timers = new Set([10, 11]);
  const cancelled = [];
  clearScheduledPlayback(sources, timers, (timer) => cancelled.push(timer));
  assert.deepEqual(stopped, [0, 1, 2]);
  assert.ok(nodes.every((node) => node.onended === null));
  assert.equal(sources.size, 0);
  assert.equal(timers.size, 0);
  assert.deepEqual(cancelled, [10, 11]);
});
