import {ROLE_IDS, deriveAgentState} from './agent-state.mjs';
import {getPersona} from './persona-copy.mjs';
import {sampleOfficeDelivery, officePropFor} from './office-delivery.mjs';
import {composerContext,mountConversationActivity} from './conversation-feedback.mjs';
import {getProjectWelcome} from './team-context.mjs';
import {deriveOfficeScene} from './office-scene.mjs';
import {createOfficeDirector, OFFICE_TIMING} from './office-director.mjs';
import {createAvatarStage} from './avatar-stage.mjs';
import {createRoleTapController} from './team-interactions.mjs';
import {getAppearance, subscribeAppearance, randomizeAppearance, undoAppearance, appearanceUndoState} from './appearance-host.mjs';

const element = (tag, className = '', value) => { const item = document.createElement(tag); item.className = className; if (value !== undefined) item.textContent = value; return item; };
const text = (item, value) => { if (item.textContent !== value) item.textContent = value; };
const name = id => getPersona(id).name;
const variedCue = cue => cue && !cue.sourceId && ['welcome','return','thanks'].includes(cue.kind) ? {...cue,text:undefined} : cue;
const idlePlan = identity => ({identity, mode: 'idle', events: [], roleScenes: Object.fromEntries(ROLE_IDS.map(id => [id, {scene: 'rest', topicKey: 'rest'}]))});
const neutral = Object.freeze({action: 'none', gesture: 'none', gaze: 'center', speaking: false, motion: false, attentive: false});
const QUIET_KEY = 'home-decision-team-quiet';
const HINT_KEY = 'home-decision-team-three-tap-hint-v2';
const VISIT_KEY = 'home-decision-team-visits';
let quietMode = false, activeSurface = null;
let hintSeen = false;
const visitedProjects = new Set();
try { quietMode = globalThis.localStorage?.getItem(QUIET_KEY) === 'true'; } catch {}
try { hintSeen = globalThis.localStorage?.getItem(HINT_KEY) === 'true'; } catch {}
try { for (const id of JSON.parse(globalThis.localStorage?.getItem(VISIT_KEY) || '[]')) if (typeof id === 'string') visitedProjects.add(id); } catch {}
const markVisit = id => { if (!id) return; visitedProjects.add(id); try { globalThis.localStorage?.setItem(VISIT_KEY, JSON.stringify([...visitedProjects].slice(-40))); } catch {} };
const markHintSeen = () => { hintSeen = true; try { globalThis.localStorage?.setItem(HINT_KEY, 'true'); } catch {} };
const setQuiet = value => { quietMode = value; try { globalThis.localStorage?.setItem(QUIET_KEY, String(value)); } catch {} };

const usableRect = rect => rect && [rect.left, rect.top, rect.width, rect.height].every(Number.isFinite) && rect.width > 0 && rect.height > 0;

/** Mail crosses the real portraits. Speech has no reserved stage space. */
export function officePresentationBounds({stage, actors = [], viewport, clip, rowClip, composer} = {}) {
  if (!usableRect(stage) || !actors.some(usableRect)) return null;
  let left = stage.left + 2, right = stage.left + stage.width - 2, top = stage.top + 2;
  let bottom = stage.top + stage.height - 2;
  for (const visible of [viewport, clip, rowClip]) {
    if (!visible) continue;
    if (!usableRect(visible)) return null;
    left = Math.max(left, visible.left); right = Math.min(right, visible.left + visible.width);
    top = Math.max(top, visible.top); bottom = Math.min(bottom, visible.top + visible.height);
  }
  if (usableRect(composer) && composer.left < right && composer.left + composer.width > left
    && composer.top + composer.height > top && composer.top < bottom) bottom = composer.top - 6;
  if (right <= left || bottom <= top) return null;
  return {left, top, right, bottom, width: right - left, height: bottom - top};
}

function actorSlot(id, key, {welcome = false, onActivate} = {}) {
  const persona = getPersona(id), slot = element('div', 'idg-actor-slot');
  const button = element('button', `${welcome ? 'idg-welcome-role' : 'idg-role'} idg-office-role`);
  slot.dataset.role = id;
  button.type = 'button'; button.title = 'Tap to chat. Tap three times for a new look.'; button.dataset.role = id; button.dataset.execution = 'idle';
  button.dataset.officeAction = 'none'; button.dataset.officeMotion = 'false'; button.dataset.speaking = 'false';
  button.dataset.gaze = 'center'; button.dataset.attentive = 'false'; button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', welcome ? `Say hello to ${persona.name}, ${persona.roleLabel}` : `${persona.name}, ${persona.roleLabel}. Not started`);
  const avatar = element('span', 'idg-avatar-wrap'), canvas = element('canvas', 'idg-avatar-canvas');
  const fallback = element('span', 'idg-avatar-unavailable', 'Preview unavailable');
  canvas.setAttribute('data-avatar-canvas', ''); canvas.setAttribute('aria-hidden', 'true'); canvas.width = 160; canvas.height = 160;
  // Keep the existing source-geometry canvases mounted. Names and selection remain
  // ordinary DOM when the stage has to show its static rendering fallback.
  const prop = element('span', 'idg-office-prop'); prop.setAttribute('aria-hidden', 'true'); prop.hidden = true;
  fallback.setAttribute('aria-hidden', 'true'); avatar.append(fallback, canvas, prop);
  button.append(avatar, element('strong', welcome ? '' : 'idg-role-name', persona.name));
  const status = welcome ? null : element('span', 'idg-role-status', 'Not started');
  if (!welcome) button.append(element('span', 'idg-role-label', persona.roleLabel), status);
  let disposed = false;
  const activate = event => { if (!disposed) onActivate?.(event); };
  button.addEventListener('click', activate); slot.append(button);
  return {id, slot, button, status, avatar, canvas, fallback, prop, instanceId: `${key}-${id}`,
    dispose() { disposed = true; button.removeEventListener('click', activate); }};
}

