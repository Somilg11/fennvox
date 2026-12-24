export const ORB_STATES = ["idle", "listening", "thinking", "speaking"];

export function engineOrbState(state, connected) {
  if (!connected || state === "error") return "idle";
  if (state === "thinking" || state === "transcribing") return "thinking";
  if (state === "speaking") return "speaking";
  return "listening";
}

export function audioLevel(samples) {
  if (!samples.length) return 0;
  let energy = 0;
  for (const sample of samples) energy += ((sample - 128) / 128) ** 2;
  return Math.min(1, Math.sqrt(energy / samples.length) * 4);
}

export function sphereParticles(count = 520) {
  const total = Number.isFinite(count)
    ? Math.max(96, Math.min(1600, Math.floor(count)))
    : 520;
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: total }, (_, index) => {
    const y = 1 - (2 * (index + 0.5)) / total;
    const angle = index * golden;
    const radius = Math.sqrt(1 - y * y);
    return {
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
      angle,
      index,
    };
  });
}

export function particlePosition(
  particle,
  state,
  time,
  level = 0,
  reducedMotion = false,
) {
  const t = reducedMotion ? 0 : time;
  const loudness = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  if (state === "thinking") {
    const around = particle.angle + t * 1.4;
    const section = particle.index * 1.71;
    const radius = 0.77 + Math.cos(section) * 0.1;
    return {
      x: Math.cos(around) * radius,
      y: Math.sin(around) * radius * 0.38 + Math.sin(section) * 0.1,
      z: Math.sin(around) * radius * 0.55,
    };
  }
  let radius = 1;
  if (state === "idle") radius += Math.sin(t * 1.25) * 0.012;
  if (state === "listening") {
    radius +=
      0.025 + loudness * (0.05 + Math.sin(particle.y * 7 + t * 3) * 0.07);
    if (reducedMotion) radius += Math.sin(particle.y * 8) * 0.035;
  }
  if (state === "speaking") {
    const amplitude = reducedMotion ? 0.12 : loudness * 0.2;
    radius +=
      Math.sin(particle.y * 9 - t * 5) * amplitude +
      Math.cos(particle.angle * 0.3 + t * 3) * amplitude * 0.3;
  }
  const rotation = t * (state === "idle" ? 0.11 : 0.19);
  const x = particle.x * Math.cos(rotation) + particle.z * Math.sin(rotation);
  const z = particle.z * Math.cos(rotation) - particle.x * Math.sin(rotation);
  const tilt = 0.13;
  return {
    x: x * radius,
    y: (particle.y * Math.cos(tilt) - z * Math.sin(tilt)) * radius,
    z: (particle.y * Math.sin(tilt) + z * Math.cos(tilt)) * radius,
  };
}
