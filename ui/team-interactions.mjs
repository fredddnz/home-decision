import {ROLE_IDS} from './agent-state.mjs';

// Wait beyond the complete accepted inter-tap gap. Even a 0/550/1100 ms triple
// must reach its appearance response without an earlier greeting starting.
export const TEAM_TAP_TIMING = Object.freeze({greeting: 551, gap: 550, triple: 1100});

/** Local input aggregation only. A look change cannot invoke the decision flow. */
export function createRoleTapController({
  clock = {now: () => Date.now(), setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: id => clearTimeout(id)},
  allowAppearanceGesture = false, onSelect = () => {}, onAttention = () => {}, onGreeting = () => {}, onRandomize = () => {}
} = {}) {
  let sequence = null, greetingTimer = null, epoch = 0, disposed = false;
  function clearGreeting() {
    if (greetingTimer !== null) clock.clearTimeout(greetingTimer);
    greetingTimer = null; epoch++;
  }
  function cancel() { clearGreeting(); sequence = null; }
  function tap(roleId, options = {}) {
    if (disposed || !ROLE_IDS.includes(roleId)) return false;
    const now = clock.now();
    clearGreeting();
    if (!sequence || sequence.roleId !== roleId || now - sequence.last > TEAM_TAP_TIMING.gap
      || (!sequence.changed && now - sequence.first > TEAM_TAP_TIMING.triple)) {
      sequence = {roleId, first: now, last: now, count: 0, changed: false};
    }
    sequence.last = now; sequence.count++;
    const currentSequence = sequence;
    onSelect(roleId);
    if (disposed || sequence !== currentSequence) return false;
    if (sequence.changed) return true;
    onAttention(roleId, options);
    if (disposed || sequence !== currentSequence) return false;
    if (allowAppearanceGesture && sequence.count === 3) {
      sequence.changed = true; onRandomize(roleId, options); return true;
    }
    const ticket = epoch;
    greetingTimer = clock.setTimeout(() => {
      if (disposed || ticket !== epoch) return;
      greetingTimer = null; onGreeting(roleId, options);
    }, TEAM_TAP_TIMING.greeting);
    return true;
  }
  return {tap, cancel, dispose() { if (disposed) return; cancel(); disposed = true; }};
}
