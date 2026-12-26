import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://yurii-kozlov.github.io',
  base: '/dev-digest-ai-marketplace',
  integrations: [react()],
  security: {
    // Astro adds script-src and style-src: this site, plus hashes of its own inline code. Not applied by the dev server.
    csp: {
      directives: ["default-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"],
    },
  },
});