/** Animated characters and mail; every spoken line belongs to the shared chat. */
function officeSurface({actors, container, stage, key, getPlan, getSourceEvidence = () => null, onGreeting, onSelect, onContext, onDialogue}) {
  stage ??= container;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const announcement = document.getElementById('idg-office-announcement');
  const effects = element('div', 'idg-office-effects');
  effects.setAttribute('data-office-effects', ''); effects.style.pointerEvents = 'none'; effects.hidden = true; stage.append(effects);
  const packet = element('span', 'idg-source-packet');
  const envelope = element('span', 'idg-mail-envelope');
  const stamp = element('img', 'idg-mail-stamp');
  stamp.src = new URL('./kiwi-team-post-clean.png', import.meta.url).href; stamp.alt = ''; stamp.decoding = 'async';
  envelope.append(stamp); packet.append(envelope);
  packet.setAttribute('data-office-packet', ''); packet.setAttribute('aria-hidden', 'true');
  packet.hidden = true; packet.dataset.officeActive = 'false';
  const availability = element('p', 'idg-avatar-availability'); availability.setAttribute('aria-live', 'off'); availability.hidden = true;
  effects.append(packet); stage.append(availability);
  if (announcement) { announcement.setAttribute('role', 'status'); announcement.setAttribute('aria-live', 'polite'); announcement.setAttribute('aria-atomic', 'true'); }
  for (const id of key === 'entry' ? ['idg-welcome-bubble'] : ['idg-office-bubble','idg-office-meeting']) document.getElementById(id)?.remove();
  let active = false, inViewport = true, disposed = false, lastFrame = null, avatarStage = null, stageFailed = false;
  let lastMode = null, taps;
  let responseWhileEmpty = false, responseDisplayed = false, submittedWhileEmpty = false, pendingIntroduction = null, introductionCheckQueued = false;
  let packetFrame = null;
  const hoverGaze = new Map(), cleanups = [];
  function listen(target, type, handler, options) { target?.addEventListener(type, handler, options); cleanups.push(() => target?.removeEventListener(type, handler, options)); }
  const contextPage = key === 'project' ? container.closest('#decision-page') : null;
  const composerForm = key === 'project' ? document.getElementById('chat-form') : null;
  function measurePresentation() {
    const viewport = globalThis.window?.visualViewport, stageRect = stage.getBoundingClientRect();
    const bounds = officePresentationBounds({stage: stageRect,
      actors: [...actors.values()].map(item => item.button.getBoundingClientRect()),
      viewport: {left: viewport?.offsetLeft ?? 0, top: viewport?.offsetTop ?? 0,
        width: viewport?.width ?? globalThis.window?.innerWidth, height: viewport?.height ?? globalThis.window?.innerHeight},
      clip: contextPage?.getBoundingClientRect(), rowClip: container.getBoundingClientRect(),
      composer: composerForm?.getBoundingClientRect()});
    effects.hidden = !bounds;
    if (!bounds) return null;
    // Absolute offsets start inside the stage border (the welcome surface has one).
    effects.style.left = `${bounds.left - stageRect.left - stage.clientLeft}px`;
    effects.style.top = `${bounds.top - stageRect.top - stage.clientTop}px`;
    effects.style.width = `${bounds.width}px`; effects.style.height = `${bounds.height}px`;
    return effects.getBoundingClientRect();
  }
  function flags() {
    document.body.dataset.visibility = document.hidden ? 'hidden' : 'visible';
    document.body.dataset.motion = media.matches ? 'reduced' : 'full';
    document.body.dataset.teamQuiet = String(quietMode);
    const focused = document.activeElement;
    const editing = composerContext({inputFocused:Boolean(focused?.matches?.('input,textarea,select,[contenteditable="true"]')),
      composerFocused:['chat-text','lounge-text'].includes(focused?.id),hasDraft:Boolean(focused?.value?.trim()),
      submittedWhileEmpty:submittedWhileEmpty||responseWhileEmpty,dialogOpen:Boolean(document.querySelector('dialog[open]:not(#team-room-dialog)'))});
    const uiBusy = document.body.dataset.busy === 'true', taskBusy = document.body.dataset.researchBusy === 'true';
    return {visible: active && !document.hidden, reducedMotion: media.matches, inViewport, quiet: quietMode, ...editing, uiBusy, taskBusy};
  }
  function setAvailability(error) {
    availability.hidden = false;
    text(availability, ['WEBGL_UNAVAILABLE','WEBGL_CONTEXT_LOST'].includes(error?.code)
      ? 'Simplified character preview · team interactions are available.' : 'Character preview unavailable · colleague selection still works.');
  }
  function ensureStage() {
    if (avatarStage || stageFailed || disposed) return;
    try { avatarStage = createAvatarStage({canvas: element('canvas'), onError: setAvailability}); }
    catch { stageFailed = true; setAvailability(); }
  }
  function renderStage() {
    if (disposed) return;
    if (active) ensureStage();
    if (!avatarStage) return;
    const stageRect = stage.getBoundingClientRect();
    const inputs = [...actors.values()].map(actor => {
      const rect = actor.canvas.getBoundingClientRect();
      return {instanceId: actor.instanceId, roleId: actor.id, appearance: getAppearance(actor.id), canvas: actor.canvas,
        x: rect.left - stageRect.left, y: rect.top - stageRect.top, width: rect.width || 160, height: rect.height || 160,
        action: actor.button.dataset.officeAction, gaze: actor.gazePose ?? actor.button.dataset.gaze,
        speaking: actor.button.dataset.speaking === 'true', motion: actor.button.dataset.officeMotion === 'true'};
    });
    try {
      avatarStage.setActors(inputs);
      for (const actor of actors.values()) { actor.fallback.hidden = true; actor.canvas.hidden = false; }
      if (!active || lastFrame?.paused) avatarStage.pause();
    } catch { setAvailability(); for (const actor of actors.values()) { actor.fallback.hidden = false; actor.canvas.hidden = true; } }
  }
  function applyActors(frame, context) {
    const enabled = active && context.visible && !context.reducedMotion && context.inViewport && !context.interacting && !frame.paused;
    for (const [id, actor] of actors) {
      const present = active && context.visible && context.inViewport;
      const attentive = present && Boolean(frame.roles?.[id]?.attentive || context.listening);
      const part = enabled ? frame.roles?.[id] ?? neutral : attentive ? {...neutral, action: 'listen', attentive: true} : neutral;
      actor.button.dataset.officeAction = part.action ?? 'none'; actor.button.dataset.officeGesture = part.gesture ?? 'none';
      actor.button.dataset.attentive = String(attentive);
      actor.button.dataset.customerAttention = String(present && context.composerEditing && !context.uiBusy);
      let gaze = enabled ? hoverGaze.get(id) ?? part.gaze ?? 'center' : 'center';
      if (enabled && !hoverGaze.has(id) && actors.has(part.gazeTarget)) {
        const here=actor.canvas.getBoundingClientRect(), there=actors.get(part.gazeTarget).canvas.getBoundingClientRect();
        const dx=there.left+there.width/2-here.left-here.width/2, dy=here.top+here.height/2-there.top-there.height/2;
        gaze={x:Math.max(-.85,Math.min(.85,dx/Math.max(100,here.width))),y:Math.max(-.6,Math.min(.6,dy/Math.max(100,here.height)))};
      }
      actor.gazePose=gaze;
      actor.button.dataset.gaze=typeof gaze==='string'?gaze:gaze.x<-.15?'left':gaze.x>.15?'right':'center';
      actor.button.dataset.speaking = String(enabled && part.speaking === true);
      actor.button.dataset.officeMotion = String(enabled && (part.motion === true || hoverGaze.has(id)));
      const prop = enabled && part.motion ? officePropFor(part.action) : null;
      actor.prop.hidden = !prop; actor.prop.dataset.kind = prop?.kind ?? '';
      text(actor.prop, prop?.text ?? '');
    }
  }
  function hideEmptyEffects() {
    // An empty absolute layer must not keep stale bounds in the context scroller.
    if (packet.hidden) effects.hidden = true;
  }
  function repositionPresentation() {
    if (disposed || !active || !lastFrame) return;
    const context = flags();
    paintPacket(lastFrame, context);
  }
  function publishDialogue(frame, context) {
    const dialogue = frame.dialogue, actor = actors.get(dialogue?.roleId);
    if (!active || !context.visible || !context.inViewport || context.interacting || !actor || !dialogue) return;
    const evidence = frame.event ? getSourceEvidence(frame.event) : null;
    // Preserve the dialogue object's identity so the chat can deduplicate animation frames.
    onDialogue?.({projectId: key === 'entry' ? '__welcome__' : frame.identity?.projectId, frame: {
      ...frame, event: evidence ? {...frame.event, sourceIds: evidence.ids} : null
    }});
  }
  function paintPacket(frame, context) {
    const event = frame.event, delivery = frame.packet, evidence = event && delivery ? getSourceEvidence(event) : null;
    const from = actors.get(delivery?.from), to = actors.get(delivery?.to);
    const show = active && context.visible && context.inViewport && !context.reducedMotion && !context.interacting
      && !context.uiBusy && !context.quiet && !frame.paused && evidence && from && to && from !== to;
    if (!show) { packet.hidden = true; packet.dataset.officeActive = 'false'; packet.dataset.officeMotion = 'false'; packet.style.transform = 'none'; stopPacketFrames(); hideEmptyEffects(); return false; }
    packet.hidden = false;
    const point = sampleOfficeDelivery(delivery, {now: Date.now(), stage: measurePresentation(),
      from: (from.avatar ?? from.canvas).getBoundingClientRect(), to: (to.avatar ?? to.canvas).getBoundingClientRect(),
      width: packet.offsetWidth, height: packet.offsetHeight, pixelRatio: globalThis.devicePixelRatio || 1});
    if (!point) { packet.hidden = true; packet.dataset.officeActive = 'false'; packet.dataset.officeMotion = 'false'; stopPacketFrames(); hideEmptyEffects(); return false; }
    packet.dataset.officeActive = 'true'; packet.dataset.officeMotion = 'true';
    packet.dataset.from = delivery.from; packet.dataset.to = delivery.to; packet.dataset.phase = point.phase;
    packet.style.opacity = String(point.opacity ?? 1);
    packet.style.transform = `translate(${point.left}px,${point.top}px)`;
    if(point.progress < 1) startPacketFrames();
    return point.progress < 1;
  }
  function stopPacketFrames() {
    if(packetFrame!==null)globalThis.cancelAnimationFrame?.(packetFrame);
    packetFrame=null;
  }
  function startPacketFrames() {
    if(packetFrame!==null||disposed||typeof globalThis.requestAnimationFrame!=='function')return;
    packetFrame=globalThis.requestAnimationFrame(()=>{
      packetFrame=null;
      if(!disposed&&lastFrame)paintPacket(lastFrame,flags());
    });
  }

  function paintFrame(frame) {
    if (disposed) return;
    if (responseWhileEmpty && ['thanks','reply'].includes(frame.dialogue?.kind)) responseDisplayed = true;
    else if (responseWhileEmpty && responseDisplayed && !frame.dialogue) {
      responseWhileEmpty = false; responseDisplayed = false;
      queueMicrotask(() => { if (!disposed) refresh(); });
    }
    lastFrame = frame; const context = flags();
    onContext?.(context);
    applyActors(frame, context); publishDialogue(frame, context); paintPacket(frame, context); renderStage();
  }
  const director = createOfficeDirector({onFrame: paintFrame, onGreeting: greeting => onGreeting?.(greeting)});
  function refresh() {
    if (disposed) return;
    if (!active) { taps?.cancel(); director.pause(); return; }
    const context = flags(), plan = getPlan(context);
    if (!context.visible || !context.inViewport || context.interacting || (['work','review'].includes(plan?.mode) && lastMode !== plan.mode)) taps?.cancel();
    lastMode = plan?.mode ?? null;
    if (plan) director.update(plan, context); else director.clear();
    if(pendingIntroduction&&!introductionCheckQueued){
      introductionCheckQueued=true;
      // Opening a project closes a dialog and starts research in the same task.
      // Wait for that transition to settle before considering the cue displayed.
      queueMicrotask(()=>{
        introductionCheckQueued=false;
        if(disposed||!pendingIntroduction)return;
        const ready=flags();
        if(Date.now()>pendingIntroduction.expiresAt||!ready.visible||ready.quiet||ready.reducedMotion)pendingIntroduction=null;
        else if(ready.inViewport&&!ready.interacting){
          const cue=pendingIntroduction.cue;
          if(director.announce(cue.roleId,cue))pendingIntroduction=null;
        }
      });
    }
  }
  function announceLook(id, undo = false, options = {}) {
    return director.announce(id, {kind: undo ? 'undo' : 'appearance', ...options});
  }
  taps = createRoleTapController({allowAppearanceGesture: true, onSelect, onRandomize: (id, options) => {
    randomizeAppearance(id); announceLook(id, false, options);
  }, onAttention: (id, options) => {
    pendingIntroduction=null;refresh(); if (announcement) text(announcement, ''); director.attend(id, options);
  }, onGreeting: (id, options) => director.greet(id, options)});
  function interrupt({cancelIntroduction=true}={}) {
    if (disposed || !active) return;
    if(cancelIntroduction)pendingIntroduction=null;
    responseWhileEmpty = false; responseDisplayed = false; submittedWhileEmpty = false;
    taps.cancel(); hoverGaze.clear(); director.interrupt(); if (announcement) text(announcement, ''); refresh();
  }
  for (const [id, actor] of actors) {
    listen(actor.button, 'pointermove', event => {
      const context = flags();
      if (event.pointerType !== 'mouse' || !matchMedia('(hover: hover) and (pointer: fine)').matches || !active
        || !context.visible || context.reducedMotion || context.interacting || !inViewport || lastFrame?.paused) return;
      const rect = actor.button.getBoundingClientRect(), ratio = (event.clientX - rect.left) / Math.max(1, rect.width);
      const gaze = ratio < .38 ? 'left' : ratio > .62 ? 'right' : 'center';
      if (hoverGaze.get(id) !== gaze) { hoverGaze.set(id, gaze); if (lastFrame) { applyActors(lastFrame, context); renderStage(); } }
    });
    listen(actor.button, 'pointerleave', () => { hoverGaze.delete(id); if (lastFrame) { applyActors(lastFrame, flags()); renderStage(); } });
  }
  const actorTarget = target => Boolean(target?.closest?.('.idg-office-role'));
  listen(document, 'pointerdown', event => { if (!actorTarget(event.target)) interrupt(); }, true);
  listen(document, 'keydown', event => { if (!actorTarget(event.target)) interrupt(); }, true);
  listen(document, 'input', interrupt, true);
  // App-generated log/viewport scrolling only moves the presentation. Cancelling
  // here would consume a fresh report handoff before its flight could begin.
  cleanups.push(mountConversationActivity({target:document,onInterrupt:interrupt,onReposition:repositionPresentation}));
  listen(document, 'focusin', event => { if (event.target?.matches?.('input,textarea,select,[contenteditable="true"]')) interrupt(); else refresh(); });
  listen(document, 'focusout', refresh); listen(document, 'close', refresh, true);
  listen(media, 'change', refresh); listen(document, 'visibilitychange', refresh);
  const resizePresentation = () => { if (!disposed) { repositionPresentation(); renderStage(); } };
  listen(globalThis.window, 'resize', resizePresentation);
  listen(globalThis.window?.visualViewport, 'resize', resizePresentation);
  listen(globalThis.window?.visualViewport, 'scroll', repositionPresentation);
  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => { inViewport = entries[0]?.isIntersecting !== false; refresh(); }, {threshold: .02}) : null;
  observer?.observe(stage);
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(resizePresentation) : null;
  for (const target of new Set([container, stage, stage.querySelector('.metric-grid'), contextPage, composerForm])) if (target) resizeObserver?.observe(target);
  const modalObserver = typeof MutationObserver === 'function' ? new MutationObserver(() => { if (active) { if (flags().interacting) interrupt({cancelIntroduction:false}); else refresh(); } }) : null;
  modalObserver?.observe(document.body, {subtree: true, attributes: true, attributeFilter: ['open','data-busy','data-research-busy']});
  const unsubscribe = subscribeAppearance(() => { if (active && !disposed) renderStage(); });
  const surface = {
    start() { if (disposed) return; if (activeSurface && activeSurface !== surface) activeSurface.pause(); activeSurface = surface; active = true; refresh(); },
    tap(id, options) { if (disposed) return false; return taps.tap(id, options); },
    greet(id, options) { if (disposed) return false; refresh(); return director.greet(id, options); },
    announce(id, options) { if (disposed) return false; pendingIntroduction=null;responseWhileEmpty = options?.allowEmptyComposer === true; responseDisplayed = false; refresh();const shown=director.announce(id, variedCue(options));if(!shown){responseWhileEmpty=false;responseDisplayed=false;}return shown; },
    submitted() { if(disposed)return;submittedWhileEmpty=true;pendingIntroduction=null;refresh(); },
    introduce(cue) { if (disposed || quietMode || media.matches) return false; pendingIntroduction={cue:variedCue(cue),expiresAt:Date.now()+15000};refresh();return true; },
    randomize(id) { interrupt(); randomizeAppearance(id); announceLook(id); },
    undo(id) { if (id && appearanceUndoState()?.roleId !== id) return false; interrupt(); const result = undoAppearance(id); if (result) announceLook(result.roleId, true); return result; },
    playBreak() { if (disposed) return false; pendingIntroduction=null; refresh(); return director.playBreak(); },
    refresh, interrupt,
    pause() { if (disposed) return; pendingIntroduction=null;active = false; stopPacketFrames(); if (activeSurface === surface) activeSurface = null; taps.cancel(); hoverGaze.clear(); director.pause(); avatarStage?.pause(); },
    clear() { if (disposed) return; pendingIntroduction=null;submittedWhileEmpty=false;responseWhileEmpty=false;responseDisplayed=false;active = false; stopPacketFrames(); if (activeSurface === surface) activeSurface = null; taps.cancel(); hoverGaze.clear(); director.clear(); for(const actor of actors.values())actor.slot.style.paddingBlockStart=''; avatarStage?.pause(); if (announcement) text(announcement, ''); },
    dispose() { if (disposed) return; surface.clear(); disposed = true; observer?.disconnect(); resizeObserver?.disconnect(); modalObserver?.disconnect(); for (const cleanup of cleanups) cleanup(); unsubscribe?.(); taps.dispose(); director.dispose(); avatarStage?.dispose(); avatarStage = null; effects.remove(); availability.remove(); }
  };
  return surface;
}

