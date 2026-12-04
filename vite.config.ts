import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Dev-only Vite plugin so `npm run dev` executes `/api/analyze` and `/api/chat`
 * using the exact same Web Standard `Request`/`Response` handlers deployed to Vercel.
 */
function localVercelApiPlugin(): Plugin {
  return {
    name: 'local-vercel-api',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '');
      for (const [key, value] of Object.entries(env)) {
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }

      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const reqUrl = req.url ?? '/';
        const pathname = reqUrl.split('?')[0];

        if (pathname !== '/api/analyze' && pathname !== '/api/chat') {
          return next();
        }

        const moduleFile =
          pathname === '/api/analyze'
            ? path.resolve(process.cwd(), 'api/analyze.ts')
            : path.resolve(process.cwd(), 'api/chat.ts');

        if (!fs.existsSync(moduleFile)) {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: 'API route not found' }));
          return;
        }

        try {
          const chunks: Buffer[] = [];
          if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
            await new Promise<void>((resolve, reject) => {
              req.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
              req.on('end', () => resolve());
              req.on('error', reject);
            });
          }

          const headers = new Headers();
          for (const [key, val] of Object.entries(req.headers)) {
            if (Array.isArray(val)) {
              for (const item of val) headers.append(key, item);
            } else if (typeof val === 'string') {
              headers.set(key, val);
            }
          }
          if (!headers.has('x-forwarded-for')) {
            headers.set('x-forwarded-for', req.socket.remoteAddress ?? '127.0.0.1');
          }

          const protocol = 'http';
          const host = req.headers.host ?? 'localhost:5173';
          const fullUrl = `${protocol}://${host}${reqUrl}`;
          const bodyBuffer = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

          const webRequest = new Request(fullUrl, {
            method: req.method ?? 'GET',
            headers,
            body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
          });

          const mod = await server.ssrLoadModule(moduleFile);
          const handler = mod.default?.fetch;
          if (typeof handler !== 'function') {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: 'Invalid API handler export' }));
            return;
          }

          const webResponse: Response = await handler(webRequest);
          res.statusCode = webResponse.status;
          webResponse.headers.forEach((value, key) => {
            if (key.toLowerCase() !== 'transfer-encoding') {
              res.setHeader(key, value);
            }
          });

          if (!webResponse.body) {
            res.end();
            return;
          }

          const reader = webResponse.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              res.write(Buffer.from(value));
            }
          }
          res.end();
        } catch (err) {
          console.error('[local-vercel-api] Error:', err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
          }
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Local API execution error',
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localVercelApiPlugin()],
  worker: {
    format: 'es',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-charts': ['recharts'],
          'vendor-markdown': ['react-markdown', 'remark-gfm'],
        },
      },
    },
  },
});
