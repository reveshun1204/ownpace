import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2';
import {UUID,validateAvatar,cleanCard} from './validation.mjs';
const BUCKET='member-avatars';
Deno.serve(async req=>{
 const origin=Deno.env.get('ALLOWED_ORIGIN')||'';
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',
 'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type, authorization, apikey, x-client-info','X-Content-Type-Options':'nosniff'};
 const json=(d:unknown,status=200)=>new Response(JSON.stringify(d),{status,headers});
 if(!origin)return json({success:false,error:'Configuration error'},500);
 if(req.headers.get('origin')&&req.headers.get('origin')!==origin)return json({success:false,error:'Forbidden'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return json({success:false,error:'Method not allowed'},405);
 const channel=Deno.env.get('LINE_CHANNEL_ID'),url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!channel||!url||!key)return json({success:false,error:'Configuration error'},500);
 try{
  // Stream bound before decoding/parsing to avoid arbitrarily large JSON allocations.
  const reader=req.body?.getReader();if(!reader)return json({success:false,error:'Invalid request'},400);
  const parts:Uint8Array[]=[];let length=0;
  while(true){const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>600000){await reader.cancel();return json({success:false,error:'Too large'},413);}parts.push(r.value);}
  const bytes=new Uint8Array(length);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}
  let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{return json({success:false,error:'Invalid request'},400);}
  if(typeof body.idToken!=='string'||!body.idToken||body.idToken.length>8192)return json({success:false,error:'LINE login required'},401);
  const verification=await fetch('https://api.line.me/oauth2/v2.1/verify',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({id_token:body.idToken,client_id:channel}),signal:AbortSignal.timeout(10000)});
  if(!verification.ok)return json({success:false,error:'Invalid LINE token'},401);
  const identity=await verification.json();
  if(identity.iss!=='https://access.line.me'||identity.aud!==channel||typeof identity.sub!=='string'||!identity.sub||!(identity.exp>Date.now()/1000))return json({success:false,error:'Invalid LINE token'},401);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:member,error}=await db.from('members').select('id,birthday_month,birthday_day').eq('line_user_id',identity.sub).maybeSingle();
  if(error)throw error;if(!member)return json({success:false,error:'Registration required'},403);
  const readActions=['self','list','profile','event_participants'];const writeActions=['settings','avatar_upload','avatar_delete'];
  if(![...readActions,...writeActions].includes(body.action))return json({success:false,error:'Invalid request'},400);
  const writing=writeActions.includes(body.action);
  const limited=await db.rpc('ownpace_directory_limit',{p_member_id:member.id,p_bucket:writing?'write':'read',p_limit:writing?12:180,p_seconds:writing?600:60});
  if(limited.error)throw limited.error;if(!limited.data)return json({success:false,error:'Too many requests'},429);
  const ensure=await db.from('member_profiles').upsert({member_id:member.id},{onConflict:'member_id',ignoreDuplicates:true});if(ensure.error)throw ensure.error;
  const own=await db.from('member_profiles').select('directory_visible,birthday_visible,avatar_path,updated_at').eq('member_id',member.id).single();if(own.error)throw own.error;
  if(body.action==='self')return json({success:true,settings:{directory_visible:own.data.directory_visible,birthday_visible:own.data.birthday_visible,has_avatar:!!own.data.avatar_path,has_birthday:!!(member.birthday_month&&member.birthday_day)}});
  if(body.action==='list'){
   if(typeof body.search!=='string'||body.search.length>40||!Number.isSafeInteger(body.page)||body.page<0||body.page>500)return json({success:false,error:'Invalid request'},400);
   const r=await db.rpc('ownpace_member_directory',{p_viewer_id:member.id,p_search:body.search,p_offset:body.page*20});if(r.error)throw r.error;
   return json({success:true,members:r.data.slice(0,20),has_more:r.data.length>20});
  }
  if(body.action==='event_participants'){
   if(!UUID.test(body.eventId||''))return json({success:false,error:'Invalid request'},400);
   const r=await db.rpc('ownpace_event_member_rows',{p_viewer_id:member.id,p_event_id:body.eventId});if(r.error)throw r.error;
   return json({success:true,participants:r.data});
  }
  if(body.action==='profile'){
   if(body.memberId!==undefined&&!UUID.test(body.memberId))return json({success:false,error:'Invalid request'},400);
   const target=body.memberId||member.id;
   const r=await db.rpc('ownpace_member_card',{p_viewer_id:member.id,p_target_id:target});if(r.error)throw r.error;
   if(!r.data)return json({success:false,error:'Profile not found'},404);
   let avatar=null;
   if(r.data.avatar_path){
    const file=await db.storage.from(BUCKET).download(r.data.avatar_path);
    if(!file.error&&file.data){const b=new Uint8Array(await file.data.arrayBuffer());validateAvatar(b);let binary='';for(const c of b)binary+=String.fromCharCode(c);avatar='data:image/webp;base64,'+btoa(binary);}
   }
   return json({success:true,profile:{...cleanCard(r.data),avatar,is_self:target===member.id}});
  }
  if(body.action==='settings'){
   if(typeof body.directory_visible!=='boolean'||typeof body.birthday_visible!=='boolean')return json({success:false,error:'Invalid request'},400);
   if(body.birthday_visible&&!(member.birthday_month&&member.birthday_day))return json({success:false,error:'Birthday missing'},400);
   const r=await db.from('member_profiles').update({directory_visible:body.directory_visible,birthday_visible:body.birthday_visible,updated_at:new Date().toISOString()}).eq('member_id',member.id);if(r.error)throw r.error;
   return json({success:true});
  }
  const previous=own.data.avatar_path;let path:string|null=null;
  if(body.action==='avatar_upload'){
   if(typeof body.image!=='string'||body.image.length>546136||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.image))return json({success:false,error:'Invalid image'},400);
   let image;try{image=Uint8Array.from(atob(body.image),(c:string)=>c.charCodeAt(0));validateAvatar(image);}catch{return json({success:false,error:'Invalid image'},400);}
   path=`${member.id}/${crypto.randomUUID()}.webp`;
   const uploaded=await db.storage.from(BUCKET).upload(path,image,{contentType:'image/webp',cacheControl:'0',upsert:false});if(uploaded.error)throw uploaded.error;
  }
  let update=db.from('member_profiles').update({avatar_path:path,updated_at:new Date().toISOString()}).eq('member_id',member.id);
  update=previous?update.eq('avatar_path',previous):update.is('avatar_path',null);
  const saved=await update.select('member_id').maybeSingle();
  if(saved.error||!saved.data){if(path)await db.storage.from(BUCKET).remove([path]);if(saved.error)throw saved.error;return json({success:false,error:'Profile changed'},409);}
  // If cleanup fails, access is still denied because the old path is no longer referenced.
  if(previous)await db.storage.from(BUCKET).remove([previous]);
  return json({success:true});
 }catch{return json({success:false,error:'Request failed'},500);}
});
