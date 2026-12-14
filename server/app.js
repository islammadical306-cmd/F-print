import express from 'express';
import multer from 'multer';
import { handleUpload } from '@vercel/blob/client';
import {
  clearCompletedOrders,
  cleanupExpiredOrders,
  createOrder,
  deleteOrder,
  getOrderByTokenOrId,
  getSnapshot,
  purgeOrderFile,
  readOrderFile,
  readShopAsset,
  saveShopAsset,
  updateOrder,
  updateSettings,
} from './store.js';

const IS_VERCEL = Boolean(process.env.VERCEL);
const USE_BLOB = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const MAX_FILE_SIZE_MB = USE_BLOB ? 25 : IS_VERCEL ? 4 : Number(process.env.MAX_FILE_SIZE_MB || 25);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_MB * 1024 * 1024,
    files: 5,
  },
});

const sseClients = new Set();

export function broadcastEvent(type, data) {
  const payload = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const snap = await getSnapshot();
    res.json({
      ok: true,
      service: 'islam-medical-print-center',
      time: new Date().toISOString(),
      runtime: snap.runtime,
    });
  });

  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    sseClients.add(res);
    const ping = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(ping);
        sseClients.delete(res);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(ping);
      sseClients.delete(res);
    });
  });

  app.get('/api/state', async (_req, res, next) => {
    try {
      const snap = await getSnapshot();
      res.json(snap);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/settings', async (req, res, next) => {
    try {
      const settings = await updateSettings(req.body || {});
      broadcastEvent('settings_updated', settings);
      res.json({ ok: true, settings });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/shop/upload-asset', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ ok: false, error: 'ফাইল নির্বাচন করুন।' });
      }
      const field = req.body?.field;
      const result = await saveShopAsset(field, req.file);
      broadcastEvent('settings_updated', result.settings);
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/shop/assets/:filename', async (req, res, next) => {
    try {
      const asset = await readShopAsset(req.params.filename);
      if (!asset) {
        return res.status(404).json({ ok: false, error: 'ডকুমেন্ট পাওয়া যায়নি।' });
      }
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(asset.buffer);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders/track/:tokenOrId', async (req, res, next) => {
    try {
      const order = await getOrderByTokenOrId(req.params.tokenOrId);
      if (!order) {
        return res.status(404).json({ ok: false, error: 'অর্ডার পাওয়া যায়নি বা মেয়াদ শেষ হয়েছে।' });
      }
      const snap = await getSnapshot();
      res.json({ ok: true, order, shop: snap.settings });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/blob/upload', async (req, res, next) => {
    try {
      const jsonResponse = await handleUpload({
        body: req.body,
        request: req,
        onBeforeGenerateToken: async (pathname) => {
          if (!pathname.startsWith('fprint/uploads/')) {
            throw new Error('Invalid upload path');
          }
          return {
            maximumSizeInBytes: 25 * 1024 * 1024,
            addRandomSuffix: true,
          };
        },
        onUploadCompleted: async () => {},
      });
      res.json(jsonResponse);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders', (req, res, next) => {
    if (req.is('application/json')) {
      return next();
    }
    return upload.array('files', 5)(req, res, next);
  }, async (req, res, next) => {
    try {
      const files =
        req.files && req.files.length
          ? req.files
          : Array.isArray(req.body?.blobFiles)
          ? req.body.blobFiles
          : [];
      if (!files.length) {
        return res.status(400).json({ ok: false, error: 'অন্তত একটি ফাইল নির্বাচন করুন।' });
      }
      const snap = await getSnapshot();
      if (!snap.settings.isOpen) {
        return res.status(403).json({
          ok: false,
          error: 'দোকান এই মুহূর্তে বন্ধ রয়েছে। অনুগ্রহ করে পরে চেষ্টা করুন।',
        });
      }

      const order = await createOrder(req.body || {}, files);
      broadcastEvent('order_created', order);
      res.status(201).json({ ok: true, order });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders/simulate', async (_req, res, next) => {
    try {
      const sampleText = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 73 >> stream
BT /F1 20 Tf 72 740 Td (Islam Medical Print Center - Test Order) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000364 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
434
%%EOF`;
      const buffer = Buffer.from(sampleText, 'utf8');
      const order = await createOrder(
        {
          customerName: 'টেস্ট কাস্টমার',
          customerPhone: '01700-000000',
          copies: 2,
          colorMode: 'bw',
          paperSize: 'A4',
          sides: 'single',
          pageCount: 1,
          notes: 'সিমুলেটেড অর্ডার — প্রিন্ট টেস্ট',
        },
        [
          {
            originalname: 'test-prescription.pdf',
            mimetype: 'application/pdf',
            size: buffer.length,
            buffer,
          },
        ]
      );
      broadcastEvent('order_created', order);
      res.status(201).json({ ok: true, order });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/orders/:id', async (req, res, next) => {
    try {
      const updated = await updateOrder(req.params.id, req.body || {});
      if (!updated) {
        return res.status(404).json({ ok: false, error: 'অর্ডার পাওয়া যায়নি।' });
      }
      broadcastEvent('order_updated', updated);
      res.json({ ok: true, order: updated });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/orders/:id', async (req, res, next) => {
    try {
      const ok = await deleteOrder(req.params.id);
      if (!ok) {
        return res.status(404).json({ ok: false, error: 'অর্ডার পাওয়া যায়নি।' });
      }
      broadcastEvent('order_deleted', { id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders/clear-completed', async (_req, res, next) => {
    try {
      const cleared = await clearCompletedOrders();
      broadcastEvent('orders_cleared', { cleared });
      res.json({ ok: true, cleared });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders/:orderId/files/:fileId', async (req, res, next) => {
    try {
      const result = await readOrderFile(req.params.orderId, req.params.fileId);
      if (!result) {
        return res.status(404).json({ ok: false, error: 'ফাইল পাওয়া যায়নি বা ডাউনলোডের পর মুছে ফেলা হয়েছে।' });
      }
      const { meta, buffer } = result;
      const isDownload = req.query.download === '1';
      if (isDownload) {
        // Purge from Vercel Blob / server storage immediately once read into response buffer
        await purgeOrderFile(req.params.orderId, req.params.fileId);
      }
      const disposition = isDownload ? 'attachment' : 'inline';
      const encoded = encodeURIComponent(meta.originalName || 'file');
      res.setHeader('Content-Type', meta.mimeType || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename*=UTF-8''${encoded}`
      );
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          ok: false,
          error: `ফাইলের সাইজ সর্বোচ্চ ${MAX_FILE_SIZE_MB} MB হতে পারবে।`,
        });
      }
      return res.status(400).json({ ok: false, error: err.message });
    }
    res.status(500).json({ ok: false, error: err?.message || 'সার্ভারে ত্রুটি হয়েছে।' });
  });

  return app;
}

export async function sweepExpiredAndBroadcast() {
  const removed = await cleanupExpiredOrders();
  for (const id of removed) {
    broadcastEvent('order_deleted', { id, expired: true });
  }
}
