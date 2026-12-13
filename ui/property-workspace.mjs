import {renderDossier} from './dossier.mjs';
import {renderFollowUps,renderBoundaries} from './follow-ups.mjs';
const copy=value=>structuredClone(value);
const buyerVersion=view=>view?.buyerVersion??view?.buyerContext?.version??0;
const money=value=>value==null?'Unknown':`NZ$ ${new Intl.NumberFormat('en-NZ',{maximumFractionDigits:2}).format(value/100)}`;
const textValue=value=>value==null?'':String(value);
const itemText=item=>typeof item==='string'?item:item?.text??item?.message??item?.label??'';
const actionLabel=item=>item?.action==='preferences'?'Review my needs':item?.action==='upload'?({building:'Add building report',lim:'Add LIM report',title:'Add title document',insurance:'Add insurance details'}[item.documentType]??'Add a document'):'Open the next check';
const readable=value=>String(value??'Unknown').replaceAll('_',' ');
const changeLabel=key=>({priceCents:'Proposed offer',budget_cap_cents:'Maximum purchase budget',min_bedrooms:'Minimum bedrooms',max_commute_minutes:'Maximum commute',annual_rate_percent:'Mortgage rate',loan_term_years:'Loan term',minBedrooms:'Hard bedroom requirement',maxCommuteMinutes:'Hard commute limit',gardenSize:'Garden preference'})[key.split('.').at(-1)]??readable(key);
const safeSourceURL=value=>{try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}};

/** A preview is bound to one saved home, buyer version and navigation visit. */
export function createScenarioController({getProject,getNavigationVersion=()=>0,request,onApplied=()=>{},onChange=()=>{}}={}){
  let epoch=0,active=false,binding=null,changes={},result=null,status='idle',error='';
  const current=()=>active&&getProject()?.id===binding?.id&&getNavigationVersion()===binding?.navigation;
  const unchanged=()=>current()&&getProject().revision===binding.revision&&buyerVersion(getProject())===binding.buyerVersion;
  const valid=token=>token===epoch&&current();
  const state=()=>({active,binding:binding&&{...binding},changes:copy(changes),result,status,error,canApply:Boolean(result&&(!result.comparisonPreview||typeof result.previewBinding==='string'&&result.previewBinding.length>0)&&status==='previewed'&&unchanged())});
  const emit=()=>onChange(state());
  function clear(nextActive){epoch++;active=nextActive;changes={};result=null;status='idle';error='';}
  return {
    get state(){return state();},
    open(){const project=getProject();if(!project)throw new Error('Open a home before trying a scenario.');clear(true);binding={id:project.id,revision:project.revision,buyerVersion:buyerVersion(project),navigation:getNavigationVersion()};emit();},
    setChanges(value){if(status==='applying')return;epoch++;changes=copy(value??{});result=null;status='idle';error='';emit();},
    reset(){if(status==='applying')return;clear(active&&current());if(active){binding={id:getProject().id,revision:getProject().revision,buyerVersion:buyerVersion(getProject()),navigation:getNavigationVersion()};}emit();},
    close(){if(status==='applying')return;clear(false);binding=null;emit();},
    async preview(){
      if(!current())throw new Error('This scenario belongs to a different home. Open a new scenario for the current home.');
      if(!Object.keys(changes).length)throw new Error('Change an assumption before previewing.');
      binding={...binding,revision:getProject().revision,buyerVersion:buyerVersion(getProject())};
      const token=++epoch,submitted=copy(changes),snapshot={...binding};status='previewing';result=null;error='';emit();
      try{
        const value=await request(`/api/projects/${snapshot.id}/scenario`,'POST',{expectedRevision:snapshot.revision,buyerVersion:snapshot.buyerVersion,changes:submitted});
        if(!valid(token))return null;
        if(!unchanged()||value?.kind!=='simulation'||value.baseRevision!==snapshot.revision||value.buyerVersion!==snapshot.buyerVersion)throw new Error('The saved home or buyer preferences changed. Preview the scenario again.');
        result=value;status='previewed';emit();return value;
      }catch(err){if(valid(token)){status='idle';error=err.message;emit();throw err;}return null;}
    },
    async apply(mode='all'){
      if(!state().canApply)throw new Error('Preview the current scenario again before applying it.');
      if(!['offer','preferences','all'].includes(mode))throw new Error('Choose which scenario changes to apply.');
      const token=++epoch,snapshot={...binding},submitted=copy(changes);status='applying';error='';emit();
      try{
        const value=await request(`/api/projects/${snapshot.id}/scenario/apply`,'POST',{expectedRevision:snapshot.revision,buyerVersion:snapshot.buyerVersion,changes:submitted,apply:mode,...(result.previewBinding?{previewBinding:result.previewBinding}:{})});
        if(!valid(token))return null;
        if(value?.project?.id!==snapshot.id)throw new Error('The service returned a different home. Your displayed home has not changed.');
        active=false;result=null;status='applied';onApplied(value);emit();return value;
      }catch(err){if(valid(token)){status='idle';result=null;error=err.message;emit();throw err;}return null;}
    },
  };
}

function numeric(raw,label,{min=0,max=100000000,integer=false,multiplier=1}={}){
  if(raw==null||String(raw).trim()==='')return null;
  const value=Number(String(raw).replaceAll(',',''));
  if(!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))throw new Error(`Enter a valid ${label}${integer?' as a whole number':''}.`);
  return Math.round(value*multiplier*1000000)/1000000;
}

