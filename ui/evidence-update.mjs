const labels={budget_cap_cents:'Maximum purchase budget',roof_condition:'Roof condition',structure_condition:'Structure condition',moisture_condition:'Moisture condition',min_bedrooms:'Minimum bedrooms',property_bedrooms:'Property bedrooms',max_commute_minutes:'Maximum commute',commute_minutes:'Reported commute',annual_rate_percent:'Mortgage rate assumption',loan_term_years:'Loan term',priceCents:'Proposed offer'};
const text=item=>typeof item==='string'?item:item?.text??item?.message??item?.label??'';
const number=value=>value==null?'Unknown':new Intl.NumberFormat('en-NZ',{maximumFractionDigits:1}).format(value);
const percent=value=>value==null?'Needs evidence / paused':`${number(value)}%`;
const fieldLabel=(key,selected)=>selected?.[key]?.label??labels[key]??String(key).replaceAll('_',' ').replace(/^./,letter=>letter.toUpperCase());

/** Render only the server-saved update; an upload or unsent draft cannot create this card. */
export function renderEvidenceUpdate(project,{document=globalThis.document,retained}={}){
  const delta=project?.latestEvidenceDelta;if(!delta)return null;
  const source=project.sources?.find(item=>item.id===delta.sourceId),signature=JSON.stringify([project.id,delta,source]);
  if(retained?.dataset.contentSignature===signature)return retained;
  const node=(tag,className='',value)=>{const element=document.createElement(tag);element.className=className;if(value!=null)element.textContent=value;return element;};
  const card=node('details','latest-update-card');card.open=retained?.open??false;card.dataset.timelineKey='latest-update';card.dataset.contentSignature=signature;card.dataset.projectId=project.id;
  card.append(node('summary','','Latest update'));
  const addList=(title,items,empty='')=>{const values=(items??[]).map(text).filter(Boolean);if(!values.length&&!empty)return;card.append(node('h4','',title));if(!values.length){card.append(node('p','',empty));return;}const list=node('ul','');for(const value of [...new Set(values)])list.append(node('li','',value));card.append(list);};
  const fields=(delta.changedFields??[]).map(key=>fieldLabel(key,project.decision?.model?.inputs?.selected));
  addList('What changed',fields,'No selected input changed.');
  const reason=delta.analysisState==='duplicate'?'This content was already saved. The original extract was reused and no duplicate evidence was added.':delta.analysisState==='excluded'?'The source was saved outside this home’s calculations because its property match or source scope needs review.':fields.length?`These inputs changed after evaluating ${source?.label??'your saved information'}. Extracted statements remain unverified.`:'The saved information was evaluated against the current inputs. Extracted statements remain unverified.';
  card.append(node('h4','','Why'),node('p','',reason));addList('Recorded reasons',delta.reasons??delta.why);
  for(const area of delta.changedAreas??[]){
    if(typeof area==='string'){card.append(node('p','',area));continue;}
    const changes=[];
    for(const [key,label,suffix]of [['utility','utility',''],['coverage','evidence coverage','%'],['share','analysis share','%']])if(area[`${key}Before`]!==area[`${key}After`])changes.push(`${label} ${number(area[`${key}Before`])}${suffix} → ${number(area[`${key}After`])}${suffix}`);
    if(changes.length)card.append(node('p','',`${area.label??fieldLabel(area.id)}: ${changes.join('; ')}.`));
  }
  const metrics=node('div','latest-update-metrics');
  if(Object.hasOwn(delta,'supportBefore')&&Object.hasOwn(delta,'supportAfter'))metrics.append(node('p','',`Purchase support: ${percent(delta.supportBefore)} → ${percent(delta.supportAfter)}.`));
  if(Object.hasOwn(delta,'completenessBefore')&&Object.hasOwn(delta,'completenessAfter'))metrics.append(node('p','',`Evidence completeness: ${percent(delta.completenessBefore)} → ${percent(delta.completenessAfter)}.`));
  if(metrics.children.length)card.append(metrics);
  addList('What did not change',delta.unchanged);
  addList('Remaining checks and next steps',[...(delta.remainingUnknowns??delta.unknowns??[]),...(delta.nextActions??[])]);
  if(source){card.append(node('h4','',`Source · ${source.label??'Saved information'}`));const pages=source.ingestion?.pages?.map(page=>page.number??page.page??page.pageNumber).filter(value=>value!=null)??[];if(pages.length)card.append(node('p','',`Page${pages.length===1?'':'s'} ${pages.join(', ')}`));if(source.quote)card.append(node('blockquote','',source.quote));}
  card.append(node('small','','Saved update. Purchase support is a conditional score; collected information does not establish accuracy.'));
  return card;
}
