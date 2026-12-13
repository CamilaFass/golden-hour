import type { APIRoute } from 'astro';

// Tells search engines they may crawl everything and where the sitemap is.
export const GET: APIRoute = ({ site }) => {
  let body = 'User-agent: *\nAllow: /\n';
  if (site) {
    const sitemap = new URL(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/sitemap-index.xml`, site);
    body += `\nSitemap: ${sitemap.href}\n`;
  }
  return new Response(body);
};
