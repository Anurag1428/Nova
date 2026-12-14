/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ActivePage = 'home' | 'treatments' | 'about';

export interface RouteState {
  page: ActivePage;
  sectionId?: string;
}

export interface PageMeta {
  title: string;
  description: string;
}

export interface QrQueryParams {
  offerVip: boolean;
  categoryId?: string;
}

/**
 * Parses lightweight query params (`?offer=vip`, `?category=hair`) for the core 3 pages.
 */
export function parseQrQueryParams(search: string = ''): QrQueryParams {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawCategory = (params.get('category') || '').trim().toLowerCase();

  return {
    offerVip: (params.get('offer') || '').trim().toLowerCase() === 'vip',
    categoryId: rawCategory || undefined,
  };
}

/**
 * Maps an internal page and optional section anchor to a clean SEO canonical URL path.
 */
export function pageToPath(page: ActivePage, sectionId?: string): string {
  const hashPart = sectionId ? `#${sectionId.replace(/^#/, '')}` : '';

  switch (page) {
    case 'treatments':
      return `/treatments${hashPart}`;
    case 'about':
      return `/about${hashPart}`;
    case 'home':
    default:
      return hashPart ? `/${hashPart}` : '/';
  }
}

/**
 * Resolves browser pathname and hash into internal page state and target section ID.
 * Supports clean paths (/treatments, /about) as well as legacy/fallback hash anchors.
 */
export function pathToRoute(pathname: string = '/', hash: string = ''): RouteState {
  const cleanPath = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const cleanHash = hash.replace(/^#/, '').trim();

  // 1. Direct path matching
  if (cleanPath === '/treatments') {
    return { page: 'treatments', sectionId: cleanHash || undefined };
  }

  if (cleanPath === '/about') {
    return { page: 'about', sectionId: cleanHash || undefined };
  }

  // 2. Hash-based fallback matching on root /
  if (cleanHash === 'treatments' || cleanHash.startsWith('treatments-')) {
    return { page: 'treatments', sectionId: cleanHash };
  }

  if (cleanHash === 'about' || cleanHash === 'founder' || cleanHash === 'sanctuary') {
    return { page: 'about', sectionId: cleanHash };
  }

  // 3. Default to home
  return {
    page: 'home',
    sectionId: cleanHash || undefined,
  };
}

/**
 * Provides bespoke SEO title and description metadata per page for search engines and social cards.
 */
export function getPageMeta(page: ActivePage): PageMeta {
  switch (page) {
    case 'treatments':
      return {
        title: 'Treatments, Hair & Bridal Menu | NOVA Unisex Salon Lucknow',
        description:
          'Explore O3+, Kanpeki & Casmara facials, HydraBoost therapy, Keratin & Hair Botox, men’s grooming, nail art, and bridal makeup at NOVA Unisex Salon in Vrindavan Colony, Lucknow.',
      };
    case 'about':
      return {
        title: 'The Sanctuary & Founder Story | NOVA Unisex Salon Lucknow',
        description:
          'Step inside NOVA Unisex Salon & Makeup Studio at Kingship by Kahlon, Sector 16, Vrindavan Colony, Lucknow—crafted around personalized consultation and calm mastery.',
      };
    case 'home':
    default:
      return {
        title: 'NOVA Unisex Salon Lucknow | Best Salon in Vrindavan Colony',
        description:
          'NOVA Salon Lucknow — NOVA Unisex Salon & Makeup Studio at Sector 16, Vrindavan Colony. Haircuts, Keratin & Hair Botox, men’s grooming, O3+, Kanpeki, Casmara & HydraBoost facials, and bridal makeup.',
      };
  }
}

const SITE_ORIGIN = 'https://novasalonlucknow.in';

function setMetaContent(selector: string, content: string): void {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) el.content = content;
}

/**
 * Updates document.title, meta description, canonical URL, and OpenGraph/Twitter tags dynamically.
 */
export function updateDocumentMeta(page: ActivePage): void {
  if (typeof document === 'undefined') return;

  const meta = getPageMeta(page);
  const canonicalUrl = `${SITE_ORIGIN}${pageToPath(page)}`;
  document.title = meta.title;

  let descMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!descMeta) {
    descMeta = document.createElement('meta');
    descMeta.name = 'description';
    document.head.appendChild(descMeta);
  }
  descMeta.content = meta.description;

  let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.rel = 'canonical';
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.href = canonicalUrl;

  setMetaContent('meta[property="og:title"]', meta.title);
  setMetaContent('meta[property="og:description"]', meta.description);
  setMetaContent('meta[property="og:url"]', canonicalUrl);
  setMetaContent('meta[name="twitter:title"]', meta.title);
  setMetaContent('meta[name="twitter:description"]', meta.description);
}

/**
 * Syncs the browser URL and history state without reloading the page.
 */
export function syncBrowserUrl(
  page: ActivePage,
  sectionId?: string,
  mode: 'push' | 'replace' = 'push'
): void {
  if (typeof window === 'undefined' || !window.history) return;

  const targetPath = pageToPath(page, sectionId);
  const currentPath =
    (window.location.pathname.replace(/\/+$/, '') || '/') +
    (window.location.hash ? window.location.hash : '');

  if (currentPath !== targetPath) {
    const state: RouteState = { page, sectionId };
    if (mode === 'push') {
      window.history.pushState(state, '', targetPath);
    } else {
      window.history.replaceState(state, '', targetPath);
    }
  }

  updateDocumentMeta(page);
}
