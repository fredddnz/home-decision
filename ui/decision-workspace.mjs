// Presentation-only workspace state; no project API or decision-model dependency.
export function deriveWorkspaceViewport({width,layoutHeight,visibleHeight=layoutHeight,unobscuredHeight=layoutHeight,focused=false,scale=1,fontSize=16}){
  const zoomed=scale>1.05, largeText=fontSize>20, mobile=width<1024;
  const height=Math.max(1,Math.round(zoomed?layoutHeight:visibleHeight));
  const keyboard=mobile&&!zoomed&&!largeText&&focused&&Math.max(layoutHeight,unobscuredHeight)-visibleHeight>120;
  const compact=mobile&&!zoomed&&!largeText&&(keyboard||height<780);
  // Keep familiar 3 × 2 positions while typing. A dock is only the fallback
  // when very little vertical space remains, not the default phone layout.
  const columns=compact&&height<300&&width>=320&&fontSize<=18?6:3;
  // A normal keyboard can borrow heading space for a two-line draft while
  // the measured context keeps the people visible. Very short windows stay compact.
  const composerMaxHeight=keyboard&&height>=320?66:compact?(height<600?44:72):104;
  // Keyboard mode owns a viewport-anchored conversation and a separate
  // context scroller. Releasing that shell would put Send below the keyboard.
  const scrollable=mobile&&!zoomed&&!keyboard&&height<(columns===3?440:380);
  return {height,keyboard,compact,zoomed,scrollable,columns,composerMaxHeight};
}

export function keyboardContextHeight({viewportHeight,desiredHeight,conversationChrome,bottomInset=4}){
  // Keep the editor, any real error/guidance and a small recent-message area.
  // The context can scroll if the keyboard leaves less room than the team needs.
  return Math.max(0,Math.min(desiredHeight,viewportHeight-bottomInset-conversationChrome-24-4));
}

export function workspaceContentOverflows({viewportHeight,bodyTop,composerBottom,threadHeight,bottomInset=0}){
  const minimumContentHeight=composerBottom-bodyTop-threadHeight+44+bottomInset;
  return minimumContentHeight>viewportHeight;
}

export function conversationScrollTop(before,after,{forceBottom=false}={}){
  const bottom=Math.max(0,after.height-after.clientHeight);
  const following=before.height-before.clientHeight-before.top<=32;
  return forceBottom||following?bottom:Math.min(Math.max(0,before.top),bottom);
}

export function createConversationDrafts({storage,prefix='home-decision-draft-v1:'}={}){
  const memory=new Map();
  function read(id){
    if(!id)return '';
    if(memory.has(id))return memory.get(id);
    let value='';try{value=storage?.getItem(prefix+id)??'';}catch{}
    memory.set(id,value);return value;
  }
  function save(id,value){
    if(!id)return;memory.set(id,value);
    try{if(value)storage?.setItem(prefix+id,value);else storage?.removeItem(prefix+id);}catch{}
  }
  return {read,save,sent(id,submitted){if(read(id)!==submitted)return false;save(id,'');return true;}};
}

