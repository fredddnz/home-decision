/** Pure pose sampling. Host owns scheduling; static listening holds an attentive pose. */
export function avatarPhase(instanceId) {
  let hash = 2166136261;
  for (const char of String(instanceId)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) / 4294967296 * Math.PI * 2;
}

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
export function sampleAvatarPose(actor, seconds, phase = 0) {
  const staticPose = actor.motion === false || actor.motion === 'static' || actor.motion?.reduced === true || actor.motion?.paused === true;
  const action = String(actor.action || 'idle');
  const attentive = staticPose && (action === 'listen' || action === 'attentive');
  const speaking = actor.speaking === true && !staticPose;
  let gazeX = 0, gazeY = 0;
  if (!staticPose) {
    if (actor.gaze === 'left') gazeX = -.75;
    else if (actor.gaze === 'right') gazeX = .75;
    else if (actor.gaze === 'down') gazeY = -.65;
    else if (actor.gaze && typeof actor.gaze === 'object') {
      gazeX = clamp(Number.isFinite(actor.gaze.x) ? actor.gaze.x : 0, -1, 1);
      gazeY = clamp(Number.isFinite(actor.gaze.y) ? actor.gaze.y : 0, -1, 1);
    }
  }
  const t = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const time = staticPose ? 0 : t;
  const thinking = /think|read|compar|calcul|work|focus|verify|check|scan|plan|reflect/.test(action);
  const sleepy = /sleep|doz|yawn|drows|snor/.test(action);
  const greeting = /greet|hello|wave|acknowledge|reveal/.test(action);
  const coffee = /coffee|sip|cup/.test(action);
  const snack = /snack|chew/.test(action), stretch = /stretch/.test(action), shrug = /shrug/.test(action);
  const chuckle = /chuckle|laugh/.test(action), whisper = /whisper/.test(action), celebrate = /celebrate/.test(action);
  const beat = time + phase;
  let taskPitch = thinking ? .045 : sleepy ? .06 : 0, taskTilt = 0, taskBob = 0;
  if (!staticPose) {
    // All six task poses use the existing face/head rig. These rhythms describe
    // a role's current work; the host stops them as soon as that role stops.
    if (/compar/.test(action)) {gazeX += Math.sin(beat * .95) * .5; gazeY -= .12; taskTilt = Math.sin(beat * .95) * .025;}
    else if (/calcul|work|focus/.test(action)) {gazeX += Math.sin(beat * 1.9) * .08; gazeY -= .35; taskPitch = .065 + Math.sin(beat * 3) * .018;}
    else if (/read/.test(action)) {gazeX += ((time * .24 + phase * .05) % 1 * 2 - 1) * .28; gazeY -= .35 + Math.sin(beat * .55) * .09; taskPitch = .075;}
    else if (/plan/.test(action)) {gazeX += Math.sin(beat * .65) * .4; gazeY += Math.cos(beat * .7) * .16; taskPitch = .025; taskTilt = Math.sin(beat * .65) * .038;}
    else if (/reflect/.test(action)) {gazeX += Math.sin(beat * .45) * .2; gazeY += .24; taskPitch = -.026; taskTilt = Math.sin(beat * .5) * .055;}
    else if (/verify|check|scan/.test(action)) {gazeX += Math.sin(beat * 1.15) * .35; gazeY -= .25; taskPitch = .045 + Math.sin(beat * 2.3) * .025;}
    if (action === 'listen') taskPitch += Math.sin(beat * 1.7) * .018;
    if (action === 'handoff') {taskPitch += .035; taskTilt += gazeX * .07;}
    if (stretch) {taskPitch -= .06 * (.5 + .5 * Math.sin(beat * 1.4)); taskTilt += Math.sin(beat * 1.4) * .1; taskBob += .015 * (1 + Math.sin(beat * 1.4));}
    if (shrug) {taskPitch -= .018; taskBob += .025 * (.5 + .5 * Math.sin(beat * 1.9));}
    if (chuckle) {taskPitch += Math.sin(beat * 5) * .02; taskBob += Math.sin(beat * 9) * .01;}
    if (whisper) {taskPitch += .035; taskTilt += .025;}
    if (celebrate) {taskBob += Math.abs(Math.sin(beat * 3.4)) * .027; taskTilt += Math.sin(beat * 3.4) * .085;}
    if (/snor/.test(action)) taskBob += Math.sin(beat * 1.1) * .014;
    gazeX = clamp(gazeX, -1, 1); gazeY = clamp(gazeY, -1, 1);
  }
  // A deterministic 160ms blink per 3.8–4.4s cycle; never random in the render loop.
  const cycle = 3.8 + phase * .1, blinkAt = (time + phase * .5) % cycle;
  const blink = staticPose ? 1 : blinkAt < .16 ? 1 - .92 * Math.sin(blinkAt / .16 * Math.PI) : sleepy ? .48 : 1;
  const pulse = staticPose ? 0 : speaking ? (whisper ? .28 : 1) * (.35 + .65 * Math.abs(Math.sin(time * 12.8 + phase)))
    : snack ? .16 + .3 * Math.abs(Math.sin(beat * 7)) : chuckle ? .18 + .35 * Math.abs(Math.sin(beat * 8)) : 0;
  return {
    static: staticPose, time, blink, gazeX, gazeY,
    yaw: staticPose ? 0 : gazeX * .28 + Math.sin(time * .8 + phase) * .035,
    pitch: staticPose ? (attentive ? .035 : 0) : taskPitch + (speaking ? Math.sin(time * 5 + phase) * .022 : 0),
    tilt: staticPose ? 0 : taskTilt + (greeting ? Math.sin(time * 4 + phase) * .065 : Math.sin(time * .7 + phase) * .018),
    bob: staticPose ? 0 : taskBob + Math.sin(time * 1.7 + phase) * .008,
    brow: staticPose ? (attentive ? .012 : 0) : shrug || celebrate ? .022 : speaking ? .016 * pulse : thinking ? -.009 : greeting ? .013 : sleepy ? -.014 : 0,
    mouth: pulse, sleepy: sleepy && !staticPose, coffee: coffee && !staticPose,
    propY: staticPose ? 0 : Math.sin(time * 2 + phase) * .018 + (coffee ? .08 : 0),
    propTurn: staticPose ? 0 : coffee ? -.2 + Math.sin(time * 1.9 + phase) * .08 : Math.sin(time * 1.3 + phase) * .055,
  };
}
