import { readFile, writeFile, access } from 'node:fs/promises';
import { resolve, relative, dirname } from 'node:path';
const root = process.cwd();
const icons = resolve(root, 'assets/img/common/favicon');
for (const file of ['favicon.ico','favicon-32x32.png','favicon-48x48.png','favicon-96x96.png','apple-touch-icon.png']) await access(resolve(icons,file));
const pages = ['index.html','schedule.html','rules.html','rank.html','report.html','reservation/index.html','admin/index.html','mypage/index.html','privacy/index.html','terms/index.html'];
let count=0;
for (const page of pages) {
  const path=resolve(root,page);
  let html;try { html=await readFile(path,'utf8'); } catch(error) { if(error.code==='ENOENT')continue;throw error; }
  if(!/<\/head>/i.test(html))throw new Error(`headがありません: ${page}`);
  const base=relative(dirname(path),icons).replaceAll('\\','/');
  const url=name=>`${base}/${name}?v=ownpace-icons-20261203`;
  // Replace only icon links; keep canonical, stylesheets, OGP and authentication intact.
  html=html.replace(/<link\b[^>]*>/gi,tag=>/\brel\s*=\s*["'](?:shortcut\s+icon|icon|apple-touch-icon|manifest)["']/i.test(tag)?'':tag);
  html=html.replace(/<meta\b[^>]*>/gi,tag=>/\bname\s*=\s*["'](?:apple-mobile-web-app-title|application-name)["']/i.test(tag)?'':tag);
  const links=[
    `<link rel="icon" href="${url('favicon.ico')}" sizes="16x16 32x32 48x48">`,
    `<link rel="icon" type="image/png" sizes="32x32" href="${url('favicon-32x32.png')}">`,
    `<link rel="icon" type="image/png" sizes="48x48" href="${url('favicon-48x48.png')}">`,
    `<link rel="icon" type="image/png" sizes="96x96" href="${url('favicon-96x96.png')}">`,
    `<link rel="apple-touch-icon" sizes="180x180" href="${url('apple-touch-icon.png')}">`,
    `<link rel="manifest" href="${url('site.webmanifest')}">`,
    '<meta name="apple-mobile-web-app-title" content="OWN PACE">',
    '<meta name="application-name" content="OWN PACE">'
  ].join('\n    ');
  html=html.replace(/<\/head>/i,`    ${links}\n  </head>`);
  await writeFile(path,html);console.log(`UPDATED ${page}`);count++;
}
if(!count)throw new Error('リポジトリ直下で実行してください。HTMLが見つかりません。');
console.log(`${count}ページへアイコンを追加しました。`);
