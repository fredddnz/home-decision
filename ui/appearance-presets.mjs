import {ROLE_IDS, SHAPE_IDS, MATERIAL_IDS, STYLE_IDS, GENDER_IDS, APPEARANCE_PALETTE, normalizeAppearance} from './appearance-schema.mjs';

export {APPEARANCE_PALETTE} from './appearance-schema.mjs';
const RECENT_LIMIT = 4, recentByRole = new Map();

/** Combine the full source catalog, with a changed silhouette and a short
 * per-role cooldown. The existing store owns persistence and one-step undo.
 */
export function pickAppearance(roleId, current, random = Math.random) {
  if (!ROLE_IDS.includes(roleId)) throw new RangeError('Choose one of the six helper roles.');
  if (typeof random !== 'function') throw new TypeError('random must be a function.');
  const previous = normalizeAppearance(current), currentKey = JSON.stringify(previous);
  let recent = recentByRole.get(roleId) ?? [];
  // A restored or externally changed look starts a new sequence; an undo to a
  // remembered look keeps its recent cooldown, avoiding an immediate redo.
  if (!recent.some(look => JSON.stringify(look) === currentKey)) recent = [previous];
  const blocked = [...recent, previous];
  function unit() {
    const value = random();
    return Number.isFinite(value) ? Math.max(0, Math.min(1 - Number.EPSILON, value)) : 0;
  }
  function choose(field, options) {
    const previousIndex = options.indexOf(previous[field]);
    // Start after the current choice so a constant RNG still walks the source
    // catalog rather than alternating between its first few entries.
    const ordered = [...options.slice(previousIndex + 1), ...options.slice(0, previousIndex + 1)];
    const avoided = new Set(blocked.map(look => look[field]));
    const available = ordered.filter(value => !avoided.has(value));
    return available[Math.floor(unit() * available.length)];
  }
  const gender = GENDER_IDS[Math.floor(unit() * GENDER_IDS.length)];
  const appearance = normalizeAppearance({...previous, gender,
    shape: choose('shape', SHAPE_IDS), material: choose('material', MATERIAL_IDS),
    style: choose('style', STYLE_IDS), color: choose('color', APPEARANCE_PALETTE)});
  recentByRole.set(roleId, [...recent, appearance].slice(-RECENT_LIMIT));
  return {...appearance};
}
