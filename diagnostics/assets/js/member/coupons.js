import {rewardName} from '../demo/rewards.js';
import {esc} from '../demo/store.js';
export const couponToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
const validExpiry=value=>value==null||value===''||(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value);
export function couponStats(data,date=couponToday()){
 if(!Array.isArray(data?.rewards)||!Array.isArray(data?.active_redemptions))return null;
 if(data.rewards.some(r=>!r||typeof r.id!=='string'||!r.id||!Number.isSafeInteger(r.remaining)||r.remaining<0||!Number.isSafeInteger(r.quantity)||r.quantity<r.remaining||typeof r.available!=='boolean'||!validExpiry(r.expires_on)))return null;
 const available=data.rewards.filter(r=>r.available&&r.remaining>0&&(!r.expires_on||r.expires_on>=date));
 const birthday=available.filter(r=>r.reward_type==='birthday').reduce((n,r)=>n+r.remaining,0);
 const total=available.reduce((n,r)=>n+r.remaining,0);
 return {total,birthday,rank:total-birthday,available};
}
export function couponMarkup(data,date=couponToday()){
 const stats=couponStats(data,date);
 if(!stats)return '<p role="status">特典情報を取得できませんでした。利用可能枚数は受付でご確認ください。</p>';
 const cards=data.rewards.map(r=>{
  const expired=!!r.expires_on&&r.expires_on<date,used=r.remaining===0,usable=stats.available.includes(r);
  const state=expired?'期限切れ':used?'使用済み':usable?'利用可能':'利用条件対象外';
  return `<article class="coupon" data-state="${expired?'expired':usable?'available':'inactive'}"><p class="member-label">${esc(rewardName(r))}</p><h3>${r.reward_type==='birthday'?'BIRTHDAY GAME':'FREE GAME'}</h3><p class="coupon-quantity">${r.remaining}<span> / ${r.quantity}枚</span></p><p>${state}</p><p class="member-note">${r.expires_on?'有効期限 '+esc(r.expires_on):'有効期限なし'}</p>${usable?`<button type="button" class="member-button coupon-use" data-use-reward="${esc(r.id)}">特典を利用する</button><p class="member-note coupon-use-note">受付への提示画面を開きます。</p>`:''}</article>`;
 }).join('');
 const n=Number(data.attendance_count),locked=[{min:5,name:'REGULAR / 誕生月特典'},{min:10,name:'ALLSTAR'},{min:25,name:'LEGEND'},{min:50,name:'GOAT'}].filter(r=>n<r.min).map(r=>`<p class="coupon-locked">${r.name}<span>未解放</span></p>`).join('');
 return `<div class="coupon-summary" aria-live="polite"><p class="coupon-total">利用できる特典 <strong>${stats.total}</strong>枚</p><p class="coupon-breakdown">ランク無料券 ${stats.rank}枚<span aria-hidden="true"> / </span>誕生月特典 ${stats.birthday}枚</p><button type="button" class="member-button coupon-refresh" data-refresh-coupons>使用状況を更新</button><p class="member-note" data-coupon-status role="status"></p></div><div class="coupon-list">${cards||'<p>獲得済み特典はありません。</p>'}</div>${locked}<details><summary>特典利用履歴</summary>${data.active_redemptions.map(u=>`<p>${esc(rewardName(data.rewards.find(r=>r.id===u.reward_id)||{}))} / ${esc(new Date(u.redeemed_at).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'}))} / 使用済み</p>`).join('')||'<p>利用履歴はありません。</p>'}</details>`;
}
// Presentation only. Redemption remains an authenticated administrator operation.
export function bindCouponPresentation({root,loadLatest,onUpdate,onError,doc=root.ownerDocument}){
 let pending=false,dialog=null;
 const close=()=>{if(dialog){const current=dialog;dialog=null;current.close();current.remove();}};
 const refresh=async()=>{const data=await loadLatest();if(!data?.member||!couponStats(data))throw new Error('特典の最新情報を確認できませんでした。もう一度お試しください。');onUpdate(data);return data;};
 root.addEventListener('click',async event=>{
  const button=event.target.closest('[data-use-reward],[data-refresh-coupons]');
  if(!button||!root.contains(button)||pending)return;
  pending=true;button.disabled=true;button.setAttribute('aria-busy','true');
  const rewardId=button.dataset.useReward;
  const status=root.querySelector('[data-coupon-status]');if(status)status.textContent='最新の使用状況を確認しています…';
  try{
   const data=await refresh();
   if(!rewardId){root.querySelector('[data-coupon-status]').textContent='最新の使用状況に更新しました。';return;}
   const reward=couponStats(data).available.find(r=>r.id===rewardId);
   if(!reward){root.querySelector('[data-coupon-status]').textContent='この特典は現在利用できません。最新の表示をご確認ください。';return;}
   close();dialog=doc.createElement('dialog');const current=dialog;
   current.className='coupon-present';current.setAttribute('aria-labelledby','coupon-present-title');
   current.innerHTML='<p class="member-label">AT THE RECEPTION</p><h2 id="coupon-present-title">受付で提示してください</h2><p class="coupon-present-name"></p><h3 class="coupon-present-reward"></h3><p class="coupon-present-detail"></p><p class="coupon-present-guide">受付担当者が管理画面で本人・対象の開催・利用条件を確認して、特典を使用します。この画面を開いただけでは使用済みになりません。</p><p class="member-note">提示画面やスクリーンショットだけで利用を確定せず、管理画面の最新情報を確認してください。</p><p class="coupon-present-status" role="status"></p><div class="coupon-present-actions"><button type="button" class="member-button" data-check-use>使用状況を更新</button><button type="button" class="member-button" data-close-presentation>閉じる</button></div>';
   const fill=(latest,item)=>{
    current.querySelector('.coupon-present-name').textContent=latest.member.nickname||'';
    current.querySelector('.coupon-present-reward').textContent=rewardName(item);
    current.querySelector('.coupon-present-detail').textContent=`残り ${item.remaining}枚 / ${item.expires_on?'有効期限 '+item.expires_on:'有効期限なし'}`;
   };
   fill(data,reward);doc.body.append(current);
   current.querySelector('[data-close-presentation]').onclick=()=>current.close();
   current.addEventListener('close',()=>{if(dialog===current)dialog=null;current.remove();const focus=[...root.querySelectorAll('[data-use-reward]')].find(b=>b.dataset.useReward===rewardId)||root.querySelector('[data-refresh-coupons]');focus?.focus({preventScroll:true});},{once:true});
   current.querySelector('[data-check-use]').onclick=async event=>{
    const check=event.currentTarget;if(check.disabled)return;check.disabled=true;
    current.querySelector('.coupon-present-status').textContent='確認しています…';
    try{
     const latest=await refresh();if(!current.isConnected)return;
     const item=latest.rewards.find(r=>r.id===rewardId),usable=couponStats(latest).available.some(r=>r.id===rewardId);
     if(item)fill(latest,item);
     current.querySelector('.coupon-present-status').textContent=usable?'受付での使用処理はまだ確認できていません。':item?.remaining===0?'特典の使用済みを確認しました。':'この特典は現在利用できません。';
     if(!usable)current.querySelector('.coupon-present-guide').textContent='最新の使用状況を反映しました。閉じて一覧をご確認ください。';
    }catch(error){if(current.isConnected)current.querySelector('.coupon-present-status').textContent=error.message;onError(error);}
    finally{check.disabled=false;}
   };
   current.showModal();
  }catch(error){const message=root.querySelector('[data-coupon-status]');if(message)message.textContent=error.message;onError(error);}
  finally{pending=false;button.disabled=false;button.removeAttribute('aria-busy');}
 });
 return close;
}
