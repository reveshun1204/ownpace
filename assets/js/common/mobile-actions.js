import {site} from '../config/site.js';
export const SCROLL_IDLE_MS=400;
export function initMobileActions(){
 if(document.querySelector('.mobile-actions')||!document.querySelector('.site-header'))return;
 const nav=document.createElement('nav');nav.className='mobile-actions';nav.setAttribute('aria-label','参加予約と公式SNS');
 const calendar='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 11h16m-8 3v5m-2.5-2.5h5"/></svg>';
 const instagram='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none"/></svg>';
 const links=[{label:'参加予約',url:site.bookingUrl,icon:calendar,key:'reservation'},{label:'公式LINE',url:site.lineUrl,icon:'<span class="mobile-actions-line" aria-hidden="true">LINE</span>',key:'line'},{label:'Instagram',url:site.instagramUrl,icon:instagram,key:'instagram'}];
 for(const link of links){if(!link.url)continue;const a=document.createElement('a');a.href=link.url;a.dataset.cta=link.key;a.innerHTML=link.icon+'<span>'+link.label+'</span>';nav.append(a);}
 document.body.append(nav);document.body.classList.add('has-mobile-actions');
 let timer=0;const viewport=window.visualViewport;
 function show(){nav.classList.remove('is-scrolling');nav.inert=false;nav.removeAttribute('aria-hidden');}
 function hide(){if(nav.contains(document.activeElement))return;nav.classList.add('is-scrolling');nav.inert=true;nav.setAttribute('aria-hidden','true');}
 function onScroll(){hide();clearTimeout(timer);timer=setTimeout(show,SCROLL_IDLE_MS);}
 window.addEventListener('scroll',onScroll,{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);show();}});
 nav.addEventListener('focusin',()=>{clearTimeout(timer);show();});
 // Keyboard/dialogs must never be covered by the fixed menu.
 const keyboard=()=>nav.classList.toggle('is-keyboard',!!viewport&&window.innerHeight-viewport.height>150);
 viewport?.addEventListener('resize',keyboard);keyboard();
 const observer=new MutationObserver(()=>nav.classList.toggle('is-dialog',!!document.querySelector('dialog[open]')));
 observer.observe(document.body,{attributes:true,attributeFilter:['open'],subtree:true});
}
