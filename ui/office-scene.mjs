/** Pure local presentation. Preset events are not model messages or transfer acknowledgements. */
const ROLE_IDS = Object.freeze(['market', 'finance', 'property', 'location', 'preference', 'verification']);
const LIVE = new Set(['queued', 'running']);
const FINAL = new Set(['complete', 'partial']);
const STOPPED = new Set(['stale', 'interrupted', 'unavailable', 'disabled', 'cancelled', 'canceled', 'failed']);
const PROGRESS = new Set(['running', 'complete', 'unavailable']);
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const list = value => Array.isArray(value) ? value : [];
const id = value => typeof value === 'string' && value.length > 0 ? value : null;
const revision = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const sameIdentity = (a, b) => a?.projectId === b.projectId && a?.jobId === b.jobId && a?.generation === b.generation;
const progressOf = (analysis, roleId) => PROGRESS.has(analysis.progress?.[roleId]) ? analysis.progress[roleId] : null;
const ROLE_AREAS = Object.freeze({market: ['market'], finance: ['finance'], property: ['property'],
  location: ['location'], preference: ['lifestyle', 'viewing'], verification: []});
const ROLE_TASKS = Object.freeze({market: 'comparison', finance: 'budget', property: 'documents',
  location: 'journeys', preference: 'priorities', verification: 'sources'});

// Match the existing analysis linker; a matching ID alone does not bind an excerpt.
const normalizeQuote = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
function currentSources(view, agent) {
  const available = new Map([...list(view.sources), ...list(view.decision?.model?.calculationSources)]
    .filter(source => id(source?.id) && source.kind !== 'missing' && source.status !== 'missing'
      && source.active !== false && (source.scope == null || source.scope === 'current')
      && typeof source.quote === 'string' && source.quote.trim().length >= 12)
    .map(source => [source.id, source]));
  const ids = [...new Set(list(agent.claims)
    .filter(claim => ['fact', 'inference'].includes(claim?.kind) && claim.review === 'supported'
      && typeof claim.quote === 'string' && claim.quote.trim().length >= 12
      && available.has(claim.sourceId) && normalizeQuote(available.get(claim.sourceId).quote).includes(normalizeQuote(claim.quote)))
    .map(claim => claim.sourceId))].sort();
  return ids.map(id => available.get(id));
}

// These are presentation topics inferred from an existing source's structured
// type/scope. They never assert that a backend peer message or subtask occurred.
function sourceTask(source, roleId) {
  const kind = String(source.data?.kind ?? '').toLowerCase();
  if (/insurance/.test(kind)) return {key: 'insurance', roles: ['finance', 'property', 'location']};
  if (/building|inspection|condition/.test(kind)) return {key: 'building', roles: ['property', 'finance']};
  if (/title|parcel|tenure/.test(kind) || list(source.data?.titleReferences).length) return {key: 'title', roles: ['property', 'location', 'finance']};
  if (/valuation|comparable|price/.test(kind)) return {key: 'valuation', roles: ['market', 'finance']};
  if (/finance|mortgage|cash.?flow/.test(kind)) return {key: 'budget', roles: ['finance']};
  if (/journey|route|transit|destination/.test(kind)) return {key: 'journeys', roles: ['location', 'preference']};
  if (/planning|hazard/.test(kind)) return {key: 'property-context', roles: ['location', 'property']};
  return {key: ROLE_TASKS[roleId], roles: []};
}

function sourceHandoff(roleId, sources, recipients) {
  const ranked = recipients.filter(peer => peer.id !== roleId && peer.id !== 'verification').map(peer => {
    const shared = new Set(peer.sources.map(source => source.id));
    const relevant = sources.map(source => ({source, score: (shared.has(source.id) ? 8 : 0)
      + (list(source.areas).some(area => ROLE_AREAS[peer.id].includes(area)) ? 4 : 0)
      + (sourceTask(source, roleId).roles.includes(peer.id) ? 3 : 0)})).filter(item => item.score > 0);
    return {to: peer.id, relevant, score: relevant.reduce((sum, item) => sum + item.score, 0)};
  }).filter(peer => peer.relevant.length).sort((a, b) => b.score - a.score || ROLE_IDS.indexOf(a.to) - ROLE_IDS.indexOf(b.to));
  const peer = ranked[0];
  if (!peer && !recipients.some(role => role.id === 'verification')) return null;
  const relevant = peer ? peer.relevant.sort((a, b) => b.score - a.score).map(item => item.source) : sources;
  return {to: peer?.to ?? 'verification', sourceIds: relevant.map(source => source.id).sort(), taskKey: sourceTask(relevant[0], roleId).key};
}

function roleScenesFor(mode, business, analysis) {
  return Object.fromEntries(ROLE_IDS.map(roleId => {
    const role = business.roles?.[roleId] ?? {};
    let scene = 'still', topicKey = 'unknown';
    if (mode === 'idle') { scene = 'rest'; topicKey = 'rest'; }
    if (mode === 'work' || mode === 'review') {
      if (role.execution === 'working' && progressOf(analysis, roleId) === 'running') {
        scene = roleId === 'verification' ? 'review' : 'work'; topicKey = scene;
      } else if (['queued', 'finished', 'unavailable'].includes(role.execution)) {
        scene = 'wait'; topicKey = 'wait';
      }
    }
    return [roleId, { scene, topicKey, taskKey: ROLE_TASKS[roleId] }];
  }));
}

