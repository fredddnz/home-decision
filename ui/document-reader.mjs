import {inspectPDFPages} from '../pdf-pages.mjs';
import {pdfReadingPlan} from '../document-text.mjs';

export const DOCUMENT_PARSER_VERSION='v18-readable-client-2';
const canonical=text=>text.normalize('NFKC').replace(/^\s*\[Page \d+\]\s*$/gm,'').replace(/\s+/gu,' ').trim().toLowerCase();
const cancelled=()=>new Error('Reading was cancelled. No document has been saved.');
async function defaultPDF(){
 const pdfjs=await import('../vendor/pdf.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('../vendor/pdf.worker.mjs',import.meta.url).href;
 return pdfjs;
}

/** Session-memory cache contains extracted text only, scoped to a target project. */
export function createDocumentReader({cryptoImpl=globalThis.crypto,loadPDF=defaultPDF,timeoutMs=30000}={}){
 const cache=new Map(),epochs=new Map();let sessionEpoch=0;
 const digest=async bytes=>[...new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
 async function read(file,{projectId,onState=()=>{},signal}={}){
  if(!projectId)throw Error('Select the property before adding a document.');
  if(signal?.aborted)throw cancelled();
  if(!file||file.size>12*1024*1024)throw Error('Choose a document smaller than 12 MB.');
  const isPDF=/\.pdf$/i.test(file.name),isText=/\.(txt|md)$/i.test(file.name);
  if(!isPDF&&!isText)throw Error('Choose a PDF, UTF-8 TXT or Markdown document.');
  if(!cryptoImpl?.subtle)throw Error('Secure document processing is unavailable. Reopen this site over HTTPS.');
  const controller=new AbortController(),startedEpoch=epochs.get(projectId)??0,startedSession=sessionEpoch;let task=null,timer,rejectStop;
  const check=()=>{if(controller.signal.aborted||startedSession!==sessionEpoch||startedEpoch!==(epochs.get(projectId)??0))throw cancelled();};
  const stop=new Promise((_,reject)=>{rejectStop=reject;});
  const abort=()=>{controller.abort();task?.destroy?.();rejectStop(cancelled());};
  signal?.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>{controller.abort();task?.destroy?.();rejectStop(Error('Reading took too long. Try a smaller readable extract; no document has been saved.'));},timeoutMs);
  const operation=(async()=>{
   onState({stage:'reading',message:'Reading document…'});
   const bytes=new Uint8Array(await file.arrayBuffer());check();
   const fileHash=await digest(bytes);check();
   const key=`${projectId}:${fileHash}:${isPDF?'pdf':'text'}:${DOCUMENT_PARSER_VERSION}`;
   let extracted=cache.get(key),cacheHit=!!extracted;
   if(!extracted){
    if(isPDF){
     const pdfjs=await loadPDF();check();
     task=pdfjs.getDocument({data:bytes,isEvalSupported:false});
     const pdf=await task.promise;check();
     const pages=await inspectPDFPages(pdf,{ops:pdfjs.OPS});check();
     const plan=pdfReadingPlan(pages);
     if(plan.method==='ocr_fallback')throw Error(`This PDF needs OCR on page${plan.unreadablePages.length===1?'':'s'} ${plan.unreadablePages.join(', ')}. OCR is not configured. Upload a text-readable version or TXT/Markdown extract; no document has been saved.`);
     extracted={text:plan.text,method:plan.method,pages:plan.pages};
    }else{
     let text;
     try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('This file is not readable UTF-8. Save it as UTF-8 TXT or Markdown and try again.');}
     if(text.startsWith('%PDF-'))throw Error('This is a PDF. Keep its .pdf filename so all pages can be inspected.');
     extracted={text:text.trim(),method:'text',pages:[]};
    }
    if(!extracted.text.trim())throw Error('This document is empty. Choose a file with readable text.');
    if([...extracted.text].length>120000)throw Error('Use a relevant extract of up to 120,000 characters.');
    check();
    extracted.contentHash=await digest(new TextEncoder().encode(canonical(extracted.text)));check();
    cache.set(key,structuredClone(extracted));
    while(cache.size>8)cache.delete(cache.keys().next().value);
   }
   onState({stage:'extracted',message:cacheHit?'Reused the readable extract. Saving to this property…':'Text extracted. Saving to this property…',cacheHit});
   return {text:extracted.text,kind:'document',filename:file.name,targetProjectId:projectId,
    ingestion:{method:extracted.method,pages:structuredClone(extracted.pages),fileHash,contentHash:extracted.contentHash,parserVersion:DOCUMENT_PARSER_VERSION,targetProjectId:projectId,cacheHit}};
  })();
  try{return await Promise.race([operation,stop]);}
  catch(error){onState({stage:'failed',message:error.message});throw error;}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);await task?.destroy?.();}
 }
 return {read,clear(projectId){if(projectId)epochs.set(projectId,(epochs.get(projectId)??0)+1);else{sessionEpoch++;epochs.clear();}for(const key of cache.keys())if(!projectId||key.startsWith(`${projectId}:`))cache.delete(key);}};
}
const shared=createDocumentReader();
export const readDocumentInput=(file,options)=>shared.read(file,options);
export const clearDocumentReadCache=projectId=>shared.clear(projectId);
