const CHOICES={
  taskOutcome:['complete','partial','not_completed'],sourceLocated:['yes','no','unsure'],nextStepClear:['yes','no','unsure'],
  additionalValue:['new_info','organisation','change_next_action','none','unsure'],failureCategory:['usability','data_missing','wrong_info','technical','other','none'],
  paymentIntent:['would_not_pay','nzd19','nzd39','nzd79','unsure','skip'],
};
const EVENT_KINDS=new Set(['visit','evidence_viewed','project_reopened','followup_updated','inputs_confirmed']);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function feedbackInput(values,requestId){
  const result={};
  for(const [key,allowed]of Object.entries(CHOICES)){
    if(!allowed.includes(values[key]))throw new Error('Choose an answer for each task question. You can skip the future price question.');
    result[key]=values[key];
  }
  if(typeof values.comment!=='string'||values.comment.length>600)throw new Error('Keep your optional comment to 600 characters.');
  if(!UUID.test(requestId??''))throw new Error('A secure request ID is unavailable. Reload this page before sending feedback.');
  result.comment=values.comment.trim();result.requestId=requestId;return result;
}

export function pilotProcessingText(metadata){
  if(metadata?.byokActive===true)return 'AI source reading uses your OpenAI API key for this browser session. When you send notes or readable extracts, relevant saved extracts, buyer requirements and necessary calculated context may be sent through this Site to OpenAI. Your own OpenAI account is billed; app usage limits still apply. Your key is held in browser memory; this application does not persist it. Original PDFs stay in your browser. AI extracts remain unverified; character conversations are scripted.';
  if(metadata?.processing?.enabled===true){
    const provider=metadata.processing.provider==='OpenAI'?'OpenAI':'the configured AI provider';
    return `AI source reading is enabled. When you send notes or readable extracts, relevant saved extracts, buyer requirements and necessary calculated context may be sent to ${provider} through the operator's API, within usage limits. Original PDFs stay in your browser. Character conversations are scripted; AI extracts remain unverified. You do not need an API key.`;
  }
  return 'AI source reading is not enabled. Saved notes and extracts are not sent to an AI reader. Original PDFs stay in your browser; character conversations are scripted. Scanned-PDF OCR is unavailable. You do not need an API key.';
}

