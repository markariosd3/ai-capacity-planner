import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {defineConfig, type Plugin} from 'vite';

const root = import.meta.dirname;

/** Publishes docs/openapi.json at the site root, so the spec has one home. */
function emitOpenApi(): Plugin {
  const source = resolve(root, 'docs/openapi.json');
  return {
    name: 'emit-openapi',
    configureServer(server) {
      server.middlewares.use('/openapi.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(readFileSync(source));
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'openapi.json',
        source: readFileSync(source, 'utf8'),
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [emitOpenApi()],
  build: {
    outDir: 'dist',
    rolldownOptions: {
      input: {
        main: resolve(root, 'index.html'),
        api: resolve(root, 'api.html'),
      },
    },
  },
});
