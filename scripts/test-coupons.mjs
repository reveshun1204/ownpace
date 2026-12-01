import assert from 'node:assert/strict';
import {couponStats,couponMarkup} from '../assets/js/member/coupons.js';
const date='2026-12-01';
const birthday={id:'birth',reward_type:'birthday',remaining:1,quantity:1,available:true,expires_on:'2026-12-31'};
const allstar={id:'rank',reward_type:'allstar',remaining:1,quantity:1,available:true,expires_on:null};
const data=rewards=>({member:{nickname:'test'},attendance_count:6,rewards,active_redemptions:[]});
assert.deepEqual(couponStats(data([birthday]),date),{total:1,birthday:1,rank:0,available:[birthday]},'birthday-only screenshot must total one');
const both=couponStats(data([birthday,allstar]),date);
assert.equal(both.total,2);assert.equal(both.rank,1);assert.equal(both.birthday,1);
const html=couponMarkup(data([birthday]),date);
assert(html.includes('利用できる特典 <strong>1</strong>枚'));
assert(html.includes('ランク無料券 0枚')&&html.includes('誕生月特典 1枚'));
assert(html.includes('data-use-reward="birth"')&&html.includes('特典を利用する'));
for(const reward of [{...birthday,remaining:0},{...birthday,available:false},{...birthday,expires_on:'2026-11-30'}]){
 assert.equal(couponStats(data([reward]),date).total,0);
 assert(!couponMarkup(data([reward]),date).includes('data-use-reward='),'unusable reward must not expose use action');
}
assert(couponMarkup(data([{...birthday,remaining:0}]),date).includes('使用済み'),'zero remaining takes priority over inconsistent available flag');
assert.equal(couponStats(data([birthday]),'2026-12-31').total,1,'expiry day inclusive in JST');
assert.equal(couponStats(data([birthday]),'2027-01-01').total,0,'expired reward excluded');
for(const reward of [{...birthday,remaining:-1},{...birthday,remaining:2},{...birthday,expires_on:'2026-02-31'},{...birthday,available:'true'}])assert.equal(couponStats(data([reward]),date),null,'malformed API data fails closed');
const escaped=couponMarkup(data([{...birthday,id:'"><script>alert(1)</script>'}]),date);
assert(!escaped.includes('<script>'));assert(escaped.includes('&lt;script&gt;'));
console.log('OK coupon total/breakdown, availability, expiry boundaries, malformed data and escaping.');
