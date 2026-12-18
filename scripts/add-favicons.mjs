import { readFile, writeFile } from 'node:fs/promises';
import { resolve, relative, dirname } from 'node:path';
const root = process.cwd();
const icons = resolve(root, 'assets/img/common/favicon');
// Reuse the approved logo pixels; only package the existing PNG as an ICO fallback.
const png = await readFile(resolve(icons, 'app-icon-192.png'));
if (!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || png.readUInt32BE(16) !== 192 || png.readUInt32BE(20) !== 192) throw new Error('The approved favicon logo must be a 192x192 PNG.');
await writeFile(resolve(root, 'favicon.png'), png);
const ico = Buffer.alloc(22);
ico.writeUInt16LE(1,2);
ico.writeUInt16LE(1,4);
ico[6] = ico[7] = 192;
ico.writeUInt16LE(1,10);
ico.writeUInt16LE(png[25] === 6 ? 32 : 24,12);
ico.writeUInt32LE(png.length,14);
ico.writeUInt32LE(22,18);
await writeFile(resolve(root, 'favicon.ico'), Buffer.concat([ico, png]));
const pages = ['index.html','schedule.html','rules.html','rank.html','report.html','reservation/index.html','admin/index.html','mypage/index.html','mypage/members/index.html','privacy/index.html','terms/index.html'];
let count=0;
for (const page of pages) {
  const path=resolve(root,page);
  let html;try { html=await readFile(path,'utf8'); } catch(error) { if(error.code==='ENOENT')continue;throw error; }
  if(!/<\/head>/i.test(html))throw new Error(`headがありません: ${page}`);
  const base=relative(dirname(path),root).replaceAll('\\','/');
  const prefix=base?`${base}/`:'';
  const links=`<link rel="icon" type="image/png" sizes="192x192" href="${prefix}favicon.png">`;
  // Keep each page's existing Apple icon, app manifest, metadata and authentication.
  let replaced=false;
  html=html.replace(/<link\b[^>]*>/gi,tag=>{
    if(!/\brel\s*=\s*["'](?:shortcut\s+icon|icon)["']/i.test(tag))return tag;
    if(replaced)return '';
    replaced=true;
    return links;
  });
  if(!replaced)html=html.replace(/<\/head>/i,`    ${links}\n  </head>`);
  html=html.replace(/^[\t ]+$/gm,'');
  await writeFile(path,html);console.log(`UPDATED ${page}`);count++;
}
if(!count)throw new Error('リポジトリ直下で実行してください。HTMLが見つかりません。');
console.log(`${count}ページへアイコンを追加しました。`);
