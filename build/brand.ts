/** Publishes the icons, manifest and font licenses from design/, and nothing else from that folder. */
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { Plugin } from 'vite';

const BRAND = 'design/brand';
const FONTS = 'design/fonts';
const ICON =
  /^(favicon.*\.(png|ico)|apple-touch-icon\.png|icon-\d+\.png|maskable-\d+\.png|site\.webmanifest)$/;
const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

export function brand(): Plugin {
  const icons = readdirSync(BRAND).filter((name) => ICON.test(name));
  return {
    name: 'talesaurus-brand',
    transformIndexHtml: (html) =>
      html.replace('<!-- brand -->', readFileSync(join(BRAND, 'head.html'), 'utf8').trim()),
    generateBundle() {
      for (const fileName of icons)
        this.emitFile({ type: 'asset', fileName, source: readFileSync(join(BRAND, fileName)) });
      for (const fileName of readdirSync(FONTS).filter((name) => name.endsWith('.txt')))
        this.emitFile({ type: 'asset', fileName, source: readFileSync(join(FONTS, fileName)) });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = icons.find((icon) => req.url === '/' + icon);
        if (!name) return next();
        res.setHeader('Content-Type', TYPES[extname(name)] ?? 'application/octet-stream');
        res.end(readFileSync(join(BRAND, name)));
      });
    },
  };
}
