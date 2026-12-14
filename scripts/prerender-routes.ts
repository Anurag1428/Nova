import fs from 'node:fs/promises';
import path from 'node:path';
import { SALON_CONFIG } from '../src/data/salonData.ts';
import { ActivePage, getPageMeta, pageToPath } from '../src/utils/routes.ts';

const SITE_ORIGIN = 'https://novasalonlucknow.in';

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildFallbackHeader(): string {
  return `<header><nav aria-label="Primary Navigation"><a href="/">NOVA Salon Lucknow</a> · <a href="/treatments">Treatments &amp; Bridal Menu</a> · <a href="/about">Our Story &amp; Founder</a></nav></header>`;
}

function buildFallbackFooter(): string {
  const { contact } = SALON_CONFIG;
  return `<footer><p>${escapeHtml(contact.addressLine1)}, ${escapeHtml(contact.addressLine2)}</p><p>${escapeHtml(contact.email)} · ${escapeHtml(contact.phoneDisplay)} · Daily 10:00 AM – 9:00 PM</p></footer>`;
}

function buildFallbackBody(page: ActivePage): string {
  const { brand, introduction, treatmentCategories, about } = SALON_CONFIG;
  const headerHtml = buildFallbackHeader();
  const footerHtml = buildFallbackFooter();
  const ownerImageHtml = `<img src="${SITE_ORIGIN}/images/founder-owner-portrait.jpg" alt="Harshita — Founder and Owner of NOVA Unisex Salon &amp; Makeup Studio, Lucknow" width="600" height="800" />`;

  if (page === 'treatments') {
    const sections = treatmentCategories
      .map((cat) => {
        const items = cat.rituals
          .map(
            (r) =>
              `<li><strong>${escapeHtml(r.name)}</strong> (${escapeHtml(r.duration)}) — ${escapeHtml(r.summary)}</li>`
          )
          .join('');
        return `<section><h2>${escapeHtml(cat.title)}</h2><p>${escapeHtml(cat.description)}</p><ul>${items}</ul></section>`;
      })
      .join('');

    return `<main style="background:#FBF9F5;color:#18224B;padding:48px 24px;max-width:960px;margin:0 auto;font-family:Georgia,serif;">${headerHtml}<h1>Treatments &amp; Ritual Directory — NOVA Unisex Salon, Lucknow</h1>${sections}${footerHtml}</main>`;
  }

  if (page === 'about') {
    return `<main style="background:#FBF9F5;color:#18224B;padding:48px 24px;max-width:960px;margin:0 auto;font-family:Georgia,serif;">${headerHtml}<h1>About NOVA Unisex Salon &amp; Makeup Studio — Harshita, Founder</h1>${ownerImageHtml}<p>${escapeHtml(about.heroTitle)} ${escapeHtml(about.manifesto)}</p><section><h2>Harshita — Founder &amp; Owner</h2><p>${escapeHtml(about.founder.bio)}</p></section>${footerHtml}</main>`;
  }

  const serviceHighlights = treatmentCategories
    .map(
      (cat) =>
        `<li><a href="/treatments"><strong>${escapeHtml(cat.title)}</strong></a> — ${escapeHtml(cat.description)}</li>`
    )
    .join('');

  return `<main style="background:#121620;color:#FBF9F5;min-height:100vh;padding:48px 24px;font-family:Georgia,serif;">${headerHtml}<h1>NOVA Salon Lucknow — NOVA Unisex Salon &amp; Makeup Studio, Vrindavan Colony</h1>${ownerImageHtml}<p>${escapeHtml(brand.heroHeadline)} ${escapeHtml(brand.heroSubhead)}</p><p>${escapeHtml(introduction.headline)}</p><section><h2>Explore Treatments &amp; Services in Lucknow</h2><ul>${serviceHighlights}</ul></section><section><h2>Founder &amp; Sanctuary</h2><p>${escapeHtml(about.founder.bio)}</p><p><a href="/about">Read The Sanctuary &amp; Founder Story</a></p></section>${footerHtml}</main>`;
}

function renderRouteHtml(templateHtml: string, page: ActivePage): string {
  const meta = getPageMeta(page);
  const canonicalUrl = `${SITE_ORIGIN}${pageToPath(page)}`;

  let html = templateHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(meta.title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeHtml(meta.description)}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtml(meta.title)}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtml(meta.description)}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`
    );

  const fallbackMarkup = buildFallbackBody(page);
  html = html.replace(/<div id="root"><\/div>/i, `<div id="root">${fallbackMarkup}</div>`);
  return html;
}

async function main() {
  const distDir = path.resolve(import.meta.dirname, '..', 'dist');
  const templatePath = path.join(distDir, 'index.html');
  const templateHtml = await fs.readFile(templatePath, 'utf8');

  const routeOutputs: Array<{ page: ActivePage; outFile: string }> = [
    { page: 'home', outFile: path.join(distDir, 'index.html') },
    { page: 'treatments', outFile: path.join(distDir, 'treatments.html') },
    { page: 'about', outFile: path.join(distDir, 'about.html') },
  ];

  for (const { page, outFile } of routeOutputs) {
    await fs.mkdir(path.dirname(outFile), { recursive: true });
    await fs.writeFile(outFile, renderRouteHtml(templateHtml, page), 'utf8');
  }

  console.log(`Pre-rendered ${routeOutputs.length} static SEO routes into dist/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
