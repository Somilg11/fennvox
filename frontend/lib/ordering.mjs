export function acceptResponse(current, incoming) {
  return Number.isInteger(incoming) && incoming === current;
}
export function pcmPacket(buffer, sequence) {
  const packet = new ArrayBuffer(12 + buffer.byteLength);
  const header = new DataView(packet);
  [70, 86, 88, 49].forEach((byte, i) => header.setUint8(i, byte));
  header.setUint32(4, sequence, true);
  header.setUint32(8, 16000, true);
  new Uint8Array(packet, 12).set(new Uint8Array(buffer));
  return packet;
}

export function clearScheduledPlayback(
  sources,
  timers,
  cancelTimer = clearTimeout,
) {
  for (const source of sources) {
    source.onended = null;
    try {
      source.stop();
    } catch {
      /* An already-ended source may reject stop. */
    }
  }
  sources.clear();
  for (const timer of timers) cancelTimer(timer);
  timers.clear();
}