// Form names intentionally stay independent of server field names; money is entered in NZD.
export const preferenceFields={
 budget:['inputs','budget_cap_cents','maximum purchase budget',1,100000000,100],bedrooms:['inputs','min_bedrooms','minimum bedrooms',1,20],commute:['inputs','max_commute_minutes','maximum commute',1,300,1,false],rate:['inputs','annual_rate_percent','mortgage rate',0,30,1,false],term:['inputs','loan_term_years','loan term',1,40,1,false],
 deposit:['inputs','deposit_cents','deposit',0,100000000,100],income:['inputs','income_monthly_cents','monthly income',0,1000000,100],expenses:['inputs','expenses_monthly_cents','monthly expenses',0,1000000,100],debt:['inputs','debt_monthly_cents','monthly debt',0,1000000,100],buffer:['inputs','buffer_monthly_cents','monthly buffer',0,1000000,100],loanLimit:['inputs','loan_limit_cents','approved loan limit',0,100000000,100],bathrooms:['inputs','min_bathrooms','minimum bathrooms',1,20],parking:['inputs','min_covered_parking','covered parking',0,20],transit:['inputs','max_walk_to_transit_minutes','walk to transit',Number.MIN_VALUE,180,1,false],
 hardBedrooms:['hardConstraints','minBedrooms','hard bedroom minimum',1,20],hardCommute:['hardConstraints','maxCommuteMinutes','hard commute maximum',1,600,1,false],hardBathrooms:['hardConstraints','minBathrooms','hard bathroom minimum',1,20],hardParking:['hardConstraints','minCoveredParking','hard parking minimum',0,20],hardTransit:['hardConstraints','maxWalkToTransitMinutes','hard walk maximum',1,300,1,false],hardOwnership:['hardConstraints','maxMonthlyOwnershipCents','hard monthly ownership maximum',0,1000000,100],
};
const briefFields={garden:'gardenSize',budgetFlexibility:'budgetFlexibility',destination:'commuteDestination',commuteMode:'commuteMode',commuteTime:'commuteTime',notes:'notes'};
const priorityFields={priorityLifestyle:'lifestyle',priorityLocation:'location',priorityMarket:'market',priorityProperty:'property',priorityViewing:'viewing',priorityFinance:'finance'};
const flagFields=['requireFreehold','excludeMaterialIssues','requireClearTitle'];
const allFieldNames=[...Object.keys(preferenceFields),...Object.keys(briefFields),...Object.keys(priorityFields),...flagFields];
/** Only supplied controls are patched. Empty values explicitly stay unknown. */
export function preferencePatch(fields={}){
 const patch={inputs:{},hardConstraints:{},brief:{}};
 for(const [name,[category,key,label,min,max,multiplier=1,integer=true]] of Object.entries(preferenceFields))if(Object.hasOwn(fields,name)){
  const value=numeric(fields[name],label,{min,max,integer:multiplier===100?false:integer,multiplier});
  if(multiplier===100&&value!==null&&!Number.isSafeInteger(value))throw new Error(`Enter ${label} to the nearest cent.`);
  patch[category][key]=value;
 }
 for(const [name,key] of Object.entries(briefFields))if(Object.hasOwn(fields,name)){
  const value=String(fields[name]??'').trim()||null;
  if(value&&(value.length>1000||/[\u0000-\u001f]/.test(value)))throw new Error('Use readable brief text, up to 1,000 characters.');
  if(name==='garden'&&value&&!['small','large','flexible'].includes(value))throw new Error('Choose a garden preference.');
  if(name==='budgetFlexibility'&&value&&!['fixed','flexible'].includes(value))throw new Error('Choose a budget flexibility preference.');
  patch.brief[key]=value;
 }
 for(const key of flagFields)if(Object.hasOwn(fields,key)){
  const value=fields[key];if(!['',null,'true','false',true,false].includes(value))throw new Error('Choose a valid hard constraint.');
  patch.hardConstraints[key]=value===''||value===null?null:value===true||value==='true';
 }
 for(const [name,key] of Object.entries(priorityFields))if(Object.hasOwn(fields,name)){
  patch.priorities??={};const value=fields[name]===''?null:Number(fields[name]);
  if(value!==null&&![.5,1,1.5,2].includes(value))throw new Error('Choose a supported priority.');patch.priorities[key]=value;
 }
 // Retain the initial shortcut controls for existing clients; dedicated hard limits take precedence.
 if(Object.hasOwn(fields,'strictBedrooms')&&!Object.hasOwn(fields,'hardBedrooms'))patch.hardConstraints.minBedrooms=fields.strictBedrooms?patch.inputs.min_bedrooms:null;
 if(Object.hasOwn(fields,'strictCommute')&&!Object.hasOwn(fields,'hardCommute'))patch.hardConstraints.maxCommuteMinutes=fields.strictCommute?patch.inputs.max_commute_minutes:null;
 return patch;
}
export function changedPreferencePatch(patch,base={}){
 const changes={};for(const [category,values] of Object.entries(patch))for(const [key,value] of Object.entries(values))if(JSON.stringify(value)!==JSON.stringify(base[category]?.[key]??null)){changes[category]??={};changes[category][key]=value;}return changes;
}
export function decisionConclusion(view){
 const summary=view?.summary??{},decision=view?.decision??{},brief=summary.decisionBrief??view?.decisionBrief??decision.decisionBrief;
 const rows=summary.hardConstraints??decision.hardConstraints??[],blocker=rows.find(row=>row.status==='fail')??rows.find(row=>row.status==='unknown');
 const headlines={over_budget:'The proposed offer exceeds your budget.',hard_constraint:'A hard requirement is not met.',constraint_unknown:'Confirm the missing requirement evidence.',needs_review:'A reported issue needs review.',finance_hold:'Confirm the financial limits.',conflict:'Resolve conflicting evidence.',insufficient:'More evidence is needed.',clarification:'Confirm your maximum budget.',not_for_sale:'Confirm this home is for sale.',provisional:'Conditional support — checks still apply.'};
 const actions=summary.nextActions??decision.nextActions??[];
 return {headline:brief?.headline??headlines[decision.state]??'More evidence is needed.',reason:brief?.reason??blocker?.message??(itemText(decision.model?.gates?.[0])||'Review the saved inputs and current evidence before deciding.'),nextAction:brief?.nextAction??brief?.nextStep??actions[0]??{text:'Review the saved evidence and missing checks.',action:'review',projectId:view?.id},actions};
}

