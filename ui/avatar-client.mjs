/** Avatar capabilities are deliberately independent of anonymous project access. */
export function createAvatarClient({apiOrigin='',fetchImpl=globalThis.fetch,storage,baseOrigin=globalThis.location?.origin??'http://localhost'}={}){
  if(storage===undefined)try{storage=globalThis.sessionStorage;}catch{storage=null;}
  const origin=apiOrigin||baseOrigin,key=`home-decision-avatar-session:${origin}`;
  let token=null;try{const saved=storage?.getItem(key);if(/^[a-f0-9]{64}$/.test(saved??''))token=saved;}catch{}
  function install(value){token=/^[a-f0-9]{64}$/.test(value??'')?value:null;try{if(token)storage?.setItem(key,token);else storage?.removeItem(key);}catch{}}
  async function request(path,{method='GET',body,auth=true}={}){
    const headers={'Accept':'application/json'};if(body!==undefined)headers['Content-Type']='application/json';if(auth&&token)headers.Authorization=`Avatar ${token}`;
    const response=await fetchImpl(`${apiOrigin}${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error'});
    const data=await response.json();if(!response.ok){const error=new Error(typeof data?.error?.message==='string'?data.error.message:'Appearance could not be saved. Please try again.');error.status=response.status;error.code=data?.error?.code;error.current=data?.current;throw error;}return data;
  }
  return{
    config:()=>request('/api/avatar-account/config',{auth:false}),
    challenge:()=>request('/api/avatar-account/challenge',{method:'POST',body:{},auth:false}),
    exchange:(credential,challengeId)=>request('/api/avatar-account/google',{method:'POST',body:{credential,challengeId},auth:false}),
    session:()=>request('/api/avatar-account/session'),list:()=>request('/api/avatars'),
    save:(roleId,appearance,expectedVersion)=>request(`/api/avatars/${encodeURIComponent(roleId)}`,{method:'PUT',body:{appearance,expectedVersion}}),
    revoke:()=>request('/api/avatar-account/logout',{method:'POST',body:{}}),
    fixtureLogin:()=>request('/api/ui-fixture/avatar-login',{method:'POST',body:{},auth:false}),
    install,hasToken:()=>Boolean(token)
  };
}
