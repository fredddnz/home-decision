import {ROLE_IDS} from './agent-state.mjs';
import {getPersona} from './persona-copy.mjs';

/** Scroll can be app-generated; wheel is customer intent. Pointer/key/input are handled by the host. */
export function mountConversationActivity({target,onInterrupt,onReposition}) {
  const options={capture:true,passive:true};
  target.addEventListener('wheel',onInterrupt,options);
  target.addEventListener('scroll',onReposition,options);
  return ()=>{target.removeEventListener('wheel',onInterrupt,options);target.removeEventListener('scroll',onReposition,options);};
}

/** Focus is retained by mobile Send. Only the accepted, now-empty draft is released. */
export function composerContext({inputFocused=false,composerFocused=false,hasDraft=false,submittedWhileEmpty=false,dialogOpen=false}={}) {
  const released=composerFocused&&submittedWhileEmpty&&!hasDraft;
  const listening=inputFocused&&!released;
  return {listening,interacting:dialogOpen||listening,composerEditing:composerFocused&&listening&&!dialogOpen};
}

/** Visible status follows saved project state; it never analyses unsent text. */
export function conversationFeedback({project,editing=false,sending=false,busy=false,error=false,quiet=false,fixture=false}={}) {
  if(sending)return {state:'sending',text:'Sending…'};
  if(error)return {state:'error',text:'Check your message'};
  if(editing)return {state:'ready',text:'Ready when you are'};
  if(busy)return {state:'updating',text:'Updating decision…'};
  if(project?.research?.state==='running')return {state:'research',text:fixture?'Preparing preview…':'Checking sources…'};
  const analysis=project?.analysis;
  if(['queued','running'].includes(analysis?.state)){
    const active=ROLE_IDS.filter(id=>analysis.progress?.[id]==='running').map(id=>getPersona(id).name);
    return {state:'working',text:active.length>0&&active.length<=2?`${active.join(' + ')} working`:'Team is working…'};
  }
  if(analysis?.state==='complete')return {state:'review',text:'Review ready'};
  if(analysis?.state==='partial')return {state:'review',text:'Open questions to review'};
  if(['stale','interrupted'].includes(analysis?.state))return {state:'updated',text:'Inputs updated'};
  if(quiet)return {state:'quiet',text:'Quiet mode'};
  return {state:'idle',text:'Team space'};
}
