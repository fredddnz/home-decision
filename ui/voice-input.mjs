// Browser speech is an optional draft-input service, never a server evidence task.
export function createVoiceInput({Recognition=globalThis.SpeechRecognition??globalThis.webkitSpeechRecognition,
 getProjectId=()=>null,getDraft=()=>'',setDraft=()=>{},onState=()=>{},language='en-NZ',
 setTimer=setTimeout,clearTimer=clearTimeout,maxDurationMs=60000}={}){
 let current=null,epoch=0,timer=null;
 const publish=(state,message)=>onState({state,message});
 const release=()=>{if(timer!=null)clearTimer(timer);timer=null;};
 function cancel(message){epoch++;release();const old=current;current=null;try{old?.abort?.();}catch{}if(message)publish('idle',message);}
 function start(){
  if(!Recognition){publish('unavailable','Voice input is unavailable in this browser. Type your message or use your keyboard’s dictation.');return false;}
  const projectId=getProjectId();
  if(!projectId){publish('unavailable','Choose a property before dictating.');return false;}
  cancel();const generation=epoch,base=getDraft().trim();let lastWritten=getDraft(),heard=false,failed=false;
  let recognition;
  try{recognition=new Recognition();current=recognition;recognition.lang=language;recognition.continuous=false;recognition.interimResults=true;recognition.maxAlternatives=1;}
  catch{publish('unavailable','Voice input could not start. Type your message instead.');return false;}
  const active=()=>generation===epoch&&current===recognition;
  recognition.onresult=event=>{
   if(!active())return;
   if(getProjectId()!==projectId){cancel('Dictation stopped because you switched properties.');return;}
   if(getDraft()!==lastWritten){cancel('Your typed draft was kept. Start dictation again to add more.');return;}
   const final=[];
   for(let i=0;i<event.results.length;i++)if(event.results[i].isFinal)final.push(event.results[i][0]?.transcript??'');
   const text=final.join(' ').trim();if(!text)return;
   const next=[base,text].filter(Boolean).join(' ');
   if([...next].length>20000){cancel();publish('error','The draft is too long. Shorten it before adding more dictation.');return;}
   heard=true;lastWritten=next;setDraft(next);publish('transcribed','Dictation added to your draft. Review it, then send when ready.');
  };
  recognition.onerror=event=>{
   if(!active())return;failed=true;release();
   const messages={
    'not-allowed':'Microphone permission was not granted. Enable it in your browser or type your message.',
    'service-not-allowed':'Your browser’s speech service is unavailable. Type your message or use keyboard dictation.',
    'audio-capture':'A microphone could not be accessed. Check your device or type your message.',
    'network':'The browser’s speech service could not connect. Your existing draft is kept; type or try again.',
    'no-speech':'No speech was detected. Try again or type your message.',
    'language-not-supported':'The selected speech language is unavailable. Type your message or use keyboard dictation.',
    'aborted':'Dictation stopped. Your existing draft is kept.'};
   publish('error',messages[event.error]??'Dictation could not finish. Your existing draft is kept.');
  };
  recognition.onend=()=>{if(!active())return;release();current=null;if(!failed)publish(heard?'ready':'idle',heard?'Review the dictated draft before sending.':'No text was added. You can type or try dictation again.');};
  timer=setTimer(()=>{if(!active())return;cancel();publish('error','Dictation stopped at the time limit. Your draft is kept; review it or start again.');},maxDurationMs);
  try{recognition.start();publish('listening','Listening… Your browser may use its speech service to process audio. Text stays a draft until you send it.');return true;}
  catch{cancel();publish('error','Dictation could not start. Check microphone permission or type your message.');return false;}
 }
 return {supported:!!Recognition,start,stop(){try{current?.stop?.();}catch{cancel();}},cancel,destroy(){cancel();}};
}
