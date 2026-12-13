import { API_ORIGIN } from './deployment-config.mjs';
import { createAPIClient } from './api-client.mjs';
import { ahpFailureExplanation } from './ahp-diagnostics.mjs';
import {riskExplanation,riskProbabilityLabel} from './risk-diagnostics.mjs';
import {monteCarloExplanation} from './monte-carlo-diagnostics.mjs';
import {createProblemReport} from './problem-report.mjs';
import {bindPriceInput} from './price-input.mjs';
import {assertProjectView} from './view-contract.mjs';
import {createWorkroom,renderWelcomeTeam} from './ui/workroom.mjs';
import {getPersona} from './ui/persona-copy.mjs';
import {ROLE_IDS} from './ui/agent-state.mjs';
import {initAppearanceHost} from './ui/appearance-host.mjs';
import {mountDecisionWorkspace,conversationScrollTop,createConversationDrafts} from './ui/decision-workspace.mjs';
import {getRecordedDiscussion} from './ui/team-context.mjs';
import {conversationFeedback} from './ui/conversation-feedback.mjs';
import {createRecipientContext,recipientName,suggestedQuestions,fillSuggestedDraft,messagePresentation,reviewPresentation,topicEvidence} from './ui/colleague-chat.mjs';
import {mountDialogHost} from './ui/dialog-host.mjs';
import {createReportLayout} from './ui/report-layout.mjs';
import {createTeamChatFeed} from './ui/team-chat-feed.mjs';
import {mountFocusChat,portrait} from './ui/focus-chat.mjs';
import {renderRoleBrief} from './ui/dossier.mjs';
import {mountPropertyWorkspace} from './ui/property-workspace.mjs';
import {readDocumentInput,clearDocumentReadCache} from './ui/document-reader.mjs';
import {createVoiceInput} from './ui/voice-input.mjs';
import {renderEvidenceUpdate} from './ui/evidence-update.mjs';
import {mountFreePilot} from './ui/pilot.mjs';
import {createByokSession,mountByok} from './ui/byok.mjs';
import { mountGuest, restoreGuest } from './ui/guest.mjs';
initAppearanceHost();
mountGuest(document);
let pilot=null;
const byokSession=createByokSession();
const apiFetch = createAPIClient({ apiOrigin: API_ORIGIN,getByokKey:byokSession.getRequestKey,getByokState:byokSession.getState,
  beforeProjectWrite:()=>{if(typeof pilot?.beforeProjectWrite!=='function')throw new Error('The source-processing notice is not ready. Try again after it loads.');return pilot.beforeProjectWrite();},
  onUnauthorized:()=>byokSession.setSession({authenticated:false}) });
let dataNotice='Only the property address and geometry go to public data providers. Your signed-in account keeps up to two homes with separate conversations and evidence, plus shared buyer preferences. Saved homes remain until you delete them. Original documents stay in your browser; readable extracts are saved with the selected home. Scanned pages need OCR, which is not configured. Voice dictation is optional and may use your browser’s speech service; review the draft before sending.';
const $ = id => document.getElementById(id);
let draftStorage;try{draftStorage=globalThis.sessionStorage;}catch{}
const conversationDrafts=createConversationDrafts({storage:draftStorage});
const recipientContext=createRecipientContext();
const conversationDisclosures=new Map();
const teamChatFeed=createTeamChatFeed();
const workspace=mountDecisionWorkspace({composer:$('chat-text'),thread:$('chat-messages')});
const dialogHost=mountDialogHost();
const reportLayout=createReportLayout({dialog:$('detail-dialog'),content:$('detail-content'),heading:$('detail-heading')});
let renderedConversation='',renderedConversationProject=null,followNextReply=false;
let priceDraft=null,problemDraftInitialized=false,conversationContext={},sendingMessage=false;
const entryPrice=bindPriceInput($('expected-price'),{onError:message=>errorAt('entry-error',message),onValid:()=>errorAt('entry-error')});
const editPrice=bindPriceInput($('new-price'),{onError:message=>errorAt('price-error',message),onValid:()=>errorAt('price-error')});
if (API_ORIGIN) {
  $('about-app').textContent = 'NZ Home Decision Platform 18 keeps up to two homes with shared buyer preferences. Saved inputs use deterministic calculations; character conversations are scripted. Public data checks require configured sources and usage limits. Source reading requires a configured provider and usage budgets. Scanned-PDF OCR is unavailable.';
  $('about-data').textContent = dataNotice;
}
const money = cents => new Intl.NumberFormat('en-NZ', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(cents / 100);
const dateLabel = value => new Intl.DateTimeFormat('en-NZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Pacific/Auckland' }).format(new Date(value));
const dateOnly = value => new Intl.DateTimeFormat('en-NZ', { dateStyle: 'medium', timeZone: 'Pacific/Auckland' }).format(new Date(value));
let project = null;
let busy = false;
let researching = false;
let researchProjectId = null;
let detailView = 'support';
let analysisTimer = null;
const analysisStarts=new Set(),analysisErrors=new Map();
const analysisPolls=new Set();
let researchPollingId = null;
const researchRequests=new Set();
let addressTimer=null,addressController=null,addressGeneration=0,addressOptions=[],activeAddress=-1;
let addressComposing=false,runtimeMode=null;
let routeGeneration=0;
let documentReadController=null,documentReadEpoch=0,createAttempt=null;
const workroom=createWorkroom({team:$('idg-team'),guide:$('idg-guide'),summary:$('idg-team-summary'),isVisible:()=>$('team-room-dialog').open&&!document.hidden,onConversation:openConversation,onDetails:openRoleAnalysis,onSelect:selectConversationRecipient,onContext:updateConversationFeedback,onDialogue:receiveTeamDialogue,onTeaBreak:()=>focusChat.openRoom('tea')});
const focusChat=mountFocusChat({getProject:()=>project,request:api,onProject:showProject,onTimeline:()=>{if(project)renderConversation();},
  onSelect:roleId=>workroom.select(roleId),getRecipient:()=>workroom.getSelectedRole(),onConversation:openConversation,
  onEvidence:openRoleAnalysis,onScore:supportDetails,onError:message=>errorAt('chat-error',message),isBusy:()=>busy,onRoomVisibility:visible=>{if(visible&&project)workroom.update(project);else workroom.pause();},
  onLoungeTurn:message=>workroom.respond({roleId:message.authorRoleId,kind:'reply',text:message.text,allowEmptyComposer:true}),onLoungeStop:()=>workroom.stopSpeaking()});
document.addEventListener('visibilitychange',()=>{if(project&&$('team-room-dialog').open&&!document.hidden)workroom.update(project);else workroom.pause();});
const propertyWorkspace=mountPropertyWorkspace({getProject:()=>project,getNavigationVersion:()=>routeGeneration,request:api,onProject:showProject,
  onOpenProject:value=>{showProject(value);void pilot?.record('project_reopened',value.id);void initialResearch();scheduleAnalysis();},
  onNewHome:()=>{history.pushState(null,'',location.pathname+location.search);showEntry();$('property-address').focus();},
  onBeforeNavigate:()=>{focusChat.pause('navigation');cancelActiveInput();},
  onDeleted:id=>{clearDocumentReadCache(id);conversationDrafts.save(id,'');if(project?.id===id){cancelActiveInput();history.pushState(null,'',location.pathname+location.search);showEntry();}},
  onAccountChange:()=>{cancelActiveInput();clearDocumentReadCache();},
  onAction:item=>{if(project?.id!==item.projectId||busy)return;if(item.action==='upload'){$('document-status').textContent=`Upload ${item.documentType??'evidence'} for ${project.address}. Readable text is saved with this home.`;$('document-status').hidden=false;$('document-file').click();}else supportDetails();},onError:message=>errorAt('app-error',message),
  hasLegacySession:apiFetch.hasLegacySession,forgetLegacySession:apiFetch.forgetLegacySession,isBusy:()=>busy});
const voice=createVoiceInput({getProjectId:()=>project?.id,getDraft:()=>$('chat-text').value,
  setDraft:text=>{$('chat-text').value=text;$('chat-text').dispatchEvent(new Event('input',{bubbles:true}));workspace.resizeComposer();},
  onState:({state,message})=>{$('voice-chat').dataset.state=state;$('voice-chat').setAttribute('aria-pressed',String(state==='listening'));$('voice-chat').setAttribute('aria-label',state==='listening'?'Stop dictation':'Use voice to write a draft');$('voice-status').textContent=message;$('voice-status').hidden=!message;workspace.refresh();}});
async function refreshByokProjectView(){
  const id=project?.id,navigation=routeGeneration,connectionRevision=byokSession.getState().revision;if(!id)return;
  const value=await api(`/api/projects/${id}`);
  if(project?.id===id&&routeGeneration===navigation&&byokSession.getState().revision===connectionRevision)showProject(value);
}
const byokUI=mountByok({session:byokSession,onEnabled:refreshByokProjectView,onDisconnected:refreshByokProjectView});
pilot=mountFreePilot({request:api,getProjectId:()=>project?.id,getByokState:byokSession.getState,subscribeByok:byokSession.subscribe,
  onMetadata:value=>byokSession.setOptions(value?.apiOptions),onStart:()=>{closeDialog('about-dialog');if(project){openConversation();return;}(propertyWorkspace.canWrite()?$('property-address'):$('guest-start')).focus();}});
