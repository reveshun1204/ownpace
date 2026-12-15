import {createLineSession} from './auth.js';
import {application} from '../config/application.js';
import {directoryRequest,profileMarkup,validMemberId} from './directory.js';
import {rankProgress} from './rank.js';
import {esc} from '../demo/store.js';

const $=s=>document.querySelector(s),content=$('#members-content'),status=$('#members-status'),login=$('#members-login');
// The existing API returns 20 records per request.
const pageSize=5, batchSize=20, pagesPerBatch=batchSize/pageSize;
// Keep only the current batch in memory, never persist member details or tokens.
let batch=null,epoch=0;
function clearBatch(){batch=null;epoch++;}
window.addEventListener('pagehide',clearBatch);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearBatch();});
async function listBatch(index){
 const current=epoch;
 if(batch?.index===index&&Date.now()<batch.until)return batch.data;
 const data=await directoryRequest(session,'list',{search:'',page:index});
 if(current===epoch&&!document.hidden&&Array.isArray(data.members)){
  batch={index,data,until:Date.now()+30000};
 }
 return data;
}
let page=0,generation=0,ready=false;
const session=createLineSession({liffId:application.mypageLiffId,memberRoute:true,onAuthRequired:mode=>{
 clearBatch();ready=false;generation++;content.hidden=true;$('#members-auth').hidden=false;login.hidden=mode==='client';
 $('#members-auth-status').textContent=mode==='client'?'認証を更新するには、マイページをLINEから開き直してください。':'メンバーを見るにはLINEでログインしてください。';
}});
login.onclick=()=>{try{session.login();}catch(e){$('#members-auth-status').textContent=e.message;}};
const memberUrl=id=>`?member=${encodeURIComponent(id)}`;
export function memberListRow(member){
 const count=Number(member.attendance_count);
 if(!validMemberId(member.id)||!Number.isSafeInteger(count)||count<0)return '';
 const rank=rankProgress(count).rank.name;
 return `<a class="court-member" href="${memberUrl(member.id)}" data-profile-link><span class="court-member-name">${esc(member.nickname)}${count===0?'<small>これからコートで。</small>':''}</span><span class="court-member-rank" data-rank="${rank.toLowerCase()}">${rank}</span><span class="court-member-count"><strong>${count}</strong><small>回参加</small></span><span class="court-member-arrow" aria-hidden="true">↗</span></a>`;
}
function navigate(url){history.replaceState({...history.state,courtScroll:window.scrollY},'',location.href);history.pushState({courtScroll:0},'',url);void render(0);}
document.addEventListener('click',e=>{
 const a=e.target.closest('[data-profile-link],[data-list-link]');
 if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();navigate(a.href);
});
window.addEventListener('popstate',event=>{if(ready)void render(Number(event.state?.courtScroll)||0);});
async function render(scrollTarget=null){
 if(!ready)return;const turn=++generation,params=new URLSearchParams(location.search);
 const id=params.get('member'),own=params.get('view')==='me';
 const profile=id!==null||own;$('#members-list-view').hidden=profile;$('#members-profile-view').hidden=!profile;
 status.textContent='読み込んでいます。';
 try{
  if(profile){
   $('[data-list-link]').href=page?`?page=${page}`:'./';
   $('#member-profile-body').innerHTML='<p class="members-empty">プロフィールを確認しています。</p>';
   if(id!==null&&!validMemberId(id))throw Error('プロフィールのURLを確認してください。');
   const d=await directoryRequest(session,'profile',id?{memberId:id}:{});if(turn!==generation)return;
   $('#member-profile-body').innerHTML=profileMarkup(d.profile);document.title=`${d.profile.nickname} | MEMBERS | OWN PACE`;
   $('#members-profile-view h2').focus({preventScroll:true});
  }else{
   const parsed=Number(params.get('page')||0);page=Number.isSafeInteger(parsed)&&parsed>=0&&parsed<501*pagesPerBatch?parsed:0;
   $('#members-list').innerHTML='<p class="members-empty">メンバーを読み込んでいます。</p>';
   $('#members-prev').disabled=true;$('#members-next').disabled=true;
   const offset=(page%pagesPerBatch)*pageSize;
   const d=await listBatch(Math.floor(page/pagesPerBatch));if(turn!==generation)return;
   if(!Array.isArray(d.members))throw Error('一覧を取得できませんでした。');
   const rows=d.members.slice(offset,offset+pageSize);
   $('#members-list').innerHTML=rows.map(memberListRow).join('')||'<p class="members-empty">まだメンバーがいません。</p>';
   $('#members-page-label').textContent=`${page+1} / PAGE`;
   $('#members-range').textContent=rows.length?`${page*pageSize+1}–${page*pageSize+rows.length} を表示中`:'0 MEMBERS';
   $('#members-prev').disabled=page===0;$('#members-next').disabled=offset+pageSize>=d.members.length&&!d.has_more;
   document.title='MEMBERS | OWN PACE';
  }
  status.textContent='';
 }catch(e){if(turn!==generation)return;if(e.code==='Registration required'){ready=false;generation++;content.hidden=true;$('#members-auth').hidden=false;$('#members-auth-status').textContent='初めての方は、参加予約ページから会員登録してください。';login.hidden=true;return;}status.textContent=e.message;
  if(profile)$('#member-profile-body').innerHTML='<p class="members-empty">プロフィールを表示できませんでした。上の「一覧へ戻る」からご確認ください。</p>';
  else $('#members-list').innerHTML='<p class="members-empty">メンバーを取得できませんでした。「再読み込み」をお試しください。</p>';
 }finally{if(turn===generation){$('#members-retry').hidden=!status.textContent;if(scrollTarget!==null)window.scrollTo({top:scrollTarget,behavior:'instant'});}}
}
$('#members-prev').onclick=()=>{if(page>0)navigate(`?page=${page-1}`);};
$('#members-next').onclick=()=>navigate(`?page=${page+1}`);
$('#members-retry').onclick=()=>{clearBatch();void render();};
async function init(){
 try{
  if(!await session.start())return;
  ready=true;$('#members-auth').hidden=true;content.hidden=false;await render();
 }catch(e){$('#members-auth-status').textContent=e.message;login.hidden=session.isInClient;}
}
void init();
