import {ROLE_IDS, DEFAULT_APPEARANCES, APPEARANCE_KEYS, normalizeAppearance} from './appearance-schema.mjs';
import {pickAppearance} from './appearance-presets.mjs';

/** Browser looks overlay restored account records. Late I/O cannot undo a local choice. */
export function createAppearanceStore({client, previewStorage, previewKey = 'home-decision-avatar-preview'} = {}) {
  let generation = 0, account = null, accountRoles = {}, localRoles = {}, lastUndo = null;
  let status = 'Default team', listeners = new Set();
  const roles = () => ({...accountRoles, ...localRoles});
  const snapshot = () => ({generation, account: account ? {...account} : null, status,
    roles: structuredClone(roles()), undo: lastUndo ? {roleId: lastUndo.roleId} : null});
  const emit = () => { for (const listener of listeners) listener(snapshot()); };
  const same = (ticket, id) => generation === ticket && account?.id === id;
  function get(id) {
    if (!ROLE_IDS.includes(id)) throw new RangeError('Unknown helper.');
    return normalizeAppearance(localRoles[id]?.appearance ?? accountRoles[id]?.appearance ?? DEFAULT_APPEARANCES[id]);
  }
  function records(value) {
    const next = {};
    for (const [id, record] of Object.entries(value ?? {})) {
      if (!ROLE_IDS.includes(id) || !Number.isSafeInteger(record?.version) || record.version < 0) throw Error('Invalid saved appearance record.');
      next[id] = {appearance: normalizeAppearance(record.appearance), version: record.version, updatedAt: record.updatedAt ?? null};
    }
    return next;
  }
  let migrationNeeded = false;
  try {
    const saved = previewStorage?.getItem(previewKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      const savedRoles = parsed.format === 2 ? parsed.roles : parsed;
      localRoles = records(savedRoles);
      if (parsed.format === 2 && ROLE_IDS.includes(parsed.undo?.roleId)) {
        lastUndo = {roleId: parsed.undo.roleId, appearance: normalizeAppearance(parsed.undo.appearance)};
      }
      const changed = (original, normalized) => APPEARANCE_KEYS.some(key => original?.[key] !== normalized?.[key]);
      migrationNeeded = Object.entries(savedRoles).some(([id, record]) => changed(record.appearance, localRoles[id].appearance))
        || !!lastUndo && changed(parsed.undo.appearance, lastUndo.appearance);
      status = 'Looks saved on this device';
    }
  } catch { localRoles = {}; lastUndo = null; }
  // A full/read-only storage device must not discard a valid restored look.
  if (migrationNeeded) {
    try { previewStorage?.setItem(previewKey, JSON.stringify({format: 2, roles: localRoles, undo: lastUndo})); } catch {}
  }
  function persist() {
    let persisted = false;
    try {
      if (previewStorage) {
        previewStorage.setItem(previewKey, JSON.stringify({format: 2, roles: localRoles, undo: lastUndo})); persisted = true;
      }
    } catch {}
    status = persisted ? 'Look saved on this device' : 'Look changed on this page';
    emit();
  }
  function setAppearance(id, input) {
    const previous = get(id), appearance = normalizeAppearance(input);
    lastUndo = {roleId: id, appearance: previous};
    localRoles = {...localRoles, [id]: {appearance, version: 0, updatedAt: null}};
    persist(); return {roleId: id, appearance: {...appearance}, local: true};
  }
  function randomize(id, {random = Math.random} = {}) {
    return setAppearance(id, pickAppearance(id, get(id), random));
  }
  function undo() {
    if (!lastUndo) return false;
    const {roleId, appearance} = lastUndo;
    localRoles = {...localRoles, [roleId]: {appearance: {...appearance}, version: 0, updatedAt: null}};
    lastUndo = null; persist(); return {roleId, appearance: {...appearance}, local: true};
  }
  async function refresh(ticket = generation, id = account?.id) {
    const result = await client.list(); if (!same(ticket, id)) return false;
    accountRoles = records(result.roles);
    if (!Object.keys(localRoles).length) status = 'Saved appearance restored';
    emit(); return true;
  }
  async function accept(session) {
    if (!session?.account?.id || typeof session.account.id !== 'string') throw Error('Invalid account session.');
    const ticket = ++generation; account = {...session.account}; accountRoles = {};
    if (session.token) client.install(session.token);
    emit();
    try { await refresh(ticket, account.id); }
    catch (error) { if (ticket === generation) { status = 'Saved appearances could not be restored'; emit(); } throw error; }
    return snapshot();
  }
  async function restore() {
    if (!client?.hasToken()) return false;
    const ticket = generation; let restoreGeneration = ticket;
    try {
      const result = await client.session(); if (ticket !== generation) return false;
      const accepting = accept(result); restoreGeneration = generation;
      await accepting; return true;
    } catch {
      if (generation === restoreGeneration) {
        client.install(null); account = null; accountRoles = {};
        status = Object.keys(localRoles).length ? 'Your local team is ready' : 'Default team'; emit();
      }
      return false;
    }
  }
  // Retained for existing account clients; randomize/undo never call this path.
  async function save(id, input, expectedVersion, {expectedGeneration = generation} = {}) {
    if (!ROLE_IDS.includes(id)) throw Error('Unknown helper.');
    const appearance = normalizeAppearance(input), ticket = generation, identity = account?.id;
    if (expectedGeneration !== ticket) throw Error('Your account changed. Try the appearance change again.');
    if (!account) {
      localRoles = {...localRoles, [id]: {appearance, version: 0, updatedAt: null}}; lastUndo = null;
      persist(); return {local: true, appearance};
    }
    try {
      const result = await client.save(id, appearance, expectedVersion);
      if (!same(ticket, identity)) return {stale: true};
      accountRoles = {...accountRoles, ...records({[id]: result})};
      if (!localRoles[id]) status = 'Saved to your account';
      emit(); return result;
    } catch (error) {
      if (!same(ticket, identity)) return {stale: true};
      status = error.status === 409 ? 'The saved account look changed on another device' : 'The account look could not be saved';
      emit(); throw error;
    }
  }
  async function login(operation) {
    const ticket = ++generation, session = await operation();
    return ticket === generation ? accept(session) : {stale: true};
  }
  async function logout() {
    const hadToken = client.hasToken(); ++generation; account = null; accountRoles = {};
    status = 'Your local team is ready'; emit();
    const revoke = hadToken ? client.revoke() : Promise.resolve(); client.install(null); await revoke;
  }
  return {snapshot, get, setAppearance, randomize, undo, accept, login, restore, refresh, save, logout,
    cancelLogin() { ++generation; }, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }};
}
