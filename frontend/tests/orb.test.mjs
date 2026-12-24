import test from "node:test";
import assert from "node:assert/strict";
import {
  ORB_STATES,
  audioLevel,
  engineOrbState,
  particlePosition,
  sphereParticles,
} from "../lib/orb-geometry.mjs";

test("engine states map to all four orb states and disconnected output stays idle", () => {
  assert.equal(engineOrbState("idle", false), "idle");
  assert.equal(engineOrbState("speaking", false), "idle");
  assert.equal(engineOrbState("listening", true), "listening");
  assert.equal(engineOrbState("interrupted", true), "listening");
  assert.equal(engineOrbState("transcribing", true), "thinking");
  assert.equal(engineOrbState("thinking", true), "thinking");
  assert.equal(engineOrbState("speaking", true), "speaking");
  assert.equal(engineOrbState("error", true), "idle");
});
test("particle count is bounded and sphere distribution is normalized", () => {
  const particles = sphereParticles();
  assert.equal(particles.length, 520);
  for (const p of particles)
    assert.ok(Math.abs(Math.hypot(p.x, p.y, p.z) - 1) < 1e-10);
  assert.equal(sphereParticles(100000).length, 1600);
  assert.equal(sphereParticles(-5).length, 96);
  assert.equal(sphereParticles(NaN).length, 520);
});
test("all state geometries remain finite and distinguish thinking from the sphere", () => {
  const p = sphereParticles()[173];
  const positions = ORB_STATES.map((state) =>
    particlePosition(p, state, 1.7, 0.7),
  );
  for (const position of positions)
    for (const value of Object.values(position))
      assert.ok(Number.isFinite(value) && Math.abs(value) < 1.7);
  assert.notDeepEqual(positions[0], positions[2]);
  assert.notDeepEqual(positions[1], positions[3]);
  assert.deepEqual(
    particlePosition(p, "idle", 1, 0),
    particlePosition(p, "idle", 1, 1),
  );
  assert.deepEqual(
    particlePosition(p, "thinking", 1, 0),
    particlePosition(p, "thinking", 1, 1),
  );
});
test("audio levels come from samples and silence is zero, not simulated activity", () => {
  assert.equal(audioLevel(new Uint8Array(128).fill(128)), 0);
  assert.equal(audioLevel(new Uint8Array()), 0);
  assert.equal(audioLevel(new Uint8Array(128).fill(129)), 0.03125);
  assert.equal(audioLevel(new Uint8Array(128).fill(255)), 1);
});
test("reduced motion has a fixed frame in every state", () => {
  const p = sphereParticles()[73];
  for (const state of ORB_STATES)
    assert.deepEqual(
      particlePosition(p, state, 0, 0.3, true),
      particlePosition(p, state, 100, 0.3, true),
    );
  assert.notDeepEqual(
    particlePosition(p, "idle", 0, 0, true),
    particlePosition(p, "speaking", 0, 0, true),
  );
});
