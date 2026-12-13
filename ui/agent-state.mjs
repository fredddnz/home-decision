/** Pure UI mapping of production snapshots. No I/O, DOM, clock or scoring. */
export const ROLE_IDS = Object.freeze(['market', 'finance', 'property', 'location', 'preference', 'verification']);
const LABEL = { idle: 'Not started', queued: 'Waiting', working: 'Working', finished: 'Finished', unavailable: 'Unavailable', stale: 'Out of date', interrupted: 'Interrupted', disabled: 'Disabled' };
const PROGRESS = { running: 'working', complete: 'finished', unavailable: 'unavailable' };
const RUNNING = ['queued', 'running'];
const FINAL = ['complete', 'partial'];
const STOPPED = ['stale', 'interrupted', 'unavailable', 'disabled', 'cancelled', 'canceled', 'failed'];
const list = value => Array.isArray(value) ? value : [];
const has = (object, key) => Object.hasOwn(object, key);

export function deriveAgentState(view, context = {}, previous = null) {
  view = view && typeof view === 'object' ? view : {};
  context = context && typeof context === 'object' ? context : {};
  const analysis = view.analysis ?? {};
  const projectId = view.id ?? null, revision = view.revision ?? null, jobId = analysis.jobId ?? null;
  const generation = context.generation ?? null;
  const startedRevision = Number.isSafeInteger(context.startedRevision) ? context.startedRevision : null;
  const running = RUNNING.includes(analysis.state), final = FINAL.includes(analysis.state);
  const stopped = STOPPED.includes(analysis.state);
  const gaps = [], rejected = [];
  const gap = reason => { if (!gaps.includes(reason)) gaps.push(reason); };
  const reject = reason => { rejected.push(reason); };
  const prior = previous?.diagnostics?.localIdentity;
  const same = previous?.projectId === projectId && previous?.jobId === jobId && prior?.generation === generation;
  const bound = typeof projectId === 'string' && typeof jobId === 'string'
    && context.expectedProjectId === projectId && context.expectedJobId === jobId && startedRevision !== null;
  if (!projectId || !Number.isSafeInteger(revision)) reject('Project identity or revision unavailable');
  for (const [key, actual] of [['expectedProjectId', projectId], ['expectedJobId', jobId]]) {
    if (has(context, key) && context[key] !== actual) reject(`${key} mismatch`);
  }
  // This is a floor, not equality: a normal successful install adds one revision.
  if (Number.isSafeInteger(context.expectedRevision) && revision < context.expectedRevision) reject('Snapshot below expectedRevision floor');
  if (same && Number.isSafeInteger(prior?.highestRevision) && revision < prior.highestRevision) reject('Snapshot revision regressed');
  if ((running || final) && !jobId) gap('Analysis job identity unavailable');
  if (running && same && prior?.sealed) reject('Running snapshot followed a final or stopped job');
  if (bound && running && revision !== startedRevision) reject('Running revision differs from captured start revision');
  if (bound && final && revision !== startedRevision + 1) reject('Saved analysis differs from captured final revision');
  const invalid = rejected.length > 0;
  let freshness = invalid ? 'stale' : bound ? 'bound' : final ? 'saved' : running ? 'unbound' : 'none';
  if ((running || final) && !bound) gap('No client start binding: report/job ownership is not verified for current inputs');
  if (running && !analysis.progress) gap('Role progress unavailable; no role activity inferred');
  if (running && list(analysis.agents).length) gap('Previous report agents ignored during current job');
  const agents = final && !invalid ? list(analysis.agents) : [];
  const roles = {};
  for (const roleId of ROLE_IDS) {
    let execution = 'idle', cached = false;
    const attention = { needsInfo: false, conflict: false, reasons: [] };
    const reason = text => { if (typeof text === 'string' && text.trim() && !attention.reasons.includes(text)) attention.reasons.push(text); };
    const agent = agents.find(item => item?.id === roleId);
    if (invalid) execution = 'stale';
    else if (stopped) execution = ['cancelled', 'canceled'].includes(analysis.state) ? 'interrupted' : analysis.state === 'failed' ? 'unavailable' : analysis.state;
    else if (running) {
      const progress = analysis.progress?.[roleId];
      execution = has(PROGRESS, progress) ? PROGRESS[progress] : 'queued';
      if (progress != null && !has(PROGRESS, progress)) gap(`Unknown progress for ${roleId}`);
    } else if (final) {
      execution = agent?.state === 'complete' ? 'finished' : 'unavailable';
      if (!agent || !['complete', 'unavailable'].includes(agent.state)) gap(`Final role result unavailable for ${roleId}`);
      cached = execution === 'finished' && agent?.cached === true;
      for (const missing of list(agent?.missing)) { attention.needsInfo = true; reason(missing); }
      for (const claim of list(agent?.claims)) {
        if (claim?.kind === 'missing' || ['unsupported', 'unreviewed'].includes(claim?.review)) { attention.needsInfo = true; reason(claim.reviewReason ?? claim.text); }
        if (claim?.review === 'conflict') { attention.conflict = true; reason(claim.reviewReason ?? claim.text); }
      }
      for (const review of list(agents.find(item => item?.id === 'verification')?.rawOutput?.reviews)) {
        if (review?.agent !== roleId) continue;
        if (review.verdict === 'conflict') { attention.conflict = true; reason(review.reason); }
        if (review.verdict === 'unsupported') { attention.needsInfo = true; reason(review.reason); }
      }
    } else if (analysis.state != null) gap(`Unknown analysis state: ${String(analysis.state)}`);
    const shouldAnimate = execution === 'working' && freshness === 'bound' && context.visible !== false && context.reducedMotion !== true;
    const prefix = freshness === 'saved' ? 'Saved report · ' : freshness === 'unbound' ? 'Unverified job · ' : '';
    const suffix = [cached ? 'Reused unchanged analysis' : '', attention.needsInfo ? 'Information needed' : '', attention.conflict ? 'Conflicting statements' : '', running && analysis.progress?.[roleId] == null ? 'Role progress unavailable' : ''].filter(Boolean);
    roles[roleId] = { execution, attention, cached, shouldAnimate, label: prefix + [LABEL[execution], ...suffix].join(' · ') };
  }
  const highestRevision = Math.max(Number.isSafeInteger(revision) ? revision : -1, same ? prior?.highestRevision ?? -1 : -1);
  return { projectId, revision, jobId, roles, activeRoleIds: ROLE_IDS.filter(id => roles[id].shouldAnimate),
    reportBinding: { status: freshness, startedRevision: bound ? startedRevision : null, verifiedCurrentInputs: bound && !invalid && (running || final) },
    freshness, diagnostics: { mappingGaps: gaps, rejectedSnapshots: rejected,
      localIdentity: { generation, startedRevision: bound ? startedRevision : null, highestRevision, sealed: final || stopped || (same && prior?.sealed === true) } } };
}
