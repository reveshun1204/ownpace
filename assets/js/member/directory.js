import {application} from '../config/application.js';
import {esc} from '../demo/store.js';
import {rankProgress} from './rank.js';
export const directoryEndpoint=application.api.replace(/ownpace-api$/, 'ownpace-members');
export const validMemberId=value=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value||'');
export function participantRow(p){
 const linked=validMemberId(p.profile_id),count=Number(p.visit_number),known=Number.isSafeInteger(count)&&count>0;
 const rank=Number.isSafeInteger(p.attendance_count)&&p.attendance_count>=0?rankProgress(p.attendance_count).rank.name:'';
 const body=`<span class="participant-identity"><span class="participant-name">${esc(p.nickname)}</span>${rank?`<small>${esc(rank)}</small>`:''}</span>${known?`<span class="participant-count ${count===1?'is-first':''}">${count===1?'🔰 初参加':`${count}回目`}</span>`:''}`;
 return linked?`<button type="button" class="participant-row" data-member-id="${esc(p.profile_id)}" aria-label="${esc(p.nickname)}のプロフィール">${body}</button>`:`<div class="participant-row">${body}</div>`;
}
export function profileMarkup(p){
 const n=Number(p.attendance_count),shared=Number(p.shared_count);if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(shared)||shared<0)throw Error('プロフィールを確認できませんでした。');
 const image=typeof p.avatar==='string'&&/^data:image\/(?:webp|png);base64,[A-Za-z0-9+/]+=*$/.test(p.avatar)?`<img class="directory-avatar" src="${p.avatar}" width="144" height="144" alt="${esc(p.nickname)}のプロフィール画像">`:`<div class="directory-avatar directory-avatar--empty" aria-label="プロフィール画像未設定">${esc(String(p.nickname).slice(0,1))}</div>`;
 let first='';if(p.first_attended_at&&!Number.isNaN(Date.parse(p.first_attended_at)))first=new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'long',timeZone:'Asia/Tokyo'}).format(new Date(p.first_attended_at));
 return `<div class="directory-person">${image}<p class="directory-kicker">${rankProgress(n).rank.name}</p><h2 id="directory-dialog-title">${esc(p.nickname)}</h2><p class="directory-person-count"><strong>${n}</strong> 回参加</p></div><dl class="directory-facts">${first?`<div><dt>初参加</dt><dd>${esc(first)}</dd></div>`:''}${p.birthday_month&&p.birthday_day?`<div><dt>誕生日</dt><dd>${Number(p.birthday_month)}月${Number(p.birthday_day)}日</dd></div>`:''}${!p.is_self?`<div><dt>あなたと一緒に参加</dt><dd>${shared}回</dd></div>`:''}</dl><p class="directory-note">参加回数は受付で確認された出席記録です。<br>同じ開催に参加した回数を表示しています。</p>`;
}
export function directoryRequest(session,action,fields={}){
 return session.requestTo(directoryEndpoint,action,fields).catch(error=>{
  if(error.kind==='auth')throw error;
  if(action==='avatar_upload'&&error.status)throw Error(`画像を保存できませんでした（HTTP ${error.status}）。もう一度選び直し、続く場合はこの番号を運営にお知らせください。`);
  if(error.status===429)throw Error('操作が続いています。少し時間をおいてお試しください。');
  if(error.status===404)throw Error(action==='profile'?'このプロフィールは見つかりません。':'メンバー機能は準備中です。');
  throw error;
 });
}
export function createProfileViewer(session){
 let dialog=null,opener=null,generation=0;
 function close(){generation++;dialog?.close();dialog?.remove();dialog=null;if(opener?.isConnected)opener.focus({preventScroll:true});}
 async function open(id){
  close();opener=document.activeElement;const turn=++generation;
  dialog=document.createElement('dialog');dialog.className='directory-dialog';dialog.setAttribute('aria-labelledby','directory-dialog-title');
  dialog.innerHTML='<div class="directory-dialog-top"><span>OWN PACE / MEMBER</span><button type="button" class="directory-close" aria-label="プロフィールを閉じる">閉じる</button></div><div class="directory-dialog-body"><h2 id="directory-dialog-title">PROFILE</h2><p role="status">プロフィールを確認しています。</p></div>';
  document.body.append(dialog);dialog.querySelector('button').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});dialog.showModal();
  try{const d=await directoryRequest(session,'profile',id?{memberId:id}:{});if(turn===generation&&dialog)dialog.querySelector('.directory-dialog-body').innerHTML=profileMarkup(d.profile);}
  catch(e){if(turn===generation&&dialog){if(e.kind==='auth'){close();return;}dialog.querySelector('.directory-dialog-body').innerHTML=`<h2 id="directory-dialog-title">PROFILE</h2><p role="status">${esc(e.message)}</p>`;}}
 }
 return {open,close};
}
export function bindEventProfiles({root,session}){
 const viewer=createProfileViewer(session);let epoch=0;const loaded=new WeakSet();
 const enrich=async details=>{
  if(!details.open||loaded.has(details))return;const id=details.dataset.eventMembers;if(!validMemberId(id))return;
  loaded.add(details);const turn=epoch;
  try{const d=await directoryRequest(session,'event_participants',{eventId:id});
   if(turn!==epoch||!details.isConnected||!Array.isArray(d.participants))return;
   const mount=details.querySelector('.names');mount.innerHTML=d.participants.map(participantRow).join('')||'<p class="muted">現在の参加確定者はいません。</p>';
  }catch(e){if(e.kind==='auth'){viewer.close();return;}loaded.delete(details);if(details.isConnected){let note=details.querySelector('.directory-note');if(!note){note=document.createElement('p');note.className='directory-note';details.append(note);}note.textContent='参加者名を表示しています。回数・プロフィールは現在取得できません。';}}
 };
 root.addEventListener('toggle',e=>{if(e.target.matches('details[data-event-members]'))enrich(e.target);},true);
 root.addEventListener('click',e=>{const b=e.target.closest('[data-member-id]');if(b)void viewer.open(b.dataset.memberId);});
 return {reset(){epoch++;},close:viewer.close};
}
export function initDirectory({session,mount,listMount}){
 if(!mount)return()=>{};
 let ready=false,busy=false,page=0,generation=0;const viewer=createProfileViewer(session);
 mount.innerHTML=`<p class="member-label">PROFILE SETTINGS</p><h2>プロフィール設定</h2><p>名前・ランク・参加回数などの基本プロフィールは、LINEログイン済みの登録メンバー同士で見ることができます。</p><button class="member-button" type="button" data-directory-open>みんなを見る</button><button class="member-button" type="button" data-my-profile>自分のプロフィールを見る</button><div class="directory-settings"><h3>誕生日の公開設定</h3><p class="directory-note">誕生日（月・日）は、ここで選んだ場合だけメンバーに表示します。写真の登録も任意です。</p><form data-settings><label class="directory-check"><input type="checkbox" name="birthday_visible">誕生日（月・日）も公開する</label><button class="member-button" type="submit" disabled>誕生日の公開設定を保存</button></form><div class="directory-photo"><h3>プロフィール画像</h3><p class="directory-note">JPG・PNG・WebP・HEIC／HEIF、10MBまで。画像は選択後に切り抜けます。写真の登録は任意です。</p><label class="directory-file">画像を選択<input type="file" accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif" disabled></label><button class="member-button" type="button" data-avatar-delete disabled>画像を削除</button><p data-photo-status></p></div><p class="directory-status" data-settings-status role="status">誕生日の公開設定を確認しています。</p></div><div data-directory-list><div data-member-list></div><nav class="directory-pager" aria-label="メンバー一覧ページ"><button class="member-button" data-prev type="button">前へ</button><span data-page></span><button class="member-button" data-next type="button">次へ</button></nav><p data-list-status role="status"></p></div>`;
 if(listMount){listMount.innerHTML='<p class="member-label">COURT MATES</p><h2>MEMBERS</h2><p>名前を押すと、その人のプロフィールが見られます。</p>';listMount.append(mount.querySelector('[data-directory-list]'));}
 const $=s=>mount.querySelector(s)||listMount?.querySelector(s),form=$('[data-settings]'),status=$('[data-settings-status]');
 const listStatus=$('[data-list-status]');
 const showError=e=>{status.textContent=e.message;if(e.kind==='auth'){viewer.close();mount.replaceChildren();}};
 async function settings(){
  try{const d=await directoryRequest(session,'self');ready=true;
   form.elements.birthday_visible.checked=d.settings.birthday_visible===true;
   form.elements.birthday_visible.disabled=!d.settings.has_birthday;
   $('[data-photo-status]').textContent=d.settings.has_avatar?'画像登録済み':'画像未設定（共通表示になります）';
   $('[data-avatar-delete]').disabled=!d.settings.has_avatar;$('input[type=file]').disabled=false;form.querySelector('button').disabled=false;
   status.textContent=d.settings.has_birthday?'':'誕生日を公開する場合は、下のPROFILEで先に誕生日を登録してください。';
  }catch(e){showError(e);}
 }
 async function list(next=0){
  if(busy)return;busy=true;const turn=++generation;listStatus.textContent='メンバーを取得しています。';$('[data-prev]').disabled=true;$('[data-next]').disabled=true;
  try{const d=await directoryRequest(session,'list',{search:'',page:next});if(turn!==generation)return;page=next;
   $('[data-member-list]').innerHTML=d.members.map(p=>`<button class="directory-list-row" type="button" data-member-id="${esc(p.id)}"><strong>${esc(p.nickname)}</strong><span>${rankProgress(p.attendance_count).rank.name}</span></button>`).join('')||'<p>公開中のメンバーは見つかりませんでした。</p>';
   $('[data-page]').textContent=String(page+1);$('[data-prev]').disabled=page===0;$('[data-next]').disabled=!d.has_more;listStatus.textContent='';
  }catch(e){listStatus.textContent=e.message;if(e.kind==='auth')showError(e);}finally{busy=false;}
 }
 $('[data-directory-open]').onclick=()=>{const panel=$('[data-directory-list]');panel.hidden=false;void list(0);panel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});};
 $('[data-my-profile]').onclick=()=>void viewer.open();
 const onMemberClick=e=>{const b=e.target.closest('[data-member-id]');if(b)void viewer.open(b.dataset.memberId);};
 mount.addEventListener('click',onMemberClick);listMount?.addEventListener('click',onMemberClick);
 $('[data-prev]').onclick=()=>void list(Math.max(0,page-1));$('[data-next]').onclick=()=>void list(page+1);
 form.onsubmit=async e=>{e.preventDefault();if(!ready||busy)return;busy=true;const b=form.querySelector('button');b.disabled=true;status.textContent='保存しています。';
  try{await directoryRequest(session,'settings',{birthday_visible:form.elements.birthday_visible.checked});status.textContent='誕生日の公開設定を保存しました。';if(!$('[data-directory-list]').hidden){busy=false;await list(0);}}
  catch(e){showError(e);}finally{busy=false;b.disabled=false;}
 };
 $('input[type=file]').onchange=async e=>{
  const input=e.currentTarget,file=input.files?.[0];input.value='';if(!file||busy)return;busy=true;status.textContent='画像を準備しています。';
  try{const {cropAvatar}=await import('./avatar.js');const image=await cropAvatar(file);if(image){status.textContent='画像を保存しています。';await directoryRequest(session,'avatar_upload',{image});await settings();status.textContent='プロフィール画像を保存しました。';}}
  catch(e){showError(e);}finally{busy=false;if(status.textContent==='画像を準備しています。')status.textContent='';}
 };
 $('[data-avatar-delete]').onclick=async()=>{if(busy||!confirm('プロフィール画像を削除しますか？'))return;busy=true;
  try{await directoryRequest(session,'avatar_delete');await settings();status.textContent='画像を削除しました。';}catch(e){showError(e);}finally{busy=false;}
 };
 void settings();void list(0);
 return ()=>{generation++;viewer.close();};
}
