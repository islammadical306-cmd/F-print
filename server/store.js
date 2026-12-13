import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR =
  process.env.DATA_DIR ||
  (IS_VERCEL ? '/tmp/f-print-data' : path.join(process.cwd(), 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const USE_UPSTASH = Boolean(UPSTASH_URL && UPSTASH_TOKEN);

const DEFAULT_SETTINGS = {
  shopName: 'ইসলাম মেডিকেল এন্ড ই-সেন্টার',
  tagline: 'প্রিন্ট ও ডিজিটাল সার্ভিস',
  phone: '',
  address: '',
  isOpen: true,
  autoDeleteMinutes: 15,
  bwPrice: 3,
  colorPrice: 10,
  soundEnabled: true,
  publicBaseUrl: '',
};

let memoryState = {
  settings: { ...DEFAULT_SETTINGS },
  tokenDate: new Date().toISOString().slice(0, 10),
  tokenSeq: 0,
  orders: [],
  dailyRevenueDate: new Date().toISOString().slice(0, 10),
  dailyCompletedRevenue: 0,
  dailyCompletedCount: 0,
};

let initialized = false;
let writeQueue = Promise.resolve();

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function ensureDirs() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

async function upstashCmd(args) {
  const res = await fetch(UPSTASH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${UPSTASH_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    throw new Error(`Upstash error: ${res.status}`);
  }
  const data = await res.json();
  return data.result;
}

async function loadState() {
  if (initialized && !USE_UPSTASH) return memoryState;
  await ensureDirs();

  if (USE_UPSTASH) {
    try {
      const raw = await upstashCmd(['GET', 'fprint:state']);
      if (raw) {
        const parsed = JSON.parse(raw);
        memoryState = {
          ...memoryState,
          ...parsed,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        };
      }
      initialized = true;
      return memoryState;
    } catch {
      // Fallback to local state file if Upstash is temporarily unavailable
    }
  }

  try {
    const raw = await fs.readFile(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    memoryState = {
      ...memoryState,
      ...parsed,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    };
  } catch {
    // First boot: keep defaults
  }

  initialized = true;
  return memoryState;
}

function persistState() {
  writeQueue = writeQueue.then(async () => {
    await ensureDirs();
    const payload = JSON.stringify(memoryState, null, 2);
    if (USE_UPSTASH) {
      try {
        await upstashCmd(['SET', 'fprint:state', payload]);
      } catch {
        // Continue with disk persistence
      }
    }
    const tmpFile = `${STATE_FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmpFile, payload, 'utf8');
    await fs.rename(tmpFile, STATE_FILE);
  });
  return writeQueue;
}

function rolloverDayIfNeeded() {
  const today = todayKey();
  if (memoryState.tokenDate !== today) {
    memoryState.tokenDate = today;
    memoryState.tokenSeq = 0;
  }
  if (memoryState.dailyRevenueDate !== today) {
    memoryState.dailyRevenueDate = today;
    memoryState.dailyCompletedRevenue = 0;
    memoryState.dailyCompletedCount = 0;
  }
}

async function deleteStoredFiles(files = []) {
  for (const f of files) {
    if (USE_UPSTASH) {
      upstashCmd(['DEL', `fprint:file:${f.id}`]).catch(() => {});
    }
    if (f.storedName) {
      const target = path.join(UPLOAD_DIR, path.basename(f.storedName));
      await fs.unlink(target).catch(() => {});
    }
  }
}

export async function cleanupExpiredOrders() {
  await loadState();
  const mins = Number(memoryState.settings.autoDeleteMinutes || 0);
  if (!mins || mins <= 0) return [];

  const now = Date.now();
  const keep = [];
  const removedIds = [];

  for (const order of memoryState.orders) {
    if (order.expiresAt && new Date(order.expiresAt).getTime() <= now) {
      await deleteStoredFiles(order.files);
      removedIds.push(order.id);
    } else {
      keep.push(order);
    }
  }

  if (removedIds.length > 0) {
    memoryState.orders = keep;
    await persistState();
  }
  return removedIds;
}

export async function getSnapshot() {
  await cleanupExpiredOrders();
  rolloverDayIfNeeded();
  return {
    settings: { ...memoryState.settings },
    orders: memoryState.orders,
    stats: {
      pendingCount: memoryState.orders.filter(
        (o) => o.status === 'pending' || o.status === 'printing'
      ).length,
      readyCount: memoryState.orders.filter((o) => o.status === 'ready').length,
      completedToday:
        memoryState.dailyCompletedCount +
        memoryState.orders.filter((o) => o.status === 'ready').length,
      revenueToday:
        memoryState.dailyCompletedRevenue +
        memoryState.orders
          .filter((o) => o.status === 'ready')
          .reduce((sum, o) => sum + (Number(o.price) || 0), 0),
    },
    runtime: {
      platform: IS_VERCEL ? 'vercel' : process.env.RENDER ? 'render' : 'node',
      persistentStorage: USE_UPSTASH || !IS_VERCEL,
      maxUploadMb: IS_VERCEL ? 4 : Number(process.env.MAX_FILE_SIZE_MB || 25),
    },
  };
}

export async function updateSettings(patch) {
  await loadState();
  const next = { ...memoryState.settings };
  if (typeof patch.shopName === 'string' && patch.shopName.trim()) {
    next.shopName = patch.shopName.trim().slice(0, 80);
  }
  if (typeof patch.tagline === 'string') {
    next.tagline = patch.tagline.trim().slice(0, 80);
  }
  if (typeof patch.phone === 'string') {
    next.phone = patch.phone.trim().slice(0, 30);
  }
  if (typeof patch.address === 'string') {
    next.address = patch.address.trim().slice(0, 160);
  }
  if (typeof patch.isOpen === 'boolean') {
    next.isOpen = patch.isOpen;
  }
  if (patch.autoDeleteMinutes !== undefined) {
    const mins = Number(patch.autoDeleteMinutes);
    if ([0, 15, 30, 60, 120].includes(mins)) {
      next.autoDeleteMinutes = mins;
    }
  }
  if (patch.bwPrice !== undefined) {
    const v = Number(patch.bwPrice);
    if (Number.isFinite(v) && v >= 0 && v <= 1000) next.bwPrice = v;
  }
  if (patch.colorPrice !== undefined) {
    const v = Number(patch.colorPrice);
    if (Number.isFinite(v) && v >= 0 && v <= 1000) next.colorPrice = v;
  }
  if (typeof patch.soundEnabled === 'boolean') {
    next.soundEnabled = patch.soundEnabled;
  }
  if (typeof patch.publicBaseUrl === 'string') {
    next.publicBaseUrl = patch.publicBaseUrl.trim().slice(0, 200);
  }
  memoryState.settings = next;
  await persistState();
  return { ...next };
}

export async function saveUploadedFile(fileObj) {
  await ensureDirs();
  const id = crypto.randomUUID();
  const safeExt = path.extname(fileObj.originalname || '').replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10);
  const storedName = `${id}${safeExt}`;
  const fullPath = path.join(UPLOAD_DIR, storedName);

  await fs.writeFile(fullPath, fileObj.buffer);

  if (USE_UPSTASH && fileObj.buffer.length <= 3 * 1024 * 1024) {
    try {
      await upstashCmd([
        'SET',
        `fprint:file:${id}`,
        fileObj.buffer.toString('base64'),
        'EX',
        7200,
      ]);
    } catch {
      // Disk copy already saved
    }
  }

  return {
    id,
    originalName: fileObj.originalname || `file${safeExt}`,
    mimeType: fileObj.mimetype || 'application/octet-stream',
    size: fileObj.size || fileObj.buffer.length,
    storedName,
    ext: safeExt.toLowerCase(),
  };
}

export async function readOrderFile(orderId, fileId) {
  await loadState();
  const order = memoryState.orders.find((o) => o.id === orderId);
  if (!order) return null;
  const fileMeta = order.files.find((f) => f.id === fileId);
  if (!fileMeta) return null;

  const fullPath = path.join(UPLOAD_DIR, path.basename(fileMeta.storedName));
  if (fsSync.existsSync(fullPath)) {
    const buffer = await fs.readFile(fullPath);
    return { meta: fileMeta, buffer };
  }

  if (USE_UPSTASH) {
    try {
      const b64 = await upstashCmd(['GET', `fprint:file:${fileMeta.id}`]);
      if (b64) {
        return { meta: fileMeta, buffer: Buffer.from(b64, 'base64') };
      }
    } catch {
      // Ignore
    }
  }

  return null;
}

export async function createOrder(payload, uploadedFiles) {
  await loadState();
  rolloverDayIfNeeded();

  memoryState.tokenSeq += 1;
  const token = `IMP-${String(memoryState.tokenSeq).padStart(3, '0')}`;
  const authCode = String(Math.floor(1000 + Math.random() * 9000));

  const savedFiles = [];
  for (const f of uploadedFiles) {
    savedFiles.push(await saveUploadedFile(f));
  }

  const copies = Math.max(1, Math.min(200, Number(payload.copies) || 1));
  const colorMode = payload.colorMode === 'color' ? 'color' : 'bw';
  const paperSize = ['A4', 'Legal', 'Photo'].includes(payload.paperSize)
    ? payload.paperSize
    : 'A4';
  const sides = payload.sides === 'double' ? 'double' : 'single';
  const pageCount = Math.max(1, Math.min(1000, Number(payload.pageCount) || savedFiles.length || 1));

  const unitRate =
    colorMode === 'color'
      ? Number(memoryState.settings.colorPrice || 10)
      : Number(memoryState.settings.bwPrice || 3);
  const estimatedPrice =
    payload.price !== undefined && Number(payload.price) >= 0
      ? Number(payload.price)
      : unitRate * copies * pageCount;

  const now = new Date().toISOString();
  const order = {
    id: crypto.randomUUID(),
    token,
    authCode,
    customerName: (payload.customerName || '').trim().slice(0, 60) || 'কাস্টমার',
    customerPhone: (payload.customerPhone || '').trim().slice(0, 25),
    copies,
    colorMode,
    paperSize,
    sides,
    pageCount,
    price: estimatedPrice,
    notes: (payload.notes || '').trim().slice(0, 300),
    status: 'pending',
    files: savedFiles,
    createdAt: now,
    updatedAt: now,
    expiresAt: null,
  };

  memoryState.orders.unshift(order);
  if (memoryState.orders.length > 150) {
    const trimmed = memoryState.orders.splice(150);
    for (const old of trimmed) {
      await deleteStoredFiles(old.files);
    }
  }

  await persistState();
  return order;
}

export async function getOrderByTokenOrId(tokenOrId) {
  await cleanupExpiredOrders();
  const needle = String(tokenOrId || '').trim().toUpperCase();
  return (
    memoryState.orders.find(
      (o) => o.id === tokenOrId || o.token.toUpperCase() === needle
    ) || null
  );
}

export async function updateOrder(orderId, patch) {
  await loadState();
  rolloverDayIfNeeded();
  const idx = memoryState.orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return null;

  const current = memoryState.orders[idx];
  const prevStatus = current.status;
  const next = { ...current, updatedAt: new Date().toISOString() };

  if (patch.price !== undefined) {
    const p = Number(patch.price);
    if (Number.isFinite(p) && p >= 0 && p <= 100000) {
      next.price = p;
    }
  }
  if (patch.copies !== undefined) {
    const c = Number(patch.copies);
    if (Number.isFinite(c) && c >= 1 && c <= 500) {
      next.copies = c;
    }
  }
  if (
    patch.status &&
    ['pending', 'printing', 'ready', 'picked_up', 'cancelled'].includes(patch.status)
  ) {
    next.status = patch.status;
    const mins = Number(memoryState.settings.autoDeleteMinutes || 0);
    if (['ready', 'picked_up', 'cancelled'].includes(patch.status) && mins > 0) {
      next.expiresAt = new Date(Date.now() + mins * 60 * 1000).toISOString();
    } else if (['pending', 'printing'].includes(patch.status)) {
      next.expiresAt = null;
    }

    // Track daily revenue/count when transitioning into picked_up so cleared orders keep daily totals
    if (prevStatus !== 'picked_up' && patch.status === 'picked_up') {
      memoryState.dailyCompletedCount += 1;
      memoryState.dailyCompletedRevenue += Number(next.price) || 0;
    }
  }

  memoryState.orders[idx] = next;
  await persistState();
  return next;
}

export async function deleteOrder(orderId) {
  await loadState();
  const idx = memoryState.orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return false;
  const [removed] = memoryState.orders.splice(idx, 1);
  await deleteStoredFiles(removed.files);
  await persistState();
  return true;
}

export async function clearCompletedOrders() {
  await loadState();
  const keep = [];
  let cleared = 0;
  for (const order of memoryState.orders) {
    if (['ready', 'picked_up', 'cancelled'].includes(order.status)) {
      await deleteStoredFiles(order.files);
      cleared += 1;
    } else {
      keep.push(order);
    }
  }
  memoryState.orders = keep;
  await persistState();
  return cleared;
}
