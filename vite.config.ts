import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv, Plugin} from 'vite';
import {
  AirtableProxyEnv,
  handleLeadRequest,
  handleSettingsRequest,
} from './server/airtableProxy.ts';

function airtableDevProxyPlugin(serverEnv: AirtableProxyEnv): Plugin {
  return {
    name: 'nova-airtable-dev-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const reqUrl = req.url || '/';
        if (!reqUrl.startsWith('/api/settings') && !reqUrl.startsWith('/api/lead')) {
          return next();
        }

        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', async () => {
          try {
            const bodyBuffer = Buffer.concat(chunks);
            const headers = new Headers();
            for (const [k, v] of Object.entries(req.headers)) {
              if (typeof v === 'string') headers.set(k, v);
              else if (Array.isArray(v)) headers.set(k, v.join(', '));
            }
            const method = req.method || 'GET';
            const fullUrl = `http://${req.headers.host || 'localhost:3000'}${reqUrl}`;
            const webReq = new Request(fullUrl, {
              method,
              headers,
              body: method === 'GET' || method === 'HEAD' ? undefined : bodyBuffer,
            });

            const webRes = reqUrl.startsWith('/api/settings')
              ? await handleSettingsRequest(webReq, serverEnv)
              : await handleLeadRequest(webReq, serverEnv);

            res.statusCode = webRes.status;
            webRes.headers.forEach((value, key) => {
              res.setHeader(key, value);
            });
            const outText = await webRes.text();
            res.end(outText);
          } catch (err) {
            next(err);
          }
        });
      });
    },
  };
}

export default defineConfig(({mode}) => {
  const serverEnv = loadEnv(mode, process.cwd(), '') as unknown as AirtableProxyEnv;

  return {
    plugins: [react(), tailwindcss(), airtableDevProxyPlugin(serverEnv)],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      allowedHosts: ['.trycloudflare.com', '.lhr.life'],
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
