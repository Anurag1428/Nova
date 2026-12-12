import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import {
  AirtableProxyEnv,
  handleLeadRequest,
  handleSettingsRequest,
} from './server/airtableProxy.ts';

const QR_ROUTE_PREFIXES = ['/menu', '/ar-mirror', '/bonus', '/tour', '/lookbook', '/rate'];

function qrSuiteMiddlewarePlugin(serverEnv: AirtableProxyEnv): Plugin {
  return {
    name: 'nova-qr-suite-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const reqUrl = req.url || '/';
        const [pathname, searchPart] = reqUrl.split('?');
        const cleanPath = pathname.replace(/\/+$/, '') || '/';

        if (QR_ROUTE_PREFIXES.includes(cleanPath)) {
          req.url = `${cleanPath}/index.html${searchPart ? `?${searchPart}` : ''}`;
          return next();
        }

        if (!cleanPath.startsWith('/api/settings') && !cleanPath.startsWith('/api/lead')) {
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
            const fullUrl = `http://${req.headers.host || 'localhost:4173'}${reqUrl}`;
            const webReq = new Request(fullUrl, {
              method,
              headers,
              body: method === 'GET' || method === 'HEAD' ? undefined : bodyBuffer,
            });

            const webRes = cleanPath.startsWith('/api/settings')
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

export default defineConfig(({ mode }) => {
  const serverEnv = loadEnv(mode, process.cwd(), '') as unknown as AirtableProxyEnv;
  const qrRoot = path.resolve(import.meta.dirname, 'qr-suite');

  return {
    root: qrRoot,
    cacheDir: path.resolve(import.meta.dirname, 'node_modules/.vite-qr'),
    publicDir: path.resolve(qrRoot, 'public'),
    plugins: [qrSuiteMiddlewarePlugin(serverEnv)],
    server: {
      port: 4173,
      host: '0.0.0.0',
      allowedHosts: ['.trycloudflare.com', '.lhr.life'],
    },
    build: {
      outDir: path.resolve(import.meta.dirname, 'qr-suite-dist'),
      emptyOutDir: true,
      rollupOptions: {
        input: {
          hub: path.resolve(qrRoot, 'index.html'),
          menu: path.resolve(qrRoot, 'menu/index.html'),
          arMirror: path.resolve(qrRoot, 'ar-mirror/index.html'),
          bonus: path.resolve(qrRoot, 'bonus/index.html'),
          tour: path.resolve(qrRoot, 'tour/index.html'),
          lookbook: path.resolve(qrRoot, 'lookbook/index.html'),
          rate: path.resolve(qrRoot, 'rate/index.html'),
        },
      },
    },
  };
});
