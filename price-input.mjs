const message='Use digits only, without signs, letters, commas or decimal points. Select and re-enter the amount, or delete to correct it.';
const digits=value=>/^[0-9]*$/.test(value);
/** Shared whole-insertion validation; rejected text is never stripped into a different amount. */
export function bindPriceInput(input,{onError=()=>{},onValid=()=>{}}={}) {
  let accepted=input.value,selection=[input.selectionStart??0,input.selectionEnd??0],composing=false,rejected=false,correction=false,compositionSnapshot;
  const remember=()=>{selection=[input.selectionStart??0,input.selectionEnd??0];};
  const reject=()=>{rejected=true;input.setCustomValidity(message);onError(message);};
  const accept=value=>{
    accepted=value;
    if(correction||value==='')rejected=false;
    correction=false;remember();
    if(!rejected){input.setCustomValidity('');onValid();}
  };
  const restore=()=>{input.value=accepted;input.setSelectionRange(...selection);reject();correction=false;};
  input.addEventListener('select',remember);
  input.addEventListener('keydown',remember);
  input.addEventListener('beforeinput',event=>{
    if(input.readOnly||composing||event.isComposing)return;
    remember();
    correction=String(event.inputType??'').startsWith('delete')||(selection[0]===0&&selection[1]>=accepted.length);
    const text=event.data??event.dataTransfer?.getData('text/plain');
    if(text!=null&&!digits(text)){event.preventDefault();reject();correction=false;}
  });
  for(const type of ['paste','drop'])input.addEventListener(type,event=>{
    if(input.readOnly)return;
    remember();const text=(event.clipboardData??event.dataTransfer)?.getData('text/plain');
    if(text!=null&&!digits(text)){event.preventDefault();reject();correction=false;}
  });
  input.addEventListener('input',event=>{
    if(input.readOnly||composing||event.isComposing)return;
    if(digits(input.value))accept(input.value);else restore();
  });
  input.addEventListener('compositionstart',()=>{
    if(input.readOnly)return;
    remember();compositionSnapshot={value:accepted,selection:[...selection]};composing=true;
    correction=selection[0]===0&&selection[1]>=accepted.length;
  });
  input.addEventListener('compositionend',()=>{
    if(input.readOnly||!composing)return;
    composing=false;
    if(digits(input.value))accept(input.value);
    else{accepted=compositionSnapshot.value;selection=compositionSnapshot.selection;restore();}
  });
  return {
    reset(value,{readOnly=false}={}) {
      if(!readOnly&&!digits(value))throw new Error('A new price buffer must contain digits only.');
      input.value=value;input.readOnly=readOnly;accepted=value;rejected=false;correction=false;composing=false;
      input.setCustomValidity('');remember();onValid();
    },
    read() {
      if(rejected)throw new Error(message);
      if(!/^[0-9]+$/.test(input.value))throw new Error('Enter a whole-dollar price using digits only.');
      return input.value;
    },
  };
}
