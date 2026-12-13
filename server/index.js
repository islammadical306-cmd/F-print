import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApp, sweepExpiredAndBroadcast } from './app.js';

const PORT = Number(process.env.PORT || 3000);
const IS_DEV = process.argv.includes('--dev') || process.env.NODE_ENV === 'development';

async function startServer() {
  const app = createApp();
  const distDir = path.join(process.cwd(), 'dist');

  if (IS_DEV) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.status(503).send('Build output not found. Run `npm run build` first.');
    });
  }

  setInterval(() => {
    sweepExpiredAndBroadcast().catch(() => {});
  }, 60 * 1000);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Islam Medical Print Center running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
