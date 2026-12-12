interface PagesMiddlewareContext {
  request: Request;
  next: () => Promise<Response>;
}

const CANONICAL_HOST = 'novasalonlucknow.in';

export async function onRequest(context: PagesMiddlewareContext): Promise<Response> {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();

  // Redirect www to canonical apex domain once custom domain is attached
  if (host === `www.${CANONICAL_HOST}`) {
    url.hostname = CANONICAL_HOST;
    url.protocol = 'https:';
    return Response.redirect(url.toString(), 301);
  }

  const response = await context.next();

  // Prevent search engines from indexing Cloudflare preview (*.pages.dev) URLs alongside the custom domain
  if (host.endsWith('.pages.dev') && !url.pathname.startsWith('/api/')) {
    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  return response;
}