/** Account, two-home navigation and explicitly applied decision tools. */
export function mountPropertyWorkspace({document=globalThis.document,getProject,getNavigationVersion=()=>0,request,
  onProject=()=>{},onOpenProject=onProject,onNewHome=()=>{},onDeleted=()=>{},onBeforeNavigate=()=>{},
  onError=()=>{},onAction=()=>{},onAccountChange=()=>{},hasLegacySession=()=>false,forgetLegacySession=()=>{},isBusy=()=>false}={}){
  const $=id=>document.getElementById(id),cleanups=[];
  let accountFailed=false,session=null,collection={projects:[],count:0,limit:2},buyerContext=null,collectionEpoch=0,openEpoch=0,disposed=false,deleteTarget=null,deleting=false;
  let preferenceVersion=null,preferenceEpoch=0,comparisonEpoch=0,scenarioFields=null,lastProjectId=null,dossierEpoch=0,dossierLimit=6,dossierBusy=false,workflowBusy=false,boundaryEpoch=0,boundaryResult=null,boundaryBinding=null,boundaryLoading=false;
  const listen=(target,type,handler)=>{target?.addEventListener(type,handler);cleanups.push(()=>target?.removeEventListener(type,handler));};
  const node=(tag,className='',value)=>{const item=document.createElement(tag);item.className=className;if(value!=null)item.textContent=value;return item;};
  const show=id=>{if(!$(id).open)$(id).showModal();};
  const close=id=>{if($(id).open)$(id).close();};
  const error=(id,message='')=>{$(id).textContent=message;$(id).hidden=!message;};
  const button=(label,handler,className='text-button')=>{const item=node('button',className,label);item.type='button';item.addEventListener('click',handler);return item;};
  const signedIn=()=>session?.authenticated===true;
  const safeAuthPath=(value,fallback)=>typeof value==='string'&&value.startsWith('/')&&!value.startsWith('//')?value:fallback;
  function syncAccess(){
    const authenticated=signedIn(),full=collection.count>=collection.limit;
    document.body.dataset.authState=session?(authenticated?'signed-in':'signed-out'):accountFailed?'error':'loading';
    document.body.dataset.projectCapacity=full?'full':'available';
    $('entry-fields').disabled=!authenticated||full;
    $('entry-submit').disabled=!authenticated||full||isBusy();
    $('add-home').disabled=!authenticated||full;
    for(const id of ['open-preferences','homes-preferences','open-compare','homes-compare','open-scenario','open-dossier'])$(id).disabled=!authenticated;
    $('account-signin').hidden=authenticated;$('account-signout').hidden=!authenticated;
    $('account-signin').href=safeAuthPath(session?.signInPath,'/signin-with-chatgpt?return_to=/');
    $('account-signout').href=safeAuthPath(session?.signOutPath,'/signout-with-chatgpt?return_to=/');
    $('account-status').textContent=session?(authenticated?`Signed in${session.user?.displayName?` as ${session.user.displayName}`:''}`:'Sign in to keep your homes and shared preferences with your account.'):accountFailed?'Account unavailable. Try again.':'Checking your account…';
    $('entry-account-status').textContent=$('account-status').textContent;$('entry-signin').hidden=true;$('entry-signin').href=$('account-signin').href;$('entry-homes').disabled=!authenticated;
    $('account-retry').hidden=document.body.dataset.authState!=='error';
    $('legacy-import').hidden=!hasLegacySession();$('legacy-import').disabled=!authenticated;
    $('entry-capacity').hidden=!authenticated||!full;
    $('entry-capacity').textContent=full?`You have ${collection.count} saved homes. Open Your homes to switch or delete one before adding another.`:'';
    $('homes-capacity').textContent=`${collection.count} of ${collection.limit} homes saved${collection.legacyOverLimit?' · Previous homes are kept; remove one to make space.':''}`;
    $('home-count').textContent=`${collection.count}/${collection.limit}`;
  }
  function renderHomes(){
    const host=$('homes-list');host.replaceChildren();
    if(!collection.projects.length)host.append(node('p','workspace-empty','No homes saved yet. Start with one home; comparison is optional.'));
    for(const home of collection.projects){
      const card=node('article','saved-home-card');card.dataset.projectId=home.id;
      const open=button(home.address,()=>void openHome(home),'saved-home-open');
      open.setAttribute('aria-label',`Open ${home.address}`);card.append(open,node('p','saved-home-price',`Proposed offer · ${money(home.priceCents)}`));
      if(getProject()?.id===home.id)card.append(node('span','current-home-badge','Current home'));
      const remove=button('Delete',()=>requestDelete(home),'text-button saved-home-delete');remove.setAttribute('aria-label',`Delete ${home.address}`);card.append(remove);host.append(card);
    }
    syncAccess();
  }
  async function loadProjects(){
    if(!signedIn())return null;
    const token=++collectionEpoch,value=await request('/api/projects');
    if(disposed||token!==collectionEpoch)return null;
    if(!Array.isArray(value?.projects))throw new Error('Your saved homes could not be read. Try again.');
    collection={...value,count:value.count??value.projects.length,limit:value.limit??2};buyerContext=value.buyerContext??buyerContext;renderHomes();return collection;
  }
  async function initialize(){
    accountFailed=false;syncAccess();error('account-error');
    try{
      const value=await request('/api/session');if(disposed)return false;
      if(session&&JSON.stringify(session.user)!==JSON.stringify(value.user))onAccountChange();
      session=value;syncAccess();if(signedIn())await loadProjects();return signedIn();
    }catch(err){session=null;accountFailed=true;syncAccess();error('account-error',err.message);return false;}
  }
  async function openProjects(){
    error('homes-error');show('homes-dialog');renderHomes();
    if(!signedIn()){$('homes-error').textContent='Sign in to view your saved homes.';$('homes-error').hidden=false;return;}
    try{await loadProjects();}catch(err){error('homes-error',err.message);}
  }
  async function openHome(home){
    if(!signedIn()||isBusy())return;
    const token=++openEpoch;onBeforeNavigate();const navigation=getNavigationVersion();error('homes-error');
    try{
      const value=await request(`/api/projects/${home.id}`);
      if(disposed||token!==openEpoch||navigation!==getNavigationVersion()||!$('homes-dialog').open)return;
      onOpenProject(value);close('homes-dialog');close('about-dialog');
    }catch(err){if(token===openEpoch)error('homes-error',err.message);}
  }
  function requestDelete(home=getProject()){
    if(!home||!signedIn())return;
    deleteTarget={id:home.id,address:home.address,revision:home.revision};
    $('delete-property-name').textContent=home.address;error('delete-error');show('delete-dialog');
  }
  async function confirmDelete(){
    if(deleting||!deleteTarget||!signedIn())return;
    const target={...deleteTarget};deleting=true;$('confirm-delete').disabled=true;error('delete-error');
    try{
      await request(`/api/projects/${target.id}`,'DELETE',{expectedRevision:target.revision});
      if(disposed)return;
      close('delete-dialog');deleteTarget=null;onDeleted(target.id);await loadProjects();
    }catch(err){if(!disposed)error('delete-error',err.message);}
    finally{deleting=false;$('confirm-delete').disabled=false;}
  }
  function appendReferences(parent,ids,sources,refs=[]){
    if(!sources?.size)return;
    const referenced=new Set();
    for(const ref of refs??[]){const match=sources.get(ref.sourceId);if(!match)continue;referenced.add(ref.sourceId);
      const excerpt=node('div','evidence-excerpt');if(ref.quote)excerpt.append(node('blockquote','',ref.quote));
      excerpt.append(node('span','workspace-muted',`${ref.page!=null?`Page ${ref.page} · `:''}${match.source.label??'Source'}`));parent.append(excerpt);
    }
    const links=node('span','source-references');
    for(const id of new Set([...(ids??[]),...referenced])){const ref=sources.get(id);if(!ref)continue;
      links.append(button(ref.source.label??'View source',()=>{if(ref.outerDisclosure)ref.outerDisclosure.open=true;ref.disclosure.open=true;ref.article.scrollIntoView?.({block:'nearest',behavior:'smooth'});ref.article.focus?.({preventScroll:true});},'source-reference-button'));
    }
    if(links.children.length)parent.append(links);
  }
  async function performAction(item){
    if(isBusy())return;
    const id=item.projectId??getProject()?.id,navigation=getNavigationVersion();if(!id)return;
    try{
      if(getProject()?.id!==id){const token=++openEpoch,value=await request(`/api/projects/${id}`);if(disposed||token!==openEpoch||getNavigationVersion()!==navigation||value?.id!==id)return;onBeforeNavigate();onOpenProject(value);}
      if(getProject()?.id!==id)return;
      close('comparison-dialog');close('team-room-dialog');
      if(item.action==='preferences')await openPreferences();else onAction({...item,projectId:id,action:item.action??'review'});
    }catch(err){onError(err.message);error('comparison-error',err.message);}
  }
  function appendList(parent,label,items,{empty,sources,sourceMapFor,actions=false,simulation=false}={}){
    const section=node('section','comparison-section');section.append(node('h4','',label));
    if(items?.length){
      const createList=(values,className='')=>{const list=node('ul',className);for(const item of values){
        const line=node('li','');const projectId=item?.projectId,address=collection.projects.find(home=>home.id===projectId)?.address;
        if(actions&&address)line.append(node('strong','action-home',address));line.append(node('span','',itemText(item)));
        appendReferences(line,item?.sourceIds,sourceMapFor?.(item)??sources,item?.evidenceRefs??item?.refs);
        if(actions&&!simulation)line.append(button(item.action==='upload'?`Upload ${item.documentType??'evidence'}`:item.action==='preferences'?'Confirm preferences':'Review evidence',()=>performAction(item),'action-entry'));
        list.append(line);
      }return list;};
      section.append(createList(actions?items.slice(0,3):items,actions?'comparison-actions-primary':''));
      if(actions&&items.length>3){const more=node('details','remaining-actions');more.open=false;more.append(node('summary','',`Show remaining ${items.length-3}`),createList(items.slice(3)));section.append(more);}
    }else if(empty)section.append(node('p','workspace-muted',empty));else return;
    parent.append(section);
  }
  function evidenceDetails(summary){
    const disclosure=node('details','comparison-source-details'),sources=new Map();disclosure.open=false;
    disclosure.append(node('summary','','Evidence and assumptions'));
    appendList(disclosure,'Cost and scenario assumptions',summary.costs?.assumptions,{empty:'No complete cost calculation is available yet. Missing inputs remain unknown.'});
    for(const source of summary.sourceRefs??[]){
      const article=node('article','comparison-source');article.setAttribute('tabindex','-1');article.append(node('h4','',source.label??'Source'));
      article.append(node('p','workspace-muted',`${readable(source.sourceType??source.kind)} · ${readable(source.status??'unverified')}${source.verified===false?' · Not independently verified':''}`));
      const times=[['Observed',source.observedAt??source.observedDate],['Retrieved',source.retrievedAt],['Dataset updated',source.datasetUpdatedAt],['Recorded',source.at],['Report date',source.reportDate]].filter(([,value])=>value);
      if(times.length)article.append(node('p','workspace-muted',times.map(([label,value])=>`${label}: ${value}`).join(' · ')));
      const pages=source.ingestion?.pages?.map(page=>page.number??page.page??page.pageNumber).filter(value=>value!=null)??[];
      if(pages.length)article.append(node('p','workspace-muted',`Extract pages: ${pages.join(', ')}`));
      if(source.quote){const extract=node('details','source-full-extract');extract.append(node('summary','','Full original extract'),node('blockquote','',source.quote));article.append(extract);}
      const permission=source.dataPermission?.state??source.permissionState??source.permission,license=source.license??source.licenseName;
      if(typeof permission==='string')article.append(node('p','workspace-muted',`Use permission: ${({open_license:'Open licence',configured_permission:'Permission recorded',missing:'Permission not configured — excluded from current evaluation',expired:'Permission expired — excluded from current evaluation'})[permission]??readable(permission)}.`));
      if(typeof license==='string')article.append(node('p','workspace-muted',`Licence: ${license}.`));
      if(source.attribution)article.append(node('p','workspace-muted',source.attribution));
      for(const [label,value]of [['Open original source',source.url],['Source licence / permission',source.licenseUrl??source.dataPermission?.permissionReference]]){const url=safeSourceURL(value);if(url){const link=node('a','source-reference-button',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';article.append(link);}}
      disclosure.append(article);sources.set(source.id,{source,article,disclosure});
    }
    return {disclosure,sources};
  }
  function summaryCard(summary,{label,simulation=false,onSources}={}){
    const card=node('article',simulation?'scenario-summary-card':'comparison-home-card');card.dataset.projectId=summary.projectId??'';
    const {disclosure,sources}=evidenceDetails(summary);
    onSources?.(sources);
    if(label)card.append(node('span','workspace-eyebrow',label));
    card.append(node('h3','',summary.address??getProject()?.address??'Current home'));
    card.append(node('p','comparison-offer',`Proposed offer · ${money(summary.priceCents)}`));
    const metrics=node('dl','comparison-metrics');
    for(const [name,value] of [['Purchase support',summary.support==null?'Needs review':`${summary.support}%`],['Evidence completeness',summary.completeness==null?'Unknown':`${summary.completeness}%`],['Monthly mortgage',money(summary.costs?.monthlyPaymentCents)],['Monthly ownership',money(summary.costs?.monthlyOwnershipCents)],['Monthly surplus',money(summary.costs?.monthlySurplusCents)]]){
      const group=node('div','');group.append(node('dt','',name),node('dd','',value));metrics.append(group);
    }
    card.append(metrics,node('p','workspace-muted','Purchase support is a conditional score. Unknown evidence stays visible.'));
    if(summary.hardConstraints?.length){const constraints=node('section','comparison-constraints');constraints.append(node('h4','','Hard requirements'));
      for(const constraint of summary.hardConstraints){const row=node('p','constraint-line');row.dataset.state=constraint.status;row.append(node('strong','',`${({pass:'Meets',fail:'Does not meet',unknown:'Unknown'})[constraint.status]??'Unknown'} · ${constraint.label??constraint.key}`),node('span','',constraint.message??''));appendReferences(row,constraint.sourceIds,sources,constraint.evidenceRefs??constraint.refs);constraints.append(row);}card.append(constraints);}
    const facts=summary.facts??{},factNames={bedrooms:'Bedrooms',bathrooms:'Bathrooms',coveredParking:'Covered parking',commuteMinutes:'Commute minutes',tenure:'Tenure',condition:'Condition'};
    const factsList=node('dl','comparison-facts');for(const [key,title]of Object.entries(factNames)){const group=node('div',''),value=facts[key];const description=key==='condition'&&value&&typeof value==='object'?['roof','structure','moisture'].map(part=>`${part[0].toUpperCase()+part.slice(1)}: ${readable(value[part])}`).join(' · '):readable(value);group.append(node('dt','',title),node('dd','',description));factsList.append(group);}card.append(factsList);
    appendList(card,'What fits',summary.pros,{empty:'No supported advantage has been established yet.',sources});
    appendList(card,'Trade-offs and concerns',summary.cons,{sources});
    appendList(card,'Still uncertain',summary.uncertainties,{empty:'Review the source checks and hard requirements above.',sources});
    appendList(card,'Useful next steps',summary.nextActions,{sources,actions:true,simulation});
    const evidence=summary.evidence;if(evidence){const count=value=>Array.isArray(value)?value.length:Number(value)||0;card.append(node('p','comparison-evidence',`${evidence.sourceCount??0} sources · ${count(evidence.conflicts)} conflicts · ${count(evidence.staleSourceIds)} need a freshness check`));}
    card.append(disclosure);return card;
  }
  function alignedDifferences(properties,{className='comparison-differences',title='Key differences',labels}={}){
    const section=node('section',className);section.append(node('h3','',title));
    const snapshots=properties.map(home=>home??{}),rows=[];
    const add=(label,values,{always=false}={})=>{if(always||new Set(values).size>1)rows.push([label,values]);};
    add('Proposed offer',snapshots.map(home=>money(home.priceCents)));
    for(const [key,label]of [['monthlyPaymentCents','Monthly mortgage'],['monthlyOwnershipCents','Monthly ownership'],['monthlySurplusCents','Monthly surplus']])add(label,snapshots.map(home=>money(home.costs?.[key])));
    for(const [key,label]of [['bedrooms','Bedrooms'],['bathrooms','Bathrooms'],['coveredParking','Covered parking'],['commuteMinutes','Commute minutes'],['tenure','Tenure']])add(label,snapshots.map(home=>readable(home.facts?.[key])));
    for(const [key,label]of [['roof','Roof condition'],['structure','Structure condition'],['moisture','Moisture condition']])add(label,snapshots.map(home=>readable(home.facts?.condition?.[key])));
    const constraints=new Map();for(const home of snapshots)for(const row of home.hardConstraints??[])constraints.set(row.key??row.label,row.label??readable(row.key));
    for(const [key,label]of constraints){const matching=snapshots.map(home=>(home.hardConstraints??[]).find(row=>(row.key??row.label)===key));add(label,matching.map(row=>`${({pass:'Meets',fail:'Does not meet',unknown:'Unknown'})[row?.status]??'Unknown'}${row?.message?` · ${row.message}`:''}`),{always:matching.some(row=>row?.status!=='pass')});}
    add('Purchase support',snapshots.map(home=>home.support==null?'Needs evidence':`${home.support}%`));
    if(!rows.length)section.append(node('p','workspace-muted','No difference is established by the saved values. Missing evidence remains unknown.'));
    for(const [label,values]of rows){const row=node('article','aligned-difference');row.append(node('h4','',label));for(let index=0;index<values.length;index++){const cell=node('div','difference-value');cell.append(node('strong','',labels?.[index]??snapshots[index].address??`Home ${index+1}`),node('p','',values[index]));row.append(cell);}section.append(row);}
    section.append(node('p','workspace-muted','Purchase support is a conditional score, not a probability. Unknown hard requirements do not pass.'));return section;
  }
  const workflowBinding=view=>({id:view.id,revision:view.revision,navigation:getNavigationVersion(),epoch:dossierEpoch});
  const workflowCurrent=binding=>!disposed&&getProject()?.id===binding.id&&getProject()?.revision===binding.revision&&getNavigationVersion()===binding.navigation&&binding.epoch===dossierEpoch;
  function renderFollowUpPanel(view){
    const host=$('home-follow-ups');if(!host)return;host.replaceChildren();host.hidden=!view;if(!view)return;
    const binding=workflowBinding(view);host.append(renderFollowUps(view,{document,busy:workflowBusy,onStatus:(id,status)=>updateWorkflow(binding,'follow-ups',id,{status})}));
  }
  async function updateWorkflow(binding,kind,id,patch){
    if(workflowBusy||isBusy()||!signedIn()||!workflowCurrent(binding))return;
    const view=getProject(),items=kind==='follow-ups'?view.followUps?.items:view.intake?.pending??view.semanticInputs?.pending;
    if(!Array.isArray(items)||!items.some(item=>item.id===id))return;
    if(kind==='follow-ups'&&!['open','asked','waiting'].includes(patch.status))return;
    if(kind==='input-candidates'&&!['confirm','dismiss'].includes(patch.action))return;
    workflowBusy=true;error('follow-up-error');error('dossier-error');renderFollowUpPanel(view);if($('dossier-dialog').open)renderDossierPanel();
    try{const value=await request(`/api/projects/${encodeURIComponent(binding.id)}/${kind}/${encodeURIComponent(id)}`,'POST',{expectedRevision:binding.revision,...patch});if(!workflowCurrent(binding))return;if(value?.id!==binding.id)throw new Error('The service returned a different home. Reload this home before updating it.');onProject(value);}
    catch(err){if(workflowCurrent(binding)){error('follow-up-error',err.message);error('dossier-error',err.message);}}
    finally{workflowBusy=false;if(!disposed){renderFollowUpPanel(getProject());if($('dossier-dialog').open)renderDossierPanel();}}
  }
  function renderDossierPanel(){
    const view=getProject();if(!view){$('dossier-content').replaceChildren();return;}
    $('dossier-property').textContent=view.address??'Current home';
    const binding=workflowBinding(view);
    $('dossier-content').replaceChildren(renderDossier(view,{document,eventLimit:dossierLimit,busy:dossierBusy||workflowBusy,onCandidate:(id,action)=>updateWorkflow(binding,'input-candidates',id,{action}),onStatus:(id,status)=>updateWorkflow(binding,'follow-ups',id,{status}),onAnswer:item=>{if(!workflowCurrent(binding))return;close('dossier-dialog');if($('consumer-notes'))$('consumer-notes').open=true;$('chat-text').focus();},onToggle:toggleSource,onError:message=>error('dossier-error',message),onMore:()=>{dossierLimit+=6;renderDossierPanel();}}));
  }
  function openDossier(){if(!signedIn()||!getProject())return;close('team-room-dialog');dossierLimit=6;error('dossier-error');renderDossierPanel();show('dossier-dialog');}
  async function toggleSource(sourceId,active){
    if(dossierBusy||isBusy()||!signedIn())return;
    const view=getProject();if(!view||(view.sources??[]).every(source=>source.id!==sourceId))return;
    const binding={id:view.id,revision:view.revision,navigation:getNavigationVersion(),epoch:dossierEpoch};dossierBusy=true;error('dossier-error');renderDossierPanel();
    const current=()=>!disposed&&getProject()?.id===binding.id&&getProject()?.revision===binding.revision&&getNavigationVersion()===binding.navigation&&binding.epoch===dossierEpoch;
    try{const value=await request(`/api/projects/${encodeURIComponent(binding.id)}/sources/${encodeURIComponent(sourceId)}`,'POST',{expectedRevision:binding.revision,active});if(!current())return;if(value?.id!==binding.id)throw new Error('The service returned a different home. Reopen this dossier before changing sources.');onProject(value);}
    catch(err){if(current())error('dossier-error',err.message);}
    finally{dossierBusy=false;if(!disposed&&$('dossier-dialog').open)renderDossierPanel();}
  }
  async function openComparison(){
    if(!signedIn())return;
    close('homes-dialog');close('team-room-dialog');error('comparison-error');show('comparison-dialog');
    const token=++comparisonEpoch;$('comparison-content').replaceChildren(node('p','workspace-muted','Comparing the same buyer preferences across your homes…'));
    try{
      const value=await request('/api/comparison');if(disposed||token!==comparisonEpoch||!$('comparison-dialog').open)return;
      const host=$('comparison-content');host.replaceChildren();
      if(value.state!=='ready'||!value.comparison){host.append(node('p','workspace-empty','Add a second home to compare. You can keep using every decision feature with your current home.'),button('Your homes',()=>{close('comparison-dialog');void openProjects();},'primary'));return;}
      const comparison=value.comparison,recommendation=comparison.recommendation??{};
      const sourceMaps=new Map(),allSources=new Map();
      const cards=(comparison.properties??[]).map(home=>{
        const card=summaryCard(home,{onSources:sources=>{sourceMaps.set(home.projectId,sources);for(const [id,ref]of sources)if(!allSources.has(id))allSources.set(id,ref);else allSources.set(id,null);}});
        card.append(button('Open this home',async()=>{try{const token=++openEpoch,value=await request(`/api/projects/${home.projectId}`);if(token!==openEpoch||!$('comparison-dialog').open)return;onBeforeNavigate();onOpenProject(value);close('comparison-dialog');}catch(err){error('comparison-error',err.message);}},'comparison-open-home'));
        return card;
      });
      const sourceMapFor=item=>item?.projectId?sourceMaps.get(item.projectId):new Map([...allSources].filter(([,ref])=>ref));
      const headline=recommendation.headline??'Review the trade-offs before choosing.';
      const conditional=/not enough|insufficient|more evidence|needs evidence/i.test(headline);
      const lead=node('section','comparison-recommendation');lead.append(node('span','workspace-eyebrow',`Your shared needs · version ${value.buyerVersion??comparison.buyerVersion}`),node('h3','',conditional?'Compare the facts before choosing.':headline));
      const next=recommendation.nextActions?.[0];if(next)lead.append(button(actionLabel(next),()=>performAction(next),'decision-next-action'));
      const checks=node('details','comparison-checks');checks.open=false;checks.append(node('summary','','What to check next'));
      if(conditional)checks.append(node('p','workspace-muted',headline));
      appendList(checks,'Priority checks',recommendation.nextActions,{sourceMapFor,actions:true});appendList(checks,'Why',recommendation.reasons,{sourceMapFor});
      const update=comparison.updateExplanation;
      if(update){
        const disclosure=node('details','comparison-update');disclosure.open=update.state==='updated';
        disclosure.append(node('summary','',update.state==='initial'?'Comparison baseline':'Since your previous comparison'));
        const outcomes={tradeoffs:'Trade-offs remain',insufficient:'Insufficient evidence',neither:'Neither meets the conditions',a:`Currently favors ${comparison.properties?.[0]?.address??'the first home'}`,b:`Currently favors ${comparison.properties?.[1]?.address??'the second home'}`};
        if(update.priorOutcome&&update.priorOutcome!==update.currentOutcome)disclosure.append(node('p','',`${outcomes[update.priorOutcome]??readable(update.priorOutcome)} → ${outcomes[update.currentOutcome]??readable(update.currentOutcome)}.`));
        appendList(disclosure,update.state==='unchanged'?'Why it is unchanged':'What shaped this update',update.reasons,{sourceMapFor});checks.append(disclosure);
      }
      const details=node('details','comparison-full-details');details.open=false;details.append(node('summary','','Full home details and sources'),...cards);for(const sources of sourceMaps.values())for(const ref of sources.values())ref.outerDisclosure=details;
      host.append(lead,alignedDifferences(comparison.properties??[]),checks,details);
    }catch(err){if(token===comparisonEpoch){$('comparison-content').replaceChildren();error('comparison-error',err.message);}}
  }
  const fieldNames=allFieldNames;
  function writeFields(prefix,profile){
    for(const [name,[category,key,,, ,multiplier=1]] of Object.entries(preferenceFields))$(`${prefix}-${name}`).value=textValue(profile?.[category]?.[key]==null?'':profile[category][key]/multiplier);
    for(const [name,key] of Object.entries(briefFields))$(`${prefix}-${name}`).value=textValue(profile?.brief?.[key]);
    for(const [name,key] of Object.entries(priorityFields))$(`${prefix}-${name}`).value=textValue(profile?.priorities?.[key]);
    for(const name of flagFields)$(`${prefix}-${name}`).value=textValue(profile?.hardConstraints?.[name]);
    $(`${prefix}-strict-bedrooms`).checked=profile?.hardConstraints?.minBedrooms!=null;$(`${prefix}-strict-commute`).checked=profile?.hardConstraints?.maxCommuteMinutes!=null;
    for(const [name,key] of [...Object.entries(preferenceFields).map(([name,[,key]])=>[name,key]),...Object.entries(briefFields),...Object.entries(priorityFields),...flagFields.map(key=>[key,key])]){
      const origin=profile?.provenance?.[key],control=$(`${prefix}-${name}`);control.title=origin?`Saved source: ${origin.quote??origin.kind??origin.sourceId??'buyer brief'}${origin.at?` · ${origin.at}`:''}`:'No saved source supplied';
      if(control.parentElement){
        let source=control.parentElement.querySelector('.field-source'),provenance;
        if(!source){source=node('details','field-source');provenance=node('small','field-provenance');source.append(node('summary','','Saved source'),provenance);control.parentElement.append(source);}
        else provenance=source.querySelector('.field-provenance');
        source.hidden=!origin;provenance.textContent=origin?control.title:'';provenance.hidden=!origin;
      }
    }
  }
  function readFields(prefix){return Object.fromEntries(fieldNames.map(name=>[name,$(`${prefix}-${name}`).value]));}
  async function openPreferences(){
    if(!signedIn())return;
    close('homes-dialog');close('team-room-dialog');show('preferences-dialog');error('preferences-error');
    const token=++preferenceEpoch;$('preferences-save').disabled=true;
    try{const value=await request('/api/buyer-context');if(disposed||token!==preferenceEpoch||!$('preferences-dialog').open)return;buyerContext=value;preferenceVersion=value.version;writeFields('preference',value);$('preferences-version').textContent=`Shared across both homes · version ${value.version}`;}
    catch(err){if(token===preferenceEpoch)error('preferences-error',err.message);}
    finally{if(token===preferenceEpoch)$('preferences-save').disabled=preferenceVersion==null;}
  }
  async function savePreferences(event){
    event.preventDefault();if(!signedIn()||preferenceVersion==null)return;
    const token=preferenceEpoch,id=getProject()?.id,navigation=getNavigationVersion();error('preferences-error');$('preferences-save').disabled=true;
    try{
      const patch=changedPreferencePatch(preferencePatch(readFields('preference')),buyerContext);
      const value=await request('/api/buyer-context','POST',{expectedVersion:preferenceVersion,...patch});
      if(disposed||token!==preferenceEpoch)return;buyerContext=value;preferenceVersion=value.version;
      if(id&&getProject()?.id===id&&getNavigationVersion()===navigation){const latest=await request(`/api/projects/${id}`);if(getProject()?.id===id&&getNavigationVersion()===navigation)onProject(latest);}
      await loadProjects();close('preferences-dialog');
    }catch(err){if(token===preferenceEpoch)error('preferences-error',err.message);}
    finally{if(token===preferenceEpoch)$('preferences-save').disabled=false;}
  }
  function renderScenario(){
    const state=scenario.state;error('scenario-error',state.error);
    $('load-boundaries').disabled=state.status==='applying'||boundaryLoading;renderBoundaryResult();
    for(const id of ['scenario-offer',...fieldNames.map(name=>`scenario-${name}`),'scenario-strict-bedrooms','scenario-strict-commute','scenario-reset','scenario-exit','scenario-close'])$(id).disabled=state.status==='applying';
    $('scenario-preview').disabled=['previewing','applying'].includes(state.status);
    $('scenario-preview').textContent=state.status==='previewing'?'Calculating preview…':'Preview scenario';
    const hasOffer=Object.hasOwn(state.changes,'priceCents'),hasPreferences=Object.keys(state.changes).some(key=>key!=='priceCents');
    for(const [mode,visible]of [['offer',hasOffer],['preferences',hasPreferences],['all',hasOffer&&hasPreferences]]){const control=$(`scenario-apply-${mode}`);control.hidden=!visible;control.disabled=!state.canApply;}
    $('scenario-state').textContent=state.status==='applying'?'Applying your reviewed changes…':state.result&&!state.canApply?'Saved inputs changed — preview again.':'Simulation — not saved';
    const host=$('scenario-result');host.replaceChildren();
    if(state.result){const result=state.result,pair=result.comparisonPreview;
      const before=result.base?.summary??result.base??{},after=result.result?.summary??result.result??{};
      const differences=alignedDifferences([before,after],{className:'scenario-differences',title:'What changes in this scenario',labels:['Saved','Simulation — not saved']});
      const assumptions=node('section','scenario-changed-assumptions');assumptions.append(node('h4','','Changed assumptions'));
      for(const [category,value]of Object.entries(state.changes)){for(const [key,next]of category==='priceCents'?[['priceCents',value]]:Object.entries(value??{})){const previous=key==='priceCents'?scenarioFields.priceCents:scenarioFields.buyerContext?.[category]?.[key];const format=entry=>key==='priceCents'||key.endsWith('_cents')||key.endsWith('Cents')?money(entry):readable(entry);assumptions.append(node('p','',`${changeLabel(key)}: ${format(previous)} → ${format(next)}`));}}
      differences.append(assumptions,node('p','workspace-muted','This simulation adds no property evidence and does not establish clearance of a saved material issue.'));
      if(pair){const prior=pair.base?.recommendation?.headline,following=pair.result?.recommendation?.headline;differences.append(node('p','scenario-comparison-conclusion',`Saved comparison: ${prior??'More evidence needed'} → Scenario: ${following??'More evidence needed'}`));for(const home of pair.result?.properties??[]){if(home.projectId===getProject()?.id)continue;const saved=pair.base?.properties?.find(item=>item.projectId===home.projectId);if(saved)differences.append(alignedDifferences([saved,home],{className:'scenario-other-home-differences',title:home.address??'Other home',labels:['Saved','Simulation — not saved']}));}}
      host.append(differences);const full=node('details','scenario-full-details');full.open=false;full.append(node('summary','','Saved and simulated detail'));host.append(full);

      if(pair){
        full.append(node('h3','','Impact on both homes'),node('p','workspace-muted',pair.sharedPreferencesChanged?'Shared preferences change for both homes in this simulation. Property evidence is unchanged.':'Only the identified home has an assumed offer. The other home keeps its saved conditions.'));
        for(const [key,label]of [['base','Saved comparison'],['result','Simulation — not saved']]){
          const stage=node('section','scenario-pair-stage'),snapshot=pair[key]??{};stage.append(node('h4','',label),node('p','scenario-comparison-conclusion',snapshot.recommendation?.headline??'More evidence is needed for a fair comparison.'));
          const sourceMaps=new Map(),cards=[];
          for(const home of snapshot.properties??[]){const assumed=key==='result'&&(pair.assumedProjectIds??[]).includes(home.projectId),offerAssumed=assumed&&Object.hasOwn(state.changes,'priceCents')&&home.projectId===getProject()?.id;cards.push(summaryCard(home,{label:offerAssumed?'Assumed offer · this home':assumed?'Shared preference assumptions · saved offer':key==='result'?'Saved home conditions':'Saved home',simulation:true,onSources:sources=>sourceMaps.set(home.projectId,sources)}));}
          appendList(stage,'Why',snapshot.recommendation?.reasons,{sourceMapFor:item=>sourceMaps.get(item.projectId)});stage.append(...cards);
          full.append(stage);
        }
      }else full.append(summaryCard(result.base?.summary??result.base,{label:'Saved home',simulation:true}),summaryCard(result.result?.summary??result.result,{label:'Simulation — not saved',simulation:true}));
      if(result.changedFields?.length)host.append(node('p','scenario-change-list',`Changed assumptions: ${result.changedFields.map(changeLabel).join(', ')}`));
      if(result.evidenceDelta){host.append(node('p','workspace-muted','This simulation adds no new property evidence. Existing uncertainties and source restrictions still apply.'));appendList(host,'What changes',result.evidenceDelta.reasons);appendList(host,'What stays the same',result.evidenceDelta.unchanged);}
    }
  }
  function boundaryCurrent(binding){return binding&&workflowCurrent(binding)&&buyerVersion(getProject())===binding.buyerVersion&&binding.token===boundaryEpoch&&scenario.state.active&&$('scenario-dialog').open;}
  function renderBoundaryResult(){
    const host=$('scenario-boundaries'),binding=boundaryBinding;if(!host)return;
    if(boundaryResult&&boundaryCurrent(binding))host.replaceChildren(renderBoundaries(boundaryResult,{document,busy:scenario.state.status==='applying',onSelect:price=>{if(!boundaryCurrent(binding)||scenario.state.status==='applying')return;$('scenario-offer').value=String(price/100);changedScenario();$('scenario-offer').focus();},onMissing:()=>{if(!boundaryCurrent(binding))return;for(const element of $('scenario-form').querySelectorAll('details'))element.open=true;$('scenario-budget').focus();}}));
    else if(!boundaryLoading)host.replaceChildren();
  }
  async function loadBoundaries(){
    if(!signedIn()||!getProject()||!scenario.state.active||scenario.state.status==='applying'||boundaryLoading)return;
    const binding={...workflowBinding(getProject()),buyerVersion:buyerVersion(getProject()),token:++boundaryEpoch};boundaryBinding=binding;boundaryLoading=true;boundaryResult=null;error('boundary-error');$('scenario-boundaries').replaceChildren(node('p','workspace-muted','Calculating conditions from saved inputs…'));$('load-boundaries').disabled=true;
    try{const value=await request(`/api/projects/${encodeURIComponent(binding.id)}/boundaries`);if(!boundaryCurrent(binding))return;if(value?.projectId!==binding.id||value.revision!==binding.revision||value.buyerVersion!==binding.buyerVersion)throw new Error('Saved inputs changed. Calculate conditions again.');boundaryResult=value;}
    catch(err){if(boundaryCurrent(binding))error('boundary-error',err.message);}
    finally{if(binding.token===boundaryEpoch){boundaryLoading=false;if(!disposed){$('load-boundaries').disabled=scenario.state.status==='applying';renderBoundaryResult();}}}
  }
  const scenario=createScenarioController({getProject,getNavigationVersion,request,onApplied:value=>{buyerContext=value.buyerContext??buyerContext;onProject(value.project);close('scenario-dialog');void loadProjects().catch(err=>onError(err.message));},onChange:renderScenario});
  function readScenario(){
    const full=preferencePatch(readFields('scenario')),base=scenarioFields.buyerContext??{},changes={};
    const offer=numeric($('scenario-offer').value,'proposed offer',{min:1,max:100000000,multiplier:100});
    if(offer==null)throw new Error('Enter a proposed offer for this scenario.');
    if(!Number.isSafeInteger(offer))throw new Error('Enter a proposed offer in dollars and cents, with at most two decimal places.');
    if(offer!==scenarioFields.priceCents)changes.priceCents=offer;
    for(const category of ['inputs','hardConstraints','brief','priorities'])for(const [key,value]of Object.entries(full[category]))if(JSON.stringify(value)!==JSON.stringify(base[category]?.[key]??null)){changes[category]??={};changes[category][key]=value;}
    return changes;
  }
  function fillScenario(){
    const view=getProject();buyerContext=view.buyerContext??buyerContext??{version:buyerVersion(view)};scenarioFields={priceCents:view.priceCents,buyerContext:copy(buyerContext)};
    $('scenario-property').textContent=view.address;$('scenario-saved-offer').textContent=`Saved proposed offer · ${money(view.priceCents)}`;
    $('scenario-offer').value=String(view.priceCents/100);writeFields('scenario',buyerContext);
  }
  function openScenario(){
    if(!signedIn()||!getProject())return;boundaryEpoch++;boundaryResult=null;boundaryBinding=null;boundaryLoading=false;error('boundary-error');close('team-room-dialog');fillScenario();show('scenario-dialog');scenario.open();
  }
  function changedScenario(){try{scenario.setChanges(readScenario());}catch(err){scenario.setChanges({});error('scenario-error',err.message);}}
  function renderConclusion(view){
    const host=$('decision-brief');host.hidden=!view;if(!view){host.replaceChildren();delete host.dataset.signature;return;}
    const conclusion=decisionConclusion(view),signature=JSON.stringify([view.id,view.revision,buyerVersion(view),conclusion]);if(host.dataset.signature===signature)return;host.dataset.signature=signature;
    const {disclosure,sources}=evidenceDetails({costs:{},sourceRefs:view.summary?.sourceRefs??view.sources??[]});
    const cap=view.buyerContext?.inputs?.budget_cap_cents;
    const reason=view.decision?.state==='over_budget'&&Number.isSafeInteger(cap)?`Your proposed offer is ${money(view.priceCents)}. Your maximum budget is ${money(cap)}.`:itemText(conclusion.reason);
    const lead=node('div','decision-brief-lead');lead.append(node('strong','',conclusion.headline),node('p','',reason));
    const reasonSource=typeof conclusion.reason==='object'?conclusion.reason:[...(view.summary?.cons??[]),...(view.summary?.uncertainties??[]),...(view.summary?.hardConstraints??[])].find(item=>itemText(item)===conclusion.reason)??view.summary?.decisionBrief;
    const references=node('div','decision-brief-references');
    appendReferences(references,reasonSource?.sourceIds,sources,reasonSource?.evidenceRefs??reasonSource?.refs);
    const next=conclusion.nextAction;
    if(JSON.stringify(next?.evidenceRefs)!==JSON.stringify(reasonSource?.evidenceRefs))appendReferences(references,next?.sourceIds,sources,next?.evidenceRefs??next?.refs);
    const nextLabel=view.decision?.state==='over_budget'?'Review price & budget'
      :next?.action==='preferences'?'Add or review my needs'
      :next?.action==='upload'?actionLabel(next):`Next: ${itemText(next)}`;
    lead.append(button(nextLabel,()=>performAction(typeof next==='string'?{text:next,action:'review',projectId:view.id}:next),'decision-next-action'));
    host.replaceChildren(lead);
    if(conclusion.actions.length>1||sources.size||references.children.length){const more=node('details','decision-more-actions');more.append(node('summary','','Why this next step?'),node('p','',itemText(next)),references);if(conclusion.actions.length>1)appendList(more,'Other checks',conclusion.actions,{sources,actions:true});more.append(disclosure);host.append(more);}
  }
  function refresh(view){
    renderConclusion(view);
    if(lastProjectId!==view?.id){error('follow-up-error');error('dossier-error');openEpoch++;dossierEpoch++;close('dossier-dialog');$('dossier-content').replaceChildren();if(scenario.state.active){scenario.close();close('scenario-dialog');}lastProjectId=view?.id??null;}
    renderFollowUpPanel(view);
    buyerContext=view?.buyerContext??buyerContext;
    $('focus-keyboard-property').textContent=view?.address??'';$('focus-keyboard-property').title=view?.address??'';
    $('header-offer').textContent=view?`Proposed offer · ${money(view.priceCents)}`:'';
    $('composer-home-label').textContent=view?`Message for ${view.address}`:'';
    $('chat-form').dataset.projectId=view?.id??'';$('lounge-form').dataset.projectId=view?.id??'';
    $('chat-text').setAttribute('aria-describedby','composer-home-label');
    if($('dossier-dialog').open)renderDossierPanel();if(scenario.state.active)renderScenario();syncAccess();
  }
  for(const prefix of ['preference','scenario'])for(const [name,hard] of [['bedrooms','hardBedrooms'],['commute','hardCommute']]){
    listen($(`${prefix}-strict-${name}`),'change',()=>{$(`${prefix}-${hard}`).value=$(`${prefix}-strict-${name}`).checked?$(`${prefix}-${name}`).value:'';if(prefix==='scenario')changedScenario();});
  }
  listen($('open-homes'),'click',()=>void openProjects());listen($('manage-homes'),'click',()=>{close('about-dialog');void openProjects();});
  listen($('entry-homes'),'click',()=>void openProjects());listen($('account-retry'),'click',()=>void initialize());
  listen($('account-signout'),'click',onAccountChange);
  listen($('add-home'),'click',()=>{if(!signedIn()||collection.count>=collection.limit)return;close('homes-dialog');onBeforeNavigate();onNewHome();});
  listen($('request-delete'),'click',()=>requestDelete());listen($('confirm-delete'),'click',confirmDelete);
  listen($('homes-dialog'),'close',()=>{openEpoch++;});
  listen($('legacy-import'),'click',()=>{if(signedIn()){error('legacy-error');show('legacy-dialog');}});
  listen($('confirm-legacy-import'),'click',async()=>{
    if(!signedIn())return;$('confirm-legacy-import').disabled=true;error('legacy-error');
    try{await request('/api/legacy-projects/claim','POST',{}, {legacyConsent:true});forgetLegacySession();await loadProjects();close('legacy-dialog');void openProjects();}
    catch(err){error('legacy-error',err.message);}finally{$('confirm-legacy-import').disabled=false;}
  });
  for(const id of ['open-compare','homes-compare'])listen($(id),'click',()=>void openComparison());
  listen($('comparison-retry'),'click',()=>void openComparison());listen($('comparison-dialog'),'close',()=>{comparisonEpoch++;});
  for(const id of ['open-preferences','homes-preferences'])listen($(id),'click',()=>void openPreferences());
  listen($('preferences-reload'),'click',()=>void openPreferences());listen($('preferences-form'),'submit',savePreferences);
  listen($('preferences-dialog'),'close',()=>{preferenceEpoch++;preferenceVersion=null;});
  listen($('open-dossier'),'click',openDossier);
  listen($('load-boundaries'),'click',loadBoundaries);
  listen($('open-scenario'),'click',openScenario);listen($('scenario-form'),'input',changedScenario);listen($('scenario-form'),'change',changedScenario);
  listen($('scenario-form'),'submit',async event=>{event.preventDefault();try{scenario.setChanges(readScenario());await scenario.preview();}catch(err){error('scenario-error',err.message);}});
  listen($('scenario-reset'),'click',()=>{fillScenario();scenario.reset();});
  listen($('scenario-exit'),'click',()=>close('scenario-dialog'));listen($('scenario-dialog'),'close',()=>{boundaryEpoch++;boundaryLoading=false;boundaryResult=null;scenario.close();});
  listen($('scenario-dialog'),'cancel',event=>{if(scenario.state.status==='applying')event.preventDefault();});
  for(const mode of ['offer','preferences','all'])listen($(`scenario-apply-${mode}`),'click',async()=>{try{await scenario.apply(mode);}catch(err){error('scenario-error',err.message);}});
  syncAccess();
  return {initialize,refresh,loadProjects,openProjects,openComparison,openPreferences,openScenario,openDossier,requestDelete,syncAccess,
    canCreate:()=>signedIn()&&collection.count<collection.limit,canWrite:signedIn,
    get buyerContext(){return buyerContext;},get session(){return session;},
    dispose(){disposed=true;boundaryEpoch++;dossierEpoch++;collectionEpoch++;openEpoch++;preferenceEpoch++;comparisonEpoch++;scenario.close();for(const off of cleanups)off();}
  };
}
