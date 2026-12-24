export type OrbState = "idle" | "listening" | "thinking" | "speaking";
export type Particle = {
  x: number;
  y: number;
  z: number;
  angle: number;
  index: number;
};
export const ORB_STATES: OrbState[];
export function engineOrbState(state: string, connected: boolean): OrbState;
export function audioLevel(samples: Uint8Array): number;
export function sphereParticles(count?: number): Particle[];
export function particlePosition(
  particle: Particle,
  state: OrbState,
  time: number,
  level?: number,
  reducedMotion?: boolean,
): { x: number; y: number; z: number };
