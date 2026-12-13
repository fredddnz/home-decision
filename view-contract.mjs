const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const cents=value=>Number.isSafeInteger(value)&&value>0&&value<=10000000000;
const id=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
const percentage=value=>Number.isFinite(value)&&value>=0&&value<=100;
const summary=value=>object(value)&&id(value.id)&&typeof value.address==='string'&&value.address.trim()&&cents(value.priceCents);
export function assertProjectView(value) {
  const d=value?.decision;
  if(!summary(value)||!Number.isInteger(value.revision)||value.revision<1||typeof value.synthetic!=='boolean'
    ||!object(value.research)||typeof value.research.state!=='string'||!object(value.priorities)
    ||!Array.isArray(value.sources)||!Array.isArray(value.messages)||!Array.isArray(value.history)
    ||value.messages.some(m=>!object(m)||!['user','assistant'].includes(m.role)||typeof m.text!=='string')
    ||!object(d)||typeof d.state!=='string'||!(d.support===null||percentage(d.support))||!percentage(d.completeness)
    ||!Array.isArray(d.areas)||d.areas.length!==6||new Set(d.areas.map(a=>a?.id)).size!==6
    ||d.areas.some(a=>!object(a)||typeof a.id!=='string'||typeof a.label!=='string'||!percentage(a.share)||!percentage(a.coverage))) {
    throw new Error('The service returned an incomplete project response. Your entries are kept. Reopen the local app and try again.');
  }
  return value;
}
export function assertSavedProjects(value) {
  if(!object(value)||!Array.isArray(value.projects)||value.projects.some(v=>!summary(v)))throw new Error('Saved projects could not be read from this response. Close Preview and try again.');
  return value.projects;
}
