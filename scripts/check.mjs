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
assert(schedule.includes('id="public-games"')&&schedule.includes('id="available-only"'),'public schedule and availability filter');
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
assert(!report.includes('準備中'),'published activity report replaces the empty state');
const reportBody=report.match(/<article[^>]*id="report-2026-12-25"[\s\S]*?<\/article>/)?.[0];
assert(reportBody,'the first activity report is published and linkable');
const reportToggle=reportBody.match(/<button\b[^>]*data-report-toggle[^>]*>/)?.[0];
assert(reportToggle?.includes('aria-expanded="true"'),'latest report is expanded in the initial HTML');
const reportPanel=reportToggle?.match(/aria-controls="([^"]+)"/)?.[1];
assert(reportPanel&&reportBody.includes(`id="${reportPanel}"`),'report toggle controls an existing panel');
assert(reportBody.includes('role="region"')&&reportBody.includes('data-report-date="2026-12-25"'),'reports have an accessible region and sortable date');
assert(reportBody.includes('datetime="2026-12-25"')&&reportBody.includes('福岡市立西体育館'),'report identifies the actual event');
assert.equal([...reportBody.matchAll(/<img\b/g)].length,8,'report contains the original four stills and four additional game moments');
assert(!reportBody.includes('assets/img/home/report/scene-'),'illustrative placeholder is not used as an event photo');
assert(home.includes('report.html#report-2026-12-25'),'HOME links directly to the published report');
assert(report.includes('assets/img/headings/report.webp'),'dedicated decorative REPORT heading');
console.log('OK HOME scene/FAQ structure, public schedule, ranks and published activity report.');

const reservation=await readFile(resolve(dist,'reservation/index.html'),'utf8');
assert(reservation.includes('reservation-member.js?v='));
assert(!reservation.includes('試作版'));
assert(await exists(resolve(dist,'assets/css/legal.css')));

const my=await readFile(resolve(dist,'mypage/index.html'),'utf8');
assert(my.includes('MY COUPONS')&&my.includes('rank-ring'),'independent member page');

assert(!reservation.includes('id="my-page"'),'inline my page removed');
assert(reservation.includes('../mypage/'),'reservation to mypage link');

// Verify the final HTML and sitemap produced by the same deployment.
const sitemap = await readFile(resolve(dist,'sitemap.xml'),'utf8');
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
const expected = [];
const titles = new Set(), descriptions = new Set();
const baseUrl = home.match(/rel="canonical" href="([^"]+)"/)[1];
const homeAlias = new URL('index.html',baseUrl);
for (const file of pages) {
  const html = await readFile(resolve(dist,file),'utf8');
  for (const match of html.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi)) {
    if (match[1].startsWith('#')) continue;
    const url = new URL(match[1].replaceAll('&amp;','&'),new URL(file,baseUrl));
    assert(!(url.origin === homeAlias.origin && url.pathname === homeAlias.pathname),`${file}: HOME link must use the canonical directory URL`);
  }
  if (/^(admin|mypage|reservation)\//.test(file)) {
    assert.match(html, /name="robots" content="noindex/);
    continue;
  }
  assert.doesNotMatch(html, /<meta\b(?=[^>]*\bname\s*=\s*["'](?:robots|googlebot)["'])(?=[^>]*\bcontent\s*=\s*["'][^"']*\b(?:noindex|none)\b)[^>]*>/i,`${file}: public page must remain indexable`);
  const url = new URL(file.replace(/index\.html$/, ''), baseUrl).href;
  expected.push(url);
  assert.deepEqual([...html.matchAll(/rel="canonical" href="([^"]+)"/g)].map(m=>m[1]),[url]);
  if (file.includes('/')) continue;
  const graph = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].flatMap(match => {
    const data = JSON.parse(match[1]);
    return Array.isArray(data) ? data : (data['@graph'] || [data]);
  });
  const page = graph.find(item => item['@type'] === 'WebPage');
  assert(page, `${file}: WebPage structured data is missing`);
  assert.equal(page.url,url);
  assert.equal(page.name,html.match(/<title>([^<]+)<\/title>/)[1]);
  assert.equal(page.description,html.match(/name="description"\s+content="([^"]+)"/)[1]);
  titles.add(page.name);
  descriptions.add(page.description);
}
assert.equal(titles.size,5);
assert.equal(descriptions.size,5);
assert.deepEqual(locations.sort(),expected.sort());
console.log('OK public metadata, structured data, canonical links, sitemap and private page exclusions.');
