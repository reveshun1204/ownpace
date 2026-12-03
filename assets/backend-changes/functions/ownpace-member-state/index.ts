import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2';
// Separate authenticated endpoint; never weaken ownpace-api's verification.
Deno.serve(async req=>{
 const origin=Deno.env.get('ALLOWED_ORIGIN')||'';
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',
  'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'content-type, authorization, apikey, x-client-info'};
 const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(!origin)return json({success:false,error:'Configuration error'},500);
 if(req.headers.get('origin')&&req.headers.get('origin')!==origin)return json({success:false,error:'Forbidden'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return json({success:false,error:'Method not allowed'},405);
 const channel=Deno.env.get('LINE_CHANNEL_ID'),url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!channel||!url||!key)return json({success:false,error:'Configuration error'},500);
 try{
  const text=await req.text();if(text.length>8192)return json({success:false,error:'Invalid request'},400);
  const body=JSON.parse(text);
  if(body?.action!=='claim'||typeof body.idToken!=='string'||!body.idToken)return json({success:false,error:'LINE login required'},401);
  const verification=await fetch('https://api.line.me/oauth2/v2.1/verify',{method:'POST',
   headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({id_token:body.idToken,client_id:channel}),signal:AbortSignal.timeout(10000)});
  if(!verification.ok)return json({success:false,error:'Invalid LINE token'},401);
  const identity=await verification.json();
  if(identity.iss!=='https://access.line.me'||identity.aud!==channel||typeof identity.sub!=='string'||!identity.sub||!(identity.exp>Date.now()/1000))return json({success:false,error:'Invalid LINE token'},401);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const member=await db.from('members').select('id').eq('line_user_id',identity.sub).maybeSingle();
  if(member.error)throw member.error;
  if(!member.data)return json({success:false,error:'Registration required'},403);
  const result=await db.rpc('ownpace_claim_rank_playback',{p_member_id:member.data.id});
  if(result.error)throw result.error;
  // No member or LINE identifiers returned. No input rank/count is trusted.
  const d=result.data;
  if(typeof d?.celebrate!=='boolean'||!Number.isInteger(d.from_rank)||!Number.isInteger(d.to_rank)||!Number.isInteger(d.attendance_count))throw Error('Invalid state');
  return json({success:true,celebrate:d.celebrate,from_rank:d.from_rank,to_rank:d.to_rank,attendance_count:d.attendance_count});
 }catch{return json({success:false,error:'Request failed'},500);}
});
