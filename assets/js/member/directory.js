import {setupIntro} from './intro.js';
import {application} from '../config/application.js';
import {esc} from '../demo/store.js';
import {rankProgress} from './rank.js';
export const directoryEndpoint=application.api.replace(/ownpace-api$/, 'ownpace-members');
export const validMemberId=value=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value||'');
export function participantRow(p){
 if(p.is_guest===true)return `<div class="participant-row"><span class="participant-identity"><span class="participant-name">${esc(p.nickname)}</span></span></div>`;
 const linked=validMemberId(p.profile_id),count=Number(p.visit_number),known=Number.isSafeInteger(count)&&count>0;
 const rank=Number.isSafeInteger(p.attendance_count)&&p.attendance_count>=0?rankProgress(p.attendance_count).rank.name:'';
 const body=`<span class="participant-identity"><span class="participant-name">${esc(p.nickname)}</span>${rank?`<small>${esc(rank)}</small>`:''}</span>${known?`<span class="participant-count ${count===1?'is-first':''}">${count===1?'🔰 初参加':`${count}回目`}</span>`:''}`;
 return linked?`<a class="participant-row" href="../mypage/members/?member=${esc(p.profile_id)}" data-member-id="${esc(p.profile_id)}" aria-label="${esc(p.nickname)}のプロフィール">${body}</a>`:`<div class="participant-row">${body}</div>`;
}
export function profileMarkup(p){
 const n=Number(p.attendance_count),shared=Number(p.shared_count);if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(shared)||shared<0)throw Error('プロフィールを確認できませんでした。');
 const image=typeof p.avatar==='string'&&/^data:image\/(?:webp|png);base64,[A-Za-z0-9+/]+=*$/.test(p.avatar)?`<img class="directory-avatar" src="${p.avatar}" width="144" height="144" alt="${esc(p.nickname)}のプロフィール画像">`:`<div class="directory-avatar directory-avatar--empty" aria-label="プロフィール画像未設定">${esc(String(p.nickname).slice(0,1))}</div>`;
 let first='';if(p.first_attended_at&&!Number.isNaN(Date.parse(p.first_attended_at)))first=new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'long',timeZone:'Asia/Tokyo'}).format(new Date(p.first_attended_at));
 return `<div class="directory-person">${image}<p class="directory-kicker">${rankProgress(n).rank.name}</p><h2 id="directory-dialog-title">${esc(p.nickname)}</h2><p class="directory-person-count"><strong>${n}</strong> 回参加</p>${p.intro?.trim()?`<p class="member-intro">${esc(p.intro.trim())}</p>`:''}</div><dl class="directory-facts">${first?`<div><dt>初参加</dt><dd>${esc(first)}</dd></div>`:''}${p.birthday_month&&p.birthday_day?`<div><dt>誕生日</dt><dd>${Number(p.birthday_month)}月${Number(p.birthday_day)}日</dd></div>`:''}${!p.is_self?`<div><dt>あなたと一緒に参加</dt><dd>${shared}回</dd></div>`:''}</dl><p class="directory-note">参加回数は受付で確認された出席記録です。<br>同じ開催に参加した回数を表示しています。</p>`;
}
export function directoryRequest(session,action,fields={}){
 return session.requestTo(directoryEndpoint,action,fields).catch(error=>{
  if(error.kind==='auth'||action==='intro_draft')throw error;
  if(action==='avatar_upload'&&error.status)throw Error(`画像を保存できませんでした（HTTP ${error.status}）。もう一度選び直し、続く場合はこの番号を運営にお知らせください。`);
  if(error.status===429)throw Error('操作が続いています。少し時間をおいてお試しください。');
  if(error.status===404)throw Error(action==='profile'?'このプロフィールは見つかりません。':'メンバー機能は準備中です。');
  throw error;
 });
}
export function bindEventProfiles({root,session}){
 let epoch=0;const loaded=new WeakSet();
 const enrich=async details=>{
  if(!details.open||loaded.has(details))return;const id=details.dataset.eventMembers;if(!validMemberId(id))return;
  loaded.add(details);const turn=epoch;
  try{const d=await directoryRequest(session,'event_participants',{eventId:id});
   if(turn!==epoch||!details.isConnected||!Array.isArray(d.participants))return;
   const mount=details.querySelector('.names');mount.innerHTML=d.participants.map(participantRow).join('')||'<p class="muted">現在の参加確定者はいません。</p>';
  }catch(e){if(e.kind==='auth')return;loaded.delete(details);if(details.isConnected){let note=details.querySelector('.directory-note');if(!note){note=document.createElement('p');note.className='directory-note';details.append(note);}note.textContent='参加者名を表示しています。回数・プロフィールは現在取得できません。';}}
 };
 root.addEventListener('toggle',e=>{if(e.target.matches('details[data-event-members]'))enrich(e.target);},true);
 return {reset(){epoch++;},close(){}};
}
export function initDirectory({session,mount}){
 if(!mount)return()=>{};
 let ready=false,busy=false,alive=true,formats=[];
 const tools=document.querySelector('.profile-tools'), trigger=document.querySelector('#profile-open');
 // The birthday form is populated by mypage-view before the dialog opens.
 const profile=document.createElement('div');
 profile.id='profile';
 profile.className='member-profile';
 mount.append(profile);
 let opened=false,loading=false;
 tools.hidden=false;
 trigger.onclick=()=>{
  if(!alive||mount.open)return;
  if(!opened){buildSettings();opened=true;}
  mount.querySelector('.sheet-options button').click();
  mount.showModal();
  if(!ready&&!loading){
   loading=true;
   mount.querySelector('[data-settings-status]').textContent='設定を確認しています。';
   void fetchSettings().finally(()=>{loading=false;});
  }
 };
 let fetchSettings;
 function buildSettings(){
 mount.innerHTML=`
 <div class="sheet-head">
   <header class="directory-dialog-top"><h2 id="settings-title">プロフィール設定</h2><button type="button" data-close>閉じる</button></header>
   <div class="sheet-options" role="group" aria-label="設定項目">
     <button type="button" aria-controls="photo-pane">画像</button>
     <button type="button" aria-controls="birth-pane">誕生日</button>
     <button type="button" aria-controls="intro-pane">プロフィール</button>
   </div>
 </div>
 <div class="sheet-content">
   <div id="photo-pane" data-pane><div class="directory-photo"><h3>プロフィール画像</h3><p class="directory-note">JPG・PNG・WebP・HEIC／HEIF、10MBまで。写真は指で位置や大きさを調整できます。</p><label class="directory-file">画像を選択<input type="file" accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif" disabled></label><button class="member-button" type="button" data-avatar-delete disabled>画像を削除</button><p data-photo-status></p></div></div>
   <div id="birth-pane" data-pane hidden>
    
    <form data-settings><label class="directory-check"><input type="checkbox" name="birthday_visible">誕生日（月・日）も公開する</label><button class="member-button" type="submit" disabled>誕生日の公開設定を保存</button></form>
   </div>
   <div id="intro-pane" data-pane hidden>
     <p data-nickname></p>
     <div data-intro hidden></div><p data-not-ready>一言の設定を確認しています。</p>
   </div>
   <p class="directory-status" data-settings-status role="status">設定を確認しています。</p>
   <a href="./members/?view=me" class="view-own">自分のプロフィールを見る →</a>
 </div>`;
 mount.querySelector('#birth-pane').prepend(profile);
 const buttons=mount.querySelectorAll('.sheet-options button');
 function select(button){
   mount.querySelector('[data-nickname]').textContent=document.querySelector('#member-name').textContent;
   for(const item of buttons)item.setAttribute('aria-pressed',String(item===button));
   for(const panel of mount.querySelectorAll('[data-pane]'))panel.hidden=panel.id!==button.getAttribute('aria-controls');
   mount.querySelector('.sheet-content').scrollTop=0;
 }
 for(const button of buttons)button.onclick=()=>select(button);

 mount.querySelector('[data-close]').onclick=()=>mount.close();
 const $=s=>mount.querySelector(s),form=$('[data-settings]'),status=$('[data-settings-status]');
 const showError=e=>{if(!alive)return;status.textContent=e.message;if(e.kind==='auth'){mount.close();tools.hidden=true;}};
 const loadIntro=setupIntro($('[data-intro]'),(action,fields)=>directoryRequest(session,action,fields),showError);
 async function settings(){
  try{const d=await directoryRequest(session,'self');if(!alive)return;ready=true;loadIntro(d.settings);
   $('[data-not-ready]').hidden=Object.hasOwn(d.settings,'intro');
   $('[data-not-ready]').textContent='一言の編集は準備中です。';
   formats=d.settings.avatar_formats||[];
   form.elements.birthday_visible.checked=d.settings.birthday_visible===true;form.elements.birthday_visible.disabled=!d.settings.has_birthday;
   $('[data-photo-status]').textContent=d.settings.has_avatar?'画像登録済み':'画像未設定';
   $('[data-avatar-delete]').disabled=!d.settings.has_avatar;$('input[type=file]').disabled=false;form.querySelector('button').disabled=false;
   status.textContent='';
  }catch(e){showError(e);}
 }
 form.onsubmit=async e=>{e.preventDefault();if(!ready||busy)return;busy=true;const b=form.querySelector('button');b.disabled=true;status.textContent='保存しています。';
  try{await directoryRequest(session,'settings',{birthday_visible:form.elements.birthday_visible.checked});if(alive)status.textContent='誕生日の公開設定を保存しました。';}catch(e){showError(e);}finally{busy=false;b.disabled=false;}
 };
 $('input[type=file]').onchange=async e=>{
  const input=e.currentTarget,file=input.files?.[0];input.value='';if(!file||busy)return;busy=true;status.textContent='画像を準備しています。';
  try{const {cropAvatar}=await import('./avatar.js');const image=await cropAvatar(file);if(image&&alive){
   if(image.startsWith('iVBORw0KGgo')&&!formats.includes('image/png'))throw Error('画像保存APIが古い状態です。管理者が最新の③をSupabaseのownpace-membersへ貼り直してDeployする必要があります。');
   status.textContent='画像を保存しています。';await directoryRequest(session,'avatar_upload',{image});await settings();if(alive)status.textContent='プロフィール画像を保存しました。';}}
  catch(e){showError(e);}finally{busy=false;if(alive&&status.textContent==='画像を準備しています。')status.textContent='';}
 };
 $('[data-avatar-delete]').onclick=async()=>{if(busy||!confirm('プロフィール画像を削除しますか？'))return;busy=true;
  try{await directoryRequest(session,'avatar_delete');await settings();if(alive)status.textContent='画像を削除しました。';}catch(e){showError(e);}finally{busy=false;}
 };
 fetchSettings=settings;
 }
 return()=>{alive=false;trigger.onclick=null;mount.close();tools.hidden=true;};
}
