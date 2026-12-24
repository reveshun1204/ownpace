import {deletionCounts,checkedDeletion} from './event-deletion.js';
import {createArchiveRefresh} from './admin-archive.js';
import {guestSlots,guestCount,createGuestBooking} from './guest-booking.js';
import {directoryEndpoint} from '../member/directory.js';
import {createLineSession} from '../member/auth.js';
import {application} from '../config/application.js';
import {rankName} from '../member/rank.js';
import {birthFields,bindBirth,rewardSummary,rewardName} from './rewards.js';
import {esc,fmt} from './store.js';
const $=s=>document.querySelector(s), form=$('#create'), root=$('#admin-content'), status=$('#auth-status'), login=$('#login');
let events=[], busy=false, authorized=false, editing=null;
const eventNotices=new Map();
let archiveRefresh=null;
let scope='upcoming', page=0, hasMore=false, stats={upcoming:0,confirmed:0,waiting:0};
const endpoint='https://buptdnjahvwauslaanyo.supabase.co/functions/v1/ownpace-api';
const session=createLineSession({liffId:application.adminLiffId,onAuthRequired:mode=>{
 authorized=false;root.hidden=true;$('#events').replaceChildren();events=[];
 login.hidden=mode==='client';login.textContent='LINEで再ログイン';
 status.textContent=mode==='client'?'LINE認証を更新するには、管理用LIFFをLINEから開き直してください。':'LINEでログインしてください。';
}});
const api=async(action,args={})=>{try{return await session.request(action,args);}catch(e){if(e.status===403){authorized=false;root.hidden=true;status.textContent='この操作を行う権限がありません。';}throw e;}};
const parts=t=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t));const x=Object.fromEntries(p.map(v=>[v.type,v.value]));return {date:`${x.year}-${x.month}-${x.day}`,time:`${x.hour}:${x.minute}`};};
const label={open:'受付中',closed:'受付停止',cancelled:'開催中止',draft:'下書き'};
function render(){
 $('#stats').innerHTML=`<div class="stat"><small>開催予定</small><strong>${stats.upcoming}</strong></div><div class="stat"><small>参加確定</small><strong>${stats.confirmed}</strong></div><div class="stat"><small>キャンセル待ち</small><strong>${stats.waiting}</strong></div>`;
 for(const b of tabs.querySelectorAll('button')){const selected=b.dataset.scope===scope;b.setAttribute('aria-pressed',String(selected));b.className=selected?'btn':'btn secondary';}
 prev.disabled=page===0;next.disabled=!hasMore;pageLabel.textContent=`${page+1}ページ`;
 $('#events').innerHTML=events.map(e=>{const a=parts(e.starts_at),z=parts(e.ends_at), c=e.reservations.filter(r=>r.status==='confirmed'),w=e.reservations.filter(r=>r.status==='waitlisted'), mutable=e.status!=='cancelled'&&Date.parse(e.ends_at)>Date.now();
 const button=(action,text,cls='secondary',extra='')=>`<button type="button" class="btn ${cls}" data-action="${action}" data-event="${esc(e.id)}" ${extra}>${text}</button>`;
 const attendance=e.attendance||[], eligible=["open","closed"].includes(e.status)&&a.date<=parts(Date.now()).date;
 const rows=(rs,waiting)=>rs.map((r,i)=>`<div class="adminrow"><span>${waiting?`${i+1}. `:''}${esc(r.members?.nickname||'名称未設定')}</span><div>${button('nickname','名前変更','secondary',`data-member="${esc(r.member_id)}"`)}${mutable&&!attendance.some(x=>x.member_id===r.member_id)?button('remove','取消','danger',`data-member="${esc(r.member_id)}"`):''}</div>${!waiting&&eligible?attendanceControls(e,r,attendance,button):''}</div>`).join('')||'<p class="muted">該当者なし</p>';
 return `<article class="card"><div class="between"><p class="eyebrow">GAME MANAGEMENT</p><span class="pill ${e.status==='open'?'':'full'}">${esc(label[e.status]||e.status)}</span></div><h2>${fmt(a.date)}</h2><p class="muted">${esc(a.time)}–${esc(z.date===a.date?z.time:z.date+' '+z.time)} / ${esc(e.venue)}<br>参加費 ¥${Number(e.fee)}　定員 ${Number(e.capacity)}人</p><p><strong>参加 ${c.length} / ${Number(e.capacity)}人</strong> ・待機 ${w.length}人</p><p class="status">出席 ${attendance.length}人 / 支払済 ${attendance.filter(x=>x.payment_status==='paid').length}人 / 回収 ¥${attendance.reduce((n,x)=>n+Number(x.paid_amount||0),0)}</p>${mutable&&['open','closed'].includes(e.status)?button('guest','ゲストを追加','',guestSlots(e)>0?'':'disabled'):''}${eligible&&mutable&&a.date===parts(Date.now()).date&&c.length<e.capacity&&!w.length?button('walk','当日参加者を追加'):''}<details open><summary>参加者一覧</summary><div class="adminrows">${rows(c,false)}</div></details><details><summary>キャンセル待ち（${w.length}人）</summary><div class="adminrows">${rows(w,true)}</div></details><div class="actions">${Date.parse(e.ends_at)<=Date.now()?button('delete_event','完全に削除','danger'):''}${mutable?button('edit','開催日を編集')+button('toggle',e.status==='open'?'受付を停止':'受付を開始')+button('cancel','開催中止','danger'):''}</div><p class="event-action-status" data-event-notice="${esc(e.id)}" role="status">${esc(eventNotices.get(e.id)||'')}</p></article>`;
 }).join('')||'<div class="empty">開催日がありません</div>';
 archiveRefresh?.sync();
}
async function refresh(target=scope, targetPage=page){const d=await api('admin_events',{scope:target,page:targetPage});if(!d.stats||typeof d.hasMore!=='boolean')throw new Error('管理者APIの更新が必要です');if(!d.events.length&&targetPage>0)return refresh(target,targetPage-1);scope=target;page=targetPage;hasMore=d.hasMore;stats=d.stats;events=d.events;render();return d;}
function reset(){editing=null;form.reset();form.querySelector('[type=submit]').textContent='開催日を登録';$('#edit-cancel').hidden=true;}
function eventNotice(context,message){
 if(!context.eventId)return;
 eventNotices.set(context.eventId,message);eventFeedback.textContent=message;
 for(const node of document.querySelectorAll('[data-event-notice]'))if(node.dataset.eventNotice===context.eventId)node.textContent=message;
}
async function run(task,context={}){
 if(busy||!authorized)return;busy=true;root.inert=true;refreshButton.disabled=true;refreshButton.setAttribute('aria-busy','true');status.textContent='更新中…';eventNotice(context,context.pending||'更新しています…');
 try{await task();status.textContent=context.success||'管理者認証済み';eventNotice(context,status.textContent);}
 catch(e){const detail=e.status?`${e.message}（HTTP ${e.status}）`:e.message;status.textContent='処理結果を確認してください：'+detail;eventNotice(context,status.textContent);if(authorized){try{await refresh();}catch{}}}
 finally{busy=false;root.inert=false;refreshButton.disabled=false;refreshButton.removeAttribute('aria-busy');}
}
const refreshButton=document.createElement('button');refreshButton.type='button';refreshButton.className='btn secondary admin-refresh';refreshButton.setAttribute('aria-label','最新情報に更新');refreshButton.innerHTML='<svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 7a7 7 0 0 1 11.5-1L20 9M4 15l2.4 3A7 7 0 0 0 18 17"/></svg><span>最新情報に更新</span>';refreshButton.onclick=()=>run(refresh);refreshButton.hidden=root.hidden;$('#admin-refresh-slot').append(refreshButton);
new MutationObserver(()=>{refreshButton.hidden=root.hidden;}).observe(root,{attributes:true,attributeFilter:['hidden']});
const tabs=document.createElement('div');tabs.className='actions';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','開催日程の表示切替');tabs.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:16px 0';
for(const [key,text] of Object.entries({upcoming:'開催予定',past:'アーカイブ',cancelled:'開催中止'})){const b=document.createElement('button');b.type='button';b.dataset.scope=key;b.className=key===scope?'btn':'btn secondary';b.textContent=text;b.setAttribute('aria-pressed',String(key===scope));b.onclick=()=>run(()=>refresh(key,0));tabs.append(b);}
const eventList=$('#events');const eventFeedback=document.createElement('p');eventFeedback.id='event-action-feedback';eventFeedback.className='event-action-status';eventFeedback.setAttribute('role','status');eventFeedback.setAttribute('aria-live','polite');eventList.before(eventFeedback);eventList.before(tabs);
const pager=document.createElement('div');pager.className='actions';pager.style.cssText='display:flex;align-items:center;gap:12px;margin:16px 0';
const prev=document.createElement('button'),next=document.createElement('button'),pageLabel=document.createElement('span');
for(const [b,text] of [[prev,'前へ'],[next,'次へ']]){b.type='button';b.className='btn secondary';b.textContent=text;b.disabled=true;}
prev.onclick=()=>run(()=>refresh(scope,Math.max(0,page-1)));next.onclick=()=>run(()=>refresh(scope,page+1));pager.append(prev,pageLabel,next);eventList.after(pager);
const cancelEdit=document.createElement('button');cancelEdit.type='button';cancelEdit.id='edit-cancel';cancelEdit.className='btn secondary';cancelEdit.textContent='編集をやめる';cancelEdit.hidden=true;cancelEdit.onclick=reset;form.append(cancelEdit);
form.onsubmit=ev=>{ev.preventDefault();if(busy||!authorized)return;const f=new FormData(form),date=f.get('date'),start=f.get('start'),end=f.get('end');if(end<=start){alert('終了時刻は開始時刻より後にしてください');return;}const args={venue:String(f.get('venue')).trim(),starts_at:`${date}T${start}:00+09:00`,ends_at:`${date}T${end}:00+09:00`,capacity:Number(f.get('capacity')),fee:Number(f.get('fee'))};if(!args.venue)return;if(!confirm(editing?'開催日程を変更しますか？':'開催日を登録し、受付を開始しますか？'))return;run(async()=>{await api(editing?'admin_update_event':'admin_create_event',{...args,eventId:editing});reset();await refresh('upcoming',0);});};
$('#events').onclick=ev=>{const b=ev.target.closest('[data-action]');if(!b||busy||!authorized)return;const e=events.find(x=>x.id===b.dataset.event);if(!e)return;const eventId=e.id,memberId=b.dataset.member;switch(b.dataset.action){case 'reward':run(async()=>{const d=await api('admin_rewards',{memberId});const used=d.active_redemptions.find(u=>u.event_id===eventId);await rewardDialog(d,used,eventId,memberId);await refresh();});break;case 'check_in':case 'undo':case 'update_payment':{const operation=b.dataset.action;if(operation==='undo'&&!confirm('出席と支払い記録を取り消します。必要な返金は手動で行ってください。'))return;run(async()=>{await api('admin_attendance',{eventId,memberId,operation,payment_status:b.dataset.payment||'unpaid'});await refresh();});break;}case 'delete_event':{deleteArchivedEvent(e);break;}case 'guest':{addGuests(e);break;}case 'walk':{openWalk(e);break;}case 'edit':{const a=parts(e.starts_at),z=parts(e.ends_at);if(a.date!==z.date){alert('日をまたぐ開催日はこの画面では編集できません');return;}editing=eventId;for(const [k,v] of Object.entries({date:a.date,start:a.time,end:z.time,venue:e.venue,capacity:e.capacity,fee:e.fee}))form.elements[k].value=v;form.querySelector('[type=submit]').textContent='変更を保存';cancelEdit.hidden=false;form.scrollIntoView({behavior:'smooth'});break;}case 'toggle':{const target=e.status==='open'?'closed':'open';if(confirm('受付状態を変更しますか？'))run(async()=>{await api('admin_set_status',{eventId,status:target});await refresh();if(events.find(x=>x.id===eventId)?.status!==target)throw new Error('受付状態の更新を確認できませんでした。最新情報とサーバーの処理結果を確認してください。');},{eventId,pending:'受付状態を変更しています…',success:target==='closed'?'受付を停止しました。既存の予約は残ります。':'受付を開始しました。'});break;}case 'cancel':if(confirm('開催を中止し、すべての有効な予約を取り消しますか？ 元に戻せません。'))run(async()=>{const result=await api('admin_cancel_event',{eventId});if(editing===eventId)reset();await refresh('cancelled',0);const updated=events.find(x=>x.id===eventId);if(updated?updated.status!=='cancelled':result.status!=='cancelled')throw new Error('開催中止の反映を確認できませんでした。最新情報とサーバーの処理結果を確認してください。');},{eventId,pending:'開催を中止しています…',success:'開催を中止しました。開催中止タブで確認できます。'});break;case 'remove':if(confirm('この予約を取り消しますか？'))run(async()=>{await api('admin_cancel_booking',{eventId,memberId});await refresh();});break;case 'nickname':{const r=e.reservations.find(x=>x.member_id===memberId);const nickname=prompt('新しい表示名（24文字以内）',r?.members?.nickname||'');if(nickname===null||!nickname.trim()||nickname.trim().length>24)return;run(async()=>{await api('admin_update_nickname',{memberId,nickname:nickname.trim()});await refresh();});break;}}};
login.onclick=()=>{try{session.login();}catch(e){status.textContent=e.message;}};
async function init(){try{if(!await session.start()){login.hidden=session.isInClient;return;}status.textContent='LINEの確認が完了しました。管理者権限を確認しています。';await api('admin_check');authorized=true;await refresh();root.hidden=false;status.textContent='管理者認証済み';}catch(e){authorized=false;root.hidden=true;status.textContent='管理画面を開けません：'+e.message;login.hidden=session.isInClient;}}
const quotaEndpoint=endpoint.replace(/ownpace-api$/, 'ownpace-notify-quota');
const notifyForm=$('#notify-form'), fields=$('#notify-fields'), notifyStatus=$('#notify-status');
const types={booking_confirmed:'予約完了通知',booking_cancelled:'予約キャンセル通知',booking_waitlisted:'キャンセル待ち受付通知',promoted:'キャンセル待ち繰り上げ通知',event_updated:'開催情報変更通知',event_cancelled:'開催中止通知',event_reminder:'前日リマインド通知'};
for(const [key,label] of Object.entries(types)){
 const row=document.createElement('label');row.className='notify-row';const span=document.createElement('span');span.textContent=label;const input=document.createElement('input');input.type='checkbox';input.name=key;input.setAttribute('role','switch');row.append(span,input);$('#notify-switches').append(row);
}
const keys=[...Object.keys(types),'quota_protection'];
let notifyBusy=false, settingsLoaded=false, dirty=false;
async function notifyApi(action,args={}){
 if(!authorized)throw new Error('管理者認証が必要です');return session.requestTo(quotaEndpoint,action,args);
}
function reserveNote(){const n=notifyForm.elements.reminder_stop_at.valueAsNumber;$('#reserve-note').textContent=Number.isInteger(n)&&n>=0&&n<=200?`200通を基準に重要通知用として最大 ${200-n} 通を確保する設定です。`: '0〜200の整数を入力してください。';}
function applySettings(s){if(!s||keys.some(k=>typeof s[k]!=='boolean')||!Number.isInteger(s.reminder_stop_at)||s.reminder_stop_at<0||s.reminder_stop_at>200)throw new Error('通知設定の形式が不正です');for(const k of keys)notifyForm.elements[k].checked=s[k];notifyForm.elements.reminder_stop_at.value=s.reminder_stop_at;settingsLoaded=true;dirty=false;reserveNote();}
async function loadQuota(){const info=$('#quota-info');info.textContent='取得中…';try{const d=await notifyApi('quota');if(!Number.isSafeInteger(d.used)||d.used<0||!['limited','none'].includes(d.quotaType)|| (d.quotaType==='limited'&&(!Number.isSafeInteger(d.limit)||d.limit<0)))throw new Error('配信数の形式が不正です');$('#quota-used').textContent=`${d.used} 通`;$('#quota-limit').textContent=d.limit==null?'上限なし':`${d.limit} 通`;$('#quota-left').textContent=d.limit==null?'—':`${Math.max(0,d.limit-d.used)} 通`;const rate=d.limit>0?d.used/d.limit*100:0;$('#quota-bar').style.width=`${Math.min(100,rate)}%`;const t=new Date(d.checkedAt);info.textContent=(d.limit>0?`使用率 ${rate.toFixed(1)}% / `:'')+(Number.isFinite(t.getTime())?`取得：${t.toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}`:'取得完了');}catch(e){for(const id of ['quota-used','quota-limit','quota-left'])$('#'+id).textContent='—';$('#quota-bar').style.width='0%';info.textContent='配信数を取得できません：'+e.message;}}
async function notifyRun(task){if(notifyBusy||busy||!authorized)return;notifyBusy=true;fields.disabled=true;$('#quota-refresh').disabled=true;$('#tab-games').disabled=true;$('#tab-notify').disabled=true;try{await task();}catch(e){notifyStatus.textContent='処理結果を確認してください：'+e.message;}finally{notifyBusy=false;fields.disabled=!settingsLoaded||!authorized;$('#quota-refresh').disabled=false;$('#tab-games').disabled=false;$('#tab-notify').disabled=false;}}
function showPanel(notify){$('#members-panel').hidden=true;$('#tab-members').classList.remove('is-active');$('#tab-members').setAttribute('aria-pressed','false');$('#games-panel').hidden=notify;$('#notify-panel').hidden=!notify;for(const [id,on] of [['tab-games',!notify],['tab-notify',notify]]){const b=$('#'+id);b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',String(on));}}
$('#tab-games').onclick=()=>{if(dirty&&!confirm('未保存の通知設定があります。開催管理に戻りますか？'))return;showPanel(false);};
$('#tab-notify').onclick=()=>{showPanel(true);notifyRun(async()=>{await loadQuota();if(!dirty){settingsLoaded=false;notifyStatus.textContent='設定取得中…';const d=await notifyApi('get_settings');applySettings(d.settings);notifyStatus.textContent='最新の設定を取得しました';}});};
$('#quota-refresh').onclick=()=>notifyRun(async()=>{await loadQuota();if(!settingsLoaded){const d=await notifyApi('get_settings');applySettings(d.settings);notifyStatus.textContent='最新の設定を取得しました';}});
notifyForm.oninput=()=>{dirty=true;reserveNote();notifyStatus.textContent='未保存の変更があります';};
notifyForm.onsubmit=e=>{e.preventDefault();if(!settingsLoaded||!authorized||notifyBusy||!notifyForm.reportValidity())return;const settings=Object.fromEntries(keys.map(k=>[k,notifyForm.elements[k].checked]));settings.reminder_stop_at=notifyForm.elements.reminder_stop_at.valueAsNumber;if(!Number.isInteger(settings.reminder_stop_at)||settings.reminder_stop_at<0||settings.reminder_stop_at>200)return;if(!settings.quota_protection&&!confirm('無料枠保護をOFFにしますか？'))return;notifyRun(async()=>{notifyStatus.textContent='保存中…';const d=await notifyApi('update_settings',{settings});applySettings(d.settings);notifyStatus.textContent='設定を保存しました';});};


function deleteArchivedEvent(event){
 const context={eventId:event.id,pending:'削除する記録を確認しています…'};
 run(async()=>{
  const preview=await api('admin_delete_event_preview',{eventId:event.id});
  const counts=deletionCounts(preview);
  const allowed=preview.can_delete&&preview.supports_history_deletion===true;
  let deleted=false;
  const html=`<p><strong>${esc(fmt(parts(preview.starts_at).date))} / ${esc(preview.venue)}</strong></p><dl class="delete-event-counts"><div><dt>予約</dt><dd>${counts.reservation_count}件</dd></div><div><dt>出席</dt><dd>${counts.attendance_count}件</dd></div><div><dt>支払済み</dt><dd>${counts.payment_count}件</dd></div><div><dt>特典使用</dt><dd>${counts.reward_count}件</dd></div><div><dt>ゲスト仮登録</dt><dd>${counts.guest_count}人</dd></div></dl>${allowed?`<p>この開催と表示された記録を完全に削除します。会員登録は残り、参加回数・ランク・特典は残った記録に合わせて更新されます。元に戻せません。</p><label class="delete-event-confirm"><input type="checkbox" name="delete-event-confirm"><span>この開催はテスト用です。開催と関連する記録を完全に削除することを確認しました。</span></label>`:'<p>削除機能の更新を確認できません。画面を開き直し、続く場合は運営へお知らせください。</p>'}`;
  await modal('テスト開催を完全に削除',html,allowed?async box=>{
   const check=box.querySelector('[name=delete-event-confirm]');
   const confirmation=checkedDeletion(check.checked);
   check.disabled=true;
   try{
    const result=await api('admin_delete_event',{eventId:event.id,confirmation});
    if(result.deleted!==true)throw Error('削除結果を確認できません。最新情報に更新してください。');
    deleted=true;return true;
   }finally{check.disabled=false;}
  }:null,box=>{
   const save=box.querySelector('[data-save]'),check=box.querySelector('[name=delete-event-confirm]');
   if(save){save.textContent='記録ごと完全に削除';save.classList.add('danger');save.disabled=true;check.onchange=()=>{save.disabled=!check.checked;};}
  });
  await refresh();
  context.success=deleted?'テスト開催と関連する記録を完全に削除しました。':'削除せずに閉じました。';
 },context);
}

function addGuests(event){
 const context={eventId:event.id,pending:'参加予定を確認しています…'};
 run(async()=>{
  await refresh();
  const current=events.find(e=>e.id===event.id),slots=guestSlots(current);
  if(!slots)throw Error('空き枠やキャンセル待ちの状況が変わりました。最新の参加予定を確認してください。');
  const book=createGuestBooking(api,event.id);
  let attempted=false,result=null;
  const html=`<p>${esc(fmt(parts(current.starts_at).date))} / ${esc(current.venue)}</p><p>「ゲスト1」「ゲスト2」のように、この開催の続き番号で追加します。</p><label class="field">追加する人数<select name="guest-count">${Array.from({length:Math.min(slots,100)},(_,i)=>`<option value="${i+1}">${i+1}人</option>`).join('')}</select></label><p class="muted">残り ${slots}枠。追加後も一覧から名前変更・取消ができます。</p>`;
  await modal('ゲストを追加',html,async box=>{
   const select=box.querySelector('[name=guest-count]'),count=guestCount(select.value);
   attempted=true;select.disabled=true;
   result=await book(count);
   return true;
  },box=>{box.querySelector('[data-save]').textContent='参加予定に追加';});
  if(attempted)await refresh();
  context.success=result?`ゲストを${result.guests.length}人、参加予定に追加しました。`:attempted?'参加予定を更新しました。追加結果を一覧で確認してください。':'ゲスト追加を閉じました。';
 },context);
}

function attendanceControls(e,r,attendance,button){const x=attendance.find(a=>a.member_id===r.member_id), extra=`data-member="${esc(r.member_id)}"`;return `<div class="attendance-actions">${x?`<span class="status">出席済 / ${esc(({paid:'支払済',unpaid:'未払い',free:'無料'})[x.payment_status]||'未払い')}</span>${['unpaid','paid','free'].filter(p=>p!==x.payment_status&&(p!=='paid'||e.fee>0)).map(p=>button('update_payment',({paid:'支払済',unpaid:'未払い',free:'無料'})[p],'secondary',extra+` data-payment="${p}"`)).join('')}${r.members?.is_guest?'':button('reward','特典確認・使用／復元','secondary',extra)}${button('undo','出席取消','danger',extra)}`:button('check_in','出席登録','',extra)}</div>`;}
let memberPage=0,memberSearch='',memberRows=[],walkEvent=null;
async function loadMembers(){const d=await api('admin_members',{page:memberPage,search:memberSearch});memberRows=d.members;$('#member-prev').disabled=memberPage===0;$('#member-next').disabled=!d.hasMore;$('#member-list').innerHTML=memberRows.map(m=>`<div class="member-row"><strong>${esc(m.nickname)}</strong><p class="muted">${esc(rankName(m.rank))} / ${Number(m.attendance_count)}回 / ${m.birthday_month?`${m.birthday_month}月${m.birthday_day}日`:'誕生日未登録'}</p><div class="actions">${walkEvent?`<button class="btn" data-member="${esc(m.id)}" data-member-action="walk">当日参加・出席登録</button>`:`<button class="btn secondary" data-member="${esc(m.id)}" data-member-action="birthday">誕生日変更</button><button class="btn secondary" data-member="${esc(m.id)}" data-member-action="rewards">特典確認</button><button class="btn secondary" data-member="${esc(m.id)}" data-member-action="nickname">名前変更</button><button class="btn danger" data-member="${esc(m.id)}" data-member-action="delete">メンバー削除</button>`}</div></div>`).join('')||'<p>該当者なし</p>';}
function showMembers(event=null){walkEvent=event;showPanel(false);$('#games-panel').hidden=true;$('#members-panel').hidden=false;$('#tab-games').classList.remove('is-active');$('#tab-games').setAttribute('aria-pressed','false');$('#tab-members').classList.add('is-active');$('#tab-members').setAttribute('aria-pressed','true');$('#members-panel h2').textContent=event?'当日参加者を選択':'MEMBERS';memberPage=0;memberSearch='';$('#member-search').reset();run(loadMembers);}
function openWalk(e){showMembers(e);}
$('#tab-members').onclick=()=>{if(notifyBusy||busy)return;if(dirty&&!confirm('未保存の通知設定があります。会員管理へ移動しますか？'))return;showMembers();};
$('#member-search').onsubmit=e=>{e.preventDefault();memberSearch=e.target.elements.search.value.trim();memberPage=0;run(loadMembers);};
$('#member-prev').onclick=()=>{if(memberPage>0){memberPage--;run(loadMembers);}};$('#member-next').onclick=()=>{memberPage++;run(loadMembers);};
$('#member-list').onclick=e=>{const b=e.target.closest('[data-member-action]');if(!b||busy||!authorized)return;const m=memberRows.find(x=>x.id===b.dataset.member);if(!m)return;const memberId=m.id;switch(b.dataset.memberAction){case 'delete':run(async()=>{
 const d=await session.requestTo(directoryEndpoint,'admin_delete_preview',{memberId});const info=d.member;
 const reason=info.protected?'管理者・操作中の本人は削除できません。':info.attendance_count>0?'出席記録があるため削除できません。':info.active_reservations>0?'予約が残っています。開催・予約管理で先に予約を取り消してください。':'';
 const html=`<p><strong>${esc(info.nickname)}</strong></p><p>出席 ${Number(info.attendance_count)}回 / 有効な予約 ${Number(info.active_reservations)}件 / 取消済み予約 ${Number(info.cancelled_reservations)}件</p><p>${reason||'この会員登録と取消済み予約、プロフィールを削除します。元に戻せません。LINEから再登録すると別の会員になります。'}</p>${info.can_delete?'<label class="field">確認のため、対象の名前を入力<input name="delete-name" autocomplete="off" maxlength="100"></label>':''}`;
 let deleted=false;
 await modal('メンバー削除',html,info.can_delete?async box=>{
  if(box.querySelector('[name=delete-name]').value!==info.nickname)throw Error('対象の名前をそのまま入力してください。');
  let result;
  try{result=await session.requestTo(directoryEndpoint,'admin_delete_member',{memberId,nickname:info.nickname});}
  catch(e){if(e.status===409)throw Error('出席・予約・関連データの状態が変わったため削除できません。最新の会員情報を確認してください。');throw e;}
  deleted=true;return true;
 }:null,box=>{const save=box.querySelector('[data-save]');if(save){save.textContent='このメンバーを削除';save.classList.add('danger');}});
 if(deleted){if(memberRows.length===1&&memberPage>0)memberPage--;await loadMembers();await refresh();}
 },{success:'メンバー一覧を更新しました。'});break;case 'walk':if(walkEvent&&confirm(`${m.nickname} を当日参加として出席登録しますか？`))run(async()=>{await api('admin_walk_in',{eventId:walkEvent.id,memberId});walkEvent=null;showPanel(false);await refresh();});break;case 'nickname':{const n=prompt('新しい表示名',m.nickname);if(n?.trim()&&n.trim().length<=24)run(async()=>{await api('admin_update_nickname',{memberId,nickname:n.trim()});await loadMembers();await refresh();});break;}case 'rewards':run(async()=>{const d=await api('admin_rewards',{memberId});await modal('保有特典',rewardSummary(d));});break;case 'birthday':run(async()=>{await modal('誕生日変更',birthFields(),async box=>{const read=box.readBirth;const birth=read();if(!birth.birthday_month&&!confirm('誕生日を削除しますか？'))return false;await api('admin_update_birthday',{memberId,...birth});return true;},box=>{box.readBirth=bindBirth(box,m.birthday_month,m.birthday_day);});await loadMembers();});break;}};
function modal(title,html,submit,setup){return new Promise(resolve=>{const box=document.createElement('dialog');box.className='reward-dialog';box.innerHTML=`<h2>${esc(title)}</h2>${html}<p role="status" class="status"></p><div class="actions">${submit?'<button class="btn" data-save>確定</button>':''}<button class="btn secondary" data-close>閉じる</button></div>`;document.body.append(box);setup?.(box);box.querySelector('[data-close]').onclick=()=>box.close();box.addEventListener('close',()=>{box.remove();resolve();},{once:true});const save=box.querySelector('[data-save]');if(save)save.onclick=async()=>{save.disabled=true;box.querySelector('[data-close]').disabled=true;try{if(await submit(box)!==false)box.close();}catch(e){box.querySelector('[role=status]').textContent=e.message;}finally{save.disabled=false;box.querySelector('[data-close]').disabled=false;}};box.addEventListener('cancel',e=>{if(save?.disabled)e.preventDefault();});box.showModal();});}
async function rewardDialog(d,used,eventId,memberId){const options=d.rewards.filter(r=>r.available);const html=rewardSummary(d)+(used?'<p>この開催では特典を使用済みです。復元すると未払いになります。</p>':`<label class="field">使用する特典<select name="reward"><option value="">選択してください</option>${options.map(r=>`<option value="${esc(r.id)}">${esc(rewardName(r))}（残り${Number(r.remaining)}枚）</option>`).join('')}</select></label><p>開催当日の未払い出席のみ使用できます。</p>`);await modal('特典管理',html,async box=>{if(used){if(!confirm('特典を復元しますか？'))return false;await api('admin_reverse_reward',{eventId,memberId});}else{const rewardId=box.querySelector('[name=reward]').value;if(!rewardId)throw Error('特典を選択してください');if(!confirm('特典を1枚使用しますか？'))return false;await api('admin_redeem_reward',{eventId,memberId,rewardId});}return true;});}
archiveRefresh=createArchiveRefresh({
 getEvents:()=>scope==='upcoming'?events:[],enabled:()=>authorized,
 canRefresh:()=>!document.hidden&&!busy&&!notifyBusy&&!editing&&!dirty&&!document.querySelector('dialog[open]')&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName),
 refresh:()=>run(refresh)
});
window.addEventListener('pageshow',()=>archiveRefresh.sync());
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&authorized&&!busy&&!notifyBusy&&!editing&&!dirty&&!document.querySelector('dialog[open]'))run(refresh);archiveRefresh.sync();});
init();
