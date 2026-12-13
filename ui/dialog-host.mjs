const isOpenDialog=node=>node?.localName==='dialog'&&node.open;
const isPrimary=event=>event.button===0&&event.isPrimary!==false;

function isBackdropPoint(event,dialog=event.target){
  // A native modal's backdrop targets the dialog itself. Padding, borders and
  // overflowing descendants remain content; coordinates alone are not enough.
  if(!isOpenDialog(dialog)||event.target!==dialog||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return false;
  const rect=dialog.getBoundingClientRect();
  return event.clientX<rect.left||event.clientX>=rect.right||event.clientY<rect.top||event.clientY>=rect.bottom;
}

/**
 * Keep native showModal(), Escape handling and focus restoration. Closing only
 * requests dismissal: the host never resets, replaces or submits form controls.
 * A form opener must therefore retain its draft rather than overwrite it.
 */
export function mountDialogHost({document=globalThis.document}={}){
  const window=document.defaultView,EventConstructor=window?.Event??globalThis.Event,cleanups=[];
  let press=null;
  const clearPress=()=>{press=null;};
  const moved=(event,start)=>Math.hypot(event.clientX-start.x,event.clientY-start.y)>8;

  function requestDismiss(dialog){
    if(!isOpenDialog(dialog))return;
    if(typeof dialog.requestClose==='function')dialog.requestClose();
    else if(dialog.dispatchEvent(new EventConstructor('cancel',{cancelable:true}))&&dialog.open)dialog.close();
  }
  function pointerDown(event){
    clearPress();
    if(!event.defaultPrevented&&isPrimary(event)&&isBackdropPoint(event)){
      press={dialog:event.target,id:event.pointerId,x:event.clientX,y:event.clientY};
    }
  }
  function pointerMove(event){
    if(press&&event.pointerId===press.id&&moved(event,press))clearPress();
  }
  function pointerUp(event){
    const start=press;clearPress();
    if(!start||event.defaultPrevented||event.pointerId!==start.id||!isPrimary(event)||moved(event,start)||!isBackdropPoint(event,start.dialog))return;
    event.preventDefault();
    requestDismiss(start.dialog);
  }
  function closeButton(event){
    const button=event.target?.closest?.('[data-close]');
    if(!button||button.disabled||event.defaultPrevented)return;
    const dialog=document.getElementById(button.dataset.close);
    if(!isOpenDialog(dialog)||button.closest('dialog')!==dialog)return;
    event.preventDefault();
    requestDismiss(dialog);
  }
  function listen(target,type,handler,{capture=false,passive=false}={}){
    if(!target)return;
    const options={capture,passive};
    target.addEventListener(type,handler,options);
    cleanups.push(()=>target.removeEventListener(type,handler,options));
  }
  // Delegation covers every existing and subsequently added native dialog,
  // without patching browser prototypes or replacing application DOM nodes.
  listen(document,'pointerdown',pointerDown,{capture:true,passive:true});
  listen(document,'pointermove',pointerMove,{capture:true,passive:true});
  listen(document,'pointerup',pointerUp,{capture:true});
  listen(document,'pointercancel',clearPress,{capture:true,passive:true});
  listen(document,'lostpointercapture',clearPress,{capture:true,passive:true});
  listen(document,'close',clearPress,{capture:true,passive:true});
  listen(document,'cancel',clearPress,{capture:true,passive:true});
  listen(document,'click',closeButton);
  listen(window,'blur',clearPress);
  return {dispose(){clearPress();for(const cleanup of cleanups.splice(0))cleanup();}};
}
