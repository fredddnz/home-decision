/** Presentation-only motion; source validation and task state remain with the host. */
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = value => typeof value === 'number' && Number.isFinite(value);
const smooth = value => value * value * (3 - 2 * value);

// The director and painted envelope share the same arrival/receipt boundaries.
// Keep a full acceptance beat before the only fade, at the recipient's body.
export const OFFICE_DELIVERY_TIMING = Object.freeze({launchMs: 120, travelMs: 800, receiveMs: 320, fadeMs: 160, durationMs: 1400});

export function sampleOfficeDeliveryClock(packet, now) {
  if (!packet || packet.phase !== 'outbound' || packet.from === packet.to
    || !finite(now) || !finite(packet.startedAt) || !finite(packet.durationMs) || packet.durationMs <= 0) return null;
  const elapsed = now - packet.startedAt;
  if (elapsed < 0 || elapsed >= packet.durationMs) return null;
  const scale = packet.durationMs / OFFICE_DELIVERY_TIMING.durationMs;
  const launch = OFFICE_DELIVERY_TIMING.launchMs * scale;
  const arrival = (OFFICE_DELIVERY_TIMING.launchMs + OFFICE_DELIVERY_TIMING.travelMs) * scale;
  const accepted = (OFFICE_DELIVERY_TIMING.launchMs + OFFICE_DELIVERY_TIMING.travelMs + OFFICE_DELIVERY_TIMING.receiveMs) * scale;
  return {
    phase: elapsed < launch ? 'departing' : elapsed < arrival ? 'travelling' : elapsed < accepted ? 'receiving' : 'delivered',
    progress: elapsed / packet.durationMs,
    travelProgress: clamp((elapsed - launch) / (arrival - launch), 0, 1),
    receiptProgress: clamp((elapsed - arrival) / (accepted - arrival), 0, 1),
    opacity: elapsed < accepted ? 1 : 1 - smooth(clamp((elapsed - accepted) / (packet.durationMs - accepted), 0, 1))
  };
}

// Align the painted top-left to the screen's physical pixel grid. Snapping the
// centre alone still blurs odd-sized packets or fractionally placed stages.
function snapInside(value, origin, low, high, ratio) {
  const firstPixel = Math.ceil((origin + low) * ratio) / ratio - origin;
  const lastPixel = Math.floor((origin + high) * ratio) / ratio - origin;
  if (firstPixel > lastPixel) return clamp(value, low, high);
  return clamp(Math.round((origin + value) * ratio) / ratio - origin, firstPixel, lastPixel);
}

export function sampleOfficeDelivery(packet, {now, stage, from, to, width = 84, height = 56, pixelRatio = 1} = {}) {
  const timing = sampleOfficeDeliveryClock(packet, now);
  if (!timing || !stage || !from || !to || ![width, height, stage.width, stage.height, stage.left, stage.top,
      from.left, from.top, from.width, from.height, to.left, to.top, to.width, to.height].every(finite)
    || width < 1 || height < 1 || from.width <= 0 || from.height <= 0 || to.width <= 0 || to.height <= 0
    || stage.width < width + 8 || stage.height < height + 8) return null;
  // Full avatar rects arrive from the host. Lower-body anchors keep the eyes
  // visible and preserve the actual row/column relationship between colleagues.
  const body = rect => ({x: rect.left + rect.width / 2 - stage.left, y: rect.top + rect.height * .68 - stage.top});
  const a = body(from), b = body(to);
  if ([a, b].some(point => point.x < 4 || point.x > stage.width - 4 || point.y < 4 || point.y > stage.height - 4)) return null;
  const travel = timing.travelProgress, eased = smooth(travel);
  const halfW = width / 2 + 4, halfH = height / 2 + 4;
  const ax = clamp(a.x, halfW, stage.width - halfW), ay = clamp(a.y, halfH, stage.height - halfH);
  const bx = clamp(b.x, halfW, stage.width - halfW), by = clamp(b.y, halfH, stage.height - halfH);
  const arc = Math.min(22, Math.min(ay, by) - halfH, Math.hypot(bx - ax, by - ay) * .1);
  const ratio = finite(pixelRatio) && pixelRatio > 0 ? pixelRatio : 1;
  const left = snapInside(ax + (bx - ax) * eased - width / 2, stage.left,
    halfW - width / 2, stage.width - halfW - width / 2, ratio);
  const top = snapInside(ay + (by - ay) * eased - arc * Math.sin(travel * Math.PI) - height / 2, stage.top,
    halfH - height / 2, stage.height - halfH - height / 2, ratio);
  return {
    x: left + width / 2,
    y: top + height / 2,
    left,
    top,
    rotation: 0,
    ...timing
  };
}

export function officePropFor(action) {
  if (['doze', 'snore', 'sleep'].includes(action)) return {kind: 'sleep', text: action === 'snore' ? 'Zzz' : 'z'};
  if (action === 'snack') return {kind: 'snack', text: ''};
  if (action === 'whisper') return {kind: 'whisper', text: '•••'};
  if (['chuckle', 'laugh'].includes(action)) return {kind: 'laugh', text: '✧'};
  if (action === 'receive') return {kind: 'receipt', text: '✓'};
  if (['celebrate', 'reveal'].includes(action)) return {kind: 'spark', text: '✦'};
  if (['read', 'verify', 'compare', 'work', 'calculate', 'reflect', 'plan'].includes(action)) return {kind: action, text: ''};
  return null;
}
