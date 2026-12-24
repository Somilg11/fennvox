export function acceptResponse(current: number, incoming: number): boolean;
export function pcmPacket(buffer: ArrayBuffer, sequence: number): ArrayBuffer;
export function clearScheduledPlayback(
  sources: Set<AudioBufferSourceNode>,
  timers: Set<ReturnType<typeof setTimeout>>,
  cancelTimer?: typeof clearTimeout,
): void;
