import {ROLE_IDS} from './agent-state.mjs';
import {getPersona} from './persona-copy.mjs';
import {createMeetingController} from './meeting-controller.mjs';
import {mountFocusPortraits} from './focus-portraits.mjs';

const $=id=>document.getElementById(id);
function node(tag,className,text){const item=document.createElement(tag);if(className)item.className=className;if(text!=null)item.textContent=text;return item;}
export function portrait(roleId){const item=node('span','focus-portrait');item.dataset.portraitRole=roleId;return item;}
export function isMeetingRequest(text){
  return String(text??'').replaceAll('’',"'").split(/[.!?。！？\n]+/u).some(part=>{
    const clause=part.trim();
    if(/\b(?:do\s+not|don't|never|not\s+to|without|no\s+need\s+to)\b.{0,45}\b(?:start|have|call|discuss)\b|(?:不要|不想|别).{0,15}(?:讨论|开会|会议)/i.test(clause))return false;
    if(/\b(?:how|explain|describe|instructions?|what\s+(?:is|does|would))\b|(?:怎么|如何|解释)/i.test(clause))return false;
    return /\b(?:start|have|call)\s+(?:a\s+)?(?:short\s+)?(?:huddle|team meeting)\b|\b(?:team|everyone)\b.{0,35}\bdiscuss\b|\bdiscuss\b.{0,35}\b(?:together|as a team)\b|(?:团队|大家|你们).{0,15}(?:讨论|开会)|(?:开个|开始)(?:短会|会议)/i.test(clause);
  });
}

export function mountFocusChat({getProject,request,onProject,onTimeline,onSelect,getRecipient,onConversation,onEvidence,onScore,onError=()=>{},onRoomVisibility=()=>{},onLoungeTurn=()=>{},onLoungeStop=()=>{},isBusy=()=>false}={}){
  const portraits=mountFocusPortraits(),dialog=$('team-room-dialog'),loungeDrafts=new Map();
  let boundId=null,teamBusy=false,disposed=false,loungeSignature='',pauseSave=null,bindingEpoch=0,interactionEpoch=0;
  let loungeTimer=null,loungeEpoch=0,loungeSpeakingId=null;
  const cleanups=[];
  const listen=(target,type,callback)=>{target.addEventListener(type,callback);cleanups.push(()=>target.removeEventListener(type,callback));};
  const same=id=>!disposed&&getProject()?.id===id;
  // A return to the same home is a new binding; typing only cancels playback.
  const currentBinding=(id,epoch)=>same(id)&&boundId===id&&bindingEpoch===epoch;
  function error(message=''){const host=$('team-space-error');host.textContent=message;host.hidden=!message;if(!dialog.open)onError(message);}
  async function command(action,extra={},snapshot=getProject()){
    if(!snapshot)throw new Error('Open a home first.');
    return request(`/api/projects/${snapshot.id}/team-space`,'POST',{action,expectedRevision:snapshot.revision,...extra});
  }
  function setTeamBusy(value){
    teamBusy=value;
    for(const id of ['start-huddle','lounge-send','lounge-moment'])$(id).disabled=value;
    $('start-huddle').setAttribute('aria-busy',String(value));$('lounge-form').setAttribute('aria-busy',String(value));
  }
  async function recover(errorValue,id,epoch=bindingEpoch){
    if(!currentBinding(id,epoch))return;
    if(errorValue.status===409){try{const latest=await request(`/api/projects/${id}`);if(currentBinding(id,epoch))onProject(latest);}catch{}}
    if(currentBinding(id,epoch))error(errorValue.status===409?'This home changed while the team was speaking. Your draft is safe. Try again with the updated brief.':errorValue.message);
  }
  const controller=createMeetingController({getProject,
    request:({projectId,action,meetingId,expectedRevision})=>request(`/api/projects/${projectId}/team-space`,'POST',{action,meetingId,expectedRevision}),
    onProject:value=>{if(same(value.id))onProject(value);},
    onState:()=>{if(getProject())onTimeline();},
    onError:err=>{const id=getProject()?.id;void recover(err,id);}
  });
  for(const id of ROLE_IDS)$('focus-team-portraits').append(portrait(id));

  function setTab(tab){
    if(tab!=='tea')stopLounge();
    dialog.dataset.roomTab=tab;
    for(const name of ['home','tea']){
      const selected=name===tab,button=$(`room-tab-${name}`);
      button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;$(`room-${name}`).hidden=!selected;
    }
    $('idg-team-heading').textContent=tab==='tea'?'The tea room':'Meet your team';
    portraits.refresh();onRoomVisibility(true);
  }
  function openRoom(tab='home'){
    if(!getProject())return;
    pause('room');
    setTab(tab);if(!dialog.open)dialog.showModal();onRoomVisibility(true);portraits.refresh();
  }
  function closeRoom(){if(dialog.open)dialog.close();}
  function selected(){return getRecipient()??'team';}
  function refreshRecipient(){
    const id=selected(),auto=id==='team',name=auto?'the team':getPersona(id).name;
    $('focus-recipient').hidden=auto;$('focus-recipient-open').textContent=`Ask ${name}`;
    $('room-ask').textContent=`Ask ${name} ↗`;
    $('room-evidence').hidden=auto;$('room-auto').hidden=auto;
    $('room-evidence').textContent=auto?'View evidence':`${name}’s evidence`;
    $('lounge-text').placeholder=auto?'Join the conversation…':`Say something to ${name}…`;
  }
  function briefLines(view){
    const fields=view?.teamBrief?.fields??{},inputs=view?.buyerContext?.inputs??{},lines=[];
    if(inputs.budget_cap_cents!=null)lines.push(`Maximum budget: NZ$ ${new Intl.NumberFormat('en-NZ').format(inputs.budget_cap_cents/100)}`);
    if(inputs.min_bedrooms!=null)lines.push(`At least ${inputs.min_bedrooms} bedrooms`);
    if(inputs.max_commute_minutes!=null)lines.push(`Commute within ${inputs.max_commute_minutes} minutes`);
    if(fields.gardenSize)lines.push(({flexible:'Flexible on garden size',small:'A smaller garden',large:'A large garden'})[fields.gardenSize.value]??'Garden preference saved');
    if(fields.budgetFlexibility){
      const value=fields.budgetFlexibility.value==='fixed'?'Budget stays fixed':'Budget can be discussed';
      lines.push(value+(view.facts?.budgetCapCents?'':' · amount still needed'));
    }
    return lines;
  }
  function refresh(view){
    if(boundId!==view.id){
      if(boundId)loungeDrafts.set(boundId,$('lounge-text').value);
      bindingEpoch++;interactionEpoch++;
      boundId=view.id;loungeSignature='';$('lounge-text').value=loungeDrafts.get(view.id)??'';closeRoom();error();controller.bind(view.id);
    }
    const score=view.decision?.support;
    $('focus-score-value').textContent=score==null?'To review':`${score}%`;
    $('focus-score').setAttribute('aria-label',score==null?'Purchase support needs review. Open explanation.':`Purchase support ${score} percent. Conditional score, not a probability. Open explanation.`);
    $('team-brief-summary').textContent=briefLines(view).join(' · ')||'Share your budget, daily routine and must-haves in the conversation.';
    refreshRecipient();renderLounge(view);portraits.refresh();
  }
  function renderLounge(view){
    const messages=view.teamLounge??[],signature=JSON.stringify([view.id,messages]);if(signature===loungeSignature)return;loungeSignature=signature;
    const host=$('lounge-messages'),nearBottom=host.scrollHeight-host.clientHeight-host.scrollTop<40;
    const previous=new Map([...host.children].map(item=>[item.dataset.loungeId,item]));
    const children=messages.map(message=>{
      if(previous.has(message.id))return previous.get(message.id);
      const bubble=node('article',`lounge-message ${message.role}`);bubble.dataset.loungeId=message.id;
      if(message.role==='assistant'){
        const heading=node('div','focus-author');heading.append(portrait(message.authorRoleId),node('strong','',getPersona(message.authorRoleId).name));
        if(message.replyToRoleId)heading.append(node('span','reply-to',`↳ ${getPersona(message.replyToRoleId).name}`));bubble.append(heading);
      }else bubble.append(node('span','lounge-you','You'));
      bubble.append(node('p','',message.text));return bubble;
    });
    if(!children.length)children.push(node('p','lounge-empty','Six personalities. No agenda. Start a moment, or say hello.'));
    for(const child of [...host.children])if(!children.includes(child))child.remove();
    children.forEach((child,index)=>{if(host.children[index]!==child)host.insertBefore(child,host.children[index]??null);});
    if(nearBottom)host.scrollTop=host.scrollHeight;
    $('lounge-moment').textContent=messages.length?'Another tea-room moment ↗':'Start a tea-room moment ↗';
  }
  function stopLounge(){
    const active=loungeSpeakingId!=null||loungeTimer!=null;loungeEpoch++;
    if(loungeTimer!=null)clearTimeout(loungeTimer);loungeTimer=null;loungeSpeakingId=null;
    for(const child of $('lounge-messages').children)child.dataset.speaking='false';
    if(active)onLoungeStop();
  }
  function playLounge(messages,id,binding){
    stopLounge();const token=loungeEpoch,turns=messages.filter(message=>message.role==='assistant'&&ROLE_IDS.includes(message.authorRoleId));let index=0;
    function next(){
      loungeTimer=null;
      if(token!==loungeEpoch||!currentBinding(id,binding)||!dialog.open||dialog.dataset.roomTab!=='tea')return;
      const message=turns[index++];if(!message){stopLounge();return;}
      loungeSpeakingId=message.id;
      for(const child of $('lounge-messages').children)child.dataset.speaking=String(child.dataset.loungeId===message.id);
      onLoungeTurn(message);
      loungeTimer=setTimeout(next,Math.min(12000,Math.max(4500,message.text.length*28)));
    }
    next();
  }
  async function startMeeting(text='',{fromComposer=false}={}){
    if(teamBusy||(!fromComposer&&isBusy()))throw new Error('Please let the current update finish first.');
    const view=getProject();if(!view)return;
    const binding=bindingEpoch,interaction=++interactionEpoch;
    controller.pause('new meeting');closeRoom();error();setTeamBusy(true);
    try{
      await settled();
      if(!currentBinding(view.id,binding)||interaction!==interactionEpoch)return;
      const value=await command('start-meeting',text.trim()?{text:text.trim()}:{},getProject());
      if(currentBinding(view.id,binding)){
        onProject(value);const meeting=value.teamMeetings?.at(-1);
        if(meeting&&currentBinding(view.id,binding)&&interaction===interactionEpoch&&(fromComposer||!$('chat-text').value.trim()))controller.play(meeting.id);
      }
      return value;
    }catch(err){await recover(err,view.id,binding);throw err;}finally{setTeamBusy(false);}
  }
  async function persistPause(){
    const id=getProject()?.id,binding=bindingEpoch,meeting=getProject()?.teamMeetings?.find(item=>item.id===controller.state.meetingId);
    if(!id||meeting?.status!=='running'||pauseSave)return;
    const visibleTurnCount=meeting.turns.length;
    pauseSave=(async()=>{
      try{
        await controller.settled();if(!currentBinding(id,binding))return;
        const latest=await request(`/api/projects/${id}`);if(!currentBinding(id,binding))return;
        const current=latest.teamMeetings?.find(item=>item.id===meeting.id);
        if(!['running','waiting'].includes(current?.status)){onProject(latest);return;}
        // The server may have completed a request after the user took the floor.
        // Save the visible boundary so a reload cannot resurrect that unseen turn.
        const value=await command('pause-meeting',{meetingId:meeting.id,visibleTurnCount},latest);if(currentBinding(id,binding))onProject(value);
      }catch(err){if(err.status!==409)await recover(err,id,binding);}
      finally{pauseSave=null;}
    })();
    return pauseSave;
  }
  function pause(reason='paused'){
    stopLounge();
    interactionEpoch++;if(reason==='navigation')bindingEpoch++;
    const wasActive=controller.state.active;controller.pause(reason);
    // A route may still expose the old home while loading. Playback is local,
    // and restoring a home never autoplays, so navigation needs no late save.
    if(wasActive&&reason!=='navigation')void persistPause();
  }
  async function settled(){await controller.settled();await pauseSave;}
  async function resumeMeeting(meeting){
    if(teamBusy||isBusy()||!getProject())return;const view=getProject(),binding=bindingEpoch,interaction=++interactionEpoch;setTeamBusy(true);error();
    try{
      await pauseSave;
      if(!currentBinding(view.id,binding)||interaction!==interactionEpoch)return;
      const current=getProject()?.teamMeetings?.find(item=>item.id===meeting.id);
      if(!current)return;
      if(current.status==='paused'){
        const value=await command('resume-meeting',{meetingId:meeting.id},getProject());if(!currentBinding(view.id,binding))return;onProject(value);
      }else if(current.status!=='running')return;
      if(currentBinding(view.id,binding)&&interaction===interactionEpoch)controller.play(meeting.id);
    }catch(err){await recover(err,view.id,binding);}finally{setTeamBusy(false);}
  }
  function meetingNode(meeting,retained){
    const active=controller.state.active&&controller.state.meetingId===meeting.id;
    const signature=JSON.stringify([meeting,active]);if(retained?.dataset.contentSignature===signature)return retained;
    const card=node('details','huddle-card');card.dataset.timelineKey=`huddle:${meeting.id}`;card.dataset.contentSignature=signature;
    card.dataset.conversationDetail=`${boundId}:huddle:${meeting.id}`;card.open=retained?.open??meeting.id===getProject()?.teamMeetings?.at(-1)?.id;
    card.dataset.state=active?'running':meeting.status;
    const status=active?`Discussing · ${meeting.turns.length}/3`:meeting.status==='waiting'?'Your turn':meeting.status==='interrupted'?'Brief changed':'Paused';
    const summary=node('summary','huddle-summary'),heading=node('span','huddle-heading');
    heading.append(node('span','huddle-kicker','TEAM HUDDLE'),node('strong','',meeting.topic));
    summary.append(node('span','huddle-symbol','✳'),heading,node('span','huddle-status',status));card.append(summary);
    const participants=node('p','huddle-participants',meeting.participants.map(id=>getPersona(id).name).join(' · '));card.append(participants);
    for(const turn of meeting.turns){
      const row=node('article','huddle-turn'),author=node('button','focus-author');author.type='button';author.setAttribute('aria-label',`Ask ${getPersona(turn.authorRoleId).name}`);
      author.append(portrait(turn.authorRoleId),node('strong','',getPersona(turn.authorRoleId).name));
      if(turn.replyToRoleId)author.append(node('span','reply-to',`↳ ${getPersona(turn.replyToRoleId).name}`));
      author.addEventListener('click',()=>{pause('typing');onSelect(turn.authorRoleId);onConversation();});
      row.append(author,node('p','',turn.text));card.append(row);
    }
    if(meeting.summary||meeting.outcome||meeting.decisionOutcome){
      const result=meeting.outcome??meeting.decisionOutcome??{},outcome=node('section','huddle-outcome');
      outcome.append(node('h4','','Where the team landed'));
      if(meeting.summary)outcome.append(node('p','',meeting.summary));
      if(result.summary&&result.summary!==meeting.summary)outcome.append(node('p','',result.summary));
      const actions=result.nextActions??meeting.nextActions??[];
      if(actions.length){const list=node('ul','');for(const item of actions)list.append(node('li','',typeof item==='string'?item:item.text));outcome.append(list);}
      card.append(outcome);
    }
    const footer=node('div','huddle-footer'),hint=node('span','',active?'Type to join in. The next turn will pause.':meeting.status==='waiting'?'What would you like the team to focus on?':meeting.status==='interrupted'?'This conversation used an earlier brief.':'Continue when you’re ready.');
    const action=node('button','text-button',active?'Pause':['waiting','interrupted'].includes(meeting.status)?'New huddle':'Continue');action.type='button';
    action.addEventListener('click',()=>{if(active)pause();else if(['waiting','interrupted'].includes(meeting.status))void startMeeting(meeting.topic).catch(()=>{});else void resumeMeeting(meeting);});
    footer.append(hint,action);card.append(footer);return card;
  }
  function briefNode(view,retained){
    const brief=view.teamBrief,signature=JSON.stringify([brief,view.facts?.budgetCapCents]);if(retained?.dataset.contentSignature===signature)return retained;
    const card=node('details','brief-card');card.dataset.timelineKey='brief-update';card.dataset.contentSignature=signature;card.open=retained?.open??false;
    const labels={gardenSize:'Garden size',budgetFlexibility:'Budget flexibility',budgetCap:'Maximum purchase budget',commuteDestination:'Commute destination'};
    const summary=node('summary','brief-summary');summary.append(node('span','brief-check','✓'),node('strong','','Brief updated'));
    const changed=brief.lastUpdate?.changedFields??[];if(changed.length)summary.append(node('span','brief-changed',changed.map(key=>labels[key]??key).join(' · ')));card.append(summary);
    for(const line of briefLines(view))card.append(node('p','',line));
    const missing=(brief.lastUpdate?.missing??[]).filter(key=>key!=='budgetCap'||view.facts?.budgetCapCents==null).map(key=>({budgetCap:'maximum purchase budget',commuteDestination:'commute destination'})[key]??key);
    if(missing.length)card.append(node('p','brief-missing',`Still needed: ${missing.join(' and ')}.`));
    card.append(node('small','',view.buyerContext?'Saved buyer preferences · shared across your homes':'Saved for this home · new discussions use this brief'));return card;
  }
  function timelineItems(existing){
    const view=getProject();if(!view)return [];
    const items=(view.teamMeetings??[]).map(meeting=>({at:meeting.createdAt,element:meetingNode(meeting,existing.get(`huddle:${meeting.id}`))}));
    if(view.teamBrief?.lastUpdate)items.push({at:view.teamBrief.lastUpdate.at,element:briefNode(view,existing.get('brief-update'))});
    return items;
  }
  async function sendLounge(text=''){
    if(teamBusy||isBusy()||!getProject())return;
    const id=getProject().id,binding=bindingEpoch,draft=$('lounge-text').value,recipient=selected(),previous=new Set((getProject().teamLounge??[]).map(message=>message.id));stopLounge();error();setTeamBusy(true);
    try{
      const value=await command('lounge-message',{...(text.trim()?{text:text.trim()}:{}),recipient});
      if(currentBinding(id,binding)){
        onProject(value);
        if(text&&$('lounge-text').value===draft){$('lounge-text').value='';loungeDrafts.delete(id);}
        $('lounge-messages').scrollTop=$('lounge-messages').scrollHeight;portraits.refresh();
        playLounge((value.teamLounge??[]).filter(message=>!previous.has(message.id)),id,binding);
      }
    }catch(err){await recover(err,id,binding);}finally{setTeamBusy(false);}
  }
  listen($('open-team-room'),'click',()=>openRoom());
  listen($('focus-score'),'click',onScore);listen($('focus-recipient-open'),'click',()=>openRoom());
  listen($('focus-recipient-clear'),'click',()=>{onSelect('team');refreshRecipient();$('chat-text').focus({preventScroll:true});});
  for(const tab of ['home','tea']){
    listen($(`room-tab-${tab}`),'click',()=>setTab(tab));
    listen($(`room-tab-${tab}`),'keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?'home':event.key==='End'?'tea':tab==='home'?'tea':'home';setTab(next);$(`room-tab-${next}`).focus();}});
  }
  listen($('room-ask'),'click',()=>{closeRoom();onConversation();});
  listen($('room-evidence'),'click',()=>{const id=selected();if(id!=='team'){closeRoom();onEvidence(id);}});
  listen($('room-auto'),'click',()=>{onSelect('team');refreshRecipient();});
  listen($('start-huddle'),'click',()=>void startMeeting().catch(()=>{}));
  listen($('lounge-moment'),'click',()=>void sendLounge());
  listen($('lounge-form'),'submit',event=>{event.preventDefault();if($('lounge-text').value.trim())void sendLounge($('lounge-text').value);});
  listen($('lounge-text'),'input',()=>{stopLounge();if(boundId)loungeDrafts.set(boundId,$('lounge-text').value);});
  listen($('chat-text'),'input',()=>pause('typing'));listen($('chat-text'),'compositionstart',()=>pause('typing'));
  listen(dialog,'close',()=>{stopLounge();onRoomVisibility(false);});
  listen(document,'visibilitychange',()=>{if(document.hidden)pause('hidden');});
  listen(window,'pagehide',()=>pause('page hidden'));
  return {refresh,refreshRecipient,timelineItems,startMeeting,isMeetingRequest,openRoom,closeRoom,pause,settled,
    get signature(){return JSON.stringify(controller.state);},refreshPortraits:portraits.refresh,
    clear(){if(boundId)loungeDrafts.set(boundId,$('lounge-text').value);pause('navigation');boundId=null;loungeSignature='';controller.bind(null);closeRoom();},
    dispose(){stopLounge();disposed=true;controller.dispose();portraits.dispose();for(const off of cleanups)off();}
  };
}
