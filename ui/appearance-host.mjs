import {API_ORIGIN} from '../deployment-config.mjs';
import {createAvatarClient} from './avatar-client.mjs';
import {createAppearanceStore} from './appearance-store.mjs';

const previewKey = `home-decision-avatar-preview:${API_ORIGIN || globalThis.location?.origin || 'http://localhost'}`;
let previewStorage;
try { previewStorage = globalThis.localStorage; } catch {}
if (!previewStorage) { try { previewStorage = globalThis.sessionStorage; } catch {} }
// Keep appearances selected before the device-persistence upgrade.
try {
  if (!previewStorage?.getItem(previewKey)) {
    const legacy = globalThis.sessionStorage?.getItem(previewKey);
    if (legacy) previewStorage?.setItem(previewKey, legacy);
  }
} catch {}
const client = createAvatarClient({apiOrigin: API_ORIGIN});
const store = createAppearanceStore({client, previewStorage, previewKey});
export const getAppearance = roleId => store.get(roleId);
export const subscribeAppearance = fn => store.subscribe(fn);
export const randomizeAppearance = roleId => store.randomize(roleId);
export const undoAppearance = roleId => roleId && store.snapshot().undo?.roleId !== roleId ? false : store.undo();
export const appearanceUndoState = () => store.snapshot().undo;

let restored;
/** Restore saved random looks. Outfit changes use the same random pool on every surface. */
export function initAppearanceHost() {
  globalThis.document?.getElementById('avatar-account')?.remove();
  restored ??= store.restore();
  return restored;
}
