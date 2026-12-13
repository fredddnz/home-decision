import {createAvatarStage} from './avatar-stage.mjs';
import {getAppearance,subscribeAppearance} from './appearance-host.mjs';
import {ROLE_IDS} from './agent-state.mjs';
import {getPersona} from './persona-copy.mjs';

const MAX_PORTRAITS=24;
const clips=value=>/^(?:auto|scroll|hidden|clip)$/.test(value);

/** One still-portrait stage shares the existing appearance store and renderer. */
export function mountFocusPortraits({root=document}={}){
  let stage=null,serial=0,frame=0,disposed=false;
  const entries=new Map(),cleanups=[];
  function fallback(entry){
    entry.fallback.hidden=false;
    if(entry.canvas)entry.canvas.hidden=true;
  }
  function prepare(host){
    let entry=entries.get(host);
    if(!entry){
      const roleId=host.dataset.portraitRole,initial=document.createElement('span');
      initial.textContent=getPersona(roleId).name[0];initial.className='portrait-fallback';
      host.removeAttribute('aria-hidden');host.setAttribute('role','img');host.setAttribute('aria-label',getPersona(roleId).name);
      host.replaceChildren(initial);
      entry={fallback:initial,canvas:null,instanceId:`focus-portrait-${++serial}`};entries.set(host,entry);
    }
    return entry;
  }
  function visible(host){
    if(host.getClientRects&&host.getClientRects().length===0)return false;
    const bounds=host.getBoundingClientRect();
    if(bounds.width<=0||bounds.height<=0)return false;
    const viewport=window.visualViewport;
    let left=Math.max(bounds.left,viewport?.offsetLeft??0),top=Math.max(bounds.top,viewport?.offsetTop??0);
    let right=Math.min(bounds.right,(viewport?.offsetLeft??0)+(viewport?.width??window.innerWidth));
    let bottom=Math.min(bounds.bottom,(viewport?.offsetTop??0)+(viewport?.height??window.innerHeight));
    for(let parent=host;parent;parent=parent.parentElement){
      if(parent.hidden)return false;
      const style=getComputedStyle(parent);
      if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse')return false;
      if(parent===host)continue;
      const clip=parent.getBoundingClientRect();
      if(clips(style.overflowX)){left=Math.max(left,clip.left);right=Math.min(right,clip.right);}
      if(clips(style.overflowY)){top=Math.max(top,clip.top);bottom=Math.min(bottom,clip.bottom);}
    }
    return right>left&&bottom>top;
  }
  function refresh(){
    frame=0;if(disposed)return;
    const hosts=[...root.querySelectorAll('[data-portrait-role]')].filter(host=>ROLE_IDS.includes(host.dataset.portraitRole));
    const present=new Set(hosts);
    for(const [host,entry] of entries){fallback(entry);if(!present.has(host))entries.delete(host);}
    for(const host of hosts)fallback(prepare(host));
    const header=hosts.filter(host=>host.closest('#focus-team-portraits')&&host.getBoundingClientRect().width>0).slice(0,ROLE_IDS.length);
    const selected=document.hidden?[]:[...header,...hosts.filter(host=>!host.closest('#focus-team-portraits')&&visible(host)).slice(-(MAX_PORTRAITS-header.length))];
    const inputs=selected.map(host=>{
      const entry=prepare(host),roleId=host.dataset.portraitRole;
      if(!entry.canvas){entry.canvas=document.createElement('canvas');entry.canvas.hidden=true;entry.canvas.setAttribute('aria-hidden','true');host.append(entry.canvas);}
      const bounds=host.getBoundingClientRect();
      return {...entry,roleId,appearance:getAppearance(roleId),x:0,y:0,width:bounds.width,height:bounds.height,action:'listen',gaze:'forward',speaking:false,motion:false};
    });
    try{
      if(!inputs.length){stage?.setActors([]);return;}
      stage??=createAvatarStage({canvas:document.createElement('canvas'),onError:()=>{}});
      stage.setActors(inputs);stage.pause();
      for(const input of inputs){input.fallback.hidden=true;input.canvas.hidden=false;}
    }catch{
      // A partial or unavailable render must never leave an empty portrait.
      for(const entry of entries.values())fallback(entry);
      stage?.dispose();stage=null;
    }
  }
  function schedule(){if(!disposed&&!frame)frame=requestAnimationFrame(refresh);}
  function listen(target,type,capture=false){
    target?.addEventListener(type,schedule,capture);
    if(target)cleanups.push(()=>target.removeEventListener(type,schedule,capture));
  }
  const unsubscribe=subscribeAppearance(schedule);
  listen(window,'resize');listen(document,'scroll',true);listen(document,'visibilitychange');
  listen(window.visualViewport,'scroll');listen(window.visualViewport,'resize');
  schedule();
  return {refresh:schedule,dispose(){
    if(disposed)return;disposed=true;cancelAnimationFrame(frame);frame=0;
    unsubscribe?.();for(const cleanup of cleanups)cleanup();stage?.dispose();stage=null;
    for(const entry of entries.values())fallback(entry);entries.clear();
  }};
}
