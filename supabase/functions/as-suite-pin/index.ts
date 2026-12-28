import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const origin = 'https://as-hub-orpin.vercel.app';
const headers = {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Vary':'Origin','Content-Type':'application/json','Cache-Control':'no-store'};
const reply=(status:number, body:unknown)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async (req:Request)=>{
  if(req.headers.get('Origin')!==origin) return reply(403,{error:'forbidden'});
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
  if(req.method!=='POST') return reply(405,{error:'method'});
  try {
    const raw=await req.text();
    if(raw.length>80) return reply(400,{error:'invalid'});
    const {pin}=JSON.parse(raw);
    if(typeof pin!=='string'||!/^\d{4}$/.test(pin)) return reply(400,{error:'invalid'});
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pin))),b=>b.toString(16).padStart(2,'0')).join('');
    const url=Deno.env.get('SUPABASE_URL')!;
    const service=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:result,error}=await service.rpc('as_suite_verify_pin',{p_digest:digest});
    if(error||!result) return reply(503,{error:'unavailable'});
    if(result.status==='locked') return reply(429,{error:'locked'});
    if(result.status!=='ok') return reply(result.status==='invalid'?401:503,{error:result.status});
    const {data:link,error:linkError}=await service.auth.admin.generateLink({type:'magiclink',email:result.email});
    if(linkError||!link?.properties?.hashed_token) return reply(503,{error:'unavailable'});
    const client=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:verified,error:verifyError}=await client.auth.verifyOtp({token_hash:link.properties.hashed_token,type:'email'});
    if(verifyError||!verified.session||verified.user?.id!==link.user?.id) return reply(503,{error:'unavailable'});
    return reply(200,{access_token:verified.session.access_token,refresh_token:verified.session.refresh_token});
  } catch { return reply(400,{error:'invalid'}); }
});