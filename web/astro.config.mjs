// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import svelte from '@astrojs/svelte';
import sitemap from '@astrojs/sitemap';
import serviceWorker from './src/integrations/service-worker.mjs';

import remarkAudioLinks from './src/plugins/remark-audio-links.mjs';
import remarkHoerzu     from './src/plugins/remark-hoerzu.mjs';
import remarkRepoPointers from './src/plugins/remark-repo-pointers.mjs';
import rehypeMerkasten  from './src/plugins/rehype-merkasten.mjs';
import rehypeTableScroll from './src/plugins/rehype-table-scroll.mjs';
import rehypeChunkMarks from './src/plugins/rehype-chunk-marks.mjs';
import rehypeEnglishHelp from './src/plugins/rehype-english-help.mjs';
import { isPrivatePath } from './src/seo.mjs';

const BASE = '/german-learning';

export default defineConfig({
  // The live origin: williamokano.github.io redirects here, so canonical and
  // sitemap URLs must use it.
  site: 'https://okano.dev',
  base: BASE,
  output: 'static',
  integrations: [
    mdx(),
    svelte(),
    sitemap({ filter: page => !isPrivatePath(new URL(page).pathname, BASE) }),
    serviceWorker(),
  ],
  markdown: {
    // Apply to ALL markdown (both .md lesson files and .mdx if any).
    // remark plugins transform MDAST; rehype plugin transforms HAST.
    remarkPlugins: [remarkAudioLinks, remarkHoerzu, remarkRepoPointers],
    rehypePlugins: [rehypeMerkasten, rehypeTableScroll, rehypeChunkMarks, rehypeEnglishHelp],
    // Allow raw HTML in markdown (needed for <details>, <audio-play>, etc.)
    remarkRehype:  { allowDangerousHtml: true },
  },
});
