/** Account cookies own projects. An old browser token is used only for a confirmed import. */
export function createAPIClient({ apiOrigin = '', storage, fetchImpl = globalThis.fetch,pageOrigin=globalThis.location?.origin??'',
  getByokKey=()=>null,getByokState=()=>({active:false}),beforeProjectWrite,onUnauthorized=()=>{} } = {}) {
  let origin = '';
  if (apiOrigin) {
    const u = new URL(apiOrigin);
    if (u.username || u.password || u.pathname !== '/' || u.search || u.hash || !(u.protocol === 'https:' || u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname))) throw new Error('Invalid API origin.');
    origin = u.origin;
  }
  const legacyToken=()=>{
    try{const token=(storage??globalThis.localStorage)?.getItem(`home-decision-cloud-session-v1:${origin||globalThis.location?.origin}`);return /^[a-f0-9]{64}$/.test(token??'')?token:null;}catch{return null;}
  };
  const client = async (path, init = {}) => {
    const target = new URL(path, origin || 'http://local.invalid');
    if (!path.startsWith('/api/') || path.includes('\\') || target.origin !== (origin || 'http://local.invalid') || !target.pathname.startsWith('/api/')) throw new Error('Only an API path can be requested.');
    const headers = new Headers(init.headers);
    headers.delete('Authorization');
    headers.delete('X-NZHD-OpenAI-Key');headers.delete('X-NZHD-AI-Processing');
    const {legacyConsent,...options}=init;
    const method=(options.method??'GET').toUpperCase();
    const aiWrite=method==='POST'&&/^\/api\/projects\/[a-f0-9-]{36}\/(?:information|analysis)$/.test(target.pathname);
    const initialRevision=getByokState()?.revision;
    let disclosure;
    if(aiWrite){
      if(typeof beforeProjectWrite!=='function')throw new Error('Read the current source-processing notice before sending information.');
      disclosure=await beforeProjectWrite();
      if(initialRevision!==getByokState()?.revision)throw new Error('Your account or personal API settings changed. Review the current notice and submit again.');
      if(disclosure?.enabled===true||getByokState()?.active===true){
        const version=disclosure?.disclosureVersion,currentByok=getByokState();
        if(typeof version!=='string'||!/^openai-extracts-v1:[A-Za-z0-9._:-]{1,100}$/.test(version))throw new Error('The source-processing notice must be refreshed before sending information.');
        if(currentByok?.active===true&&version!==`openai-extracts-v1:${currentByok.model}`)throw new Error('The personal API model changed. Review the current source-processing notice and submit again.');
        headers.set('X-NZHD-AI-Processing',version);
      }
    }
    let secureSameOrigin=false;try{const page=new URL(pageOrigin);secureSameOrigin=page.protocol==='https:'&&(!origin||origin===page.origin);}catch{}
    const privateRoute=target.pathname==='/api/projects'||target.pathname.startsWith('/api/projects/')||target.pathname==='/api/comparison';
    const byokState=getByokState();
    const personalKey=secureSameOrigin&&privateRoute&&byokState?.authenticated===true&&byokState?.active===true?getByokKey():null;
    if(personalKey)headers.set('X-NZHD-OpenAI-Key',personalKey);
    if(target.pathname==='/api/legacy-projects/claim'){
      if(legacyConsent!==true)throw new Error('Confirm the import before linking previous browser projects to this account.');
      const token=legacyToken();if(!token)throw new Error('No previous browser project key is available in this browser.');
      headers.set('Authorization',`Bearer ${token}`);
    }
    const response=await fetchImpl(origin ? target.href : path, { ...options, headers, credentials: personalKey?'same-origin':origin ? 'omit' : 'same-origin',
      ...(personalKey?{mode:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'same-origin'}:{}) });
    if(response.status===401)onUnauthorized();
    return response;
  };
  client.hasLegacySession=()=>Boolean(legacyToken());
  client.forgetLegacySession=()=>{try{(storage??globalThis.localStorage)?.removeItem(`home-decision-cloud-session-v1:${origin||globalThis.location?.origin}`);}catch{}};
  return client;
}