/** Resizes the shell, not its contents: canvases and the draft stay mounted. */
export function mountDecisionWorkspace({body=document.body,composer,thread}={}){
  const viewport=window.visualViewport,page=document.getElementById('decision-page'),cleanups=[];
  const focusChat=body.classList?.contains('focus-ui')??false;
  const conversation=document.getElementById('chat-dialog'),workroom=page?.querySelector?.(focusChat?'.focus-team-bar':'.idg-workroom');
  let unobscuredHeight=window.innerHeight,lastWidth=window.innerWidth,frame=0,disposed=false;
  let previousPosition=null,contextPosition=null,composerMaxHeight=104,keyboardOpen=false;
  const position=(element=thread)=>({top:element.scrollTop,height:element.scrollHeight,clientHeight:element.clientHeight});
  function listen(target,type,callback,options){target?.addEventListener(type,callback,options);cleanups.push(()=>target?.removeEventListener(type,callback,options));}
  function measure(){
    frame=0;if(disposed)return;
    // Capture before any CSS or textarea change can contract the thread.
    const before=previousPosition??position(),wasKeyboard=keyboardOpen;
    const focused=Boolean(document.activeElement?.matches('input,textarea,[contenteditable="true"]'));
    // Android can resize the layout viewport when the keyboard opens. A
    // changed aspect ratio alone is therefore not an orientation change.
    const widthChanged=Math.abs(window.innerWidth-lastWidth)>80;
    if((!focused&&!keyboardOpen)||widthChanged)unobscuredHeight=window.innerHeight;
    if(widthChanged)keyboardOpen=false;
    lastWidth=window.innerWidth;
    const fontSize=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
    const value=deriveWorkspaceViewport({width:document.documentElement.clientWidth,layoutHeight:window.innerHeight,
      visibleHeight:viewport?.height??window.innerHeight,unobscuredHeight,focused:focused||keyboardOpen,scale:viewport?.scale??1,fontSize});
    // Blur and the keyboard closing animation are separate events on iOS.
    // Keep the input anchored until the visible viewport has recovered.
    keyboardOpen=value.keyboard;
    body.style.setProperty('--workspace-height',`${value.height}px`);
    body.style.setProperty('--workspace-top',`${value.zoomed?0:viewport?.offsetTop??0}px`);
    body.dataset.workspaceSize=value.compact?'compact':'full';
    body.dataset.teamColumns=String(value.columns);
    body.dataset.keyboard=String(value.keyboard);
    body.dataset.viewportZoomed=String(value.zoomed);
    body.dataset.largeText=String(fontSize>20);
    // Fit an existing draft before measuring fixed chrome, including when an
    // overlay keyboard changes only the visual viewport. Keep its text mounted.
    if(composerMaxHeight!==value.composerMaxHeight){
      composerMaxHeight=value.composerMaxHeight;
      resizeComposer();
    }
    let scrollable=value.scrollable;
    if(body.dataset.page==='decision'&&window.innerWidth<1024&&!value.keyboard&&!value.zoomed&&!value.scrollable&&body.dataset.largeText!=='true'){
      // Subtract the current thread height to measure the actual fixed chrome.
      // This works in both layouts without temporarily fixing a scrolled page.
      const pageStyle=getComputedStyle(page);
      scrollable=workspaceContentOverflows({
        viewportHeight:value.height,bodyTop:body.getBoundingClientRect().top,
        composerBottom:composer.closest('form').getBoundingClientRect().bottom,
        threadHeight:thread.clientHeight,bottomInset:(parseFloat(pageStyle.paddingBottom)||0)+2
      });
    }
    body.dataset.workspaceScrollable=String(scrollable);
    if(!focusChat&&value.keyboard&&conversation&&workroom){
      const panelBounds=conversation.getBoundingClientRect();
      const bottomInset=Math.max(4,value.height-(panelBounds.bottom-body.getBoundingClientRect().top));
      const conversationChrome=[...conversation.children].reduce((height,child)=>{
        const style=getComputedStyle(child);
        if(child===thread||style.display==='none'||style.position==='absolute')return height;
        return height+child.getBoundingClientRect().height+(parseFloat(style.marginTop)||0)+(parseFloat(style.marginBottom)||0);
      },2);
      const contextHeight=keyboardContextHeight({viewportHeight:value.height,desiredHeight:Math.ceil(workroom.getBoundingClientRect().height),conversationChrome,bottomInset});
      body.style.setProperty('--workspace-context-height',`${contextHeight}px`);
    }
    if(!focusChat&&page&&body.dataset.page==='decision'){
      if(value.keyboard){
        // Metrics and the heading sit above the people. If space runs out,
        // start with all available portrait rows and let that context scroll.
        page.scrollTop=conversationScrollTop(contextPosition??position(page),position(page),{forceBottom:!wasKeyboard});
        contextPosition=position(page);
      }else if(wasKeyboard){page.scrollTop=0;contextPosition=null;}
    }
    // Preserve an intentional reading position across keyboard resize. Follow
    // the latest message only when the reader was already at the bottom.
    thread.scrollTop=conversationScrollTop(before,{height:thread.scrollHeight,clientHeight:thread.clientHeight});
    previousPosition=position();
  }
  function update(){if(!frame)frame=requestAnimationFrame(measure);}
  function resizeComposer(){
    const before=position(),draftScrollTop=composer.scrollTop;composer.style.height='auto';
    composer.style.height=`${Math.min(composerMaxHeight,Math.max(44,composer.scrollHeight))}px`;
    composer.scrollTop=draftScrollTop;
    thread.scrollTop=conversationScrollTop(before,{height:thread.scrollHeight,clientHeight:thread.clientHeight});
    previousPosition=position();
    update();
  }
  listen(viewport,'resize',update);listen(viewport,'scroll',update);listen(window,'resize',update);
  listen(window,'scroll',update,{passive:true});
  listen(document,'focusin',update);listen(document,'focusout',update);
  listen(thread,'scroll',()=>{previousPosition=position();},{passive:true});
  listen(page,'scroll',()=>{if(keyboardOpen)contextPosition=position(page);},{passive:true});
  listen(composer,'input',resizeComposer);
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(update):null;
  observer?.observe(document.documentElement);
  observer?.observe(thread);observer?.observe(composer);
  if(workroom)observer?.observe(workroom);
  if(conversation)for(const child of conversation.children)if(child!==thread)observer?.observe(child);
  measure();
  return {refresh(){previousPosition=position();measure();resizeComposer();},resizeComposer,dispose(){disposed=true;cancelAnimationFrame(frame);observer?.disconnect();for(const off of cleanups)off();}};
}
