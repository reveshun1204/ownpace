import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { site } from '../assets/js/config/site.js';
const escapeXml = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

// Match the HOME canonical without changing fragment-only navigation or previews.
export function canonicalizeHomeLinks(html, file, base) {
  const pageUrl = new URL(file, base);
  const homeAlias = new URL('index.html', base);
  const homePath = '../'.repeat(file.split('/').length - 1) || './';
  return html.replace(/(<a\b[^>]*\bhref\s*=\s*)(["'])([^"']*)\2/gi, (match, prefix, quote, value) => {
    if (!value || value.startsWith('#')) return match;
    let url;
    try { url = new URL(value.replaceAll('&amp;', '&'), pageUrl); }
    catch { return match; }
    if (url.origin !== homeAlias.origin || url.pathname !== homeAlias.pathname) return match;
    const href = (homePath + url.search + url.hash)
      .replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll("'", '&#39;').replaceAll('<', '&lt;');
    return prefix + quote + href + quote;
  });
}

export async function generateSeo(root, base) {
  const paths = [];
  async function walk(dir, prefix = '') {
    for (const entry of await readdir(dir, {withFileTypes:true})) {
      if (entry.name.startsWith('.') || ['assets','scripts','node_modules','dist','backend-changes','diagnostics','docs','admin','mypage','reservation'].includes(entry.name)) continue;
      const relative = prefix + entry.name;
      if (entry.isDirectory()) await walk(resolve(dir,entry.name), relative + '/');
      else if (entry.isFile() && entry.name.endsWith('.html') && entry.name !== '404.html') {
        const html = await readFile(resolve(dir,entry.name),'utf8');
        if (/<meta\b[^>]*name=["'](?:robots|googlebot)["'][^>]*content=["'][^"']*\bnoindex\b/i.test(html)) continue;
        paths.push(relative.replace(/(^|\/)index\.html$/, '$1'));
      }
    }
  }
  if (!base) throw new Error('SITE_URL is required');
  base = new URL(base).href.replace(/\/$/,'') + '/';
  await walk(root);
  const urls = [...new Set(paths)].sort().map(path => new URL(path,base).href);
  await writeFile(resolve(root,'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.map(url => `  <url><loc>${escapeXml(url)}</loc></url>`).join('\n') + '\n</urlset>\n');
  await writeFile(resolve(root,'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${new URL('sitemap.xml',base).href}\n`);
  return urls;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(await generateSeo(resolve(import.meta.dirname,'..'),process.env.SITE_URL || site.publicUrl));
}

// Use the deployment base so previews and project subpaths stay consistent.
export function pageGraph(html, base, url, image) {
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const description = html.match(/name="description"\s+content="([^"]+)"/)[1];
  const club = { '@id': base + '#club' };
  const website = { '@id': base + '#website' };
  const graph = [
    { ...club, '@type': 'SportsOrganization', name: site.name, url: base,
      description: site.description, sport: 'バスケットボール',
      areaServed: [{ '@type': 'City', name: '福岡市' }, ...site.serviceAreas.map(name => ({ '@type': 'AdministrativeArea', name }))],
      sameAs: [site.instagramUrl], logo: new URL('assets/img/common/brand/own-pace-header.png', base).href },
    { ...website, '@type': 'WebSite', name: site.name, url: base, inLanguage: 'ja', publisher: club },
    { '@type': 'WebPage', '@id': url + '#page', url, name: title, description,
      image, inLanguage: 'ja', isPartOf: website, about: club }
  ];
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c');
  return '<script type="application/ld+json">' + json + '</script>';
}
