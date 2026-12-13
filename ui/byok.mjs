const KEY_PATTERN=/^sk-[A-Za-z0-9_-]{20,253}$/;
const MODEL_PATTERN=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;

/** The secret never enters the public state, notifications or browser storage. */
export function createByokSession({pageOrigin=globalThis.location?.origin??''}={}){
  let secret='',authenticated=false,identity=null,available=false,model=null,revision=0;
  const listeners=new Set();
  let transportSecure=false;try{transportSecure=new URL(pageOrigin).protocol==='https:';}catch{}
  const getState=()=>Object.freeze({active:Boolean(secret)&&authenticated&&available&&transportSecure,authenticated,available,provider:'OpenAI',model,transportSecure,revision});
  function notify(){revision++;const state=getState();for(const listener of listeners)listener(state);return state;}
  function disconnect(){secret='';return notify();}
  function setSession(session){
    const next=session?.authenticated===true,nextIdentity=next?JSON.stringify(session.user??{}):null;
    if(next===authenticated&&nextIdentity===identity)return getState();
    secret='';authenticated=next;identity=nextIdentity;return notify();
  }
  function setOptions(options){
    const nextModel=typeof options?.model==='string'&&MODEL_PATTERN.test(options.model)?options.model:null;
    const nextAvailable=options?.byokAvailable===true&&options?.provider==='OpenAI'&&nextModel!==null;
    if(nextAvailable===available&&nextModel===model)return getState();
    // A changed provider/model requires a new explicit enable action.
    secret='';available=nextAvailable;model=nextModel;return notify();
  }
  function connect(value){
    if(!authenticated)throw new Error('Sign in before enabling your personal OpenAI key.');
    if(!transportSecure)throw new Error('Personal API keys can only be enabled on this site over HTTPS.');
    if(!available)throw new Error('Personal OpenAI source reading is not available in this version.');
    const candidate=typeof value==='string'?value.trim():'';
    if(!KEY_PATTERN.test(candidate))throw new Error('Enter an OpenAI secret key starting with sk-, without a Bearer prefix or spaces.');
    secret=candidate;return notify();
  }
  function subscribe(listener){listeners.add(listener);listener(getState());return ()=>listeners.delete(listener);}
  return {getState,subscribe,setSession,setOptions,connect,disconnect,
    // Used only by the request transport closure. Never pass this function to UI/analytics.
    getRequestKey:()=>getState().active?secret:null};
}

export function mountByok({document=globalThis.document,session,onEnabled=async()=>{},onDisconnected=async()=>{}}={}){
  const host=document.getElementById('byok-settings');
  if(!host)return {dispose(){session.disconnect();}};
  const cleanups=[],make=(tag,id,text)=>{const item=document.createElement(tag);if(id)item.id=id;if(text)item.textContent=text;return item;};
  function listen(item,type,handler){if(!item)return;item.addEventListener(type,handler);cleanups.push(()=>item.removeEventListener(type,handler));}
  const panel=make('details','byok-panel');panel.className='byok-panel';
  const summary=make('summary',null,'AI document reading · Optional');
  const basic=make('p',null,'The basic free workspace does not need an API key. This option uses your own OpenAI API account and OpenAI bills you for its usage.');
  const privacy=make('p',null,'When enabled, your key travels over HTTPS through this site to the official OpenAI API. This application does not persist your key. The page keeps it only in memory, not in browser storage, cookies or the URL. Disconnecting, changing account, signing out or leaving the page clears the page’s copy. Already dispatched requests may still complete and be billed.');
  const usage=make('p',null,'Source reading may send relevant saved extracts, buyer requirements and necessary calculated context to OpenAI. Original PDFs stay in your browser. Enabling does not verify the key, balance or credit, and does not run a paid test.');
  const status=make('p','byok-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const error=make('p','byok-error');error.className='form-error';error.setAttribute('role','alert');error.hidden=true;
  const form=make('form','byok-form');form.noValidate=true;
  const fields=make('fieldset','byok-fields');
  const label=make('label',null,'OpenAI secret API key');label.htmlFor='byok-key';
  const input=make('input','byok-key');input.type='password';input.autocomplete='off';input.spellcheck=false;input.maxLength=256;
  input.setAttribute('autocapitalize','none');input.setAttribute('data-lpignore','true');input.setAttribute('aria-describedby','byok-status byok-error');
  // No name attribute: the secret cannot enter an accidental native form submission.
  const agreement=make('label','byok-agreement');agreement.className='byok-agreement';
  const accept=make('input','byok-accept');accept.type='checkbox';
  agreement.append(accept,make('span',null,'I understand that my OpenAI account pays for API source reading and that enabling applies only to this page.'));
  const actions=make('div');actions.className='byok-actions';
  const enable=make('button','byok-enable','Enable for this page');enable.type='submit';enable.className='primary';
  const disconnect=make('button','byok-disconnect','Disconnect & clear key');disconnect.type='button';disconnect.className='text-button';
  actions.append(enable,disconnect);fields.append(label,input,agreement,actions);form.append(fields);panel.append(summary,basic,privacy,usage,status,form,error);host.append(panel);
  function render(state){
    input.value='';accept.checked=false;error.hidden=true;error.textContent='';
    fields.hidden=!state.authenticated;fields.disabled=!state.authenticated||!state.available||!state.transportSecure;
    input.disabled=state.active;agreement.hidden=state.active;enable.hidden=state.active;disconnect.hidden=!state.active;
    enable.disabled=true;
    status.textContent=state.active?`Enabled for this page · OpenAI · ${state.model}. Your account pays; the key and balance have not been verified.`
      :!state.authenticated?'Sign in to use this optional connection. The basic free workspace needs no key.'
      :!state.transportSecure?'Personal keys are unavailable on a non-HTTPS page. The basic workspace remains available.'
      :!state.available?'Personal OpenAI source reading is currently unavailable. The basic workspace remains available.'
      :`Optional OpenAI source reader · ${state.model}. Enter your key only if you want to pay for API reading yourself.`;
  }
  function validate(){const state=session.getState();enable.disabled=!state.authenticated||!state.available||!state.transportSecure||!accept.checked||!input.value.trim()||state.active;}
  listen(input,'input',validate);listen(accept,'change',validate);
  listen(form,'submit',async event=>{
    event.preventDefault();const candidate=input.value;input.value='';
    if(!accept.checked){validate();error.hidden=false;error.textContent='Read and select the billing agreement before enabling your personal key.';return;}
    try{session.connect(candidate);await onEnabled();}
    catch{error.hidden=false;error.textContent=session.getState().active?'Enabled in memory, but the home view could not refresh. No paid test was run; you can retry a normal action or disconnect.':'The optional connection could not be enabled. Check that you are signed in on HTTPS, the option is available, and the key is a plain sk- secret key.';validate();}
  });
  listen(disconnect,'click',async()=>{session.disconnect();try{await onDisconnected();}catch{error.hidden=false;error.textContent='The key was cleared, but the home view could not refresh. Reload the home to see its current reading availability.';}});
  listen(document.getElementById('account-signout'),'click',()=>session.disconnect());
  const unsubscribe=session.subscribe(render);
  return {dispose(){session.disconnect();unsubscribe();input.value='';for(const cleanup of cleanups.splice(0))cleanup();}};
}
