// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// SITE_URL and BASE_PATH are set by the GitHub Pages workflow (.github/workflows/deploy.yml).
// Hosting elsewhere? Put your real address in place of undefined.
export default defineConfig({
  site: process.env.SITE_URL ?? undefined,
  base: process.env.BASE_PATH ?? '/',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      i18n: { defaultLocale: 'en', locales: { en: 'en', fr: 'fr', 'pt-br': 'pt-BR', es: 'es' } },
    }),
  ],
  // Keep every script and stylesheet in its own file: the page's security policy
  // (see Base.astro) only allows files from this site, never inline code.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
});
