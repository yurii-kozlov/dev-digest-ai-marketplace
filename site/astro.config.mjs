import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://yurii-kozlov.github.io',
  base: '/dev-digest-ai-marketplace',
  integrations: [react()],
});
