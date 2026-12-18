import { canonicalizeHomeLinks, generateSeo, pageGraph } from "./seo.mjs";
import { loadPublicSchedule, prerenderSchedule } from "./prerender-schedule.mjs";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir, rm, cp } from "node:fs/promises";
import { resolve } from "node:path";
import { compile } from "sass";
import { build } from "esbuild";
import { site } from "../assets/js/config/site.js";
const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const pages = ["home", "schedule", "rules", "rank", "report"];
await rm(dist, { recursive: true, force: true });
await mkdir(resolve(dist, "assets/css"), { recursive: true });
await mkdir(resolve(root, "assets/css"), { recursive: true });
for (const page of [...pages, "editorial", "booking-demo", "legal", "mypage", "focus"]) {
  const { css } = compile(resolve(root, `assets/scss/${page}.scss`), {
    style: "compressed",
  });
  await writeFile(resolve(root, `assets/css/${page}.css`), css);
  await writeFile(resolve(dist, `assets/css/${page}.css`), css);
}
await build({
  entryPoints: pages.map((page) =>
    resolve(root, `assets/js/pages/${page}/index.js`),
  ),
  outdir: resolve(dist, "assets/js/pages"),
  outbase: resolve(root, "assets/js/pages"),
  bundle: true,
  splitting: true,
  format: "esm",
  platform: "browser",
  target: ["es2022"],
  minify: true,
  chunkNames: "shared/[name]-[hash]",
  legalComments: "eof",
});
await cp(resolve(root, "assets/img"), resolve(dist, "assets/img"), {
  recursive: true,
  filter: (p) => !p.endsWith("README.md"),
});
for (const file of ['favicon.png', 'favicon.ico']) {
  await cp(resolve(root, file), resolve(dist, file));
}
const rawBase = process.env.SITE_URL || site.publicUrl;
let base = null;
if (rawBase) {
  const url = new URL(rawBase);
  if (!["https:", "http:"].includes(url.protocol))
    throw new Error("SITE_URL must use HTTP(S)");
  base = url.href.replace(/\/$/, "") + "/";
}

