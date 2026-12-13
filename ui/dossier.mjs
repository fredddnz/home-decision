import {renderInputReview,renderReadingCoverage,renderFollowUps} from './follow-ups.mjs';
const array=value=>Array.isArray(value)?value:[];
const records=value=>array(value).filter(item=>item&&typeof item==='object');
const readable=value=>String(value??'Unknown').replaceAll('_',' ');
const text=value=>typeof value==='string'?value:value?.text??value?.message??value?.label??'';
const stagesFor=source=>[{key:'received',state:'complete',label:'Received'},{key:'extracted',state:source.quote?'complete':'unknown',label:source.quote?'Saved readable extract':'Extraction not recorded'},{key:'information',state:source.active===false?'excluded':'unknown',label:source.active===false?'Excluded':'Information use not recorded'}];
const sourceMap=view=>new Map(records(view?.sources).map(source=>[source.id,source]));
const makeNode=document=>(tag,className='',value)=>{const item=document.createElement(tag);item.className=className;if(value!=null)item.textContent=value;return item;};
function excerptButton(document,source,compact={}){
 const node=makeNode(document),host=node('div','dossier-excerpt'),control=node('button','source-reference-button','View excerpt');control.type='button';let shown=false;
 control.addEventListener('click',()=>{if(shown)return;shown=true;control.hidden=true;
  const quote=source?.quote??compact.excerpt;
  if(compact.page!=null)host.append(node('p','workspace-muted',`Page ${compact.page}`));
  host.append(node(quote?'blockquote':'p','',quote||'No readable excerpt is saved. This does not establish that the document was reviewed.'));
  if(!source?.quote&&compact.excerpt)host.append(node('p','workspace-muted','Saved excerpt only. A full original extract is unavailable.'));
 });host.append(control);return host;
}
export function dossierDocuments(view){
 if(Array.isArray(view?.dossier?.documents))return records(view.dossier.documents);
 return records(view?.sources).map(source=>({sourceId:source.id,name:source.label,kind:source.kind,sourceType:source.sourceType,scope:source.scope,active:source.active!==false,at:source.at,reportDate:source.reportDate,stages:stagesFor(source)}));
}
/** Saved compact evidence only. Full bodies are inserted solely on user request. */
export function renderDossier(view,{document=globalThis.document,onToggle=()=>{},onError=()=>{},eventLimit=6,onMore=()=>{},onCandidate=()=>{},onStatus=()=>{},onAnswer=()=>{},busy=false}={}){
 const node=makeNode(document),host=node('div','dossier-panel'),sources=sourceMap(view),documents=dossierDocuments(view);
 host.append(node('p','workspace-muted','Saved evidence for this home. Receiving a file, extracting text and using information are separate steps. None establishes independent verification.'));
 host.append(renderInputReview(view,{document,onCandidate,onAnswer,busy}),renderReadingCoverage(view,{document}),renderFollowUps(view,{document,onStatus,busy}));
 const storage=view?.dossier?.storage;
 if(Number.isFinite(storage?.totalBytes)){const size=bytes=>new Intl.NumberFormat('en-NZ',{maximumFractionDigits:1}).format(bytes/1024),limit=storage.limits?.totalBytes;
  host.append(node('p','dossier-storage',`Saved evidence · ${size(storage.totalBytes)} KB${Number.isFinite(limit)?` of ${size(limit)} KB available capacity`:''}`));
 }else host.append(node('p','dossier-storage','Saved evidence · Storage usage is not available in this view.'));
 const index=node('section','dossier-index');index.append(node('h3','','Documents and sources'));
 if(!documents.length)index.append(node('p','workspace-muted','No documents or sources are saved for this home yet.'));
 for(const item of documents){
  const source=sources.get(item.sourceId),card=node('article','dossier-document');card.dataset.sourceId=item.sourceId;card.append(node('h4','',item.name??source?.label??'Saved source'));
  const scope=typeof item.scope==='string'?item.scope:item.scope?.state;
  const metadata=[readable(item.sourceType??item.kind),item.active===false?'Excluded from current evaluation':'Included when eligible',scope?`Property match: ${readable(scope)}`:null,item.reportDate?`Report date: ${item.reportDate}`:null].filter(Boolean);card.append(node('p','workspace-muted',metadata.join(' · ')));
  const stages=node('ul','dossier-stages');for(const stage of Array.isArray(item.stages)?records(item.stages):stagesFor(source??{})){const line=node('li','',`${stage.label??readable(stage.key)} · ${readable(stage.state)}`);line.dataset.state=stage.state;stages.append(line);}card.append(stages);
  if(item.question)card.append(node('p','dossier-question',`Next check: ${text(item.question)}`));
  const actions=node('div','dossier-document-actions');actions.append(excerptButton(document,source,item));
  // Only known saved source IDs can be changed. Duplicate display names never select a source.
  if(item.sourceId&&source&&(source.kind??item.kind)==='document'){const control=node('button','text-button',item.active===false?'Restore':'Exclude');control.type='button';control.disabled=busy;control.setAttribute('aria-label',`${item.active===false?'Restore':'Exclude'} ${item.name??source.label??'source'}`);control.addEventListener('click',async()=>{if(control.disabled)return;control.disabled=true;try{await onToggle(item.sourceId,item.active===false);}catch(error){onError(error.message);}finally{control.disabled=false;}});actions.append(control);}card.append(actions);index.append(card);
 }
 host.append(index,node('p','workspace-notice','Excluding a source keeps it in the dossier and history. Exclusion does not clear an unresolved material-risk hold; obtain evidence that resolves the issue.'));
 const history=node('section','dossier-history'),events=Array.isArray(view?.dossier?.events)?records(view.dossier.events):records(view?.history);history.append(node('h3','','Change history'));
 const shown=[...events].sort((a,b)=>(b.revision??0)-(a.revision??0)||String(b.at??'').localeCompare(String(a.at??''))).slice(0,eventLimit);
 if(!shown.length)history.append(node('p','workspace-muted','No saved changes are recorded yet.'));
 for(const event of shown){const row=node('article','dossier-event');row.append(node('p','',event.explanation??readable(event.kind)),node('small','workspace-muted',[event.at,event.revision!=null?`Revision ${event.revision}`:null].filter(Boolean).join(' · ')));
  const delta=event.delta??event.evidenceDelta;if(delta){const fields=array(delta.changedFields);if(fields.length)row.append(node('p','workspace-muted',`Changed: ${fields.map(readable).join(', ')}`));if(array(delta.reasons).length)row.append(node('p','workspace-muted',array(delta.reasons).map(text).filter(Boolean).slice(0,2).join(' ')));if(array(delta.unchanged).length)row.append(node('p','workspace-muted',`Unchanged: ${array(delta.unchanged).map(text).filter(Boolean).slice(0,2).join(' ')}`));if(array(delta.nextActions).length)row.append(node('p','workspace-muted',`Next: ${text(delta.nextActions[0])}`));}
  const source=sources.get(event.sourceId);if(source)row.append(node('small','workspace-muted',`Source: ${source.label??'Saved source'}`));history.append(row);
 }
 if(events.length>eventLimit){const more=node('button','text-button','Show more changes');more.type='button';more.addEventListener('click',onMore);history.append(more);}
 if(Number.isInteger(view?.dossier?.totalEventCount)&&view.dossier.totalEventCount>events.length)history.append(node('p','workspace-muted',`Showing the latest ${events.length} of ${view.dossier.totalEventCount} saved changes.`));host.append(history);return host;
}
/** A role's already-saved brief; opening this surface never requests analysis. */
export function renderRoleBrief(view,roleId,{document=globalThis.document,onAction}={}){
 const node=makeNode(document),host=node('section','role-current-work'),brief=records(view?.dossier?.roleBriefs).find(item=>item.roleId===roleId),sources=sourceMap(view);host.append(node('h3','','Current work'));
 if(!brief){host.append(node('p','','No saved current-work brief is available. Review the recorded inputs and missing evidence below. Opening this view does not run an analysis.'));return host;}
 host.dataset.state=brief.state??'unknown';if(brief.basis)host.append(node('p','workspace-muted',brief.basis));host.append(node('p','workspace-eyebrow',({available:'Saved source-linked brief',needs_evidence:'Needs evidence',unavailable:'Analysis unavailable'})[brief.state]??'Status unknown'),node('h4','',brief.headline??'Review the saved evidence'),node('p','',text(brief.reason)));
 for(const ref of records(brief.evidenceRefs)){const source=sources.get(ref.sourceId);if(!source)continue;const quote=typeof ref.quote==='string'&&source.quote?.includes(ref.quote)?ref.quote:null;if(quote)host.append(node('blockquote','evidence-excerpt',quote));host.append(node('small','workspace-muted',`${source.label??'Saved source'}${ref.page!=null?` · Page ${ref.page}`:''}`));}
 const ids=new Set([...array(brief.sourceIds),...records(brief.evidenceRefs).map(ref=>ref.sourceId)]);
 for(const id of ids){const source=sources.get(id);if(!source)continue;const detail=node('details','role-source-details');detail.append(node('summary','',source.label??'Saved source'),excerptButton(document,source));host.append(detail);}
 if(brief.nextAction){host.append(node('p','role-next-action',`Next: ${text(brief.nextAction)}`));if(onAction&&typeof brief.nextAction==='object'){const action=node('button','action-entry','Open next step');action.type='button';action.addEventListener('click',()=>onAction({...brief.nextAction,projectId:view.id}));host.append(action);}}
 host.append(node('p','workspace-muted','This is a saved brief. Source quotations are unverified statements; unknown checks stay open. Opening this view does not request new analysis.'));return host;
}
