import { createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Merry's page (merry.ucdev.io). It builds into dist-site/, next to the web demo in dist-site/play/
// (`npm run site` builds both). It borrows the game's own dog and watercolour paint from ../src.
const here = (p) => fileURLToPath(new URL(p, import.meta.url));

// The page uses a few of the web demo's files: Merry's woof (/play/sfx/) and its icon (/play/icons/). The built
// site has them. On the dev server they come straight from the game's public/ folder.
const TYPES = { mp3: 'audio/mpeg', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
const demoFiles = {
  name: 'demo-files',
  configureServer(server) {
    server.middlewares.use('/play/', (req, res, next) => {
      const path = decodeURIComponent(req.url.split('?')[0]);
      const type = TYPES[path.split('.').pop()];
      if (!type || !/^(\/[\w-]+)+\.\w+$/.test(path)) return next(); // (plain names only: no ../)
      const file = here(`../public${path}`);
      if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return next();
      res.setHeader('content-type', type);
      createReadStream(file).pipe(res);
    });
  },
};

export default defineConfig({
  root: here('.'),
  plugins: [demoFiles],
  appType: 'mpa', // (like the real host: an unknown address is a 404, not the front page)
  build: {
    outDir: here('../dist-site'),
    emptyOutDir: true,
    rollupOptions: {
      // What's published: the page ("The Walk") and the 404. Designs kept for later live in lab/
      // (e.g. lab/book/, "The Sniff Book"): the dev server shows them, the build leaves them out.
      input: {
        index: here('index.html'),
        404: here('404.html'),
      },
    },
  },
  // (workbench/, the private notes and test tools, is never served; the rest are Vite's defaults)
  server: { port: 5183, strictPort: true, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/workbench/**'] } },
  preview: { port: 5183, strictPort: true },
});