/** Pass the previous complete return value (or its cursor); context contains client UI flags only. */
export function deriveOfficeScene(view, business, context = {}, previous = null) {
  view = object(view); business = object(business); context = object(context);
  const analysis = object(view.analysis), state = analysis.state;
  const local = object(business.diagnostics?.localIdentity);
  const suppliedGeneration = context.generation ?? local.generation ?? null;
  const generation = ['number', 'string'].includes(typeof suppliedGeneration) ? suppliedGeneration : null;
  const identity = { projectId: id(view.id), jobId: id(analysis.jobId), generation };
  const seen = object(previous?.cursor ?? previous);
  const same = seen.schema === 1 && sameIdentity(seen.identity, identity);
  const currentRevision = revision(view.revision), startedRevision = revision(business.reportBinding?.startedRevision);
  const regressed = same && revision(seen.highestRevision) !== null && currentRevision !== null && currentRevision < seen.highestRevision;
  const matches = identity.projectId !== null && identity.jobId !== null && business.projectId === identity.projectId
    && business.jobId === identity.jobId && local.generation === generation;
  const bound = matches && business.freshness === 'bound' && business.reportBinding?.status === 'bound'
    && business.reportBinding.verifiedCurrentInputs === true && startedRevision !== null;
  const live = LIVE.has(state), final = FINAL.has(state);
  const revisionMatches = currentRevision !== null && startedRevision !== null
    && (live ? currentRevision === startedRevision : final ? currentRevision === startedRevision + 1 : false);
  const trusted = bound && revisionMatches && !regressed;
  const invalid = business.freshness === 'stale' || regressed || (bound && !revisionMatches);
  const paused = context.visible === false || context.reducedMotion === true || context.inViewport === false;
  const sealedBefore = same && seen.sealed === true;
  const hasProgress = ROLE_IDS.some(roleId => progressOf(analysis, roleId) !== null);
  let mode;
  if (invalid || STOPPED.has(state) || (live && (!trusted || sealedBefore || !hasProgress))) mode = 'unknown';
  else if (live) mode = business.roles?.verification?.execution === 'working'
    && progressOf(analysis, 'verification') === 'running' ? 'review' : 'work';
  else if (final || state == null || ['not_started', 'idle', 'synthetic'].includes(state)) mode = 'idle';
  else mode = 'unknown';
  const roleScenes = roleScenesFor(mode, business, analysis);
  if (paused) { mode = 'paused'; for (const role of Object.values(roleScenes)) role.scene = 'still'; }
  const events = [];

  // Rejecting an old-project/job response must not rewind the last accepted current-job cursor.
  if (!same && seen.schema === 1 && business.freshness === 'stale') {
    return { identity, mode, roleScenes, events, cursor: structuredClone(seen) };
  }
  const cursor = {
    schema: 1, identity: { ...identity },
    highestRevision: Math.max(currentRevision ?? -1, same ? seen.highestRevision ?? -1 : -1),
    liveObserved: same && seen.liveObserved === true,
    sealed: sealedBefore || final || STOPPED.has(state) || invalid,
    resultConsumed: same && seen.resultConsumed === true,
    roles: {}
  };
  const canEmit = same && seen.liveObserved === true && !sealedBefore && trusted && !paused;
  const eventId = (kind, roleId) => `office:${encodeURIComponent(JSON.stringify([identity.projectId, identity.jobId, generation]))}:${kind}:${roleId}`;
  const emit = (kind, from, detail, topicKey) => events.push({
    id: eventId(topicKey, from), kind, from, ...detail, topicKey
  });
  for (const roleId of ROLE_IDS) {
    const progress = trusted && live ? progressOf(analysis, roleId) : null;
    // Cached and fresh work share these same progress callbacks. They never prove a new result.
    cursor.roles[roleId] = { progress };
  }
  if (trusted && live && !sealedBefore) cursor.liveObserved = true;
  if (final) {
    if (canEmit && !seen.resultConsumed) {
      const recipients = list(analysis.agents).filter(agent => ROLE_IDS.includes(agent?.id)
        && agent.state === 'complete' && business.roles?.[agent.id]?.execution === 'finished')
        .map(agent => ({id: agent.id, sources: currentSources(view, agent)}));
      for (const roleId of ROLE_IDS.filter(roleId => roleId !== 'verification')) {
        const agent = list(analysis.agents).find(agent => agent?.id === roleId);
        if (!agent || agent.state !== 'complete' || agent.cached !== false || business.roles?.[roleId]?.execution !== 'finished') continue;
        const sources = currentSources(view, agent);
        const handoff = sources.length ? sourceHandoff(roleId, sources, recipients) : null;
        if (handoff) emit('handoff', roleId, handoff, 'handoff-result');
      }
      const verifier = list(analysis.agents).find(agent => agent?.id === 'verification');
      if (events.length && verifier?.state === 'complete' && verifier.cached === false
        && business.roles?.verification?.execution === 'finished') {
        const sourceIds = [...new Set(events.flatMap(event => event.sourceIds))].sort();
        const participants = [...new Set(['verification', ...events.flatMap(event => [event.from, event.to])])].slice(0, 4);
        emit('meeting', 'verification', {to: participants[1], sourceIds, taskKey: 'sources', participants}, 'meeting-result');
      }
    }
    // Final edges observed while paused are consumed, never queued for a later replay.
    cursor.resultConsumed = true;
  }
  return { identity, mode, roleScenes, events, cursor };
}
