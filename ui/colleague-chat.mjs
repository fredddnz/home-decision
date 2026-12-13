import {ROLE_IDS} from './agent-state.mjs';
import {getPersona} from './persona-copy.mjs';

const recipientId=value=>ROLE_IDS.includes(value)?value:'team';
const statusKinds=new Set(['analysis','brief-update','meeting']);
const latestConversation=messages=>[...messages].reverse().find(message=>message.role==='user'||message.role==='assistant'&&!statusKinds.has(message.messageKind));
export const recipientName=value=>recipientId(value)==='team'?'Your agents':getPersona(value).name;
const suggestions={
  team:['Help me decide what to check next.','Explain the score in plain language.'],
  market:['How should I compare the asking price?','What sale evidence is missing?'],
  finance:['Help me understand my budget.','What finance inputs do you need?'],
  property:['What should I check at a viewing?','Which reported risks still need review?'],
  location:['Help me think through the commute.','What location evidence is missing?'],
  preference:['Help me work out my must-haves.','How do viewing notes affect my decision?'],
  verification:['What is still unverified?','Explain the score in plain language.'],
};
export const suggestedQuestions=role=>[...suggestions[recipientId(role)]];
export const fillSuggestedDraft=(draft,question)=>String(draft??'').trim()?draft:String(question??'');

/** Capture the destination once; a visible unanswered question belongs only to its author. */
export function createRecipientContext(){
  let projectId=null,recipient='team',boundary=null;
  return {
    bind(id){if(projectId!==id){projectId=id;recipient='team';boundary=null;}},
    select(role,messages=[]){
      role=recipientId(role);
      if(role!==recipient){
        recipient=role;
        const latest=latestConversation(messages),question=latest?.role==='assistant'?latest.nextQuestion:null;
        boundary=question&&(role==='team'||question.roleId===role)?null:messages.at(-1)?.id??null;
      }
    },
    capture(text,messages=[]){
      const index=boundary?messages.findIndex(message=>message.id===boundary):-1;
      const recent=boundary&&index<0?[]:messages.slice(index+1);
      const latest=latestConversation(recent);
      const question=latest?.role==='assistant'?latest.nextQuestion:null;
      const matches=question&&(recipient==='team'||question.roleId===recipient);
      return Object.freeze({text,recipient,replyToQuestionId:matches?question.id:null});
    },
  };
}

/** Legacy messages retain their original body inside a disclosure, never a new author. */
export function messagePresentation(message){
  const original=String(message.text??''),author=message.role==='user'?'You':recipientName(message.authorRoleId);
  const known=ROLE_IDS.includes(message.authorRoleId);
  let text=original,details=message.details||null;
  if(!known&&message.role==='assistant'&&original.length>280){
    const sentences=[...new Set(original.trim().split(/(?<=[.!?。！？])\s+/u))];
    const first=sentences[0]?.length<=260?sentences[0]:'Earlier team note. Open the full message for details.';
    const hold=sentences.find(sentence=>/purchase support.*(?:paused|needs|hold)|over budget|reported risk|finance limit|listing.*(?:sold|withdrawn)/i.test(sentence));
    text=[first,hold&&hold!==first?hold:null].filter(Boolean).join(' ');
    details=[original,message.details&&message.details!==original?message.details:null].filter(Boolean).join('\n\n');
  }
  return {author,text,details,detailsLabel:known?'More detail':'Read full message',
    question:message.nextQuestion?.question??null,authorRoleId:known?message.authorRoleId:'team',
    replyToRoleId:ROLE_IDS.includes(message.replyToRoleId)?message.replyToRoleId:null,
    replyTo:ROLE_IDS.includes(message.replyToRoleId)?getPersona(message.replyToRoleId).name:null,
    replyToMessageId:typeof message.replyToMessageId==='string'?message.replyToMessageId:null,
    isStatus:message.messageKind==='analysis'};
}