export function renderWelcomeTeam(container, {onGreeting, onDialogue} = {}) {
  const actors = new Map(); let surface, disposed = false, welcomed = false;
  for (const id of ROLE_IDS) { const actor = actorSlot(id, 'entry', {welcome: true, onActivate: event => surface.tap(id, {keyboard: event.detail === 0})}); container.append(actor.slot); actors.set(id, actor); }
  surface = officeSurface({actors, container, stage: container.closest('.idg-welcome-stage'), key: 'entry',
    getPlan: () => idlePlan({projectId: 'welcome', jobId: null, generation: 0}), onGreeting, onDialogue,
    onSelect: selected => { for (const [id, actor] of actors) actor.button.setAttribute('aria-pressed', String(id === selected)); }});
  return {start() { surface.start(); if (!welcomed) { welcomed = true; surface.introduce({roleId:'preference',kind:'welcome'}); } }, pause: surface.pause, clear: surface.clear, dispose() { if (disposed) return; disposed = true; surface.dispose(); for (const actor of actors.values()) actor.dispose(); }};
}

/** UI only: preserves production report binding, role guidance and shared chat. */
export function createWorkroom({team,guide,summary,isVisible=()=>true,onConversation,onDetails,onAnalyze,onSelect,onContext,onDialogue,onTeaBreak}){
  const homeSelections=new Map();
  let selected='team',view=null,previous=null,binding=null,retiredBinding=null,generation=0,scenePrevious=null,surface,disposed=false,menuRefresh=()=>{};
  const menuSelected=document.getElementById('team-selected-helper');
  // Remove retired actions if an older HTML shell is reused.
  for(const id of ['team-details','team-analyse','team-question','team-customize'])document.getElementById(id)?.remove();
  const cleanups=[];
  const listen=(target,type,handler,options)=>{target?.addEventListener(type,handler,options);cleanups.push(()=>target?.removeEventListener(type,handler,options));};
  const actors=new Map();
  const hint=team.parentElement?.querySelector('.team-gesture-hint');
  let hintTimer=null;
  if(hint)hint.hidden=hintSeen;
  function finishHint(){if(hintTimer)clearTimeout(hintTimer);hintTimer=null;if(hint)hint.hidden=true;markHintSeen();}
  for(const id of ROLE_IDS){
    const actor=actorSlot(id,'project',{onActivate:event=>{if(!disposed)surface.tap(id,{keyboard:event.detail===0});}});
    actor.button.setAttribute('aria-pressed',String(id===selected));team.append(actor.slot);actors.set(id,actor);
  }
  function paintSelection(){for(const [id,{button}]of actors)button.setAttribute('aria-pressed',String(id===selected));menuRefresh();}
  function select(roleId){
    if(disposed||!(roleId==='team'||ROLE_IDS.includes(roleId)))return false;
    const changed=selected!==roleId;selected=roleId;
    if(view?.id)homeSelections.set(view.id,selected);
    finishHint();paintGuide();paintSelection();
    if(changed)onSelect?.({roleId:selected});
    return true;
  }
  function paintGuide(){
    guide.replaceChildren();
    const auto=selected==='team',persona=auto?null:getPersona(selected);
    guide.setAttribute('aria-label',auto?'Team Auto recipient':`${persona.name}, your selected colleague`);
    const heading=element('div','idg-guide-heading');
    heading.append(element('strong','idg-guide-title',auto?'Team Auto':persona.name),
      element('span','idg-guide-role',auto?'The team chooses who replies':persona.roleLabel));
    const actions=element('div','idg-guide-actions'),teamAuto=element('button','text-button idg-team-auto','Team Auto');
    teamAuto.type='button';teamAuto.setAttribute('aria-pressed',String(auto));
    teamAuto.addEventListener('click',()=>{if(!disposed){surface.interrupt();select('team');}});actions.append(teamAuto);
    if(!auto){
      const evidence=element('button','text-button','Current work & evidence');evidence.type='button';evidence.disabled=!onDetails;
      evidence.setAttribute('aria-label',`View ${persona.name} current work and evidence`);
      evidence.addEventListener('click',()=>{if(!disposed){surface.interrupt();onDetails?.(selected);}});actions.append(evidence);
    }
    guide.append(heading,actions);
  }
  function makePlan(context){
    if(!view)return null;
    previous=deriveAgentState(view,{expectedProjectId:view.id,visible:context.visible&&context.inViewport&&!context.interacting,reducedMotion:context.reducedMotion,generation,...(binding?.projectId===view.id?binding:{})},previous);
    for(const [id,{button,status}]of actors){
      const role=previous.roles[id];button.dataset.execution=role.execution;button.dataset.animate=String(role.shouldAnimate);
      button.dataset.attention=role.attention.conflict?'conflict':role.attention.needsInfo?'needs-info':'none';text(status,role.execution==='working'?'Working':role.attention.conflict?'Check needed':role.attention.needsInfo?'Needs evidence':role.execution==='finished'?(role.cached?'Reused':'Ready'):({idle:'Not started',queued:'Waiting',stale:'Out of date',unavailable:'Unavailable',interrupted:'Interrupted',disabled:'Disabled'}[role.execution]??'Status unknown'));
      button.setAttribute('aria-label',`${name(id)}, ${getPersona(id).roleLabel}. ${role.label}`);
    }
    text(summary,view.synthetic?'Fictional preview · six scripted colleagues.':previous.freshness==='unbound'?'Reported analysis · work is not replayed.':previous.freshness==='stale'?'Older report · review its current status in Details.':
      ['running','queued'].includes(view.analysis?.state)?'Team analysis in progress · unchanged reports may be reused.':
      ['complete','partial'].includes(view.analysis?.state)?'Saved analysis · Details shows sources and open questions.':
      view.analysis?.state==='disabled'?'Analysis unavailable · you can still share your priorities.':'Team Auto chooses a colleague, or select who replies.');
    const scene=deriveOfficeScene(view,previous,{generation,visible:context.visible,reducedMotion:context.reducedMotion,inViewport:context.inViewport&&!context.interacting},scenePrevious);scenePrevious=scene;return scene;
  }
  function getSourceEvidence(event){
    if(!event||!Array.isArray(event.sourceIds)||!event.sourceIds.length||!view||!binding||binding.projectId!==view.id||binding.expectedJobId!==view.analysis?.jobId||previous?.freshness!=='bound'||previous.reportBinding?.verifiedCurrentInputs!==true||view.revision!==binding.startedRevision+1||!['complete','partial'].includes(view.analysis?.state))return null;
    const report=view.analysis.agents?.find(agent=>agent.id===event.from);
    if(report?.state!=='complete'||report.cached!==false||!ROLE_IDS.includes(event.to))return null;
    const available=new Set([...(view.sources??[]),...(view.decision?.model?.calculationSources??[])].filter(source=>source?.id&&source.active!==false&&(source.scope==null||source.scope==='current')).map(source=>source.id));
    const ids=[...new Set(event.sourceIds)];if(ids.some(id=>!available.has(id)))return null;
    return {roleId:event.from,ids};
  }
  surface=officeSurface({actors,container:team,stage:team.closest('.idg-team-stage'),key:'project',getPlan:makePlan,getSourceEvidence,onContext,onDialogue,
    onSelect:id=>select(id)});
  const menuButton=document.getElementById('team-menu-button'),menu=document.getElementById('team-menu');
  const quiet=document.getElementById('team-quiet'),randomize=document.getElementById('team-randomize'),undo=document.getElementById('team-undo');
  const takeBreak=document.getElementById('team-break');
  const recent=document.getElementById('team-recent');
  function closeMenu(focus=false){if(!menu)return;menu.hidden=true;menuButton?.setAttribute('aria-expanded','false');if(focus)menuButton?.focus();}
  function fitMenu(){
    if(!menu||menu.hidden)return;
    const viewport=window.visualViewport,bottom=(viewport?.offsetTop??0)+(viewport?.height??window.innerHeight);
    menu.style.maxHeight=`${Math.max(44,bottom-menu.getBoundingClientRect().top-12)}px`;
  }
  menuRefresh=()=>{
    const auto=selected==='team',selectedName=auto?'Team Auto':name(selected);
    if(menuSelected)text(menuSelected,auto?'Select a colleague for a random look':`${selectedName} · selected colleague`);
    quiet?.setAttribute('aria-pressed',String(quietMode));
    if(takeBreak){const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;takeBreak.disabled=onTeaBreak?!view:quietMode||reduced||!view||['queued','running'].includes(view.analysis?.state)||view.research?.state==='running';takeBreak.title=onTeaBreak?'Open the tea room':quietMode?'Turn quiet mode off for team chatter':reduced?'Automatic scenes are paused with reduced motion':takeBreak.disabled?'The team is concentrating right now':'Join a little tea-room moment';}
    if(randomize){randomize.disabled=auto;text(randomize,auto?'Select a colleague for a random look':`Random look for ${selectedName}`);}
    const last=appearanceUndoState();if(undo){undo.disabled=auto||last?.roleId!==selected;text(undo,auto?'Select a colleague to undo their look':`Undo ${selectedName}’s last look`);}fitMenu();
  };
  listen(menuButton,'click',()=>{if(!menu)return;const opening=menu.hidden;menu.hidden=!opening;menuButton.setAttribute('aria-expanded',String(opening));surface.interrupt();menuRefresh();if(opening)menu.querySelector('button:not(:disabled),summary')?.focus();});
  listen(window,'resize',fitMenu);listen(window.visualViewport,'resize',fitMenu);listen(window.visualViewport,'scroll',fitMenu);
  listen(quiet,'click',()=>{setQuiet(!quietMode);menuRefresh();surface.interrupt();closeMenu(true);});
  listen(randomize,'click',()=>{if(disposed||selected==='team')return;finishHint();closeMenu(true);surface.randomize(selected);menuRefresh();});
  listen(undo,'click',()=>{if(disposed||selected==='team'||appearanceUndoState()?.roleId!==selected)return;closeMenu(true);surface.undo(selected);menuRefresh();});
  listen(takeBreak,'click',()=>{if(disposed||takeBreak.disabled)return;closeMenu(true);if(onTeaBreak)onTeaBreak();else surface.playBreak();});
  listen(recent,'click',()=>{
    closeMenu();onConversation?.();
  });
  listen(document,'pointerdown',event=>{if(menu&&!menu.hidden&&!menu.contains(event.target)&&!menuButton?.contains(event.target))closeMenu();},true);
  listen(document,'keydown',event=>{if(event.key==='Escape'&&menu&&!menu.hidden){event.preventDefault();closeMenu(true);}});
  listen(menu,'focusout',event=>{if(event.relatedTarget&&!menu.contains(event.relatedTarget)&&!menuButton?.contains(event.relatedTarget))closeMenu();});
  listen(menu,'keydown',event=>{
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    const choices=[...menu.querySelectorAll('button:not(:disabled),summary')].filter(choice=>choice.matches('summary')||!choice.closest('details:not([open])')),index=choices.indexOf(document.activeElement);if(!choices.length)return;
    event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?choices.length-1:(index+(event.key==='ArrowDown'?1:-1)+choices.length)%choices.length;choices[next].focus();
  });
  cleanups.push(subscribeAppearance(menuRefresh));paintGuide();paintSelection();
  return {
    update(next){
      if(disposed)return;
      const entering=view?.id!==next?.id;
      if(entering){
        surface.clear();binding=null;retiredBinding=null;previous=null;scenePrevious=null;
        const prior=selected;selected=homeSelections.get(next?.id)??'team';generation++;paintGuide();paintSelection();
        if(selected!==prior)onSelect?.({roleId:selected});
      }else if(view&&next){
        // The server's completed input signature belongs to the report. It does
        // not recompute itself when later facts change. Require the verified
        // final snapshot's exact evidence and calculated input identity too.
        const inputIdentity=snapshot=>Array.isArray(snapshot.sources)&&snapshot.facts&&snapshot.priorities&&snapshot.decision?.model?.inputs
          ?JSON.stringify([snapshot.address,snapshot.priceCents,snapshot.sources,snapshot.facts,snapshot.priorities,snapshot.areas,
            snapshot.research?.identity,snapshot.calculationRulesVersion,snapshot.calculationRulesChanged,
            snapshot.decision.model.inputs,snapshot.decision.model.calculationSources,snapshot.decision.weighting]):null;
        const final=snapshot=>['complete','partial'].includes(snapshot.analysis?.state);
        const verified=binding&&final(view)&&previous?.freshness==='bound'&&previous.reportBinding?.verifiedCurrentInputs===true
          &&view.revision===binding.startedRevision+1&&typeof view.analysis.inputSignature==='string'&&view.analysis.inputSignature.length>0;
        const guard=retiredBinding??(verified?{binding:{...binding},inputs:inputIdentity(view),jobId:view.analysis.jobId,
          signature:view.analysis.inputSignature,state:view.analysis.state,completedAt:view.analysis.completedAt}:null);
        if(guard){
          const sameReport=final(next)&&next.analysis.jobId===guard.jobId&&next.analysis.inputSignature===guard.signature
            &&next.analysis.state===guard.state&&next.analysis.completedAt===guard.completedAt;
          if(sameReport){
            const unchanged=guard.inputs!==null&&inputIdentity(next)===guard.inputs;
            const delta=next.revision-view.revision;
            // Chat, tea-room and huddle updates all advance the project revision.
            // Only the report identity and its actual decision inputs determine
            // whether the saved analysis is still current.
            const newer=Number.isSafeInteger(delta)&&delta>0;
            if(!retiredBinding&&unchanged&&newer){
              retiredBinding=guard;binding=null;surface.interrupt();
            }else if(retiredBinding&&(!unchanged||delta<0)){
              // A later fact must not inherit the generic saved-report path.
              binding=guard.binding;retiredBinding=null;
            }
          }else{
            if(retiredBinding&&next.analysis?.jobId===guard.jobId)binding=guard.binding;
            retiredBinding=null;
          }
        }
      }
      // Keep the latest home while its optional room is closed, without
      // creating or resuming a graphics stage the buyer cannot see.
      view=next;if(isVisible())surface.start();else surface.pause();
      if(entering&&view){const returning=visitedProjects.has(view.id)||view.messages?.some(message=>message.role==='user');surface.introduce(getProjectWelcome(view,{returning}));markVisit(view.id);if(!hintSeen&&hint){hint.hidden=false;hintTimer=setTimeout(finishHint,7000);}}
    },
    bind(next){if(disposed)return;if(['queued','running'].includes(next?.analysis?.state)&&next.analysis.jobId){if(binding?.projectId===next.id&&binding.expectedJobId===next.analysis.jobId)return;binding={projectId:next.id,expectedJobId:next.analysis.jobId,startedRevision:next.revision,generation:++generation};retiredBinding=null;previous=null;}},
    clear(){if(disposed)return;view=null;previous=null;binding=null;retiredBinding=null;scenePrevious=null;generation++;surface.clear();for(const {button,status}of actors.values()){button.dataset.execution='idle';button.dataset.animate='false';button.dataset.attention='none';text(status,'Not started');}},
    pause:surface.pause,dispose(){if(disposed)return;disposed=true;if(hintTimer)clearTimeout(hintTimer);closeMenu();for(const cleanup of cleanups)cleanup();surface.dispose();for(const actor of actors.values())actor.dispose();},
    respond(cue){if(disposed||!cue)return false;return surface.announce(cue.roleId,cue);},
    stopSpeaking:surface.interrupt,
    submitted:surface.submitted,
    refreshMotion:surface.refresh,reportStatus:()=>previous?.freshness??'none',selectedRole:()=>selected,getSelectedRole:()=>selected,select
  };
}