/** Optional research is separate from the home workspace. No raw home content enters research requests. */
export function mountFreePilot({document=globalThis.document,request,getProjectId=()=>null,onStart=()=>{},
  makeId=()=>globalThis.crypto.randomUUID(),now=()=>Date.now(),getByokState=()=>({active:false}),subscribeByok=()=>()=>{},onMetadata=()=>{}}={}){
  const $=id=>document.getElementById(id),dialog=$('pilot-dialog');
  if(!dialog)return {initialize:async()=>{},beforeProjectWrite:async()=>{throw Error('Processing details are unavailable. Reload before sending notes.');},setSession(){},resetSession(){},record:async()=>false,dispose(){}};
  let metadata=null,authenticated=false,sessionKey=null,consent=null,epoch=0,consentPending=false,mutationPending=false;
  let recordingSuspended=false,withdrawalUnconfirmed=false,visited=false,disposed=false,lastFeedback=null,consentKnown=false;
  const cleanups=[];
  function listen(element,type,handler){if(!element)return;element.addEventListener(type,handler);cleanups.push(()=>element.removeEventListener(type,handler));}
  function message(id,text=''){const item=$(id);if(!item)return;item.textContent=text;item.hidden=!text;}
  function renderProcessing(){
    const byokActive=getByokState()?.active===true,value={...metadata,byokActive};
    for(const id of ['pilot-processing','pilot-dialog-processing'])message(id,pilotProcessingText(value));
    message('pilot-processing-inline',byokActive
      ?'Sending notes or readable extracts uses your OpenAI key through this Site. Your OpenAI account is billed. Relevant extracts and necessary buyer context may be sent; original PDFs stay in your browser. Helper replies remain scripted.'
      :metadata?.processing?.enabled===true
      ?"Sending notes or readable extracts may send relevant excerpts and necessary buyer context to OpenAI through the operator's API. Original PDFs stay in your browser. Helper replies remain scripted. Processing details are in Settings."
      :'AI source reading is not enabled. Notes and readable extracts are saved with this home; original PDFs stay in your browser. Character conversations remain scripted.');
  }
  async function beforeProjectWrite(){
    const previouslyEnabled=metadata?.processing?.enabled===true||getByokState()?.active===true;
    const value=await request('/api/pilot');
    if(typeof value?.processing?.enabled!=='boolean')throw Error('Current AI processing details could not be checked. Retry before sending notes.');
    metadata=value;onMetadata(value);renderProcessing();
    const enabled=value.processing.enabled||getByokState()?.active===true;
    if(enabled&&!previouslyEnabled)throw Error('AI source reading is now enabled. Read the updated processing notice, then submit again if you want to send these extracts to OpenAI.');
    const personal=getByokState();
    return {enabled,disclosureVersion:personal?.active===true?'openai-extracts-v1:'+personal.model:value.processing.disclosureVersion};
  }
  function researchOpen(){return metadata?.available===true&&(!Number.isFinite(Date.parse(metadata.endsAt))||Date.parse(metadata.endsAt)>now());}
  function active(){return authenticated&&!recordingSuspended&&researchOpen()&&consent?.accepted===true&&consent.version===metadata.consentVersion&&Number.isFinite(Date.parse(consent.expiresAt))&&Date.parse(consent.expiresAt)>now();}
  function controls(){
    const accepted=active(),available=authenticated&&researchOpen()&&!consentPending&&!mutationPending;
    if(accepted)$('pilot-accept').checked=false;
    $('pilot-choice').hidden=accepted;$('pilot-join').hidden=accepted;
    $('pilot-accept').disabled=!available||accepted;
    $('pilot-join').disabled=!available||accepted||!$('pilot-accept').checked||withdrawalUnconfirmed;
    // Deletion remains reachable even when consent has expired or its status is unknown.
    $('pilot-withdraw').hidden=!authenticated;
    $('pilot-withdraw').disabled=!authenticated||mutationPending||consentPending;
    $('pilot-refresh').disabled=!authenticated||mutationPending||consentPending;
    $('pilot-feedback-fields').disabled=!accepted||mutationPending||consentPending;
    $('pilot-signin').hidden=authenticated;
  }
  function renderConsent(){
    let text='Sign in to choose whether to join the optional research. You can use the workspace without joining.';
    if(authenticated){
      if(consentPending)text='Checking your saved research choice…';
      else if(withdrawalUnconfirmed)text='Research recording is paused on this page. Withdrawal has not been confirmed; retry withdrawal or check its status.';
      else if(active())text=`You joined this research version. Your current agreement expires ${new Date(consent.expiresAt).toLocaleDateString('en-NZ')}. You can withdraw and delete research records at any time.`;
      else if(!researchOpen())text=consent?.accepted===true?'The research test is closed or unavailable. No new research is recorded. You can still withdraw and delete your research records.':'The research test is closed or unavailable. You can still check your research status and use your normal home workspace.';
      else if(consent?.accepted===true)text='Your previous research agreement is no longer active for this version. No new research is recorded. You can still withdraw and delete research records, or explicitly join the current version.';
      else text='You have not joined the current research. No research activity is being recorded on this page. Your home workspace remains available.';
    }
    message('pilot-consent-status',text);controls();
  }
  function clearDraft(){
    for(const key of Object.keys(CHOICES))$(`pilot-${key}`).value=key==='paymentIntent'?'skip':'';
    $('pilot-comment').value='';$('pilot-accept').checked=false;lastFeedback=null;
    message('pilot-feedback-status');message('pilot-error');message('pilot-measurement-status');
  }
  function resetSession(){
    epoch++;authenticated=false;sessionKey=null;consent=null;consentPending=false;mutationPending=false;
    recordingSuspended=true;withdrawalUnconfirmed=false;visited=false;consentKnown=false;clearDraft();renderConsent();
  }
  async function loadConsent(){
    if(!authenticated||disposed){renderConsent();return;}
    const current=++epoch;consentPending=true;recordingSuspended=true;renderConsent();
    try{
      const value=await request('/api/pilot/consent');if(disposed||current!==epoch)return;
      consent=value;consentKnown=true;
      // A failed withdrawal remains paused even if the server still has an agreement.
      if(withdrawalUnconfirmed&&value?.accepted!==true){withdrawalUnconfirmed=false;clearDraft();}
      recordingSuspended=withdrawalUnconfirmed;
      message('pilot-error');
    }catch(error){if(!disposed&&current===epoch)message('pilot-error',`Your research status could not be checked. Research recording is paused. ${error.message}`);}
    finally{if(!disposed&&current===epoch){consentPending=false;renderConsent();if(active()&&!visited){visited=true;void record('visit');}}}
  }
  function setSession(value){
    const next=value?.authenticated===true,key=next?JSON.stringify(value.user??{}):null;
    if(next===authenticated&&key===sessionKey)return;
    resetSession();authenticated=next;sessionKey=key;recordingSuspended=false;renderConsent();
    if(next)void loadConsent();
  }
  async function initialize(){
    try{
      const value=await request('/api/pilot');if(disposed)return;
      if(typeof value?.available!=='boolean'||value?.free!==true||typeof value.consentVersion!=='string')throw new Error('The free research test details could not be read.');
      metadata=value;onMetadata(value);
      const end=Number.isFinite(Date.parse(value.endsAt))?` Test window ends ${new Date(value.endsAt).toLocaleDateString('en-NZ')}.`:'';
      message('pilot-public-status',researchOpen()?`Free to try · No payment details or API key needed. Research participation is optional.${end}`:'The research test is closed. Privacy information, research status and withdrawal remain available. Your normal home workspace can still be used.');
      renderProcessing();
      // Session may have completed while public metadata was loading.
      if(authenticated&&!consentPending&&!consentKnown)await loadConsent();else renderConsent();
      if(active()&&!visited){visited=true;void record('visit');}
    }catch(error){
      if(disposed)return;metadata=null;recordingSuspended=true;
      message('pilot-public-status',`Free test details are unavailable. Your normal home workspace can still be used. ${error.message}`);
      for(const id of ['pilot-processing','pilot-processing-inline','pilot-dialog-processing'])message(id,'Current AI source-reading availability could not be checked. Review Data, privacy & storage before sending notes or extracts.');
      renderConsent();if(authenticated&&!consentPending&&!consentKnown)await loadConsent();
    }
  }
  async function join(event){
    event?.preventDefault();
    if(!authenticated||!researchOpen()||!$('pilot-accept').checked||mutationPending||consentPending||withdrawalUnconfirmed)return;
    const current=++epoch;mutationPending=true;recordingSuspended=true;message('pilot-error');renderConsent();
    try{
      const value=await request('/api/pilot/consent','POST',{accepted:true,version:metadata.consentVersion,choiceToken:consent?.choiceToken});
      if(disposed||current!==epoch)return;
      if(value?.accepted!==true||value.version!==metadata.consentVersion||!Number.isFinite(Date.parse(value.expiresAt))||Date.parse(value.expiresAt)<=now())throw new Error('The saved agreement could not be confirmed. Check research status before trying again.');
      consent=value;consentKnown=true;recordingSuspended=false;$('pilot-accept').checked=false;
      message('pilot-feedback-status','You joined the optional research. You can now give feedback.');
    }catch(error){if(!disposed&&current===epoch)message('pilot-error',`Joining was not confirmed. Your home workspace is unaffected. ${error.message}`);}
    finally{if(!disposed&&current===epoch){mutationPending=false;renderConsent();if(active()&&!visited){visited=true;void record('visit');}}}
  }
  async function withdraw(){
    if(!authenticated||mutationPending||consentPending)return;
    const current=++epoch;mutationPending=true;recordingSuspended=true;withdrawalUnconfirmed=true;message('pilot-error');renderConsent();
    try{
      const value=await request('/api/pilot/consent','DELETE');if(disposed||current!==epoch)return;
      consent={accepted:false,choiceToken:value?.choiceToken};consentKnown=true;withdrawalUnconfirmed=false;visited=false;clearDraft();
      message('pilot-feedback-status','Withdrawal confirmed. Your research records were deleted. Your normal homes, shared preferences and separate operational quota records are kept under their stated storage rules.');
    }catch(error){if(!disposed&&current===epoch)message('pilot-error',`Withdrawal was not confirmed. Recording is paused on this page; retry to request deletion. ${error.message}`);}
    finally{if(!disposed&&current===epoch){mutationPending=false;renderConsent();}}
  }
  async function sendFeedback(event){
    event?.preventDefault();
    if(!active()){renderConsent();message('pilot-error','Your research agreement is not active. Check research status or join the current version before giving feedback.');return;}
    if(mutationPending||consentPending)return;
    let payload;
    try{
      const values=Object.fromEntries(Object.keys(CHOICES).map(key=>[key,$(`pilot-${key}`).value]));values.comment=$('pilot-comment').value;
      const signature=JSON.stringify(values);
      payload=feedbackInput(values,lastFeedback?.signature===signature?lastFeedback.requestId:makeId());
      lastFeedback={signature,requestId:payload.requestId};
    }catch(error){message('pilot-error',error.message);return;}
    const current=epoch;mutationPending=true;message('pilot-error');message('pilot-feedback-status','Sending feedback…');controls();
    try{
      await request('/api/pilot/feedback','POST',payload);if(disposed||current!==epoch)return;
      clearDraft();message('pilot-feedback-status','Feedback saved. Thank you. No payment was taken.');
    }catch(error){if(!disposed&&current===epoch){message('pilot-feedback-status');message('pilot-error',`Feedback was not confirmed as saved. Your answers are kept; retrying the same answers uses the same request ID. ${error.message}`);}}
    finally{if(!disposed&&current===epoch){mutationPending=false;controls();}}
  }
  async function record(kind,projectId){
    if(!active()||disposed||!EVENT_KINDS.has(kind))return false;
    const current=epoch;
    try{
      const requestId=makeId();if(!UUID.test(requestId))return false;
      const payload={kind,requestId};if(UUID.test(projectId??''))payload.projectId=projectId;
      await request('/api/pilot/events','POST',payload);return !disposed&&current===epoch;
    }catch{
      if(!disposed&&current===epoch&&active())message('pilot-measurement-status','Some activity could not be recorded. This does not change your saved home. Activity is an observation, not proof of task completion.');
      return false;
    }
  }
  listen($('pilot-open'),'click',()=>{renderConsent();if(!dialog.open)dialog.showModal();});
  listen($('pilot-start'),'click',()=>{const strip=$('free-pilot');if(strip)strip.open=false;onStart();});
  listen($('pilot-accept'),'change',controls);listen($('pilot-consent-form'),'submit',join);
  listen($('pilot-withdraw'),'click',withdraw);listen($('pilot-refresh'),'click',()=>loadConsent());
  listen($('pilot-feedback-form'),'submit',sendFeedback);listen($('account-signout'),'click',resetSession);
  for(const id of ['open-dossier','view-review','open-support-details'])listen($(id),'click',()=>{void record('evidence_viewed',getProjectId());});
  controls();
  cleanups.push(subscribeByok(()=>{if(!disposed&&metadata)renderProcessing();}));
  return {initialize,beforeProjectWrite,setSession,resetSession,record,dispose(){disposed=true;epoch++;for(const cleanup of cleanups.splice(0))cleanup();}};
}