void pilot.initialize();
function cancelActiveInput(){documentReadEpoch++;documentReadController?.abort();documentReadController=null;voice.cancel();$('voice-status').hidden=true;$('document-status').hidden=true;$('voice-chat').dataset.state='idle';}
const welcomeTeam=renderWelcomeTeam($('idg-welcome-team'),{onDialogue:receiveTeamDialogue});
window.addEventListener('pagehide',event=>{byokSession.disconnect();cancelActiveInput();if(project)conversationDrafts.save(project.id,$('chat-text').value);if(event.persisted){workroom.pause();welcomeTeam.pause();}else{byokUI.dispose();pilot?.dispose();voice.destroy();propertyWorkspace.dispose();focusChat.dispose();workroom.dispose();welcomeTeam.dispose();workspace.dispose();dialogHost.dispose();}});
window.addEventListener('pageshow',event=>{if(event.persisted){workspace.refresh();if(project)workroom.update(project);syncConsumerWelcome();}});
function syncConsumerWelcome(){
  if($('consumer-team')?.open&&!document.hidden)welcomeTeam.start();
  else welcomeTeam.pause();
}
$('consumer-team')?.addEventListener('toggle',syncConsumerWelcome);
document.addEventListener('visibilitychange',syncConsumerWelcome);
$('consumer-notes')?.addEventListener('toggle',()=>{if(!$('consumer-notes').open)voice.cancel();workspace.refresh();});
const states = { provisional: 'Provisional', insufficient: 'Needs evidence', clarification: 'Clarify budget', over_budget: 'Over budget', needs_review: 'Needs review', conflict: 'Review inputs', finance_hold: 'Finance limit',not_for_sale:'Listing inactive',hard_constraint:'Requirement not met',constraint_unknown:'Check requirements' };
const explanations = {
  hard_constraint:'This home does not meet at least one of your hard requirements. Review the requirement and its source below; a higher preference score cannot override it.',
  constraint_unknown:'Evidence is missing for at least one of your hard requirements. The requirement remains unknown until the necessary information is available.',
  not_for_sale:'The checked agency page is marked sold or withdrawn. Confirm a current active listing before proceeding. Existing evidence and your preferences are retained.',
  provisional: 'This is a weighted utility under the supplied inputs, price and priorities. It uses disclosed product rules that have not been calibrated against buyer outcomes. It is not a probability of a successful purchase or appreciation.',
  insufficient: 'Share a clear maximum purchase budget plus brief household finances, a bedroom requirement or a viewing impression for an initial personalised estimate. Chat can guide you through missing financial inputs. Current address, parcel and flood checks are required. Your notes and documents update the evidence as they arrive.',
  clarification: 'A budget range or unclear amount needs clarification. State one maximum purchase budget to continue.',
  over_budget: 'The expected purchase price exceeds your stated maximum purchase budget. A high preference score cannot override this constraint.',
  needs_review: 'A reported issue or public map screening flag needs independent review. It is not a confirmed diagnosis, and an encouraging viewing note cannot clear it.',
  conflict: 'Some current sources disagree about an input. The conflicting value is excluded and purchase support is paused. Review the quoted evidence; you can withdraw an incorrect document in chat.',
  finance_hold: 'A financial input needs clarification, exceeds a reported loan limit or produces negative monthly cash flow. Review the quoted inputs and constraints below; a preference score cannot override them.',
};

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}
function closeAddressSuggestions() {
  clearTimeout(addressTimer);addressController?.abort();addressGeneration++;addressOptions=[];activeAddress=-1;
  $('address-popover').hidden=true;$('property-address').setAttribute('aria-expanded','false');$('property-address').removeAttribute('aria-activedescendant');
}
function highlightAddress(index) {
  activeAddress=index;
  for (const [i,option] of [...$('address-options').children].entries()) option.setAttribute('aria-selected',String(i===index));
  const selected=$('address-options').children[index];
  if(selected){$('property-address').setAttribute('aria-activedescendant',selected.id);selected.scrollIntoView({block:'nearest'});}
  else $('property-address').removeAttribute('aria-activedescendant');
}
function chooseAddress(index) {
  const selected=addressOptions[index];if(!selected)return;
  $('property-address').value=selected.address;closeAddressSuggestions();$('property-address').focus();
}
async function loadAddressSuggestions(generation) {
  const query=$('property-address').value.trim();
  if(generation!==addressGeneration || $('entry').hidden || document.activeElement!==$('property-address'))return;
  addressController=new AbortController();
  $('address-options').replaceChildren();$('address-status').textContent=['fixture','ui-fixture'].includes(runtimeMode)?'Finding sample addresses…':'Finding official Auckland addresses…';$('address-popover').hidden=false;$('property-address').setAttribute('aria-expanded','true');
  try {
    const response=await apiFetch(`/api/addresses?q=${encodeURIComponent(query)}`,{signal:AbortSignal.any([addressController.signal,AbortSignal.timeout(5000)])});
    const result=await response.json();
    if(!response.ok){const error=new Error(result?.error??'');error.code=result?.code;throw error;}
    if(generation!==addressGeneration || $('entry').hidden || document.activeElement!==$('property-address'))return;
    if(!Array.isArray(result.suggestions)||result.suggestions.some(s=>!s||typeof s.address!=='string'||!s.address.trim()))throw new Error('Invalid suggestions');
    addressOptions=result.suggestions;activeAddress=-1;
    $('address-status').textContent=result.state==='ready'&&addressOptions.length?(['fixture','ui-fixture'].includes(runtimeMode)||result.fixture===true?'Fictional test addresses · Choose an address':'LINZ · Choose an address'):(typeof result.message==='string'?result.message:'No matching suggestions. Enter the full address manually.');
    for(const [index,candidate] of addressOptions.entries()) {
      const option=node('li','',candidate.address);option.id=`address-option-${generation}-${index}`;option.setAttribute('role','option');option.setAttribute('aria-selected','false');
      option.addEventListener('pointerdown',event=>event.preventDefault());option.addEventListener('click',()=>chooseAddress(index));$('address-options').append(option);
    }
  } catch(error) { if(error.name!=='AbortError' && generation===addressGeneration)$('address-status').textContent=error.code==='resource_not_configured'?'Address search is not configured for this site. Enter the full address manually.':error.code==='resource_limit'?'Address search has reached its usage limit. Try later or enter the full address manually.':'Suggestions are temporarily unavailable. Enter the full address manually.'; }
}
function queueAddressSuggestions() {
  closeAddressSuggestions();
  const query=$('property-address').value.trim();
  if(addressComposing||query.length<2 || !/^\d/.test(query) || $('entry').hidden)return;
  if(!/\p{L}/u.test(query)){$('address-options').replaceChildren();$('address-status').textContent='Add the road name to search for a property address.';$('address-popover').hidden=false;$('property-address').setAttribute('aria-expanded','true');return;}
  const generation=addressGeneration;addressTimer=setTimeout(()=>void loadAddressSuggestions(generation),280);
}
$('property-address').addEventListener('input',event=>{if(!event.isComposing)queueAddressSuggestions();});
$('property-address').addEventListener('compositionstart',()=>{addressComposing=true;closeAddressSuggestions();});
$('property-address').addEventListener('compositionend',()=>{addressComposing=false;queueAddressSuggestions();});
$('property-address').addEventListener('focus',()=>{if($('address-popover').hidden)queueAddressSuggestions();});
$('property-address').addEventListener('blur',closeAddressSuggestions);
$('property-address').addEventListener('keydown',event=>{
  if(event.isComposing)return;
  if(event.key==='Escape') {closeAddressSuggestions();return;}
  if(event.key==='Tab') {closeAddressSuggestions();return;}
  if($('address-popover').hidden || !addressOptions.length)return;
  if(event.key==='ArrowDown' || event.key==='ArrowUp') {event.preventDefault();const down=event.key==='ArrowDown';highlightAddress(activeAddress<0?(down?0:addressOptions.length-1):(activeAddress+(down?1:-1)+addressOptions.length)%addressOptions.length);}
  if(event.key==='Enter' && activeAddress>=0) {event.preventDefault();chooseAddress(activeAddress);}
});
function errorAt(id, message = '') {
  $(id).textContent = message; $(id).hidden = !message;
  if(id==='chat-error')updateConversationFeedback();
  if (id === 'app-error' && message) {
    const button = node('button', 'text-button', 'Create problem report');
    button.type = 'button'; button.setAttribute('aria-label', 'Create problem report from error');
    button.addEventListener('click', openProblemReport);
    $(id).append(node('br'), button);
  }
}
function openProblemReport() {
  if (!problemDraftInitialized) { $('problem-text').value = createProblemReport({
    mode: API_ORIGIN ? 'online' : 'local',
    versions: { application: new URL(import.meta.url).searchParams.get('v'),
      rules: project?.decision?.rulesVersion, analysis: project?.analysis?.version },
  }); problemDraftInitialized=true; }
  for (const id of ['about-dialog', 'detail-dialog', 'chat-dialog']) closeDialog(id);
  $('problem-status').textContent = 'Local draft. Submission status: not sent.';
  openDialog('problem-dialog'); $('problem-text').focus();
}
function openDialog(id) { if (!$(id).open) $(id).showModal(); }
function closeDialog(id) { if ($(id).open) $(id).close(); }
function updateConversationFeedback(context=conversationContext) {
  conversationContext=context;
  const status=conversationFeedback({project,editing:context.composerEditing,sending:sendingMessage,busy,
    error:!$('chat-error').hidden,quiet:context.quiet,fixture:runtimeMode==='ui-fixture'});
  const label=$('conversation-status'),host=label?.parentElement;if(!label)return;
  if(label.textContent!==status.text)label.textContent=status.text;
  if(host.dataset.state!==status.state)host.dataset.state=status.state;
  host.title=status.text;
}
function selectConversationRecipient({roleId}) {
  recipientContext.select(roleId,project?.messages??[]);
  renderConversationRecipient(roleId);
  focusChat.refreshRecipient();
}
function renderConversationRecipient(roleId=workroom.getSelectedRole()) {
  recipientContext.select(roleId,project?.messages??[]);
  const name=recipientName(roleId),auto=roleId==='team';
  $('chat-recipient').value=roleId;
  $('chat-heading').textContent=auto?'Notes for this home':`Notes with ${name}`;
  $('chat-text').placeholder=auto?'Add a viewing note or paste an extract…':`Add a note for ${name}…`;
  $('chat-text').setAttribute('aria-label',auto?'Notes for this home':`Note for ${name}`);
  $('chat-evidence').hidden=auto;
  $('chat-evidence').setAttribute('aria-label',`View ${name}’s evidence`);
  renderSuggestions(roleId);
}
function renderSuggestions(roleId=workroom.getSelectedRole()) {
  const host=$('chat-suggestions');
  const hidden=Boolean($('chat-text').value.trim())||sendingMessage;
  if(host.hidden===hidden&&host.dataset.recipient===roleId)return;
  const thread=$('chat-messages'),before={top:thread.scrollTop,height:thread.scrollHeight,clientHeight:thread.clientHeight};
  host.hidden=hidden;
  if(host.dataset.recipient!==roleId){
    host.dataset.recipient=roleId;host.replaceChildren();
    for(const question of suggestedQuestions(roleId)){
      const button=node('button','',question);button.type='button';
      button.addEventListener('click',()=>fillConversationDraft(question));host.append(button);
    }
  }
  thread.scrollTop=conversationScrollTop(before,{height:thread.scrollHeight,clientHeight:thread.clientHeight});
  $('chat-latest').hidden=thread.scrollHeight-thread.clientHeight-thread.scrollTop<=32;
}
function fillConversationDraft(question) {
  const input=$('chat-text');input.value=fillSuggestedDraft(input.value,question);
  input.dispatchEvent(new Event('input',{bubbles:true}));input.focus({preventScroll:true});workspace.resizeComposer();
}
function currentReviewState() {
  const view=workroom.reportStatus()==='stale'&&['complete','partial'].includes(project?.analysis?.state)
    ?{...project,analysis:{...project.analysis,state:'stale'}}:project;
  return reviewPresentation(view,{starting:analysisStarts.has(project?.id),error:analysisErrors.get(project?.id)});
}
function renderReviewState() {
  if(!project)return;
  const state=currentReviewState();$('review-status').textContent=state.label;
  $('review-status').dataset.state=state.key;$('view-review').setAttribute('aria-busy',String(Boolean(state.pending)));
}
function setBusy(value) {
  busy = value;
  document.body.dataset.busy=String(value);
  workroom.refreshMotion();
  for (const id of ['entry-submit', 'chat-send', 'attach-chat', 'price-save', 'open-price', 'go-home', 'focus-back-home', 'confirm-delete']) $(id).disabled = value;
  $('chat-send').textContent = value ? '···' : '↑';
  $('chat-send').setAttribute('aria-label',value?(sendingMessage?'Sending message':'Updating home'):'Send message');
  renderSuggestions();renderReviewState();updateConversationFeedback();
  $('entry-submit').setAttribute('aria-busy',String(value));
  $('entry-submit-label').textContent=value&&!$('entry').hidden?'Checking this home…':['fixture','ui-fixture'].includes(runtimeMode)?'Check a sample home':'Check this home';
  propertyWorkspace.syncAccess();
}
async function api(path, method = 'GET', data, {timeoutMs=30000,signal,legacyConsent=false}={}) {
  const deadline=timeoutMs?new AbortController():null;
  const timer=deadline?setTimeout(()=>deadline.abort(),timeoutMs):null;
  try {
    const response = await apiFetch(path, { method, legacyConsent,headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined,
      signal:deadline&&signal?AbortSignal.any([deadline.signal,signal]):deadline?.signal??signal });
    let value;try{value=await response.json();}catch{throw new Error('The service returned an unreadable response. Your entries are kept. Try again.');}
    if (!response.ok) { const error = new Error(value?.error ?? 'This request could not be completed.'); error.status = response.status; throw error; }
    if(path==='/api/session'){byokSession.setSession(value);pilot?.setSession(value);}
    if(method==='POST'&&/^\/api\/projects\/[a-f0-9-]{36}\/follow-ups\//.test(path))void pilot?.record('followup_updated',value?.id);
    if(method==='POST'&&/^\/api\/projects\/[a-f0-9-]{36}\/input-candidates\//.test(path)&&data?.action==='confirm')void pilot?.record('inputs_confirmed',value?.id);
    return value;
  } catch(error) {
    if(deadline?.signal.aborted){const timedOut=new Error(method==='POST'?'The response timed out; saving may have completed. Check your saved homes before trying again.':'The service took too long. Your entries are kept. Try again.');timedOut.name='TimeoutError';throw timedOut;}
    if(error instanceof TypeError)throw new Error('The service is unavailable. Your draft is kept. Check your connection and try again.');
    throw error;
  } finally {if(timer)clearTimeout(timer);}
}
function priceValue(raw) {
  const value = raw.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value)) throw new Error('Enter a price such as 920,000.');
  const cents = Math.round(Number(value.replace(/,/g, '')) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 10_000_000_000) throw new Error('Enter a positive purchase price up to NZ$100 million.');
  return cents;
}
function metric(id, value) {
  const element = $(id);
  element.replaceChildren(document.createTextNode(value == null ? '—' : String(value)));
  element.classList.toggle('is-unavailable', value == null);
  if (value != null) element.append(node('span', 'percent', '%'));
}
function syncReaderNotices(){
  if(runtimeMode!=='public-data'||!project)return;
  const configured=project.readerConfigured===true;
  dataNotice='Your signed-in account keeps up to two homes, their conversations and readable extracts until deletion; buyer preferences are shared. Original PDFs are not uploaded. '+(configured?'Relevant saved source extracts, buyer requirements and calculated context may be sent to the configured AI reader, subject to configured budgets. Its selected statements remain unreviewed; exact quotation checks do not establish independent verification.':'Source reading is not configured for this view. Saved notes, documents and proposed offers are not sent to an AI reader.')+' Public agency checks receive property address and geometry. Voice dictation may use your browser speech service. Character conversations and huddles use scripts. Deleting a home retains shared preferences and account usage totals.';
  $('runtime-notice').hidden=false;$('runtime-notice').textContent=configured?'Saved inputs use deterministic calculations. Configured source reading is subject to usage budgets; source quotations remain unverified. Character conversations are scripted. Scanned-PDF OCR is unavailable.':'Saved inputs use deterministic calculations. Source reading is not configured. Character conversations are scripted. Scanned-PDF OCR is unavailable.';
  $('about-data').textContent=dataNotice;$('chat-processing-notice').textContent=configured?'Send saves your input and may recalculate and read relevant sources using the configured AI reader. Colleague replies and huddles remain scripted.':'Send saves your input and may recalculate. Colleague replies and huddles are scripted; source reading is not configured.';
  $('about-app').textContent='NZ Home Decision Platform 18 keeps up to two homes with shared preferences, saved evidence and change history. Calculations use deterministic rules. '+(configured?'Configured source reading selects unreviewed exact-source extracts within usage limits.':'An AI source reader is not configured for this view.')+' Missing records and professional checks remain unknown; character conversations are scripted.';
}
function renderProject() {
  if (!project) return;
  document.body.dataset.page='decision';
  welcomeTeam.pause();
  researching=researchRequests.has(project.id);researchProjectId=researching?project.id:null;
  document.body.dataset.researchBusy=String(researching||project.research?.state==='running');
  $('entry').hidden = true;
  $('decision-page').hidden = false;
  $('current-address').textContent = project.address;
  const listing=project.research?.listing,checking=researching && researchProjectId===project.id || project.research?.state==='running';
  const freshListing=listing?.checkedAt && Date.now()-Date.parse(listing.checkedAt)>=0 && Date.now()-Date.parse(listing.checkedAt)<86400000;
  const listingState=freshListing?listing.state:checking?'checking':'unknown';
  $('listing-status').hidden=project.synthetic;$('listing-status').dataset.state=listingState;
  $('listing-status').textContent=({for_sale:'Listed for sale',sold:'Listing marked sold',withdrawn:'Listing withdrawn',checking:'Checking listing availability…'})[listingState]??(project.research?.state==='ambiguous'?'Confirm address to check availability':project.research?.state==='unmatched'?'Check address to verify availability':'Listing availability unverified');
  $('current-price').textContent = `NZ$ ${money(project.priceCents)}`;
  $('open-about').textContent = 'Settings';
  const d = project.decision;
  metric('support-value', d.support);
  metric('completeness-value', d.completeness);
  $('support-status').textContent = states[d.state];
  if (d.state === 'insufficient' && project.research?.state === 'ambiguous') $('support-status').textContent = 'Confirm address';
  if (d.state === 'insufficient' && project.research?.state === 'unmatched') $('support-status').textContent = 'Check address';
  if (['insufficient','provisional'].includes(d.state)) {
    if (checking) $('support-status').textContent = 'Checking sources…';
    else if (['queued','running'].includes(project.analysis?.state)) $('support-status').textContent = 'Analyzing…';
  }
  $('support-status').classList.toggle('is-paused', d.state !== 'provisional');
  $('coverage-caption').textContent=checking?'Coverage by area · Checking sources…':!project.synthetic && ['unavailable','unmatched','interrupted'].includes(project.research?.state)?'Coverage by area · Check public sources':'Coverage by area';
  $('completeness-track').setAttribute('aria-valuenow', d.completeness);
  $('completeness-track').firstElementChild.style.width = `${d.completeness}%`;
  $('share-track').replaceChildren();
  $('share-track').setAttribute('aria-label', `Analysis shares: ${d.areas.map(a => `${a.label} ${a.share}%`).join(', ')}`);
  for (const area of d.areas) {
    const segment = node('span'); segment.style.width = `${area.share}%`; segment.setAttribute('aria-hidden', 'true'); $('share-track').append(segment);
    // Keep native dialog invokers connected across asynchronous project renders.
    // Share and coverage are separate controls even when they open the same area.
    const areaId=area.id;
    let row=Array.from($('share-rows').children).find(button=>button.dataset.area===areaId);
    if(!row){row=node('button','area-row');row.type='button';row.dataset.area=areaId;row.addEventListener('click',()=>areaDetails(areaId));$('share-rows').append(row);}
    row.setAttribute('aria-label', `Inspect ${area.label} analysis, ${area.share} percent, read only`);
    row.replaceChildren(node('span', 'area-label', area.label), node('span', 'area-number', `${area.share}%`));
    let coverage=Array.from($('coverage-rows').children).find(button=>button.dataset.area===areaId);
    if(!coverage){coverage=node('button','area-row coverage-row');coverage.type='button';coverage.dataset.area=areaId;coverage.addEventListener('click',()=>areaDetails(areaId));$('coverage-rows').append(coverage);}
    coverage.setAttribute('aria-label', `Inspect ${area.label} evidence coverage, ${Math.round(area.coverage)} percent`);
    const track = node('span', 'mini-track'); track.setAttribute('aria-hidden', 'true');
    const fill = node('span'); fill.style.width = `${area.coverage}%`; track.append(fill);
    coverage.replaceChildren(node('span', 'area-label', area.label), track, node('span', 'area-number', `${Math.round(area.coverage)}%`));
  }
  workroom.update(project);
  focusChat.refresh(project);
  propertyWorkspace.refresh(project);
  renderConversation();renderConversationRecipient();renderReviewState();
  workspace.refresh();
}
function showProject(value, updateHash = true) {
  assertProjectView(value);
  if (project?.id===value.id && value.revision<project.revision) return;
  if(project?.id===value.id&&(value.buyerVersion??0)<(project.buyerVersion??0))return;
  const homeChanged=project?.id!==value.id;
  if(homeChanged){
    if($('consumer-notes'))$('consumer-notes').open=false;
    routeGeneration++;cancelActiveInput();
    if(project)conversationDrafts.save(project.id,$('chat-text').value);
    $('chat-text').value=conversationDrafts.read(value.id);
    recipientContext.bind(value.id);
  }
  project = value;syncReaderNotices();
  if (updateHash && location.hash !== `#/project/${project.id}`) history.pushState(null, '', `#/project/${project.id}`);
  errorAt('app-error');
  renderProject();
  if(homeChanged){document.querySelector('.consumer-workspace-heading h1')?.focus({preventScroll:true});window.scrollTo(0,0);}
}
function showEntry() {
  routeGeneration++;cancelActiveInput();focusChat.clear();workroom.clear();
  if(project)conversationDrafts.save(project.id,$('chat-text').value);
  $('chat-text').value='';document.body.dataset.page='entry';
  project = null;document.body.dataset.researchBusy='false';
  propertyWorkspace.refresh(null);
  recipientContext.bind(null);
  closeAddressSuggestions();
  $('property-address').value='';entryPrice.reset('');errorAt('entry-error');
  if ($('entry-test-notice').dataset?.transferred) {
    delete $('entry-test-notice').dataset.transferred;
    $('entry-test-notice').textContent='Free checklist · AI document reading is optional.';
  }
  $('entry').hidden = false;
  $('decision-page').hidden = true;
  $('open-about').textContent = 'Settings';
  for (const dialog of document.querySelectorAll('dialog[open]')) {
    if (dialog.id !== 'guest-dialog' && dialog.id !== 'sample-dialog') dialog.close();
  }
  syncConsumerWelcome();
}
async function route() {
  focusChat.pause('navigation');
  const generation=++routeGeneration;
  const match = location.hash.match(/^#\/project\/([a-f0-9-]{36})$/);
  if (!match) return showEntry();
  try { const value=await api(`/api/projects/${match[1]}`);if(generation!==routeGeneration||location.hash!==`#/project/${match[1]}`)return;showProject(value,false);void pilot?.record('project_reopened',value.id); void initialResearch(); scheduleAnalysis(); }
  catch (error) { if(generation===routeGeneration){showEntry(); errorAt('app-error', error.message);} }
}
function renderConversation() {
  const recordedDiscussion=getRecordedDiscussion(project);
  const moments=teamChatFeed.entries(project.id);
  const signature=JSON.stringify([project.id,project.messages,recordedDiscussion,moments,project.teamMeetings,project.teamBrief,project.latestEvidenceDelta,focusChat.signature]);
  if(signature===renderedConversation)return;
  const thread=$('chat-messages'),before={top:thread.scrollTop,height:thread.scrollHeight,clientHeight:thread.clientHeight};
  for(const detail of thread.querySelectorAll('details[data-conversation-detail]'))conversationDisclosures.set(detail.dataset.conversationDetail,detail.open);
  const changedProject=renderedConversationProject!==project.id;
  renderedConversationProject=project.id;renderedConversation=signature;
  const existing=new Map([...thread.children].map(child=>[child.dataset.timelineKey,child]));
  const next=[];
  if (!project.messages.length&&!moments.length) {
    const welcome=existing.get('welcome')??node('p','chat-welcome','Add a viewing note, a question to follow up, or a readable document.');
    welcome.dataset.timelineKey='welcome';next.push(welcome);
  }
  const timeline=[];
  for (const message of project.messages) {
    if(['meeting','brief-update'].includes(message.messageKind))continue;
    const key=`message:${message.id}`,contentSignature=JSON.stringify(message),retained=existing.get(key);
    if(retained?.dataset.contentSignature===contentSignature){timeline.push({at:message.at,element:retained});continue;}
    const display=messagePresentation(message),bubble = node('div', `chat-message ${message.role}${display.isStatus?' analysis-status':''}`);
    bubble.dataset.timelineKey=key;bubble.dataset.contentSignature=contentSignature;
    bubble.dataset.messageId=message.id;
    if(message.role==='assistant'){
      const author=node('div','focus-author');
      if(ROLE_IDS.includes(display.authorRoleId))author.append(portrait(display.authorRoleId));
      author.append(node('span','idg-message-author',display.isStatus?`${display.author} · Review update`:display.author));
      const replyTo=display.replyTo??(display.replyToMessageId&&project.messages.find(item=>item.id===display.replyToMessageId)?.role==='user'?'you':null);
      if(replyTo){const relation=node('span','reply-to',`↳ ${replyTo}`);relation.setAttribute('aria-label',`Replying to ${replyTo}`);author.append(relation);}
      if(display.replyToMessageId)bubble.dataset.replyToMessageId=display.replyToMessageId;
      bubble.append(author);
    }
    else if(message.recipient&&message.recipient!=='team')bubble.append(node('span','idg-message-author',`You · To ${recipientName(message.recipient)}`));
    if (message.filename) bubble.append(node('span', 'file-label', message.filename));
    bubble.append(node('p','message-text',display.text));
    if(display.question)bubble.append(node('p','message-question',display.question));
    if(display.details&&display.details!==display.text){
      const disclosure=node('details','message-details');
      disclosure.dataset.conversationDetail=`${project.id}:${message.id}`;
      disclosure.open=conversationDisclosures.get(disclosure.dataset.conversationDetail)??false;
      disclosure.append(node('summary','',display.detailsLabel),node('p','',display.details));bubble.append(disclosure);
    }
    timeline.push({at:message.at,element:bubble});
  }
  for(const moment of moments)timeline.push({at:moment.at,element:existing.get(`moment:${moment.id}`)??teamMomentNode(moment)});
  timeline.push(...focusChat.timelineItems(existing));
  const evidenceUpdate=renderEvidenceUpdate(project,{retained:existing.get('latest-update')});
  if(evidenceUpdate)timeline.push({at:project.latestEvidenceDelta.at,element:evidenceUpdate});
  const timestamp=value=>typeof value==='number'?value:Date.parse(value)||0;
  timeline.sort((a,b)=>timestamp(a.at)-timestamp(b.at));next.push(...timeline.map(item=>item.element));
  if(recordedDiscussion.length){
    const reviewSignature=JSON.stringify(recordedDiscussion),retained=existing.get('recorded-discussion');
    let reviewNotes=retained;
    if(!reviewNotes||reviewNotes.dataset.contentSignature!==reviewSignature){
      reviewNotes=node('details','team-recorded');reviewNotes.dataset.timelineKey='recorded-discussion';reviewNotes.dataset.contentSignature=reviewSignature;
      reviewNotes.dataset.conversationDetail=`${project.id}:recorded-discussion`;
      reviewNotes.open=conversationDisclosures.get(reviewNotes.dataset.conversationDetail)??false;
      reviewNotes.append(node('summary','',`Latest evidence discussion · ${recordedDiscussion.length} update${recordedDiscussion.length===1?'':'s'}`));
      for(const record of recordedDiscussion){
        const bubble=node('div','chat-message assistant team-review-note');bubble.dataset.reviewId=record.id;
        bubble.append(node('span','idg-message-author',`${getPersona(record.roleId).name} · Saved evidence review`),document.createTextNode(record.text));
        const sources=node('button','text-button',`Review ${record.sourceIds.length} linked source${record.sourceIds.length===1?'':'s'} ↗`);
        sources.type='button';sources.addEventListener('click',()=>openRecordedDiscussion(record.id));bubble.append(sources);reviewNotes.append(bubble);
      }
    }
    next.push(reviewNotes);
  }
  reconcileChatChildren(thread,next);
  focusChat.refreshPortraits();
  thread.scrollTop=conversationScrollTop(before,{height:thread.scrollHeight,clientHeight:thread.clientHeight},{forceBottom:changedProject||followNextReply});
  followNextReply=false;
  $('chat-latest').hidden=thread.scrollHeight-thread.clientHeight-thread.scrollTop<=32;
}
function reconcileChatChildren(host,children){
  const keep=new Set(children);
  for(const child of [...host.children])if(!keep.has(child))child.remove();
  for(const [index,child] of children.entries())if(host.children[index]!==child)host.insertBefore(child,host.children[index]??null);
}
function teamMomentNode(moment){
  const bubble=node('article','chat-message assistant team-moment');
  bubble.dataset.timelineKey=`moment:${moment.id}`;bubble.dataset.teamMoment=moment.id;bubble.dataset.role=moment.roleId;bubble.dataset.kind=moment.kind;
  const author=node('div','team-moment-heading'),label=moment.peerId?`${getPersona(moment.roleId).name} → ${getPersona(moment.peerId).name}`:getPersona(moment.roleId).name;
  author.append(node('span','idg-message-author',label),node('span','team-moment-label',moment.sourceIds.length?'Team update':'Team moment'));
  bubble.append(author,node('p','message-text',moment.text));return bubble;
}
function receiveTeamDialogue({projectId,frame}){
  // Social scenes belong in the explicit Team Room, not the decision timeline.
  if(projectId!=='__welcome__')return;
  const moment=teamChatFeed.record(projectId,frame);if(!moment)return;
  if(projectId==='__welcome__'){
    const host=$('welcome-team-messages');if(!host)return;
    const before={top:host.scrollTop,height:host.scrollHeight,clientHeight:host.clientHeight};
    host.querySelector('.welcome-chat-hint')?.remove();host.append(teamMomentNode(moment));
    while(host.children.length>12)host.firstElementChild.remove();
    host.scrollTop=conversationScrollTop(before,{height:host.scrollHeight,clientHeight:host.clientHeight});
  }else if(project?.id===projectId)renderConversation();
}
function openConversation(guidance=null) {
  if($('consumer-notes'))$('consumer-notes').open=true;
  if (!project) return;
  focusChat.closeRoom();
  if(guidance?.roleId)workroom.select(guidance.roleId);
  if(guidance?.draft)fillConversationDraft(guidance.draft);
  $('chat-text').focus({preventScroll:true});
  workspace.refresh();
  const pending=project.documentJobs?.find(j=>['waiting_gpu','waiting_setup','failed','interrupted'].includes(j.state));
  if(pending)errorAt('chat-error',`${pending.filename}: ${pending.message}`);
}
async function submitInformation(input,{projectId=project?.id,navigation=routeGeneration}={}) {
  if (!project||project.id!==projectId||routeGeneration!==navigation) return;
  const id=projectId,before=JSON.stringify([project.sources,project.facts,project.priorities]);let value;
  try { value=await api(`/api/projects/${id}/information`, 'POST', { ...input,targetProjectId:id, expectedRevision: project.revision }); }
  catch(error) {
    if(error.status!==409 || project?.id!==id || navigation!==routeGeneration) throw error;
    const latest=await api(`/api/projects/${id}`);
    if(project?.id!==id||navigation!==routeGeneration)throw error;
    showProject(latest);
    value=await api(`/api/projects/${id}/information`, 'POST', { ...input,targetProjectId:id, expectedRevision: project.revision });
  }
  if(project?.id===id&&navigation===routeGeneration){
    showProject(value);if($('detail-dialog').open)refreshDetails();
    if(before!==JSON.stringify([value.sources,value.facts,value.priorities]))scheduleAnalysis();
  }
  return value;
}
function stat(label, value) { const item = node('div', 'detail-stat', label); item.append(node('strong', '', value)); return item; }
function beginReport(view,title) {
  detailView=view;
  return reportLayout.begin({projectId:project.id,view,title});
}
function finishReport(frame) { openDialog('detail-dialog');reportLayout.finish(frame); }
function reportSection(parent,key,title,options) { return reportLayout.disclosure(parent,key,title,options); }
function reportBlock(parent,title,className='') {
  const section=node('section',className);section.append(node('h3','',title));parent.append(section);return section;
}
function publicFresh(source) {
  const age = Date.now() - Date.parse(source.retrievedAt);
  return source.active !== false && Number.isFinite(age) && age >= 0 && age < 86400000;
}
function sourceLink(label, href) {
  try { const url = new URL(href); if (url.protocol !== 'https:') return node('span', '', label); }
  catch { return node('span', '', label); }
  const link = node('a', 'source-link', label); link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer'; return link;
}
async function runResearch(addressId = null) {
  if (!project || project.synthetic || researching || busy) return;
  const id = project.id, revision = project.revision;
  researchRequests.add(id);renderProject();
  void pollResearch(id);
  try {
    const value = await api(`/api/projects/${id}/research`, 'POST', { expectedRevision: revision, ...(addressId == null ? {} : { addressId }) });
    if (project?.id === id) {
      showProject(value);
      if ($('detail-dialog').open) refreshDetails();
    }
  } catch (error) {
    if (project?.id === id) {
      if (error.status === 409) { try { showProject(await api(`/api/projects/${id}`)); } catch {} }
      errorAt('app-error', error.message);
    }
  } finally {
    researchRequests.delete(id);
    if (project) { renderProject(); if ($('detail-dialog').open) refreshDetails(); }
    scheduleAnalysis();
    if (project?.id !== id) void initialResearch();
  }
}
async function pollResearch(id) {
  if(researchPollingId===id)return;researchPollingId=id;
  try {
    while(project?.id===id && (researching && researchProjectId===id || project.research?.state==='running')) {
      await new Promise(resolve=>setTimeout(resolve,900));
      if(project?.id!==id)return;
      const value=await api(`/api/projects/${id}`);
      if(project?.id!==id)return;
      showProject(value);if($('detail-dialog').open)refreshDetails();
      if(!['running'].includes(value.research?.state) && !(researching && researchProjectId===id))break;
    }
  }catch(error){if(project?.id===id && error.status===404)errorAt('app-error',error.message);}
  finally{if(researchPollingId===id)researchPollingId=null;if(project?.id===id && project.research.state!=='running')scheduleAnalysis();}
}
async function initialResearch() {
  if(!project || project.synthetic)return;
  if(project.research.state==='running') {void pollResearch(project.id);return;}
  const age=Date.now()-Date.parse(project.research.completedAt);
  if (['not_started','interrupted'].includes(project.research.state) || project.research.version!=='public-evidence-0.9' || age>=86400000 || ['unavailable','partial'].includes(project.research.state) && age>=60000) await runResearch();
}
function listingDetails(content,{heading=true}={}) {
  if(project.synthetic)return;
  const listing=project.research?.listing;
  if(heading)content.append(node('h3','','Listing availability'));
  content.append(node('p','report-lead',listing?.message??'The current sale listing has not been checked yet.'));
  if(listing?.checkedAt)content.append(node('p','',`Checked: ${dateLabel(listing.checkedAt)}. Refresh public sources to recheck availability.`));
  if(listing?.statusHeading)content.append(node('blockquote','',`${listing.matchedAddress} — ${listing.statusHeading}`));
  if(listing?.url)content.append(sourceLink('Open checked agency listing',listing.url));
  for(const url of listing?.conflictingUrls??[])content.append(sourceLink('Inspect conflicting listing',url));
}
function researchActions(content) {
  if (project.research.state === 'ambiguous') {
    content.append(node('p', '', 'Choose the exact property. No records are attached until the address is confirmed.'));
    for (const candidate of project.research.candidates) {
      const button = node('button', 'saved-project', candidate.address); button.disabled = researching || busy;
      button.dataset.reportFocus=`confirm-address:${candidate.id}`;
      button.addEventListener('click', () => runResearch(candidate.id)); content.append(button);
    }
  }
  const button = node('button', 'text-button', researching ? 'Checking public data…' : 'Refresh public data');
  button.dataset.reportFocus='refresh-public-data';
  button.disabled = researching || busy; button.addEventListener('click', () => runResearch()); content.append(button);
}
function researchDetails(content,{heading=true}={}) {
  if (project.synthetic) return;
  if(heading)content.append(node('h3', '', 'Public data checks'));
  content.append(node('p', '', researching ? 'Checking the address and public records… You can continue adding notes.' : project.research.message ?? 'Public data checks have not run yet.'));
  if (project.research.identity) content.append(node('p', '', `Matched address: ${project.research.identity.address}. ${project.research.identity.match === 'user_confirmed' ? 'Confirmed by you and rechecked at the source.' : 'Exact address match.'}`));
  researchActions(content);
  listingDetails(content,{heading});
  if(project.research.completedAt)content.append(node('p','source-status',`Last checked: ${dateLabel(project.research.completedAt)}.`));
  const details=reportSection(content,'public-checks','Provider checks and freshness');
  if (project.research.completedAt) details.append(node('p', '', `Last checked: ${dateLabel(project.research.completedAt)}. Records stop contributing to completeness after 24 hours without a refresh. Completed results are reused for five minutes; incomplete checks can be retried.`));
  for (const check of project.research.checks) details.append(node('p', 'research-check', `${check.label} · ${check.state.replaceAll('_', ' ')} — ${check.message}`));
  details.append(node('p', '', dataNotice));
}
function scheduleAnalysis() {
  clearTimeout(analysisTimer);
  if(runtimeMode==='public-data')return;
  analysisTimer=setTimeout(()=>{void runAnalysis();},1000);
}
async function runAnalysis({retry=false,requested=false,conflictRetries=0}={}) {
  const sourceReader=project?.readerConfigured===true,readerAvailable=sourceReader&&project.capabilities?.analysis?.state==='available';
  if(runtimeMode==='public-data'&&(!requested||!readerAvailable)){if(requested)errorAt('app-error',sourceReader?currentReviewState().message:'Source reading is not configured. Saved inputs and deterministic calculations remain available.');return;}
  if (!project || project.synthetic || sourceReader&&!readerAvailable || !sourceReader&&(!project.research?.identity||project.research.state==='running') || researching || busy || analysisStarts.has(project.id)) {
    if(requested&&project){renderReviewState();errorAt('app-error',busy?'Your message is still being saved. Try the review again in a moment.':currentReviewState().message);}
    return;
  }
  const id=project.id,navigation=routeGeneration;analysisStarts.add(id);analysisErrors.delete(id);
  renderReviewState();if($('detail-dialog').open)refreshDetails();
  try {
    const value=await api(`/api/projects/${id}/analysis`,'POST',{expectedRevision:project.revision,retry});
    analysisStarts.delete(id);
    if (project?.id!==id||navigation!==routeGeneration) return;
    assertProjectView(value);
    if(value.revision<project.revision||value.revision===project.revision&&project.analysis?.jobId&&value.analysis?.jobId&&project.analysis.jobId!==value.analysis.jobId)return;
    workroom.bind(value);
    showProject(value); if ($('detail-dialog').open) refreshDetails();
    if (!['queued','running'].includes(value.analysis?.state) || analysisPolls.has(id)) return;
    analysisPolls.add(id);
    try {
      let polls=0;
      while (project?.id===id && navigation===routeGeneration && ['queued','running'].includes(project.analysis?.state)&&polls++<40) {
        await new Promise(resolve=>setTimeout(resolve,1500));
        if (project?.id!==id||navigation!==routeGeneration) break;
        const polledJobId=project.analysis?.jobId;
        const next=await api(`/api/projects/${id}`);
        if (project?.id===id&&navigation===routeGeneration&&project.analysis?.jobId===polledJobId&&next.analysis?.jobId===polledJobId&&next.revision>=project.revision) { showProject(next); if ($('detail-dialog').open) refreshDetails(); }
      }
      if(project?.id===id&&navigation===routeGeneration&&['queued','running'].includes(project.analysis?.state))analysisErrors.set(id,'The saved reading is still in progress. Automatic status checks paused; reopen the home to check its latest saved state.');
      if (project?.id===id&&navigation===routeGeneration && ['stale','interrupted'].includes(project.analysis?.state)) scheduleAnalysis();
    } finally { analysisPolls.delete(id); if (project?.id!==id||navigation!==routeGeneration) scheduleAnalysis(); }
  } catch(error) {
    if(project?.id!==id||navigation!==routeGeneration)return;
    if (project?.id===id && error.status===409&&conflictRetries<2) {
      try {const latest=await api(`/api/projects/${id}`);if(project?.id===id&&navigation===routeGeneration){showProject(latest);clearTimeout(analysisTimer);analysisTimer=setTimeout(()=>runAnalysis({retry,requested,conflictRetries:conflictRetries+1}),1000);}}
      catch(refreshError){analysisErrors.set(id,refreshError.message);}
    }else if (project?.id===id) {analysisErrors.set(id,error.status===409?'Saved inputs kept changing. Your evidence is retained; request a new reading when updates finish.':error.message);errorAt('app-error','The review could not update. Open View review to retry; your evidence is saved.');}
  } finally {
    analysisStarts.delete(id);
    if(project?.id===id){renderReviewState();if($('detail-dialog').open)refreshDetails();}
    if(project&&navigation!==routeGeneration)scheduleAnalysis();
  }
}
function reportAvailability(content) {
  if (project.analysis?.error) content.append(node('p','',project.analysis.error));
  const pending=['queued','running'].includes(project.analysis?.state),locallyStale=workroom.reportStatus()==='stale';
  const showReport=['complete','partial'].includes(project.analysis?.state)&&!locallyStale;
  if(pending)content.append(node('p','','Role findings will appear when this job finishes. Only its current progress is shown here.'));
  else if(locallyStale)content.append(node('p','','Previous role findings are hidden because the project inputs changed. Run a new analysis for these inputs.'));
  else if(showReport){
    const at=project.analysis.completedAt;
    content.append(node('p','source-status',`Saved role report${Number.isFinite(Date.parse(at))?` from ${dateLabel(at)}`:'; completion time unavailable'}. It reflects information supplied at that time; current inputs may differ.`));
  }else content.append(node('p','','No current role report is available. You can still review the supplied source evidence in each decision area.'));
  return {pending,showReport};
}
function renderAnalysisAction(content,pending) {
  const state=currentReviewState(),status=node('div','review-state');
  status.setAttribute('role','status');status.append(node('strong','',state.label),node('p','',state.message));content.append(status);
  if(!state.canStart)return;
  const button=node('button','text-button',project.readerConfigured?(state.retry?'Retry source reading':'Read saved sources'):(state.retry?'Retry review':'Update review'));button.type='button';
  button.disabled=Boolean(state.pending) || analysisStarts.has(project.id) || researching || busy || (project.readerConfigured?project.capabilities?.analysis?.state!=='available':!project.research?.identity);
  button.dataset.reportFocus='run-analysis';
  button.addEventListener('click',()=>{void runAnalysis({retry:state.retry,requested:true});}); content.append(button);
}
function reportRoleLabel(roleId,fallback) {
  if(!ROLE_IDS.includes(roleId))return fallback;
  const persona=getPersona(roleId);return `${persona.name} · ${persona.roleLabel}`;
}
function agentDetails(content,area=null,roleId=null,{heading=true,showAction=true}={}) {
  if (project.synthetic) return;
  const scripted=runtimeMode==='ui-fixture';
  if(heading)content.append(node('h3','',scripted?'Scripted colleague reports':'Colleague reports'));
  content.append(node('p','',`Status: ${project.analysis?.state ?? 'waiting for address checks'}. ${scripted?'This fictional preview uses scripted, source-linked role reports.':'Each model statement is linked to supplied evidence.'} Source checking does not establish professional clearance. AI cannot assign purchase support.`));
  const {pending,showReport}=reportAvailability(content);
  for (const [role,state] of Object.entries(project.analysis?.progress ?? {})) if(!roleId||role===roleId)content.append(node('p','source-status report-progress',`${role.charAt(0).toUpperCase()+role.slice(1)} Agent · ${state}`));
  for (const agent of showReport?project.analysis?.agents??[]:[]) {
    if(roleId&&agent.id!==roleId)continue;
    if (area && !agent.areas.includes(area) && agent.id!=='verification') continue;
    const article=node('article','source-item'); article.append(node('h4','',reportRoleLabel(agent.id,agent.label)),node('p','source-status',`${agent.state}${agent.cached ? ' · reused unchanged analysis' : ''}`));
    if (agent.missing?.length) article.append(node('p','',`Still needed: ${agent.missing.join('; ')}`));
    for (const [claimIndex,claim] of (agent.claims ?? []).entries()) {
      article.append(node('p','',`${claim.kind === 'fact' ? (scripted?'Source-linked scripted statement':'Source-linked AI statement') : claim.kind === 'inference' ? (scripted?'Scripted inference':'AI inference') : 'Missing information'}: ${claim.text}`));
      if (claim.quote) reportSection(article,`claim:${agent.id}:${claim.sourceId}:${claimIndex}`,'Source excerpt').append(node('blockquote','',claim.quote));
      const source=project.sources.find(s=>s.id===claim.sourceId) ?? project.decision.model?.calculationSources.find(s=>s.id===claim.sourceId);
      if (source?.kind==='calculation') article.append(node('p','source-status',source.areas.includes('market')?'Source: deterministic calculation from attributed public records; not a registered valuation.':'Source: deterministic calculation from the supplied inputs; not a lender decision.'));
      if (source?.url) article.append(sourceLink(source.label,source.url));
      if (claim.review) article.append(node('p','source-status',claim.provenance?.verification==='programmatic_exact_quote_only'?`Quotation check: exact text matched by code only. ${claim.reviewReason??'No independent model or professional review occurred.'}`:`Verification Agent: ${claim.review}. ${claim.reviewReason}`));
    }
    content.append(article);
  }
  if(showAction){const review=node('button','text-button','View decision review');review.type='button';review.addEventListener('click',supportDetails);content.append(review);}
}
function bayesianDetails(content,model){
  if(!model)return;
  content.append(node('h3','','Bayesian risk scenarios'),node('p','',model.parameters.calibration),node('p','',model.parameters.dependence));
  for(const risk of model.risks){
    content.append(node('h4','',risk.label),node('p','',`Hypothesis being modelled: ${risk.hypothesis}`),node('p','',riskExplanation(risk)));
    if(risk.selected){const evidence=risk.selected;content.append(node('p','source-status',`Selected ${evidence.kind==='document'?'supplied report finding':'firsthand viewing note'}: ${project.sources.find(s=>s.id===evidence.sourceId)?.label??evidence.sourceId}${evidence.page==null?'':`, page ${evidence.page}`}${evidence.reportDate?`, report date ${evidence.reportDate}`:evidence.observedDate?`, stated viewing date ${evidence.observedDate}`:`, viewing date not supplied; recorded ${evidence.recordedDay}`}. Expected condition utility ${risk.expectedUtility.toFixed(2)}/100 = 80 × (1 − posterior) + 20 × posterior.`),node('blockquote','',evidence.quote));}
    if(risk.excluded.length)content.append(node('p','',`${risk.excluded.length} other finding(s) were not multiplied into this condition's odds.`));
    if(risk.excluded.length>8)content.append(node('p','source-status',`Showing the latest 8 of ${risk.excluded.length} excluded observations. The full calculation retains every exclusion.`));
    for(const evidence of risk.excluded.slice(-8))content.append(node('p','source-status',`${project.sources.find(s=>s.id===evidence.sourceId)?.label??evidence.sourceId}: ${evidence.reason.replaceAll('_',' ')}${evidence.page==null?'':`, page ${evidence.page}`}.`),node('blockquote','',evidence.quote));
  }
  content.append(node('p','','No validated Auckland base-rate or inspection-accuracy dataset is attached to this model. Title, insurance and statutory hazards remain separate review constraints. A lower conditional scenario cannot clear a material-risk hold.'));
}
function monteCarloDetails(content,model){
  const d=monteCarloExplanation(model);content.append(node('h3','',d.title),node('p','',d.intro));
  for(const missing of d.missing)content.append(node('p','source-status',missing));
  for(const assumption of d.assumptions)content.append(node('p','',assumption));
  for(const c of d.cases)content.append(node('h4','',c.title),node('p','',c.distribution),node('p','',c.conditional),node('p','',c.holds),node('p','source-status',c.precision));
  if(d.anchors.length){content.append(node('h4','','Economic sensitivity checks'),node('p','',d.anchorIntro));for(const a of d.anchors)content.append(node('p','',a.label+': '+a.result),node('p','source-status',a.inputs));}
}
function calculationDetails(content, area) {
  const calculation = area.calculation;
  if (!calculation) return;
  content.append(node('p', '', calculation.basis), node('p', '', `Rule: ${calculation.formula}`));
  if (area.id==='property') {content.append(node('p','','Reported roof grade: good 90, fair 60, poor 20. Structural and moisture utility = 80 × (1 − modelled posterior) + 20 × modelled posterior. The mean uses midpoint 50 and 0–100 bounds for unknown components. These are disclosed product assumptions.'));bayesianDetails(content,calculation.risk);}
  for (const input of calculation.inputs) {
    const value = input.valid===false ? 'Needs clarification' : input.key.endsWith('_cents') ? `NZ$ ${money(input.value)}` : input.key.endsWith('_percent') ? `${input.value}%` : input.key.endsWith('_minutes') ? `${input.value} minutes` : input.key.endsWith('_years') ? `${input.value} years` : String(input.value).replaceAll('_', ' ');
    content.append(node('p', '', `${input.label}: ${input.status==='derived_from_viewing_note'?`${input.value*10}/100 (product mapping)`:value}${input.asOf ? ` (as at ${input.asOf})` : ''}. ${input.status==='derived_from_viewing_note' ? 'Derived by a disclosed product rule from your note; you did not state this numeric rating.' : input.status==='derived_public_reference' ? 'Calculated from attributed public evidence; not a registered valuation.' : input.status==='public_record' ? 'Public record.' : input.status==='agency_marketing' ? 'Agency marketing; not independently inspected.' : 'User supplied; not independently verified.'}`), node('blockquote', '', input.quote));
    if(input.context)content.append(node('p','source-status',`Answer to: ${input.context.question} The short answer is interpreted in that question’s context.${input.key.includes('_monthly_')?' Stated weekly, fortnightly or annual amounts are converted to monthly averages.':''}`));
  }
  const c = calculation.calculations;
  if(['lifestyle','location'].includes(area.id)&&c?.components){
    content.append(node('h3','','Personal fit by requirement'));
    content.append(node('p','','Only explicitly requested criteria are active. Each active criterion has an equal share within this area. Missing or unresolved inputs keep their place in the calculation with provisional midpoint 50 and bounds 0–100; they are not confirmed property features.'));
    for(const component of c.components){
      content.append(node('h4','',component.label),node('p','',`${component.utility==null?`Needs clarification: ${component.missing.join('; ')}`:`Utility ${Number(component.utility.toFixed(1))}/100`}. Deterministic component bounds: ${Number(component.lower.toFixed(1))}–${Number(component.upper.toFixed(1))}/100. ${component.formula}`));
      content.append(node('p','source-status',`Input source IDs: ${component.sourceIds.join(', ')}.`));
    }
    if(!c.components.length)content.append(node('p','','No active, explicit requirement is available for this area. An unrequested feature is not treated as a satisfied need.'));
    if(calculation.utilityRange)content.append(node('p','',`Area utility bounds: ${Number(calculation.utilityRange.lower.toFixed(1))}–${Number(calculation.utilityRange.upper.toFixed(1))}/100. These are deterministic utility bounds, not a confidence interval or probability.`));
  }
  if(area.id==='market' && c?.referenceCents!=null)content.append(node('p','',`Selected price reference: NZ$ ${money(c.referenceCents)}. Expected price: NZ$ ${money(c.priceCents)}.${c.lowerReferenceCents==null?'':` Reference span: NZ$ ${money(c.lowerReferenceCents)}–NZ$ ${money(c.upperReferenceCents)}. This is an observed reference span, not a statistical confidence interval or registered valuation.`}`));
  if (area.id==='finance' && c?.monthlyPaymentCents!=null) content.append(node('p', '', `Required mortgage: NZ$ ${money(c.principalCents)}. Estimated monthly P&I: NZ$ ${money(c.monthlyPaymentCents)}. Monthly Council rates: NZ$ ${money(c.monthlyRatesCents)}. Surplus after the supplied costs and savings buffer: NZ$ ${money(c.monthlySurplusCents)}. At ${c.stressRatePercent == null ? 'no borrowing' : `${c.stressRatePercent}% interest (+2 percentage points)`}: monthly P&I NZ$ ${money(c.stressedMonthlyPaymentCents)}, surplus NZ$ ${money(c.stressedMonthlySurplusCents)}.`));
  if(area.id==='finance' && calculation.mode==='public_scenario'){
    content.append(node('p','',`Scenario interest: ${c.ratePercent}% p.a.; amortisation: ${c.termYears} years. Other monthly ownership costs: NZ$ ${money(c.otherOwnershipMonthlyCents)} (planning scenarios NZ$ ${money(c.otherOwnershipRangeCents[0])}–NZ$ ${money(c.otherOwnershipRangeCents[1])}). Savings buffer: NZ$ ${money(c.bufferMonthlyCents)}. These scenarios are not guaranteed cost bounds.`));
    for(const assumption of calculation.assumptions)content.append(node('p','',assumption));
  }
}
function renderPersonalEvidence(content,id) {
  const topic=topicEvidence(project,id),nav=node('nav','evidence-topic-nav');nav.setAttribute('aria-label','Mira’s evidence topics');
  for(const [key,label] of [['lifestyle','Your needs'],['viewing','Viewing notes']]){
    const button=node('button','',label);button.type='button';if(key===id)button.setAttribute('aria-current','page');
    button.dataset.reportFocus=`topic:${key}`;button.addEventListener('click',()=>areaDetails(key));nav.append(button);
  }
  content.append(nav);
  const section=reportBlock(content,id==='lifestyle'?'What you need from a home':'What you noticed at this home','evidence-topic');
  const valid=topic.inputs.filter(input=>input.valid!==false);
  if(valid.length){
    const list=node('ul','requirement-list');
    for(const input of valid.slice(0,6)){
      const value=input.status==='derived_from_viewing_note'?'interpreted from your viewing note':input.key?.endsWith('_cents')?`NZ$ ${money(input.value)}`:String(input.value).replaceAll('_',' ');
      list.append(node('li','',`${input.label}: ${value}`));
    }
    section.append(list);
    if(valid.length>6)section.append(node('p','source-status',`${valid.length-6} more recorded inputs are in the calculation details below.`));
  }else section.append(node('p','',topic.excerpts.length?(id==='viewing'?'Your observations are saved below. These notes do not yet change the viewing score.':'Your notes are saved below. Share a specific requirement to include it in the calculation.'):topic.empty));
  for(const excerpt of topic.excerpts.slice(0,3)){
    section.append(node('blockquote','',excerpt.quote));
    if(excerpt.source?.label){
      const source=excerpt.source,status=source.status==='synthetic'?'Fictional example':source.status==='agency_marketing'?'Agency marketing':source.kind==='document'?'Supplied document':source.kind==='public_data'?'Public record':'Your saved note';
      section.append(node('p','source-status',`${source.label} · ${status}`));
    }
  }
  if(topic.excerpts.length>3){const more=reportSection(section,'more-topic-notes',`${topic.excerpts.length-3} more related excerpts`);for(const excerpt of topic.excerpts.slice(3))more.append(node('blockquote','',excerpt.quote));}
  if(topic.excerpts.length)section.append(node('p','source-status',id==='viewing'?'Your impressions remain personal observations. Building condition still needs its own checks.':'These inputs describe your needs and the available property information. Collection does not establish accuracy.'));
  for(const input of topic.inputs.filter(input=>input.valid===false))section.append(node('p','',`${input.label} needs clarification.`),node('blockquote','',input.quote));
  for(const conflict of project.decision.model?.inputs.conflicts.filter(conflict=>conflict.area===id)??[]){
    section.append(node('p','',`${conflict.label}: conflicting sources; no value selected.`));
    for(const record of conflict.records)section.append(node('blockquote','',record.quote));
  }
  const discuss=node('button','text-button','Talk with Mira');discuss.type='button';
  discuss.addEventListener('click',()=>{closeDialog('detail-dialog');workroom.select('preference');openConversation();});section.append(discuss);
}
function areaDetails(id) {
  const area = project.decision.areas.find(a => a.id === id);
  if(!area)return;
  const personal=['lifestyle','viewing'].includes(id);
  const frame=beginReport(id,personal?(id==='lifestyle'?'Your needs':'Viewing notes'):area.label);
  let content=$('detail-content');
  if(personal){renderPersonalEvidence(content,id);content=reportSection(content,'area-full-detail','Calculation, coverage & full sources');}
  const stats = node('div', 'detail-stats');
  stats.append(stat('Analysis share', `${area.share}%`), stat('Coverage', `${area.covered.length} / ${area.required.length}`));
  content.append(stats);
  if (id==='market') {
    const value=project.sources.find(s=>s.kind==='public_data' && s.provider==='council-rating-valuation' && publicFresh(s))?.data;
    const reference=area.calculation?.calculations?.referenceCents;
    if(reference){const gap=(project.priceCents/reference-1)*100;content.append(node('p','',`Selected price reference: NZ$ ${money(reference)}. ${gap===0?'Expected price matches the selected price reference.':`Expected price is ${Math.abs(gap).toFixed(1)}% ${gap>0?'above':'below'} the selected price reference.`} This comparison is subject to the reference methodology and its stated limits.`));}
    else if(value?.capitalValueCents)content.append(node('p','',`Council capital value: NZ$ ${money(value.capitalValueCents)}, as at ${dateOnly(value.valuationDate)}. ${value.improvementsValueCents===0?'This is a land-only assessment and is not used as the completed house price reference.':'This dated rating assessment is context only and does not establish current market value or a bargain.'}`));
  }
  content.append(node('p', '', area.utility == null ? 'A property-specific score is not available for this area.' : `Current utility: ${Number(area.utility.toFixed(1))}/100. Using its unrounded analysis share (${(area.weight==null?area.share:100*area.weight).toFixed(2)}%), its weighted contribution is ${area.contribution.toFixed(1)} points.`));
  content.append(node('p', '', 'Analysis shares follow clear priorities in your conversation. Coverage counts information items collected; it does not establish that a property is safe or that a statement is accurate.'));
  const weight = project.decision.weighting?.criteria.find(c=>c.id===id);
  const attention=reportBlock(content,'Information to review','report-attention');
  if(area.calculation?.missing.length)attention.append(node('p','',`Inputs still needed: ${area.calculation.missing.join('; ')}.`));
  for(const input of area.calculation?.inputs.filter(input=>input.valid===false)??[])attention.append(node('p','',`${input.label}: Needs clarification.`),node('blockquote','',input.quote));
  const missingList=node('ul','requirement-list'),collectedList=node('ul','requirement-list');
  for(const requirement of area.required){
    const collected=area.covered.includes(requirement);
    (collected?collectedList:missingList).append(node('li','',`${collected?'Collected':'Missing'} — ${id==='property'&&requirement==='title_review'?'title report extract (solicitor review still needed)':requirement.replace(/_/g,' ')}`));
  }
  if(missingList.children.length)attention.append(missingList);
  if(collectedList.children.length)reportSection(attention,'collected-information',`Collected information (${collectedList.children.length})`).append(collectedList);
  for(const conflict of project.decision.model?.inputs.conflicts.filter(c=>c.area===area.id)??[]){
    attention.append(node('p','',`Conflicting input: ${conflict.label}. No value was selected.`));
    for(const record of conflict.records)attention.append(node('blockquote','',record.quote));
  }
  if(weight){
    const ahp=project.decision.weighting.ahp,component=ahp?.components.find(c=>c.ids.includes(id));
    const failure=ahpFailureExplanation(ahp,component);if(failure)attention.append(node('p','',failure));
    for(const pair of ahp?.unresolved.filter(p=>[p.left,p.right].includes(id))??[])attention.append(node('p','','A comparison involving this area needs clarification; no replacement ratio was assumed.'),node('blockquote','',pair.quote));
  }
  if(id==='property')for(const issue of project.facts.materialIssues)attention.append(node('p','',`Unresolved reported risk${issue.page==null?'':` (page ${issue.page})`}: ${issue.quote}`));
  if(id==='property'&&area.calculation?.reports?.length){
    content.append(node('h3','','Report findings'));
    content.append(node('p','','Collected extracts remain user supplied and unauthenticated. Matching a title number establishes an identity link only. Freshness limits are product checks, not legal expiry; no report establishes complete building, legal or insurance clearance.'));
    for(const [reportIndex,report] of area.calculation.reports.entries()){
      content.append(node('h4','',`${({building:'Building inspection',title:'Title report',LIM:'LIM',consent:'Building consent drawings'})[report.type]??'Property document'} — ${report.label}`));
      content.append(node('p','source-status',`Identity: ${report.scope.replaceAll('_',' ')} (${report.identity.basis.replaceAll('_',' ')}). Date: ${report.reportDate??'missing or invalid'} — ${report.dateState.replaceAll('_',' ')}. ${report.coverage.length?'Report extract collected.':'Not counted as current report evidence.'}`));
      if(report.issuer)content.append(node('p','',`Reported issuer: ${report.issuer}; not authenticated.`));
      for(const [findingIndex,finding] of report.findings.entries()){
        content.append(node('p','',`${finding.label} — ${finding.disposition.replaceAll('_',' ')}${finding.severity==='material'?'; material issue needs independent review':finding.severity==='review'?'; follow-up required':''}${finding.page==null?'':`; page ${finding.page}`}.`));
        if(['material','review'].includes(finding.severity))content.append(node('blockquote','',finding.quote));
        else reportSection(content,`finding:${reportIndex}:${findingIndex}`,'Report excerpt').append(node('blockquote','',finding.quote));
      }
      for(const limitation of report.limitations)content.append(node('p','source-status',`Inspection limitation${limitation.page==null?'':` (page ${limitation.page})`}: ${limitation.quote}`));
      for(const message of report.notices)content.append(node('p','source-status',message));
    }
  }
  if(weight){
    const weighting=reportSection(content,'weighting','Priority weighting and comparison evidence');
    const ahp=project.decision.weighting.ahp,component=ahp?.components.find(c=>c.ids.includes(id));
    if(ahp?.applied){
      weighting.append(node('h3','','Pairwise AHP weighting'),node('p','',`Weight calculation: ${ahp.complete?'principal right eigenvector of the complete reciprocal judgment matrix':ahp.connected?'principal right eigenvector of the incomplete Harker matrix':'within-group eigenvector AHP with disclosed fallback group masses'}. ${ahp.comparisonCount} of ${ahp.possibleComparisons} comparisons supplied. Unrounded weight ${(100*weight.weight).toFixed(4)}%; display shares are rounded separately to total 100%.`));
      if(ahp.complete)weighting.append(node('p','',`Complete-matrix consistency: λmax ${ahp.eigenvalue.toFixed(6)}, CI ${ahp.consistencyIndex.toFixed(6)}, CR ${ahp.consistencyRatio.toFixed(4)} (limit ${ahp.policy.consistencyLimit}). Consistency is not evidence of accuracy or professional clearance.`));
      else weighting.append(node('p','','Full-matrix CR is unavailable because comparisons are missing. Missing judgments have not been filled from existing weights or attributed to you. A tree has no independent consistency redundancy.'));
      if(ahp.fallbackUsed&&component)weighting.append(node('p','',`This comparison group retains ${(100*component.fallbackMass).toFixed(2)}% combined conversation/base importance; relative importance between disconnected groups is not identified by your comparisons.`));
      if(component?.consistencyRatio!=null&&component.ids.length>=3&&!ahp.complete)weighting.append(node('p','',`This fully compared ${component.ids.length}-criterion component has CR ${component.consistencyRatio.toFixed(4)}. This is a component check, not the complete six-criterion CR.`));
    }else weighting.append(node('p','',`Fallback weight calculation: base ${weight.baseShare}% × priority multiplier ${weight.multiplier}, normalised across all six areas. The dashboard rounds shares to whole percentages; score arithmetic uses unrounded weights. ${ahp?.status==='inconsistent'?'The supplied comparisons are inconsistent; AHP weights are not applied pending clarification.':'No usable pairwise AHP weighting is active yet.'}`));
    if(ahp)weighting.append(node('p','source-status',`Incomplete-cycle product screen: observed-edge ratio mismatch above ${ahp.policy.partialMismatchLimit} requests clarification. This is not CR or a confidence estimate.`));
    for(const pair of weight.pairwiseEvidence??[]){const name=key=>project.decision.areas.find(a=>a.id===key).label;weighting.append(node('p','source-status',`Buyer comparison: ${name(pair.inputLeft??pair.left)} / ${name(pair.inputRight??pair.right)} = ${Number((pair.inputRatio??pair.ratio).toFixed(6))}. Source ${pair.sourceId}.`),node('blockquote','',pair.quote));if(pair.context)weighting.append(node('p','source-status',`Answer to: ${pair.context.question}`));}
    if(weight.evidence)weighting.append(node('p','source-status',`Priority source: ${weight.evidence.method==='explicit_chat'?'your stated conversation priority':'source-linked model preference review'} (${weight.evidence.sourceId}).`),node('blockquote','',weight.evidence.quote));
    else if(!ahp?.applied)weighting.append(node('p','source-status','No declared unary priority adjustment for this area; the fallback base importance applies.'));
  }
  if(area.calculation)calculationDetails(reportSection(content,'calculation','Calculation and supplied inputs'),area);
  if(['finance','market'].includes(id))monteCarloDetails(reportSection(content,'economic-scenarios','Economic scenarios and assumptions'),project.decision.model?.monteCarlo);
  content.append(node('h3','','Sources'));
  const sources = project.sources.filter(s => area.sourceIds.includes(s.id));
  if (!sources.length) content.append(node('p', '', 'No source has been collected for this area.'));
  for (const source of sources) {
    const article = node('article', 'source-item');
    const status = source.kind === 'public_data' ? `${source.status==='agency_marketing'?'Agency marketing':'Public record'} — ${publicFresh(source) ? 'current retrieval' : 'inactive or needs refresh'}; limited to the stated query`
      : source.status === 'synthetic' ? 'Synthetic example — not real property evidence' : source.active===false ? 'Excluded from calculations' : source.scope && source.scope!=='current' ? 'Excluded — property address not matched' : 'User supplied — not independently verified';
    article.append(node('h4', '', source.label), node('p', 'source-status', status));
    reportSection(article,`source:${source.id}`,'Full source excerpt').append(node('blockquote','',source.quote));
    const estimate=project.decision.model?.inputs.marketEvidence?.estimates.find(e=>e.sourceId===source.id);
    if(estimate && !estimate.applicable)article.append(node('p','source-status',`Not used for price scoring: ${estimate.reasons.map(r=>r.replaceAll('_',' ')).join('; ')}.`));
    if (source.kind === 'public_data') {
      article.append(node('p', 'source-status', `Publisher: ${source.publisher}. Retrieved ${dateLabel(source.retrievedAt)}. Dataset update: ${source.datasetUpdatedAt ? dateLabel(source.datasetUpdatedAt) : 'not supplied'}. Dataset updates are not the dates of every underlying model.`));
      article.append(sourceLink('Open source dataset', source.url));
      if (source.queryUrl) article.append(sourceLink(source.provider==='nz-mortgage-rates'?'Open official mortgage rate feed':source.provider==='watercare-residential-tariff'?'Open reviewed tariff PDF':'Reproduce this spatial query', source.queryUrl));
      article.append(node('p', 'source-status', source.attribution));
      if(source.provider!=='barfoot-regional-market') article.append(sourceLink('Source licence and limitations', source.licenseUrl));
    }else if(source.url)article.append(sourceLink('Open original source',source.url));
    content.append(article);
  }
  finishReport(frame);
}
function supportDetails() {
  if(!project)return;
  const frame=beginReport('support','Your decision review'),content=$('detail-content');
  const stats=node('div','detail-stats');stats.append(stat('Purchase support',project.decision.support==null?'Paused':`${project.decision.support}%`),stat('Evidence completeness',`${project.decision.completeness}%`));content.append(stats);
  content.append(node('p','report-lead',explanations[project.decision.state]));
  content.append(node('p','source-status','Purchase support is a conditional utility score, not a probability. Evidence completeness counts collected information, not accuracy or clearance.'));
  if(project.facts.budgetCapCents)content.append(node('p','',`Your stated maximum purchase budget: NZ$ ${money(project.facts.budgetCapCents)}.`));
  if(project.decision.hardConstraints?.length){const requirements=reportBlock(content,'Your hard requirements','report-attention');for(const requirement of project.decision.hardConstraints)requirements.append(node('p','',`${({pass:'Meets',fail:'Does not meet',unknown:'Unknown'})[requirement.status]??'Unknown'} · ${requirement.label}: ${requirement.message}`));}
  if (project.calculationRulesChanged) content.append(node('p','','This saved project is recalculated with the current evidence and weighting rules. Internal weights use unrounded values and source-linked priority statements. Your saved notes, reports and earlier percentage history are retained.'));
  const availability=project.synthetic?null:{pending:['queued','running'].includes(project.analysis?.state),showReport:['complete','partial'].includes(project.analysis?.state)&&workroom.reportStatus()!=='stale'};
  renderAnalysisAction(content,availability?.pending);
  const areas=node('div','review-area-grid');
  for(const area of project.decision.areas){
    const button=node('button','',area.label);button.type='button';button.dataset.reportFocus=`review-area:${area.id}`;
    button.append(node('span','',`${area.share}% analysis share · ${area.contribution==null?'No current contribution':`${area.contribution.toFixed(1)} contribution points`}`));
    button.addEventListener('click',()=>areaDetails(area.id));areas.append(button);
  }
  content.append(areas);
  if(project.decision.model){
    const attention=reportBlock(content,'What needs attention','report-attention');
    for(const constraint of project.decision.model.constraints)attention.append(node('blockquote','',constraint.message));
    for(const gate of project.decision.model.gates)attention.append(node('p','',gate.message));
    for(const conflict of project.decision.model.inputs.conflicts)attention.append(node('p','',`Conflicting ${conflict.label}; inspect its area for the source quotes.`));
    for(const source of project.decision.model.inputs.excludedSources)attention.append(node('p','',`${source.label}: ${source.reason==='different_property'?'has conflicting property identifiers':'needs an exact address or a matching current title/legal reference'}. It has not contributed to calculations.`));
    for(const notice of project.decision.model.inputs.notices.slice(-5))attention.append(node('p','',notice.message));
    const checklist=reportSection(attention,'missing-by-area','Missing inputs by area');
    for(const area of project.decision.areas)if(area.calculation.missing.length)checklist.append(node('p','',`${area.label}: ${area.calculation.missing.join('; ')}.`));
    if(!project.research?.identity||!project.decision.areas.find(a=>a.id==='location').covered.includes('address_match'))attention.append(node('p','','A current exact address check is still needed.'));
  }
  for(const issue of project.facts.materialIssues)content.append(node('blockquote','',issue.quote));
  if(availability?.showReport){
    const needs=new Map();
    for(const agent of project.analysis.agents??[])for(const missing of agent.missing??[]){const names=needs.get(missing)??[];names.push(getPersona(agent.id).name);needs.set(missing,names);}
    if(needs.size){const questions=reportSection(content,'colleague-open-questions','Open colleague questions');for(const [missing,names] of needs)questions.append(node('p','',`${names.join(', ')}: ${missing}`));}
  }
  researchDetails(content);
  if(!project.synthetic)agentDetails(reportSection(content,'helper-reports','Colleague findings and linked excerpts'),null,null,{heading:false,showAction:false});
  const method=reportSection(content,'score-method','Score method and assumptions');
  method.append(node('p', '', project.decision.model?.aggregation ?? 'The score uses a weighted sum of the six example area utilities. Analysis shares total 100%.'));
  if(project.decision.methods){
    method.append(node('p','',`Weighting method: ${project.decision.methods.weighting.description}`));
    method.append(node('p','',`Uncertainty method: ${project.decision.methods.uncertainty.description}`));
  }
  if(project.decision.model?.partial){
    const range=project.decision.model.supportRange;
    method.append(node('p','',`Provisional utility bounds: ${range.lower}–${range.upper}/100. Calculated areas account for ${range.knownShare}% of the current analysis shares; ${range.unknownShare}% remains unresolved. Known areas use their central reference values; unresolved areas use a disclosed midpoint assumption. Public price spans are propagated to the bounds and are not statistical confidence intervals. The percentage is not the probability of a successful purchase. Budget fit does not establish mortgage affordability.`));
  }
  if(!project.synthetic)method.append(node('p','','Evidence completeness is a collection index with fixed area budgets: lifestyle 15%, location 20%, market 20%, property 20%, viewing 10%, finance 15%. It does not change when your decision priorities change. Advertised specifications count as collected marketing facts, not independent clearance. Missing inspection, LIM, title review and insurance remain visible in the property checklist.'));
  method.append(node('p', '', `Rule version: ${project.decision.rulesVersion}. Priorities follow your conversation and source-linked analysis. Public records do not establish a current market value, building clearance or mortgage approval.`));
  if(project.decision.model){
    bayesianDetails(reportSection(content,'risk-scenarios','Risk scenario assumptions'),project.decision.model.risk);
    monteCarloDetails(reportSection(content,'economic-scenarios','Economic scenarios and assumptions'),project.decision.model.monteCarlo);
    const manage=reportSection(content,'manage-evidence','Correct an uploaded document');manage.append(node('p','','Open the dossier to exclude or restore a specific saved source. Exclusion does not clear a material-risk hold.'));const dossierButton=node('button','text-button','Open dossier');dossierButton.type='button';dossierButton.addEventListener('click',()=>propertyWorkspace.openDossier());manage.append(dossierButton);
  }
  const history=reportSection(content,'history','Recent changes');
  for (const change of project.history.slice(-6).reverse()) {
    history.append(node('p', '', `${dateLabel(change.at)} — ${change.explanation} Support: ${change.support ?? 'unavailable'}; completeness: ${change.completeness}%.`));
    for (const area of change.changedAreas ?? []) {history.append(node('p', 'source-status', `${area.label}: share ${area.shareBefore}% → ${area.shareAfter}%; utility ${area.utilityBefore == null ? 'unavailable' : area.utilityBefore.toFixed(1)} → ${area.utilityAfter == null ? 'unavailable' : area.utilityAfter.toFixed(1)}; coverage ${area.coverageBefore}% → ${area.coverageAfter}%.`));for(const risk of area.riskChanges??[])history.append(node('p','source-status',`${risk.label}: conditional scenario ${riskProbabilityLabel(risk.before)} → ${riskProbabilityLabel(risk.after)} under uncalibrated assumptions.`));for(const s of area.scenarioChanges??[]){const values=v=>v?[v.p10,v.median,v.p90].map(x=>x.toFixed(1)).join(' / '):'not run';history.append(node('p','source-status',`${s.label}: all-draw latent utility P10 / median / P90 ${values(s.before)} → ${values(s.after)}. Uncalibrated simulation; supported draws ${s.after.supported}/${s.after.draws}.`));}}
  }
  finishReport(frame);
}
function openRoleAnalysis(roleId){
  if(!project)return;
  const persona=getPersona(roleId),frame=beginReport(`role:${roleId}`,`${persona.name}’s evidence`),content=$('detail-content');
  content.append(node('p','report-intro',roleId==='preference'?'Your requirements and your impressions are kept in separate topics.':`${persona.roleLabel} · Explore the saved inputs and their sources.`));
  content.append(renderRoleBrief(project,roleId,{document,onAction:item=>{if(item.action==='preferences')void propertyWorkspace.openPreferences();else if(item.action==='upload'){$('document-status').textContent=`Upload ${item.documentType??'evidence'} for ${project.address}.`;$('document-status').hidden=false;$('document-file').click();}else propertyWorkspace.openDossier();}}));
  const actions=node('div','review-area-grid');content.append(actions);
  const roleAreas={market:['market'],finance:['finance'],property:['property'],location:['location'],preference:['lifestyle','viewing'],verification:project.decision.areas.map(area=>area.id)};
  for(const area of project.decision.areas.filter(area=>roleAreas[roleId]?.includes(area.id))){
    const label=area.id==='lifestyle'?'Your needs':area.id==='viewing'?'Viewing notes':area.label;
    const button=node('button','',label);button.type='button';
    const count=area.calculation?.inputs?.length??0;
    button.append(node('span','',count?`${count} recorded input${count===1?'':'s'} · ${Math.round(area.coverage)}% evidence collected`:area.id==='viewing'?'Add a viewing observation':area.id==='lifestyle'?'Share a must-have':'No selected inputs yet'));
    button.dataset.reportFocus=`area:${area.id}`;
    button.addEventListener('click',()=>areaDetails(area.id));actions.append(button);
  }
  if(project.synthetic)content.append(node('p','','This example uses synthetic inputs. No role analysis was run. Open a decision area to inspect the example calculation.'));
  else agentDetails(reportSection(content,'role-report',`${persona.name}’s recorded report`),null,roleId,{heading:false,showAction:false});
  finishReport(frame);
}
function openRecordedDiscussion(id){
  const record=getRecordedDiscussion(project).find(item=>item.id===id),content=$('detail-content');
  const frame=beginReport(`review:${id}`,record?`${getPersona(record.roleId).name} · Saved evidence review`:'Evidence review updated');
  if(!record){content.append(node('p','','This review no longer applies to the current project inputs. The latest evidence is available in the decision areas.'));finishReport(frame);return;}
  content.append(node('p','report-lead',record.text));
  const available=[...project.sources,...(project.decision.model?.calculationSources??[])];
  for(const id of record.sourceIds){const source=available.find(item=>item.id===id);if(!source)continue;
    const article=node('article','source-item');article.append(node('h4','',source.label||'Recorded source'));
    reportSection(article,`recorded-source:${source.id}`,'Full source excerpt').append(node('blockquote','',source.quote||''));
    if(source.url)article.append(sourceLink('Open original source',source.url));content.append(article);
  }
  finishReport(frame);
}
function refreshDetails() { detailView === 'support' ? supportDetails() : detailView==='listing' ? openListingDetails() : detailView.startsWith('role:')?openRoleAnalysis(detailView.slice(5)):detailView.startsWith('review:')?openRecordedDiscussion(detailView.slice(7)):areaDetails(detailView); }
function openListingDetails() {
  const frame=beginReport('listing','Listing availability'),content=$('detail-content');
  listingDetails(content,{heading:false});
  researchActions(content);
  const checks=reportSection(content,'listing-checks','Public-check details');
  checks.append(node('p','',project.research.message??'Public data checks have not run yet.'));
  if(project.research.identity)checks.append(node('p','',`Matched address: ${project.research.identity.address}. ${project.research.identity.match==='user_confirmed'?'Confirmed by you and rechecked at the source.':'Exact address match.'}`));
  for(const check of project.research.checks)checks.append(node('p','research-check',`${check.label} · ${check.state.replaceAll('_',' ')} — ${check.message}`));
  finishReport(frame);
}

$('entry-form').addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return;
  closeAddressSuggestions();
  errorAt('entry-error');
  let created=false;
  try {
    if(!propertyWorkspace.canWrite())throw new Error('Sign in with ChatGPT to save a home.');
    if(!propertyWorkspace.canCreate())throw new Error('You already have two homes. Open Your homes to switch or delete one before adding another.');
    const address = $('property-address').value.trim();
    if (!address||!/\p{L}/u.test(address)||/^\d[\d\s/A-Za-z-]*$/u.test(address.split(',')[0])&&!/\d[A-Za-z]?\s+\p{L}{2,}/u.test(address.split(',')[0])) { $('property-address').focus(); throw new Error('Enter the road name as well as the street number, or choose an address suggestion.'); }
    const priceCents = priceValue(entryPrice.read());
    const attemptIdentity=JSON.stringify([address,priceCents]);
    if(createAttempt?.identity!==attemptIdentity)createAttempt={identity:attemptIdentity,key:crypto.randomUUID()};
    setBusy(true);
    showProject(await api('/api/projects', 'POST', { address, priceCents,idempotencyKey:createAttempt.key },{timeoutMs:8000}));
    created=true;createAttempt=null;void propertyWorkspace.loadProjects().catch(error=>errorAt('app-error',error.message));
  } catch (error) { errorAt('entry-error', error.message); }
  finally { setBusy(false);if(created)void initialResearch(); }
});
$('go-home').addEventListener('click', () => { history.pushState(null, '', location.pathname + location.search); showEntry(); $('property-address').focus(); });
$('focus-back-home').addEventListener('click', () => $('go-home').click());
for (const id of ['open-team-options', 'room-settings']) $(id).addEventListener('click', () => { focusChat.closeRoom(); $('open-about').click(); });
window.addEventListener('popstate', route);
window.addEventListener('hashchange', route);
$('support-status').addEventListener('click', supportDetails);
$('open-metrics').addEventListener('click',()=>openDialog('metrics-dialog'));
$('open-support-details').addEventListener('click',()=>{closeDialog('metrics-dialog');supportDetails();});
$('listing-status').addEventListener('click',openListingDetails);
$('view-review').addEventListener('click',supportDetails);
$('chat-recipient').addEventListener('change',()=>workroom.select($('chat-recipient').value));
$('chat-evidence').addEventListener('click',()=>{const role=workroom.getSelectedRole();if(role!=='team')openRoleAnalysis(role);});
$('chat-text').addEventListener('input',()=>{if(project)conversationDrafts.save(project.id,$('chat-text').value);renderSuggestions();});
$('chat-messages').addEventListener('scroll',()=>{if($('chat-messages').scrollHeight-$('chat-messages').clientHeight-$('chat-messages').scrollTop<=32)$('chat-latest').hidden=true;},{passive:true});
$('chat-latest').addEventListener('click',()=>{$('chat-messages').scrollTop=$('chat-messages').scrollHeight;$('chat-latest').hidden=true;});
$('chat-send').addEventListener('pointerdown',event=>{if(document.activeElement===$('chat-text'))event.preventDefault();});
$('voice-chat').addEventListener('click',()=>{if(busy||!project)return;if($('voice-chat').dataset.state==='listening')voice.stop();else voice.start();});
$('chat-text').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('chat-form').requestSubmit(); } });
$('chat-form').addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return;
  const draft=$('chat-text').value,text=draft.trim(); if (!text||!project) return;
  const request=recipientContext.capture(text,project.messages);
  let accepted=false,savedReply=null;
  const id=project.id,navigation=routeGeneration;conversationDrafts.save(id,draft);followNextReply=true;
  sendingMessage=true;errorAt('chat-error'); setBusy(true);
  try {
    let value;
    if(focusChat.isMeetingRequest(text))value=await focusChat.startMeeting(text,{fromComposer:true});
    else {
      focusChat.pause('submitted');await focusChat.settled();
      if(project?.id!==id||navigation!==routeGeneration)return;
      value=await submitInformation(request);
    }
    if(!value)return;
    accepted=true;
    savedReply=value?.messages?.filter(message=>message.role==='assistant').at(-1);
    if(conversationDrafts.sent(id,draft)&&project?.id===id&&$('chat-text').value===draft){$('chat-text').value='';workspace.resizeComposer();workroom.submitted();}
  }
  catch (error) { if (project?.id===id&&navigation===routeGeneration)errorAt('chat-error',error.message); }
  finally {
    followNextReply=false;sendingMessage=false;setBusy(false);
    if(accepted&&savedReply&&project?.id===id&&navigation===routeGeneration){
      const display=messagePresentation(savedReply);
      if(ROLE_IDS.includes(display.authorRoleId))workroom.respond({roleId:display.authorRoleId,kind:'reply',text:[display.text,display.question].filter(Boolean).join(' '),allowEmptyComposer:true});
    }
  }
});
// Expected-price draft lifecycle. Dismissal keeps the bound input and its
// validation state; a newer saved amount never silently changes a dirty draft.
function priceDraftEdited(){
  const input=$('new-price');
  return Boolean(priceDraft&&(input.value!==priceDraft.initialValue||input.readOnly!==priceDraft.initialReadOnly||input.validity.customError||!$('price-error').hidden));
}
function resetPriceDraft(){
  const legacy=project.priceCents%100!==0;
  editPrice.reset(legacy?money(project.priceCents):String(project.priceCents/100),{readOnly:legacy});
  $('legacy-price-notice').hidden=!legacy;$('replace-legacy-price').hidden=!legacy;
  errorAt('price-error');
  priceDraft={projectId:project.id,baselinePriceCents:project.priceCents,reviewedPriceCents:project.priceCents,
    initialValue:$('new-price').value,initialReadOnly:legacy,navigation:routeGeneration,route:location.hash};
}
function priceDraftCurrent(draft=priceDraft){
  return Boolean(draft&&project?.id===draft.projectId&&routeGeneration===draft.navigation&&location.hash===draft.route&&draft.route===`#/project/${draft.projectId}`);
}
function refreshUntouchedPrice(){
  resetPriceDraft();
  errorAt('price-error',`The saved price is now NZ$ ${money(project.priceCents)}. The unchanged editor has been refreshed. Review this amount before updating.`);
}
function reviewPriceConflict(draft,priceCents){
  draft.reviewedPriceCents=project.priceCents;
  errorAt('price-error',`The saved price changed from NZ$ ${money(draft.baselinePriceCents)} to NZ$ ${money(project.priceCents)} while this draft was open. Your NZ$ ${money(priceCents)} draft has been kept. Review these amounts, then choose Update decision again to replace the saved price.`);
}
const priceRouteMessage='The active property changed. Close this editor and reopen Expected price for the current property before updating.';
$('open-price').addEventListener('click', () => {
  if(busy||!project)return;
  if(!priceDraft||priceDraft.projectId!==project.id||(!priceDraftEdited()&&priceDraft.baselinePriceCents!==project.priceCents))resetPriceDraft();
  priceDraft.navigation=routeGeneration;priceDraft.route=location.hash;
  openDialog('price-dialog');$('new-price').focus();
});
$('replace-legacy-price').addEventListener('click',()=>{
  if(busy)return;
  if(!priceDraftCurrent()){errorAt('price-error',priceRouteMessage);return;}
  editPrice.reset('');$('legacy-price-notice').hidden=true;$('replace-legacy-price').hidden=true;$('new-price').focus();
});
$('price-form').addEventListener('submit', async event => {
  event.preventDefault();if(busy)return;
  const draft=priceDraft,input=$('new-price');
  if(!priceDraftCurrent(draft)){errorAt('price-error',priceRouteMessage);return;}
  if(!priceDraftEdited()&&project.priceCents!==draft.baselinePriceCents){refreshUntouchedPrice();return;}
  if(input.readOnly){closeDialog('price-dialog');return;}
  let priceCents;
  try {priceCents=priceValue(editPrice.read());}
  catch(error){errorAt('price-error',error.message);return;}
  if(project.priceCents!==draft.reviewedPriceCents){reviewPriceConflict(draft,priceCents);return;}
  const id=draft.projectId,savedPriceCents=project.priceCents;
  errorAt('price-error');setBusy(true);input.disabled=true;
  try {
    let value;
    for(let attempt=0;attempt<2;attempt++){
      try {value=await api(`/api/projects/${id}/price`,'POST',{priceCents,expectedRevision:project.revision});break;}
      catch(error){
        if(error.status!==409)throw error;
        if(!priceDraftCurrent(draft))return;
        const latest=await api(`/api/projects/${id}`);
        if(!priceDraftCurrent(draft))return;
        showProject(latest);
        if(project.priceCents!==savedPriceCents){
          if(!priceDraftEdited())refreshUntouchedPrice();else reviewPriceConflict(draft,priceCents);
          return;
        }
        if(attempt===1)throw new Error('The project changed again while saving. Your draft is kept. Review the saved price and choose Update decision again.');
      }
    }
    const current=priceDraftCurrent(draft);
    if(priceDraft===draft){priceDraft=null;closeDialog('price-dialog');}
    if(current){showProject(value);scheduleAnalysis();}
  }
  catch(error){if(priceDraftCurrent(draft))errorAt('price-error',error.message);}
  finally {input.disabled=false;setBusy(false);}
});
$('open-about').addEventListener('click',()=>{$('request-delete').hidden=!project;propertyWorkspace.syncAccess();openDialog('about-dialog');syncConsumerWelcome();});
const problemEntry = node('button', 'text-button', 'Create problem report');
problemEntry.type = 'button'; problemEntry.addEventListener('click', openProblemReport);
$('about-dialog').append(problemEntry);
$('copy-problem').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('problem-text').value);
    $('problem-status').textContent = 'Copied locally. Submission status: not sent.';
  } catch {
    $('problem-text').focus(); $('problem-text').select();
    $('problem-status').textContent = 'Copy manually from the text box or download it. Submission status: not sent.';
  }
});
$('download-problem').addEventListener('click', () => {
  try {
    const url = URL.createObjectURL(new Blob([$('problem-text').value], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'home-decision-problem.txt';
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('problem-status').textContent = 'Downloaded locally. Submission status: not sent.';
  } catch {
    $('problem-text').focus(); $('problem-text').select();
    $('problem-status').textContent = 'Copy manually from the text box. Submission status: not sent.';
  }
});
$('attach-chat').addEventListener('click', () => { if (!busy && project) $('document-file').click(); });
$('document-file').addEventListener('change', async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file || !project || busy) return;
  const id=project.id,navigation=routeGeneration,epoch=++documentReadEpoch;
  documentReadController?.abort();documentReadController=new AbortController();const controller=documentReadController;
  const current=()=>epoch===documentReadEpoch&&project?.id===id&&navigation===routeGeneration;
  openConversation(); errorAt('chat-error'); setBusy(true);
  try {
    const input=await readDocumentInput(file,{projectId:id,signal:controller.signal,onState:({stage,message})=>{if(current()){$('document-status').textContent=message;$('document-status').dataset.state=stage;$('document-status').hidden=false;}}});
    if(!current())return;
    focusChat.pause('document');await focusChat.settled();if(!current())return;
    const value=await submitInformation(input,{projectId:id,navigation});if(!value||!current())return;
    const ingestion=value.latestIngestion,state=ingestion?.analysisState;
    const outcome=state==='duplicate'?'Already saved. The existing extract was reused; no duplicate evidence was added.':state==='excluded'?'Saved as excluded evidence. Its property match or source scope needs review before it can affect this home.':state==='complete'?'Readable extract saved and evaluated against current requirements. Extracted statements remain unverified.':'The document was saved. Review its source and open questions in the evidence details.';
    const delta=value.latestEvidenceDelta,changed=delta?.changedAreas?.map(area=>typeof area==='string'?area:area.label??area.id).filter(Boolean)??[];
    $('document-status').textContent=`${file.name}: ${outcome}${value.readerConfigured?` Source reading: ${reviewPresentation(value).label}.`:''}${changed.length?` Updated: ${changed.join(', ')}.`:''}`;$('document-status').dataset.state=state??'saved';$('document-status').hidden=false;
  } catch (error) { if(current()){errorAt('chat-error',error.message);$('document-status').hidden=true;} }
  finally { if(documentReadController===controller)documentReadController=null;setBusy(false); }
});
void propertyWorkspace.initialize().then(authenticated=>{
  if(authenticated){void route().then(()=>{if(typeof restoreGuest==='function')restoreGuest(document,entryPrice);});return;}
  const savedHomeHash=location.hash;
  showEntry();
  if(savedHomeHash)errorAt('app-error','Sign in to open this saved home.');
});
runtimeMode=document.querySelector('meta[name="home-decision-runtime"]')?.content??null;
if(['fixture','ui-fixture'].includes(runtimeMode))$('entry-submit-label').textContent='Start a sample project';
if(runtimeMode==='ui-fixture'){
  const notice='Fictional UI test mode. Property data and role replies are scripted examples; no external public checks, AI provider or OCR calls. Sending information still saves it in this test project and may recalculate the decision.';
  dataNotice=notice;
  $('runtime-notice').hidden=false;$('runtime-notice').textContent=notice;
  $('idg-test-banner').hidden=false;$('idg-test-banner').textContent='Fictional preview · Sample property data and scripted role replies.';$('idg-test-banner').title=notice;
  $('open-about').textContent='···';
  $('entry-test-notice').textContent='Use 11 Sample Road, Example Suburb, Auckland to see scripted roles, or Example address, Auckland for the synthetic decision.';
  $('about-app').textContent=`One home. Six perspectives. Your decision. ${notice}`;
  $('about-data').textContent='This separate fictional test saves information in its own SQLite database. No live model, public data provider or OCR service is used. Use fictional notes only.';
  $('chat-processing-notice').textContent='Fictional test: Send saves information and may recalculate. Role responses use a local script.';
}
if(['fixture','public'].includes(runtimeMode)){
  $('runtime-notice').hidden=false;
  $('runtime-notice').textContent=runtimeMode==='fixture'
    ?'Fictional test mode. Suggestions use sample addresses only; public checks, AI and OCR are disabled.'
    :'Local public-data mode. Typing an address starts public address lookups; submitting it starts public property checks. AI and OCR are disabled.';
  $('about-data').textContent='This separate local preview stores your project, conversation and extracted text in its own SQLite database for up to 30 days. AI and OCR are disabled. Use fictional notes and documents for testing. Copying or downloading a problem report does not send it.';
  if(runtimeMode==='fixture'){
    $('entry-test-notice').textContent='Fictional test mode: use a sample address or type Example address, Auckland for the synthetic decision. Public checks, AI and OCR are disabled. Open Projects & settings for saved projects and processing details.';
    $('about-app').textContent='This is a separate local test app. Address suggestions are fictional sample data; no public property checks or AI calls are made. The named example uses synthetic information.';
  }else $('about-app').textContent='This separate local app can look up public Auckland addresses and start public property checks after your input. AI and OCR are disabled; deterministic calculation remains available.';
}
if(runtimeMode==='public-data'){
  dataNotice='Only the property address and geometry go to public agency data services. Your signed-in account keeps up to two homes, their conversations and readable document extracts until you delete them; buyer preferences are shared between your homes. When a source reader and its budgets are configured, relevant saved extracts, requirements and calculated context may be sent to that reader. Otherwise AI reading is unavailable. OCR is not configured. Original PDFs are not uploaded. Optional voice dictation may use your browser’s speech service and inserts a draft for you to review. Character conversations and huddles use scripts. Delete a home in Your homes to remove its saved information; shared preferences and account usage totals remain.';
  $('runtime-notice').hidden=false;$('runtime-notice').textContent='Property checks depend on configured sources. Saved inputs use deterministic calculations. Character conversations are scripted. Source reading requires a configured provider and usage budgets. Scanned-PDF OCR is unavailable.';
  $('idg-test-banner').hidden=false;$('idg-test-banner').textContent='Decision preview · Check source availability and missing information.';
  $('entry-submit-label').textContent='Check this home';$('property-address').placeholder='e.g. 12 Example Street, Auckland';
  $('entry-test-notice').textContent='Free checklist · AI document reading is optional.';
  $('about-app').textContent='This preview evaluates your saved inputs using deterministic calculations. Public property checks run only when the source has valid data-use permission and resource limits are configured. Unavailable records, listings and missing professional checks remain unknown. Character replies and huddles use scripts. Saved fictional examples remain marked as examples.';
  $('about-data').textContent=dataNotice;$('chat-processing-notice').textContent='Send saves your inputs and may recalculate the decision. Colleague replies and huddles are scripted. Source reading requires a configured provider and usage budgets.';
}
// Re-evaluate source age on an open page without re-sending an address to an external provider.
setInterval(async () => {
  if (!project || busy || researching || document.hidden) return;
  const id = project.id;
  try {
    const value = await api(`/api/projects/${id}`);
    if (project?.id === id && !busy && !researching && (value.revision !== project.revision || value.decision.completeness !== project.decision.completeness)) {
      showProject(value); if ($('detail-dialog').open) refreshDetails();
    }
  } catch {}
}, 60_000);
