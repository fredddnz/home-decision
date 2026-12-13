import {ROLE_IDS} from './agent-state.mjs';
import {createDialogueDeck, createOfficeCopyDeck, OFFICE_PEERS} from './office-copy.mjs';
import {OFFICE_DELIVERY_TIMING, sampleOfficeDeliveryClock} from './office-delivery.mjs';

// Presentation clocks only: no calculation, request, model call or durable report.
export const OFFICE_TIMING = Object.freeze({firstIdle: 25000, idleGap: 25000, sceneMin: 60000,
  sceneMax: 90000, burst: 2800, replyMin: 4500, replyMax: 12000, replyCharacter: 28, workCue: 4400, handoff: OFFICE_DELIVERY_TIMING.durationMs, transferLine: 1600, micro: 1400, gesture: 420, frame: 50,
  prelude: 340, betweenTurns: 340, outfitCooldown: 45000, wakeContext: 1800});
const IDLE_ACTIONS = {market: ['look','wave','coffee','snack','stretch','chuckle'], finance: ['doze','coffee','polish','snore','snack','stretch'],
  property: ['look','polish','coffee','read','shrug','stretch'], location: ['look','coffee','doze','stretch','snack','whisper'],
  preference: ['wave','coffee','look','chuckle','snack','celebrate'], verification: ['polish','look','coffee','read','shrug','chuckle']};
const WORK_MODES = new Set(['work', 'review']);
const WORK_ACTIONS = {market: 'compare', finance: 'calculate', property: 'read', location: 'plan', preference: 'reflect', verification: 'verify'};
const sleeping = action => ['doze', 'snore', 'sleep'].includes(action);
const roleIds = values => [...new Set(values.filter(id => ROLE_IDS.includes(id)))];
const gazeToward = (from, to) => from === to ? 'center' : ROLE_IDS.indexOf(to) < ROLE_IDS.indexOf(from) ? 'left' : 'right';
const ambientPerformance = value => ['ambient', 'prelude', 'between', 'reaction'].includes(value?.type);
const identityKey = value => typeof value === 'string' ? value : JSON.stringify(value ?
  {projectId: value.projectId ?? null, jobId: value.jobId ?? null, generation: value.generation ?? null} : null);
const finalDelivery = event => event?.kind === 'handoff' && event.topicKey === 'handoff-result'
  && Array.isArray(event.sourceIds) && event.sourceIds.length > 0;
const finalMeeting = event => event?.kind === 'meeting' && event.topicKey === 'meeting-result'
  && Array.isArray(event.sourceIds) && event.sourceIds.length > 0;

