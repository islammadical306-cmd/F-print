import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { del as blobDel, get as blobGet, put as blobPut } from '@vercel/blob';

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR =
  process.env.DATA_DIR ||
  (IS_VERCEL ? '/tmp/f-print-data' : path.join(process.cwd(), 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const ASSET_DIR = path.join(DATA_DIR, 'shop-assets');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

const USE_BLOB = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const BLOB_STATE_PATH = 'fprint/state.json';

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const USE_UPSTASH = Boolean(UPSTASH_URL && UPSTASH_TOKEN);

export const DEFAULT_RATES = {
  bwA4: 15,
  colorA4: 20,
  legalSheet: 3,
  a3Sheet: 15,
  photoStudioActive: true,
  photoStudio: {
    passport4: 30,
    passport8: 50,
    stamp4: 20,
    photo4R: 20,
    a4PhotoSheet: 60,
  },
  bindingActive: true,
  binding: {
    spiral: 30,
    tape: 20,
    hardcover: 300,
  },
  editFeeActive: true,
  baseEditFee: 30,
  bulkDiscountActive: true,
  bulkDiscount: {
    tier1MinPages: 50,
    tier1Percent: 10,
    tier2MinPages: 100,
    tier2Percent: 15,
  },
};

export const DEFAULT_PAYMENTS = {
  cashActive: true,
  bkashActive: true,
  bkashNumber: '',
  bkashType: 'Personal',
  nagadActive: true,
  nagadNumber: '',
  nagadType: 'Personal',
  paymentNote: 'প্রিন্ট অর্ডার পাঠানোর পর অনলাইন (bKash/Nagad) অথবা সরাসরি দোকানে ক্যাশ পেমেন্ট করুন।',
};

const DEFAULT_SETTINGS = {
  shopName: 'ইসলাম মেডিকেল এন্ড ই-সেন্টার',
  tagline: 'প্রিন্ট ও ডিজিটাল সার্ভিস',
  phone: '',
  address: '',
  hours: 'সকাল ৮:০০ - রাত ১০:০০',
  isOpen: true,
  autoDeleteMinutes: 15,
  bwPrice: 15,
  colorPrice: 20,
  soundEnabled: true,
  publicBaseUrl: '',
  verificationStatus: 'PENDING VERIFICATION',
  ownerName: '',
  ownerNidNumber: '',
  tradeLicenseNumber: '',
  shopLogoUrl: '',
  shopBannerUrl: '',
  tradeLicenseScanUrl: '',
  ownerNidFrontUrl: '',
  ownerNidBackUrl: '',
  rates: structuredClone(DEFAULT_RATES),
  payments: structuredClone(DEFAULT_PAYMENTS),
};

let memoryState = {
  settings: structuredClone(DEFAULT_SETTINGS),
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

function mergeSettings(raw = {}) {
  const r = raw.rates || {};
  const p = raw.payments || {};
  const merged = {
    ...structuredClone(DEFAULT_SETTINGS),
    ...raw,
    rates: {
      ...structuredClone(DEFAULT_RATES),
      ...r,
      photoStudio: { ...DEFAULT_RATES.photoStudio, ...(r.photoStudio || {}) },
      binding: { ...DEFAULT_RATES.binding, ...(r.binding || {}) },
      bulkDiscount: { ...DEFAULT_RATES.bulkDiscount, ...(r.bulkDiscount || {}) },
    },
    payments: {
      ...structuredClone(DEFAULT_PAYMENTS),
      ...p,
    },
  };
  merged.bwPrice = Number(merged.rates.bwA4) || 15;
  merged.colorPrice = Number(merged.rates.colorA4) || 20;
  return merged;
}

async function ensureDirs() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.mkdir(ASSET_DIR, { recursive: true });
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
  if (!res.ok) throw new Error(`Upstash error: ${res.status}`);
  const data = await res.json();
  return data.result;
}

async function readBlobBuffer(pathname) {
  try {
    const result = await blobGet(pathname, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    const ab = await new Response(result.stream).arrayBuffer();
    return { buffer: Buffer.from(ab), contentType: result.blob?.contentType || 'application/octet-stream' };
  } catch {
    return null;
  }
}

async function loadState() {
  if (initialized && !USE_BLOB && !USE_UPSTASH) return memoryState;
  await ensureDirs();

  if (USE_BLOB) {
    try {
      const res = await readBlobBuffer(BLOB_STATE_PATH);
      if (res) {
        const parsed = JSON.parse(res.buffer.toString('utf8'));
        memoryState = {
          ...memoryState,
          ...parsed,
          settings: mergeSettings(parsed.settings),
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        };
      }
      initialized = true;
      return memoryState;
    } catch {
      // Fallback to Upstash or local file
    }
  }

  if (USE_UPSTASH) {
    try {
      const raw = await upstashCmd(['GET', 'fprint:state']);
      if (raw) {
        const parsed = JSON.parse(raw);
        memoryState = {
          ...memoryState,
          ...parsed,
          settings: mergeSettings(parsed.settings),
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        };
      }
      initialized = true;
      return memoryState;
    } catch {
      // Fallback to local state file
    }
  }

  try {
    const raw = await fs.readFile(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    memoryState = {
      ...memoryState,
      ...parsed,
      settings: mergeSettings(parsed.settings),
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    };
  } catch {
    // First boot
  }

  initialized = true;
  return memoryState;
}

function persistState() {
  writeQueue = writeQueue.then(async () => {
    await ensureDirs();
    const payload = JSON.stringify(memoryState, null, 2);
    if (USE_BLOB) {
      await blobPut(BLOB_STATE_PATH, payload, {
        access: 'private',
        allowOverwrite: true,
        contentType: 'application/json',
      });
    }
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
  const blobPaths = [];
  for (const f of files) {
    if (f.blobPathname) {
      blobPaths.push(f.blobPathname);
    }
    if (USE_UPSTASH) {
      upstashCmd(['DEL', `fprint:file:${f.id}`]).catch(() => {});
    }
    if (f.storedName) {
      const target = path.join(UPLOAD_DIR, path.basename(f.storedName));
      await fs.unlink(target).catch(() => {});
    }
  }
  if (USE_BLOB && blobPaths.length > 0) {
    await blobDel(blobPaths).catch(() => {});
  }
}

export function computeOrderBreakdown(settings, input = {}) {
  const rates = settings?.rates || DEFAULT_RATES;
  const copies = Math.max(1, Math.min(500, Number(input.copies) || 1));
  const pageCount = Math.max(1, Math.min(2000, Number(input.pageCount) || 1));
  const fileCount = Math.max(1, Number(input.fileCount) || 1);
  const serviceType =
    input.serviceType === 'photo_studio' && rates.photoStudioActive
      ? 'photo_studio'
      : 'normal';

  let printSubtotal = 0;
  let discountPercent = 0;
  let discountAmount = 0;

  if (serviceType === 'photo_studio') {
    const pkg = input.studioPackage || 'passport4';
    const pkgRate = Number(rates.photoStudio?.[pkg] ?? 30);
    printSubtotal = pkgRate * copies;
  } else {
    const paper = input.paperSize || 'A4';
    const color = input.colorMode === 'color';
    let unit = color ? Number(rates.colorA4) : Number(rates.bwA4);
    if (paper === 'Legal') unit = Number(rates.legalSheet);
    if (paper === 'A3') unit = Number(rates.a3Sheet);
    const totalPages = copies * pageCount;
    printSubtotal = unit * totalPages;

    if (rates.bulkDiscountActive) {
      const bd = rates.bulkDiscount || DEFAULT_RATES.bulkDiscount;
      if (totalPages >= Number(bd.tier2MinPages || 100)) {
        discountPercent = Number(bd.tier2Percent || 0);
      } else if (totalPages >= Number(bd.tier1MinPages || 50)) {
        discountPercent = Number(bd.tier1Percent || 0);
      }
      discountAmount = Math.round((printSubtotal * discountPercent) / 100);
    }
  }

  let bindingFee = 0;
  if (rates.bindingActive && input.bindingType && input.bindingType !== 'none') {
    bindingFee = Number(rates.binding?.[input.bindingType] || 0);
  }

  let editFee = 0;
  const editAndPrint = Boolean(input.editAndPrint) && Boolean(rates.editFeeActive);
  if (editAndPrint) {
    editFee = Number(rates.baseEditFee || 0) * fileCount;
  }

  const total = Math.max(0, printSubtotal - discountAmount + bindingFee + editFee);
  return {
    serviceType,
    printSubtotal,
    discountPercent,
    discountAmount,
    bindingFee,
    editFee,
    total,
  };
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
    settings: mergeSettings(memoryState.settings),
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
      persistentStorage: USE_BLOB || USE_UPSTASH || !IS_VERCEL,
      useBlobClientUpload: USE_BLOB,
      maxUploadMb: USE_BLOB ? 25 : IS_VERCEL ? 4 : Number(process.env.MAX_FILE_SIZE_MB || 25),
    },
  };
}

function numInRange(val, fallback, min = 0, max = 100000) {
  const n = Number(val);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

export async function updateSettings(patch) {
  await loadState();
  const next = mergeSettings(memoryState.settings);

  const strFields = [
    ['shopName', 80, true],
    ['tagline', 80, false],
    ['phone', 30, false],
    ['address', 160, false],
    ['hours', 100, false],
    ['publicBaseUrl', 200, false],
    ['ownerName', 80, false],
    ['ownerNidNumber', 40, false],
    ['tradeLicenseNumber', 60, false],
  ];
  for (const [k, maxLen, nonEmpty] of strFields) {
    if (typeof patch[k] === 'string') {
      const val = patch[k].trim().slice(0, maxLen);
      if (!nonEmpty || val) next[k] = val;
    }
  }

  if (typeof patch.isOpen === 'boolean') next.isOpen = patch.isOpen;
  if (typeof patch.soundEnabled === 'boolean') next.soundEnabled = patch.soundEnabled;

  if (patch.autoDeleteMinutes !== undefined) {
    const mins = Number(patch.autoDeleteMinutes);
    if ([0, 15, 30, 60, 120].includes(mins)) next.autoDeleteMinutes = mins;
  }

  if (
    ['PENDING VERIFICATION', 'SUBMITTED', 'VERIFIED'].includes(patch.verificationStatus)
  ) {
    next.verificationStatus = patch.verificationStatus;
  }

  if (patch.rates && typeof patch.rates === 'object') {
    const r = patch.rates;
    next.rates.bwA4 = numInRange(r.bwA4, next.rates.bwA4);
    next.rates.colorA4 = numInRange(r.colorA4, next.rates.colorA4);
    next.rates.legalSheet = numInRange(r.legalSheet, next.rates.legalSheet);
    next.rates.a3Sheet = numInRange(r.a3Sheet, next.rates.a3Sheet);
    if (typeof r.photoStudioActive === 'boolean') {
      next.rates.photoStudioActive = r.photoStudioActive;
    }
    if (r.photoStudio && typeof r.photoStudio === 'object') {
      for (const k of ['passport4', 'passport8', 'stamp4', 'photo4R', 'a4PhotoSheet']) {
        next.rates.photoStudio[k] = numInRange(r.photoStudio[k], next.rates.photoStudio[k]);
      }
    }
    if (typeof r.bindingActive === 'boolean') {
      next.rates.bindingActive = r.bindingActive;
    }
    if (r.binding && typeof r.binding === 'object') {
      for (const k of ['spiral', 'tape', 'hardcover']) {
        next.rates.binding[k] = numInRange(r.binding[k], next.rates.binding[k]);
      }
    }
    if (typeof r.editFeeActive === 'boolean') {
      next.rates.editFeeActive = r.editFeeActive;
    }
    next.rates.baseEditFee = numInRange(r.baseEditFee, next.rates.baseEditFee);
    if (typeof r.bulkDiscountActive === 'boolean') {
      next.rates.bulkDiscountActive = r.bulkDiscountActive;
    }
    if (r.bulkDiscount && typeof r.bulkDiscount === 'object') {
      next.rates.bulkDiscount.tier1MinPages = numInRange(
        r.bulkDiscount.tier1MinPages,
        next.rates.bulkDiscount.tier1MinPages,
        1,
        10000
      );
      next.rates.bulkDiscount.tier1Percent = numInRange(
        r.bulkDiscount.tier1Percent,
        next.rates.bulkDiscount.tier1Percent,
        0,
        90
      );
      next.rates.bulkDiscount.tier2MinPages = numInRange(
        r.bulkDiscount.tier2MinPages,
        next.rates.bulkDiscount.tier2MinPages,
        1,
        10000
      );
      next.rates.bulkDiscount.tier2Percent = numInRange(
        r.bulkDiscount.tier2Percent,
        next.rates.bulkDiscount.tier2Percent,
        0,
        90
      );
    }
  }

  if (patch.bwPrice !== undefined) next.rates.bwA4 = numInRange(patch.bwPrice, next.rates.bwA4);
  if (patch.colorPrice !== undefined) next.rates.colorA4 = numInRange(patch.colorPrice, next.rates.colorA4);
  next.bwPrice = next.rates.bwA4;
  next.colorPrice = next.rates.colorA4;

  if (patch.payments && typeof patch.payments === 'object') {
    const p = patch.payments;
    if (typeof p.cashActive === 'boolean') next.payments.cashActive = p.cashActive;
    if (typeof p.bkashActive === 'boolean') next.payments.bkashActive = p.bkashActive;
    if (typeof p.bkashNumber === 'string') next.payments.bkashNumber = p.bkashNumber.trim().slice(0, 25);
    if (['Personal', 'Merchant', 'Agent'].includes(p.bkashType)) next.payments.bkashType = p.bkashType;
    if (typeof p.nagadActive === 'boolean') next.payments.nagadActive = p.nagadActive;
    if (typeof p.nagadNumber === 'string') next.payments.nagadNumber = p.nagadNumber.trim().slice(0, 25);
    if (['Personal', 'Merchant', 'Agent'].includes(p.nagadType)) next.payments.nagadType = p.nagadType;
    if (typeof p.paymentNote === 'string') next.payments.paymentNote = p.paymentNote.trim().slice(0, 220);
  }

  memoryState.settings = next;
  await persistState();
  return mergeSettings(next);
}

const ALLOWED_ASSET_FIELDS = new Set([
  'shopLogoUrl',
  'shopBannerUrl',
  'tradeLicenseScanUrl',
  'ownerNidFrontUrl',
  'ownerNidBackUrl',
]);

export async function saveShopAsset(field, fileObj) {
  await loadState();
  if (!ALLOWED_ASSET_FIELDS.has(field)) {
    throw new Error('অবৈধ ডকুমেন্ট ফিল্ড।');
  }
  await ensureDirs();
  const safeExt =
    path
      .extname(fileObj.originalname || '.png')
      .replace(/[^a-zA-Z0-9.]/g, '')
      .slice(0, 10) || '.png';
  const storedName = `${field}-${Date.now()}${safeExt}`;
  const fullPath = path.join(ASSET_DIR, storedName);
  await fs.writeFile(fullPath, fileObj.buffer);

  if (USE_BLOB) {
    await blobPut(`fprint/assets/${storedName}`, fileObj.buffer, {
      access: 'private',
      allowOverwrite: true,
      contentType: fileObj.mimetype || 'image/png',
    });
  }

  if (USE_UPSTASH && fileObj.buffer.length <= 3 * 1024 * 1024) {
    try {
      await upstashCmd([
        'SET',
        `fprint:asset:${storedName}`,
        JSON.stringify({
          mimeType: fileObj.mimetype || 'image/png',
          b64: fileObj.buffer.toString('base64'),
        }),
      ]);
    } catch {
      // Disk copy already saved
    }
  }

  const assetUrl = `/api/shop/assets/${storedName}`;
  memoryState.settings[field] = assetUrl;
  if (
    memoryState.settings.verificationStatus === 'PENDING VERIFICATION' &&
    memoryState.settings.tradeLicenseScanUrl &&
    memoryState.settings.ownerNidFrontUrl &&
    memoryState.settings.ownerNidBackUrl
  ) {
    memoryState.settings.verificationStatus = 'SUBMITTED';
  }
  await persistState();
  return { settings: mergeSettings(memoryState.settings), assetUrl };
}

export async function readShopAsset(filename) {
  const safeName = path.basename(filename || '');
  const fullPath = path.join(ASSET_DIR, safeName);
  if (fsSync.existsSync(fullPath)) {
    const buffer = await fs.readFile(fullPath);
    const ext = path.extname(safeName).toLowerCase();
    const mimeType =
      ext === '.pdf'
        ? 'application/pdf'
        : ext === '.png'
        ? 'image/png'
        : ext === '.webp'
        ? 'image/webp'
        : 'image/jpeg';
    return { buffer, mimeType };
  }
  if (USE_BLOB) {
    const res = await readBlobBuffer(`fprint/assets/${safeName}`);
    if (res) {
      return { buffer: res.buffer, mimeType: res.contentType };
    }
  }
  if (USE_UPSTASH) {
    try {
      const raw = await upstashCmd(['GET', `fprint:asset:${safeName}`]);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { buffer: Buffer.from(parsed.b64, 'base64'), mimeType: parsed.mimeType };
      }
    } catch {
      // Ignore
    }
  }
  return null;
}

export async function saveUploadedFile(fileObj) {
  await ensureDirs();
  if (fileObj.blobPathname) {
    const orig = fileObj.originalName || path.basename(fileObj.blobPathname);
    return {
      id: fileObj.id || crypto.randomUUID(),
      originalName: orig,
      mimeType: fileObj.mimeType || 'application/octet-stream',
      size: Number(fileObj.size) || 0,
      storedName: path.basename(fileObj.blobPathname),
      blobPathname: fileObj.blobPathname,
      ext: path.extname(orig).toLowerCase(),
      deletedFromServer: false,
    };
  }

  const id = crypto.randomUUID();
  const safeExt = path.extname(fileObj.originalname || '').replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10);
  const storedName = `${id}${safeExt}`;
  const fullPath = path.join(UPLOAD_DIR, storedName);
  let blobPathname = '';

  await fs.writeFile(fullPath, fileObj.buffer);

  if (USE_BLOB) {
    const res = await blobPut(`fprint/uploads/${storedName}`, fileObj.buffer, {
      access: 'private',
      allowOverwrite: true,
      contentType: fileObj.mimetype || 'application/octet-stream',
    });
    blobPathname = res.pathname;
  }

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
    blobPathname,
    ext: safeExt.toLowerCase(),
    deletedFromServer: false,
  };
}

export async function readOrderFile(orderId, fileId) {
  await loadState();
  const order = memoryState.orders.find((o) => o.id === orderId);
  if (!order) return null;
  const fileMeta = order.files.find((f) => f.id === fileId);
  if (!fileMeta) return null;

  const fullPath = path.join(UPLOAD_DIR, path.basename(fileMeta.storedName || ''));
  if (fileMeta.storedName && fsSync.existsSync(fullPath)) {
    const buffer = await fs.readFile(fullPath);
    return { meta: fileMeta, buffer };
  }

  if (USE_BLOB && fileMeta.blobPathname) {
    const res = await readBlobBuffer(fileMeta.blobPathname);
    if (res) {
      return { meta: fileMeta, buffer: res.buffer };
    }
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

export async function purgeOrderFile(orderId, fileId) {
  await loadState();
  const order = memoryState.orders.find((o) => o.id === orderId);
  if (!order) return false;
  const fileMeta = order.files.find((f) => f.id === fileId);
  if (!fileMeta) return false;
  await deleteStoredFiles([fileMeta]);
  fileMeta.deletedFromServer = true;
  await persistState();
  return true;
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

  const copies = Math.max(1, Math.min(500, Number(payload.copies) || 1));
  const colorMode = payload.colorMode === 'color' ? 'color' : 'bw';
  const paperSize = ['A4', 'Legal', 'A3', 'Photo'].includes(payload.paperSize)
    ? payload.paperSize
    : 'A4';
  const sides = payload.sides === 'double' ? 'double' : 'single';
  const pageCount = Math.max(1, Math.min(2000, Number(payload.pageCount) || savedFiles.length || 1));
  const editAndPrint = payload.editAndPrint === true || payload.editAndPrint === 'true';
  const bindingType = ['none', 'spiral', 'tape', 'hardcover'].includes(payload.bindingType)
    ? payload.bindingType
    : 'none';
  const serviceType = payload.serviceType === 'photo_studio' ? 'photo_studio' : 'normal';
  const studioPackage = payload.studioPackage || 'passport4';

  const breakdown = computeOrderBreakdown(memoryState.settings, {
    copies,
    pageCount,
    fileCount: savedFiles.length,
    colorMode,
    paperSize,
    serviceType,
    studioPackage,
    bindingType,
    editAndPrint,
  });

  const estimatedPrice =
    payload.price !== undefined && Number(payload.price) >= 0
      ? Number(payload.price)
      : breakdown.total;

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
    serviceType,
    studioPackage,
    bindingType,
    editAndPrint,
    paymentMethod: ['cash', 'bkash', 'nagad'].includes(payload.paymentMethod)
      ? payload.paymentMethod
      : 'cash',
    paymentTrxId: (payload.paymentTrxId || '').trim().slice(0, 40),
    paymentStatus: payload.paymentTrxId ? 'verifying' : 'unpaid',
    breakdown,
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
    if (Number.isFinite(p) && p >= 0 && p <= 100000) next.price = p;
  }
  if (patch.copies !== undefined) {
    const c = Number(patch.copies);
    if (Number.isFinite(c) && c >= 1 && c <= 500) next.copies = c;
  }
  if (['unpaid', 'verifying', 'paid'].includes(patch.paymentStatus)) {
    next.paymentStatus = patch.paymentStatus;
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

    if (prevStatus !== 'picked_up' && patch.status === 'picked_up') {
      memoryState.dailyCompletedCount += 1;
      memoryState.dailyCompletedRevenue += Number(next.price) || 0;
    }

    if (['picked_up', 'cancelled'].includes(patch.status) && next.files?.length) {
      await deleteStoredFiles(next.files);
      next.files = next.files.map((f) => ({ ...f, deletedFromServer: true }));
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