export function reviewPresentation(project,{starting=false,error=null}={}){
  const identity=Boolean(project?.research?.identity),state=project?.analysis?.state;
  if(project?.readerConfigured===true&&!project?.synthetic){
    const capability=project.capabilities?.analysis;
    if(capability?.state!=='available')return {key:'unavailable',label:'Source reading unavailable',message:capability?.message??'Source reading requires a configured provider and usage budget. Saved inputs and calculations remain available.',pending:false,retry:false,canStart:false};
    if(starting)return {key:'starting',label:'Reading saved sources…',message:'Your saved input is retained while the configured reader processes relevant evidence.',pending:true,retry:false};
    if(error)return {key:'failed',label:'Source reading connection interrupted',message:error,pending:false,retry:true,canStart:true};
    if(['queued','running'].includes(state))return {key:'running',label:'Reading saved sources…',message:'Your input is saved. Source reading is in progress; calculations and your draft remain available.',pending:true,retry:false};
    if(['unavailable','failed','interrupted'].includes(state))return {key:'failed',label:'Source reading needs a retry',message:project.analysis?.error??'The saved source reading did not finish. Your evidence and calculations are retained.',pending:false,retry:true,canStart:true};
    const partialCoverage=Array.isArray(project.analysis?.sourceCoverage)&&project.analysis.sourceCoverage.some(item=>item&&((item.state&&item.state!=='complete')||!Number.isInteger(item.totalSegments)||item.totalSegments<=0||item.completedSegments!==item.totalSegments));
    if(state==='partial'||partialCoverage)return {key:'partial',label:'Partial source reading saved',message:'Some source segments have not been read. Saved successful segments are retained; explicitly retry to resume missing reading.',pending:false,retry:true,canStart:true};
    if(state==='complete'&&project.analysis.current!==false)return {key:'current',label:'Source reading up to date',message:'The saved reading matches the current inputs. Exact quotation checks do not establish independent verification.',pending:false,retry:false,canStart:false};
    return {key:state==='stale'||project.analysis?.current===false?'stale':'ready',label:state==='stale'||project.analysis?.current===false?'Saved reading is out of date':'Saved sources ready to read',message:'Read the latest saved evidence with the configured reader. Opening this page does not start a reading.',pending:false,retry:false,canStart:true};
  }

  if(starting)return {key:'starting',label:'Starting review…',message:'Your team is preparing the latest saved inputs.',pending:true,retry:false};
  if(error)return {key:'failed',label:'Review connection interrupted',message:error,pending:false,retry:identity,canStart:identity};
  if(['queued','running'].includes(state))return {key:'running',label:'Updating review…',message:'The team is working. Your notes and draft remain available.',pending:true,retry:false};
  if(project?.research?.state==='running')return {key:'checking',label:'Checking sources…',message:'The review will update after property checks finish.',pending:true,retry:false};
  if(['unavailable','failed','interrupted'].includes(state))return {key:'failed',label:'Review needs a retry',message:project.analysis?.error||'The latest review did not finish. Your saved evidence is still available.',pending:false,retry:identity,canStart:identity};
  if(project?.synthetic)return {key:'example',label:'Example review ready',message:'This example uses synthetic inputs.',pending:false,retry:false};
  if(state==='disabled')return {key:'disabled',label:'Colleague review unavailable',message:'The supplied evidence and decision calculation are available below. Colleague analysis is not enabled for this project.',pending:false,retry:false};
  if(!identity)return {key:'missing',label:'Property check needed',message:'Confirm the property address before the team can prepare its review.',pending:false,retry:false};
  if(state==='complete')return {key:'current',label:'Review up to date',message:'This review uses the latest saved inputs. Any missing evidence or purchase constraints are shown below.',pending:false,retry:false};
  if(state==='partial')return {key:'partial',label:'Partial review ready',message:'Some colleague reports are unavailable. Review the available findings or retry the missing reports.',pending:false,retry:true,canStart:true};
  return {key:'ready',label:state==='stale'?'Inputs updated':'Ready to review',message:'The latest saved inputs are ready for your team to review.',pending:false,retry:false,canStart:true};
}

const topicCopy={
  lifestyle:{title:'Your needs',empty:'No needs have been recorded yet. Tell Mira a must-have, such as your minimum bedroom count.',pattern:/bedroom|bathroom|parking|garage|must.have|require|need|priority|priorit|卧室|需求/i},
  viewing:{title:'Viewing notes',empty:'No viewing observations have been recorded yet. Tell Mira what you noticed or how this home felt.',pattern:/viewing|viewed|visited|noticed|felt|loved|light|nois|impression|看房|采光|感受/i},
};
const sourceApplies=source=>source.active!==false&&(source.scope==null||source.scope==='current')&&(source.kind!=='document'||source.scope==='current');
const quoteParts=quote=>String(quote??'').split(/(?:\r?\n)+|(?<=[.!?])\s+|(?<=[。！？])/u).map(part=>part.trim()).filter(Boolean);
export function topicEvidence(project,id){
  const copy=topicCopy[id]??{title:'Recorded inputs',empty:'No input has been recorded for this area.'};
  const area=project?.decision?.areas?.find(item=>item.id===id);
  const inputs=(area?.calculation?.inputs??[]).filter(input=>{const source=project.sources.find(source=>source.id===input.sourceId);return !source||sourceApplies(source);});
  const sources=(project?.sources??[]).filter(source=>area?.sourceIds?.includes(source.id));
  const excerpts=[],seen=new Set();
  function add(quote,sourceId){
    if(!quote)return;
    const chunks=quoteParts(quote);
    const scoped=copy.pattern&&chunks.length>1?chunks.filter(chunk=>copy.pattern.test(chunk)):chunks;
    for(const text of scoped.length?scoped:[String(quote)]){
      const key=JSON.stringify([sourceId,text]);if(seen.has(key))continue;seen.add(key);
      excerpts.push({quote:text,sourceId,source:project.sources.find(source=>source.id===sourceId)});
    }
  }
  for(const input of inputs)add(input.quote,input.sourceId);
  // Related notes are labelled as notes; they never manufacture a selected model input.
  if(!excerpts.length&&copy.pattern)for(const source of sources.filter(source=>sourceApplies(source)&&['chat','document'].includes(source.kind))){
    for(const sentence of quoteParts(source.quote))if(copy.pattern.test(sentence))add(sentence,source.id);
  }
  return {...copy,inputs,excerpts,sources};
}