/** Owns short performances. Seen events are consumed even while presentation is paused. */
export function createOfficeDirector({
  clock = {now: () => Date.now(), setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: id => clearTimeout(id)},
  random = Math.random, onFrame = () => {}, onGreeting = () => {}, onBanter = () => {}
} = {}) {
  const deck = createDialogueDeck({random}), copy = createOfficeCopyDeck({random}), timers = new Map(), seen = new Set(), workSeen = new Set();
  let plan = null, context = {}, identity = null, epoch = 0, disposed = false, manualPause = false;
  let active = null, attentionRole = null, attentionMotion = true, greeting = null, serial = 0, microIndex = 0, queue = [];
  let afterGreeting = null, caughtNap = null, lastIdleAction = null, lastFrame = null;
  let appearanceCount = 0, wakeCount = 0, lastOutfitAt = -Infinity;
  const working = () => WORK_MODES.has(plan?.mode);
  const sceneFor = id => plan?.roleScenes?.[id]?.scene ?? 'still';
  const onStage = () => Boolean(!disposed && !manualPause && plan && context.visible !== false && context.inViewport !== false);
  const uiBusy = () => context.uiBusy === true || context.uiBusy == null && context.busy === true;
  const canShow = () => onStage() && context.interacting !== true && !uiBusy();
  const canAnimate = () => canShow() && context.reducedMotion !== true && !['unknown','paused'].includes(plan.mode);
  const canChoreograph = () => canAnimate() && context.quiet !== true;
  const canIdle = () => canChoreograph() && plan.mode === 'idle' && !context.listening && context.taskBusy !== true;
  const taskFor = id => plan?.roleScenes?.[id]?.taskKey ?? id;
  function unit() { const value = random(); return Number.isFinite(value) ? Math.max(0, Math.min(1 - Number.EPSILON, value)) : 0; }
  function cancel(kind) { if (timers.has(kind)) { clock.clearTimeout(timers.get(kind)); timers.delete(kind); } }
  function later(kind, fn, ms) {
    cancel(kind); const ticket = epoch;
    const id = clock.setTimeout(() => {
      if (disposed || ticket !== epoch || timers.get(kind) !== id) return;
      timers.delete(kind); fn();
    }, ms);
    timers.set(kind, id);
  }
  function finishGreeting() {
    const after = afterGreeting; afterGreeting = null;
    greeting = null; attentionRole = null;
    if (active?.type === 'direct') active = null;
    if (after && canIdle()) { betweenTurns(after); return; }
    paint(); schedule();
  }
  function cancelPerformances({keepGreeting = false} = {}) {
    const remaining = greeting ? greeting.expiresAt - clock.now() : 0;
    const preserve = keepGreeting && active?.type === 'direct' && remaining > 0;
    for (const id of timers.values()) clock.clearTimeout(id);
    timers.clear(); epoch++; attentionRole = null; queue = []; afterGreeting = null;
    if (preserve) later('greeting', finishGreeting, remaining);
    else { active = null; greeting = null; }
  }
  function paint() {
    const animate = canAnimate(), present = canShow(), visible = onStage();
    const direct = active?.type === 'direct';
    const performance = present && (direct || canChoreograph()) ? active : null;
    const delivery = animate ? sampleOfficeDeliveryClock(performance?.packet, clock.now()) : null;
    const roleFrames = {};
    for (const id of ROLE_IDS) {
      const part = animate ? performance?.roles?.[id] : null;
      const receiving = id === performance?.packet?.to && ['receiving', 'delivered'].includes(delivery?.phase);
      const listening = visible && (context.listening === true || context.listening === id);
      const attentive = listening || present && attentionRole === id;
      const recordedWork = visible && working() && ['work', 'review'].includes(sceneFor(id));
      const workingMotion = recordedWork && canChoreograph();
      const baseline = listening ? 'listen' : recordedWork ? WORK_ACTIONS[id] : 'none';
      const reveal = part?.motion && direct && greeting?.roleId === id && greeting.kind === 'appearance'
        && clock.now() < greeting.startedAt + OFFICE_TIMING.gesture;
      roleFrames[id] = {scene: sceneFor(id), action: receiving ? 'receive' : reveal ? 'reveal' : part?.action ?? (listening ? baseline : animate && attentive && attentionMotion ? 'greet' : baseline),
        gaze: receiving ? 'down' : part?.gaze ?? (workingMotion ? 'down' : 'center'), gazeTarget: receiving ? null : part?.gazeTarget ?? null, speaking: part?.speaking === true,
        gesture: animate && attentive && attentionMotion ? 'greet' : 'none', attentive,
        motion: animate && !listening && Boolean(part?.motion || attentive && attentionMotion || workingMotion)};
    }
    lastFrame = {identity: plan?.identity ?? null, mode: plan?.mode ?? 'paused', paused: !animate, roles: roleFrames,
      dialogue: performance?.dialogue ?? null, event: performance?.event ?? null, packet: performance?.packet ?? null,
      greeting: present ? greeting : null, greetingPinned: Boolean(present && greeting)};
    onFrame(lastFrame);
    if (Object.values(roleFrames).some(role => role.motion)) later('frame', paint, OFFICE_TIMING.frame);
    else cancel('frame');
  }
  function beginBurst(value, after = null, durationMs = OFFICE_TIMING.burst) {
    for (const kind of ['burst','microEnd','frame','attention','greeting','between','prelude','receipt']) cancel(kind);
    active = {...value, startedAt: clock.now(), durationMs}; greeting = null; attentionRole = null; paint();
    if (value.packet) later('receipt', paint,
      (OFFICE_DELIVERY_TIMING.launchMs + OFFICE_DELIVERY_TIMING.travelMs) * durationMs / OFFICE_DELIVERY_TIMING.durationMs);
    later('burst', () => {
      active = null;
      if (after && canIdle()) { after(); return; }
      paint(); schedule();
    }, durationMs);
  }
  function betweenTurns(after, roles = {}) {
    active = {type: 'between', roles: Object.fromEntries(Object.entries(roles).map(([id, role]) => [id, {...role, speaking: false}]))}; paint();
    later('between', () => {
      active = null;
      if (canIdle()) after(); else { paint(); schedule(); }
    }, OFFICE_TIMING.betweenTurns);
  }
  function speakingRoles(participants, speaker, peer, action = 'talk') {
    return Object.fromEntries(participants.map(id => {
      const target = id === speaker ? peer : speaker;
      return [id, {action: id === speaker ? action : 'listen', gaze: gazeToward(id, target), gazeTarget: target,
        speaking: id === speaker, motion: true}];
    }));
  }
  function beginEvent(event) {
    cancel('micro'); cancel('ambient');
    const participants = roleIds([event.from, event.to, ...(event.participants ?? [])]).slice(0, 4);
    if (finalMeeting(event)) {
      // A source-bound result review is a local scene, not a record of model messages.
      // Keep the original evidence owner on every frame; only the speaker changes.
      const play = index => {
        if (!canIdle()) return;
        const roleId = participants[index], peerId = participants[(index + 1) % participants.length];
        const kind = index === 0 ? 'meeting' : 'receipt';
        beginBurst({type: 'event', event: {...event, phase: 'meeting'}, dialogue: {roleId, peerId, participants,
          kind, text: copy.next(roleId, kind, {...event, peerId}), turn: index, turnCount: participants.length},
          roles: speakingRoles(participants, roleId, peerId)}, index + 1 < participants.length ? () => betweenTurns(() => play(index + 1)) : null);
      };
      play(0); return;
    }
    // Give speech and post separate turns so a compact stage never puts the
    // envelope behind its own bubble. Each phase keeps the original source owner.
    beginBurst({type: 'event', event, dialogue: {roleId: event.from, peerId: event.to, participants,
      kind: 'handoff', text: copy.next(event.from, 'handoff', event), turn: 0, turnCount: 2},
      roles: speakingRoles(participants, event.from, event.to, 'handoff')}, () => {
      const packet = {id: `${event.id}:outbound`, eventId: event.id, from: event.from, to: event.to,
        startedAt: clock.now(), durationMs: OFFICE_TIMING.handoff, phase: 'outbound'};
      const roles = Object.fromEntries(participants.map(id => {
        const target = id === event.from ? event.to : event.from;
        return [id, {action: 'look', gaze: gazeToward(id, target), gazeTarget: target, speaking: false, motion: true}];
      }));
      beginBurst({type: 'event', event, packet, roles}, () => {
        beginBurst({type: 'event', event: {...event, phase: 'reply'},
          dialogue: {roleId: event.to, peerId: event.from, participants, kind: 'receipt',
            text: copy.next(event.to, 'receipt', {...event, peerId: event.from}), turn: 1, turnCount: 2},
          roles: speakingRoles(participants, event.to, event.from)}, null, OFFICE_TIMING.transferLine);
      }, OFFICE_TIMING.handoff);
    }, OFFICE_TIMING.transferLine);
  }
  function beginWorkCue(roleId) {
    const kind = sceneFor(roleId) === 'review' ? 'review' : 'work';
    beginBurst({type: 'work', dialogue: {roleId, kind, taskKey: taskFor(roleId), text: copy.next(roleId, kind, {taskKey: taskFor(roleId)})},
      roles: {[roleId]: {action: WORK_ACTIONS[roleId], gaze: 'down', speaking: true, motion: true}}}, null, OFFICE_TIMING.workCue);
  }
  function beginMicro() {
    if (!canIdle() || active) return;
    const id = ROLE_IDS[microIndex++ % ROLE_IDS.length], actions = IDLE_ACTIONS[id];
    const action = actions[Math.floor(unit() * actions.length)];
    lastIdleAction = {roleId: id, action, at: clock.now()};
    active = {type: 'micro', roles: {[id]: {action,
      gaze: 'center', speaking: false, motion: true}}};
    paint();
    later('microEnd', () => { active = null; paint(); schedule(); }, OFFICE_TIMING.micro);
  }
  function beginIdle() {
    if (!canIdle()) return;
    cancel('micro'); cancel('microEnd');
    const pair = deck.nextPair(), participants = roleIds([...(pair.participants ?? []),
      ...pair.turns.map(turn => turn.roleId), ...pair.prelude.map(part => part.roleId)]);
    const play = index => {
      if (!canIdle()) return;
      const current = pair.turns[index], id = current.roleId;
      const peerId = pair.turns.slice(index + 1).find(turn => turn.roleId !== id)?.roleId ?? participants.find(role => role !== id) ?? id;
      const dialogue = {roleId: id, peerId, participants, kind: 'chat', text: current.text,
        pairId: pair.id, turn: index, turnCount: pair.turns.length, topic: pair.topic};
      const reaction = /teas|jok|snor|sleep|snack/.test(pair.topic) ? 'chuckle' : 'listen';
      beginBurst({type: 'ambient', dialogue, roles: speakingRoles(participants, id, peerId, current.action ?? 'talk')},
        index + 1 < pair.turns.length ? () => betweenTurns(() => play(index + 1), {
          ...speakingRoles(participants, peerId, id, 'listen'),
          [id]: {action: reaction, gaze: gazeToward(id, peerId), gazeTarget: peerId, speaking: false, motion: true}
        }) : null);
      onBanter({...dialogue, at: clock.now()});
    };
    const roles = Object.fromEntries(pair.prelude.map(part => {
      const peerId = participants.find(id => id !== part.roleId) ?? part.roleId;
      return [part.roleId, {action: part.action, gaze: gazeToward(part.roleId, peerId), gazeTarget: peerId, speaking: false, motion: true}];
    }));
    active = {type: 'prelude', roles};
    for (const part of pair.prelude) if (sleeping(part.action)) lastIdleAction = {...part, at: clock.now()};
    paint(); later('prelude', () => play(0), OFFICE_TIMING.prelude);
  }
  function playBreak() {
    if (!canIdle() || ['event', 'direct', 'work'].includes(active?.type)) return false;
    cancelPerformances(); caughtNap = null; beginIdle(); return true;
  }
  function schedule() {
    if (!canIdle() || active) return;
    if (queue.length) { beginEvent(queue.shift()); return; }
    if (!timers.has('micro')) later('micro', beginMicro, OFFICE_TIMING.firstIdle);
    if (!timers.has('ambient')) later('ambient', beginIdle,
      OFFICE_TIMING.sceneMin + Math.floor(unit() * (OFFICE_TIMING.sceneMax - OFFICE_TIMING.sceneMin)) - OFFICE_TIMING.prelude);
  }
  function update(next, nextContext = {}) {
    if (disposed) return;
    const key = identityKey(next?.identity), previousMode = plan?.mode;
    if (key !== identity) {
      cancelPerformances(); deck.reset(); copy.reset(); identity = key; seen.clear(); workSeen.clear(); microIndex = 0; caughtNap = null; lastIdleAction = null;
    }
    plan = next; context = nextContext; manualPause = false;
    if (previousMode != null && previousMode !== plan?.mode) { cancelPerformances(); caughtNap = null; }
    const fresh = [];
    for (const event of next?.events ?? []) {
      if (!event || typeof event.id !== 'string' || seen.has(event.id)) continue;
      seen.add(event.id);
      if (ROLE_IDS.includes(event.from) && ROLE_IDS.includes(event.to)
        && (finalDelivery(event) && event.from !== event.to || finalMeeting(event) && event.from === 'verification')) fresh.push(event);
    }
    const activeWork = working() ? ROLE_IDS.filter(id => ['work', 'review'].includes(sceneFor(id))) : [];
    const freshWork = activeWork.filter(id => !workSeen.has(id));
    for (const id of activeWork) workSeen.add(id);
    if (!canShow()) { cancelPerformances(); caughtNap = null; paint(); return; }
    if (!canChoreograph()) { cancelPerformances({keepGreeting: true}); paint(); return; }
    if (working() || plan.mode !== 'idle') {
      if (active?.type !== 'direct' && !(active?.type === 'work' && activeWork.includes(active.dialogue.roleId))) cancelPerformances();
      cancel('micro'); cancel('ambient'); queue = [];
      if (!active && freshWork.length && !context.listening) beginWorkCue(freshWork[0]);
      else paint();
      return;
    }
    if (context.taskBusy === true) { cancelPerformances({keepGreeting: true}); paint(); return; }
    const hasNewSources = fresh.some(finalDelivery);
    queue.push(...fresh.filter(event => finalDelivery(event) || hasNewSources && finalMeeting(event)));
    queue = queue.slice(-6);
    // Fresh source-bound cues replace ambient dialogue; nothing is replayed later.
    if (queue.length && ambientPerformance(active)) {
      for (const kind of ['burst', 'prelude', 'between', 'frame']) cancel(kind);
      active = null;
    }
    paint(); schedule();
  }
  function attend(roleId, {keyboard = false} = {}) {
    if (disposed || !ROLE_IDS.includes(roleId) || !canShow()) return false;
    if (sleeping(active?.roles?.[roleId]?.action)) caughtNap = {roleId, action: active.roles[roleId].action, at: clock.now(), expiresAt: clock.now() + OFFICE_TIMING.wakeContext};
    else if (caughtNap?.roleId !== roleId || caughtNap.expiresAt <= clock.now()) caughtNap = null;
    cancelPerformances(); attentionRole = roleId; attentionMotion = !keyboard; paint();
    later('attention', () => { attentionRole = null; paint(); }, OFFICE_TIMING.gesture);
    schedule(); return true;
  }
  function greet(roleId, {keyboard = false} = {}) {
    if (disposed || !ROLE_IDS.includes(roleId) || !canShow()) return false;
    const waking = caughtNap?.roleId === roleId && caughtNap.expiresAt > clock.now() || sleeping(active?.roles?.[roleId]?.action);
    const kind = waking ? 'wake' : ['work','review'].includes(sceneFor(roleId)) ? 'greetWorking' : 'greet';
    return announce(roleId, {kind, keyboard});
  }
  function colleagueReaction(roleId, kind) {
    if (!canIdle()) return;
    const peerId = OFFICE_PEERS[roleId];
    if (kind === 'outfit') {
      if (clock.now() - lastOutfitAt < OFFICE_TIMING.outfitCooldown) return;
      lastOutfitAt = clock.now();
    }
    const participants = [peerId, roleId], dialogue = {roleId: peerId, peerId: roleId, participants, kind, text: copy.next(peerId, kind, {peerId: roleId})};
    beginBurst({type: 'reaction', dialogue, roles: speakingRoles(participants, peerId, roleId)});
    onBanter({...dialogue, at: clock.now()});
  }
  /** Direct UI copy is transient. The host owns source checks for a return cue. */
  function announce(roleId, {kind = 'greet', text, keyboard = false} = {}) {
    if (disposed || !ROLE_IDS.includes(roleId) || !canShow()) return false;
    cancelPerformances(); caughtNap = null;
    const line = typeof text === 'string' && text.trim() ? text.trim() : copy.next(roleId, kind, {taskKey: taskFor(roleId)});
    // Saved answers need reading time; decorative greetings retain their brief burst.
    const durationMs = kind === 'reply' ? Math.min(OFFICE_TIMING.replyMax,
      Math.max(OFFICE_TIMING.replyMin, line.length * OFFICE_TIMING.replyCharacter)) : OFFICE_TIMING.burst;
    greeting = {roleId, kind, text: line, scene: sceneFor(roleId), serial: ++serial, startedAt: clock.now(), expiresAt: clock.now() + durationMs};
    active = {type: 'direct', dialogue: {roleId, kind, text: line},
      roles: {[roleId]: {action: 'talk', gaze: 'center', speaking: true, motion: !keyboard}}};
    if (kind === 'appearance' && ++appearanceCount % 3 === 0 && clock.now() - lastOutfitAt >= OFFICE_TIMING.outfitCooldown && canIdle()) {
      afterGreeting = () => colleagueReaction(roleId, 'outfit');
    } else if (kind === 'wake' && ++wakeCount % 2 === 0 && canIdle()) afterGreeting = () => colleagueReaction(roleId, 'wakeReply');
    onGreeting({...greeting}); paint(); later('greeting', finishGreeting, durationMs); return true;
  }
  function interrupt() { if (disposed) return; cancelPerformances(); caughtNap = null; paint(); schedule(); }
  function pause() { if (disposed) return; manualPause = true; cancelPerformances(); caughtNap = null; paint(); }
  function clear() {
    if (disposed) return;
    cancelPerformances(); plan = null; identity = null; context = {}; seen.clear(); workSeen.clear(); microIndex = 0; caughtNap = null; lastIdleAction = null; manualPause = true; paint();
  }
  function dispose() { if (disposed) return; clear(); disposed = true; }
  const getState = () => structuredClone({...lastFrame, activeKind: active?.type ?? null, attentionRole,
    lastIdleAction, caughtNap: caughtNap && caughtNap.expiresAt > clock.now() ? caughtNap : null});
  return {update, attend, greet, announce, playBreak, getState, interrupt, pause, clear, dispose};
}
