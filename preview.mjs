// Read-only local preview. Serve only the public frontend and two anonymous status responses.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const types = {'.html':'text/html', '.css':'text/css', '.mjs':'text/javascript', '.js':'text/javascript',
  '.webp':'image/webp', '.png':'image/png', '.svg':'image/svg+xml', '.ttf':'font/ttf', '.woff2':'font/woff2'};
const host='127.0.0.1';
const port=4179;
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const send=(code,type,body)=>{res.writeHead(code,{'Content-Type':type});res.end(body);};
  if(req.method!=='GET'||req.headers.host!==host+':'+port)return send(403,'text/plain','Local GET only');
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/api/session')return send(200,'application/json',JSON.stringify({authenticated:false}));
  if(path==='/api/pilot')return send(200,'application/json',JSON.stringify({available:false,free:true,consentVersion:'preview'}));
  if(path==='/api/avatar-account/config')return send(200,'application/json','{"enabled":false}');
  if(path==='/signin-with-chatgpt')return send(200,'text/html','<title>Local preview</title><p>Accounts are available on the <a href="https://nz-home-decision.zhengfucheng0506.chatgpt.site/">hosted site</a>. No preview data is transferred there. Use Back to return.</p>');
  const file=path==='/'?'index.html':path.slice(1);
  if(!/^(?:(?:ui|fonts|vendor)\/(?:[a-zA-Z0-9_-]+\/)*)?[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)+$/.test(file)||!types[extname(file)]||file==='preview.mjs')
    return send(404,'text/plain','Unavailable in local preview');
  try{return send(200,types[extname(file)],await readFile(new URL(file,import.meta.url)));}
  catch{return send(404,'text/plain','Missing preview asset');}
}).listen(port,host,()=>console.log('http://'+host+':'+port));
