import {ROLE_IDS} from './agent-state.mjs';

const copyEntry = entry => ({...entry, sourceIds: [...entry.sourceIds],
  ...(entry.participants ? {participants: [...entry.participants]} : {})});
const validProject = id => typeof id === 'string' && id.trim().length > 0;
const roleList = values => [...new Set((Array.isArray(values) ? values : []).filter(id => ROLE_IDS.includes(id)))];

/** In-memory character moments only; no project, calculation, or storage writes. */
export function createTeamChatFeed({limit = 80, now = Date.now} = {}) {
  const capacity = Number.isSafeInteger(limit) && limit > 0 ? limit : 80;
  const homes = new Map();
  let serial = 0;
  function record(projectId, frame) {
    const dialogue = frame?.dialogue;
    if (!validProject(projectId) || !dialogue || typeof dialogue !== 'object'
      || !ROLE_IDS.includes(dialogue.roleId) || typeof dialogue.text !== 'string' || !dialogue.text.trim()) return null;
    const kind = typeof dialogue.kind === 'string' && dialogue.kind.trim() ? dialogue.kind.trim() : 'chat';
    // The saved assistant answer is already in the conversation. Its visual
    // speaking cue must not create a second copy of that answer.
    if (kind === 'reply') return null;
    let home = homes.get(projectId);
    if (!home) { home = {entries: [], seen: new WeakSet()}; homes.set(projectId, home); }
    // The director retains the dialogue object through animation ticks. Keep
    // identity tracking after empty frames and eviction so neither can replay it.
    if (home.seen.has(dialogue)) return null;
    home.seen.add(dialogue);
    const entry = {id: `team:${projectId}:${++serial}`, roleId: dialogue.roleId, kind, text: dialogue.text.trim(),
      at: now(), presentationOnly: true,
      sourceIds: [...new Set((Array.isArray(frame.event?.sourceIds) ? frame.event.sourceIds : [])
        .filter(id => typeof id === 'string' && id.trim()))]};
    if (ROLE_IDS.includes(dialogue.peerId)) entry.peerId = dialogue.peerId;
    const participants = roleList(dialogue.participants);
    if (participants.length) entry.participants = participants;
    home.entries.push(entry);
    if (home.entries.length > capacity) home.entries.splice(0, home.entries.length - capacity);
    return copyEntry(entry);
  }
  return {record,
    entries(projectId) { return (homes.get(projectId)?.entries ?? []).map(copyEntry); },
    clear(projectId) { homes.delete(projectId); }};
}