const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const socialImagePath = 'assets/img/common/social/own-pace-ogp-20261218.png';
const socialImage = await readFile(resolve(root, socialImagePath));
if (!socialImage.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
  throw new Error('The social sharing image must be a PNG.');
}
const socialImageWidth = socialImage.readUInt32BE(16);
const socialImageHeight = socialImage.readUInt32BE(20);
const socialImageAlt = 'OWN PACEのロゴ。福岡市の社会人バスケサークル。一人参加歓迎・1回300円。';
const scheduleSnapshot = await loadPublicSchedule();
console.log(scheduleSnapshot ? `Public schedule snapshot: ${scheduleSnapshot.events.length} events.` : 'Public schedule unavailable; retaining the live loader and LINE fallback.');
for (const page of pages) {
  const file = page === "home" ? "index.html" : `${page}.html`;
  let html = await readFile(resolve(root, file), "utf8");
  html = prerenderSchedule(html, page, scheduleSnapshot);
  // Version only compiled assets, keeping editable source paths unchanged.
  for (const asset of [`assets/css/${page}.css`, "assets/css/editorial.css", `assets/js/pages/${page}/index.js`]) {
    const bytes = await readFile(resolve(dist, asset));
    const version = createHash("sha256").update(bytes).digest("hex").slice(0,12);
    html = html.replaceAll(`"${asset}"`, `"${asset}?v=${version}"`);
  }
  if (base) {
    const canonical = new URL(page === "home" ? "" : file, base).href;

    const image = new URL(socialImagePath, base).href;
    const title = html.match(/property="og:title"\s+content="([^"]+)"/)[1];
    const description = html.match(/name="description"\s+content="([^"]+)"/)[1];
    html = html.replace(
      "</head>",
      `${pageGraph(html, base, canonical, image)}<link rel="canonical" href="${esc(canonical)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="${socialImageWidth}"><meta property="og:image:height" content="${socialImageHeight}"><meta property="og:image:alt" content="${esc(socialImageAlt)}"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${esc(image)}"><meta name="twitter:image:alt" content="${esc(socialImageAlt)}"></head>`,
    );
  }
  await writeFile(resolve(dist, file), html);
}
for (const page of ["reservation", "admin", "privacy", "terms", "mypage"]) {
  await mkdir(resolve(dist, page), {recursive:true});
  await cp(resolve(root, page, "index.html"), resolve(dist, page, "index.html"));
}
await mkdir(resolve(dist,'mypage/members'),{recursive:true});
await cp(resolve(root,'mypage/members/index.html'),resolve(dist,'mypage/members/index.html'));
await cp(resolve(root, "admin/manifest.webmanifest"), resolve(dist, "admin/manifest.webmanifest"));
await build({
  entryPoints: ["demo/reservation-member", "demo/admin", "member/mypage", "member/members-page"].map(name => resolve(root, `assets/js/${name}.js`)),
  outbase: resolve(root, "assets/js"), outdir: resolve(dist, "assets/js"), bundle: true, splitting: true,
  format: "esm", platform: "browser", target: ["es2022"], minify: true,
  chunkNames: "shared/[name]-[hash]",
});
for (const [page,css,js] of [
 ["reservation","booking-demo","demo/reservation-member"], ["admin","booking-demo","demo/admin"],
 ["mypage","mypage","member/mypage"], ["privacy","legal",null], ["terms","legal",null],
]) {
 const path=resolve(dist,page,"index.html");let html=await readFile(path,"utf8");
 if (base && ["privacy","terms"].includes(page)) html=html.replace("</head>", `<link rel="canonical" href="${esc(new URL(page+"/", base).href)}"></head>`);
 for(const asset of [`assets/css/${css}.css`,...(js?[`assets/js/${js}.js`]:[])]){
  const version=createHash("sha256").update(await readFile(resolve(dist,asset))).digest("hex").slice(0,12);
  html=html.replaceAll(`"../${asset}"`,`"../${asset}?v=${version}"`);
 }
 await writeFile(path,html);
}
{
 const file=resolve(dist,'mypage/members/index.html');let html=await readFile(file,'utf8');
 for(const asset of ['assets/css/mypage.css','assets/js/member/members-page.js']){
  const version=createHash('sha256').update(await readFile(resolve(dist,asset))).digest('hex').slice(0,12);
  html=html.replaceAll(`"../../${asset}"`,`"../../${asset}?v=${version}"`);
 }
 await writeFile(file,html);
}
// Start fetching LIFF and the versioned entry in parallel, keeping execution order.
for (const page of ['mypage','mypage/members','reservation']) {
  const file=resolve(dist,page,'index.html');
  const html=await readFile(file,'utf8');
  const sdk='https://static.line-scdn.net/liff/edge/2/sdk.js';
  const entry=html.match(/<script\s+type="module"\s+src="([^"]+)"/)?.[1];
  if(!entry||!html.includes(sdk))continue;
  const hints=`<link rel="preload" as="script" href="${sdk}"><link rel="modulepreload" href="${entry}"><link rel="preconnect" href="https://buptdnjahvwauslaanyo.supabase.co" crossorigin>`;
  await writeFile(file,html.replace(/<meta charset="utf-8"[^>]*>/,'$&'+hints));
}
// Load the shared focus policy last, once per page, after component styles.
{
 const version=createHash('sha256').update(await readFile(resolve(dist,'assets/css/focus.css'))).digest('hex').slice(0,12);
 const publishedPages=[...pages.map(p=>p==='home'?'index.html':`${p}.html`),
  ...['reservation','admin','privacy','terms','mypage','mypage/members'].map(p=>`${p}/index.html`)];
 for(const page of publishedPages){
  const file=resolve(dist,page),prefix='../'.repeat(page.split('/').length-1);
  let html=await readFile(file,'utf8');
  if(base) html=canonicalizeHomeLinks(html,page,base);
  await writeFile(file,html.replace('</head>',`<link rel="stylesheet" href="${prefix}assets/css/focus.css?v=${version}"></head>`));
 }
}
await writeFile(resolve(dist, ".nojekyll"), "");
// Generate SEO files from the actual published HTML, excluding noindex pages.
await generateSeo(dist, base);
console.log("Built HOME + four subpages, SCSS and bundled JS.");
console.log(
  base
    ? "SEO URLs generated for " + base
    : "SITE_URL not configured: canonical and sitemap intentionally omitted.",
);
