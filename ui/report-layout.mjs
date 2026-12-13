/** Native report disclosures keep only reader preferences, never project data. */
export function createReportLayout({dialog,content,heading,document=content.ownerDocument}={}){
  const saved=new Map();
  let current=null;
  function capture(){
    if(!current)return;
    // A running job can temporarily omit claims; absence is not a reader choice.
    const sections=saved.get(current.key)??new Map();
    for(const section of content.querySelectorAll('details[data-report-section]'))sections.set(section.dataset.reportSection,section.open);
    saved.set(current.key,sections);
  }
  function begin({projectId,view,title}){
    capture();
    const key=JSON.stringify([projectId,view]),refresh=current?.key===key&&dialog.open;
    const active=document.activeElement;
    const frame={key,refresh,scrollTop:refresh?dialog.scrollTop:0,
      focusKey:refresh&&content.contains(active)?active?.dataset?.reportFocus:null};
    current=frame;
    content.replaceChildren();heading.textContent=title;
    return frame;
  }
  function disclosure(parent,key,title,{open=false}={}){
    const details=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div');
    details.className='report-disclosure';details.dataset.reportSection=key;
    const previous=saved.get(current?.key);
    details.open=previous?.has(key)?previous.get(key):open;
    summary.textContent=title;summary.dataset.reportFocus=`section:${key}`;
    body.className='report-disclosure-body';details.append(summary,body);parent.append(details);
    return body;
  }
  function finish(frame){
    if(current!==frame)return;
    // Stable source/action labels restore a reader's focus after replacement.
    // Explicit keys are used where an action's label can change with progress.
    const occurrences=new Map();
    for(const control of content.querySelectorAll('summary,button,a,[tabindex]')){
      if(control.dataset.reportFocus)continue;
      const section=control.closest('details[data-report-section]')?.dataset.reportSection??'report';
      const identity=JSON.stringify([section,control.localName,control.getAttribute('href'),control.getAttribute('aria-label')??control.textContent]);
      const occurrence=occurrences.get(identity)??0;occurrences.set(identity,occurrence+1);
      control.dataset.reportFocus=`control:${identity}:${occurrence}`;
    }
    if(!frame.refresh){heading.tabIndex=-1;heading.focus({preventScroll:true});}
    else if(frame.focusKey){
      const control=[...content.querySelectorAll('[data-report-focus]')].find(item=>item.dataset.reportFocus===frame.focusKey);
      if(control&&!control.disabled&&!control.hidden)control.focus({preventScroll:true});
      else {heading.tabIndex=-1;heading.focus({preventScroll:true});}
    }
    // Apply after showModal() and disclosure restoration, when layout exists.
    dialog.scrollTop=frame.scrollTop;
  }
  return {begin,disclosure,finish};
}
