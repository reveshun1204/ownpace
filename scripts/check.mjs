import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const dist=resolve(root,'dist');
const pages=['index.html','schedule.html','rules.html','rank.html','report.html','reservation/index.html','admin/index.html','mypage/index.html','mypage/members/index.html','privacy/index.html','terms/index.html'];
const exists=async p=>{try{return(await stat(p)).isFile()}catch{return false}};
const localFile=async path=>{try{if((await stat(path)).isDirectory())return resolve(path,'index.html')}catch{}return path};
for(const file of pages){
 const html=await readFile(resolve(dist,file),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size,`${file}: duplicate IDs`);
 for(const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)){
  const value=match[1].replaceAll('&amp;','&');
  if(value.startsWith('#')){assert(!value.slice(1)||ids.includes(value.slice(1)),`${file}: missing anchor ${value}`);continue;}
  if(/^[a-z]+:/i.test(value))continue;
  const parsed=new URL(value,'https://local.test/'+file);
  const path=decodeURIComponent(parsed.pathname.slice(1)),fragment=parsed.hash.slice(1);
  const targetFile=await localFile(resolve(dist,path));
  assert(await exists(targetFile),`${file}: missing asset ${value}`);
  if(fragment&&targetFile.endsWith('.html')){const target=await readFile(targetFile,'utf8');assert(target.includes(`id="${fragment}"`),`${file}: invalid cross-page anchor ${value}`)}
 }
 assert(html.includes('name="description"'),`${file}: description missing`);
 console.log('OK',file,'IDs, assets, links, metadata');
}
const home=await readFile(resolve(dist,'index.html'),'utf8');
assert.equal([...home.matchAll(/data-story-scene/g)].length,5,'five pinned scenes');
assert(!home.includes('class="faq-question"'),'HOME FAQ removed');
assert(!home.includes('id="faq"'),'HOME FAQ anchor removed');
for (const label of ['下にスクロールして続きを見る', '上にスワイプして続きを見る']) {
  assert(home.includes(label), `scroll invitation retained: ${label}`);
}
assert(!home.includes('SCROLL TO EXPLORE'), 'old English scroll invitation removed');
assert(home.includes('id="next-game-card"'),'dynamic next game mount');
const schedule=await readFile(resolve(dist,'schedule.html'),'utf8');
assert(schedule.includes('mode=MONTH')&&schedule.includes('Asia%2FTokyo'),'JST initial month');
const rank=await readFile(resolve(dist,'rank.html'),'utf8');
for(const name of ['ROOKIE','REGULAR','ALLSTAR','LEGEND','GOAT'])assert(rank.includes(name),'rank '+name);
assert(rank.includes('誕生月'), 'rank benefits should be mentioned');
// Verify each rank section contains a benefit notice without depending on attribute order.
for (const name of ['rookie','regular','allstar','legend','goat']) {
  const opening = new RegExp(`<section\\b[^>]*\\bid=["']${name}["'][^>]*>`, 'i');
  const match = opening.exec(rank);
  assert(match, `${name}: rank section missing`);
  const end = rank.indexOf('</section>', match.index + match[0].length);
  assert(end !== -1, `${name}: rank section not closed`);
  const section = rank.slice(match.index, end);
  assert(/class=["'][^"']*\brank-benefit\b[^"']*["']/.test(section), `${name}: benefit notice missing`);
}
const report=await readFile(resolve(dist,'report.html'),'utf8');
assert(report.includes('準備中'),'empty activity report');
const reportBody=report.match(/<section[^>]*class="[^"]*report-empty[^>]*>[\s\S]*?<\/section>/)?.[0];
assert(reportBody,'honest report empty section retained');
assert(!/<picture|<article|<time/.test(reportBody),'no fabricated activity article or photo in report body');
assert(report.includes('assets/img/headings/report.webp'),'dedicated decorative REPORT heading');
console.log('OK HOME scene/FAQ structure, calendar settings, ranks and honest report empty state.');

const reservation=await readFile(resolve(dist,'reservation/index.html'),'utf8');
assert(reservation.includes('reservation-member.js?v='));
assert(!reservation.includes('試作版'));
assert(await exists(resolve(dist,'assets/css/legal.css')));

const my=await readFile(resolve(dist,'mypage/index.html'),'utf8');
assert(my.includes('MY COUPONS')&&my.includes('rank-ring'),'independent member page');

assert(!reservation.includes('id="my-page"'),'inline my page removed');
assert(reservation.includes('../mypage/'),'reservation to mypage link');
