import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import imageCompression from 'browser-image-compression';
import mammoth from 'mammoth';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export const CATEGORIES = [
  'সব টুলস',
  'PDF সাজানো',
  'অপটিমাইজ',
  'কনভার্ট',
  'এডিট',
  'ছবি স্টুডিও',
  'প্রিন্ট শপ',
];

export const TOOLS = [
  ['PDF মার্জ', 'একাধিক PDF ও ছবি একটি ফাইলে যুক্ত করুন', 'merge', 'PDF সাজানো'],
  ['PDF ভাগ করা', 'পৃষ্ঠা রেঞ্জ অনুযায়ী আলাদা PDF বানান', 'split', 'PDF সাজানো'],
  ['পৃষ্ঠা সাজানো', 'পৃষ্ঠা আগে-পিছে, ঘোরানো ও মুছুন', 'organize', 'PDF সাজানো'],
  ['PDF ঘোরানো', 'সব পৃষ্ঠা ৯০°/১৮০°/২৭০° ঘোরান', 'rotate', 'PDF সাজানো'],
  ['পৃষ্ঠা মুছুন', 'নির্দিষ্ট পৃষ্ঠা বাদ দিন', 'delete', 'PDF সাজানো'],
  ['PDF কম্প্রেস', 'প্রিন্টের জন্য PDF সাইজ কমান', 'compress', 'অপটিমাইজ'],
  ['ছবি থেকে PDF', 'JPG/PNG/WEBP থেকে A4 PDF তৈরি', 'imgpdf', 'কনভার্ট'],
  ['PDF থেকে ছবি', 'PDF-এর প্রতিটি পাতা PNG হিসেবে বের করুন', 'pdfimg', 'কনভার্ট'],
  ['ওয়ার্ড থেকে PDF', 'DOCX ফাইল প্রিন্ট ও PDF রূপান্তর', 'wordpdf', 'কনভার্ট'],
  ['ছবি কনভার্টার ও রিসাইজ', 'ছবি রিসাইজ, কম্প্রেস ও ফরম্যাট বদলান', 'resize', 'কনভার্ট'],
  ['পৃষ্ঠা নম্বর যোগ', 'PDF-এ পৃষ্ঠা নম্বর বসান', 'pagenum', 'এডিট'],
  ['ওয়াটারমার্ক যোগ', 'দোকানের নাম বা DRAFT বসান', 'watermark', 'এডিট'],
  ['স্লাইড হ্যান্ডআউট', 'এক A4 পাতায় ২/৪/৬টি পাতা বসান', 'handout', 'প্রিন্ট শপ'],
  ['স্মার্ট ডক ও ID স্ক্যানার', 'ডকুমেন্ট ছবি পরিষ্কার করে PDF বানান', 'scanner', 'ছবি স্টুডিও'],
  ['এনআইডি / ID কার্ড A4', 'সামনে-পেছনে A4 পাতায় প্রিন্ট সাজান', 'nid', 'প্রিন্ট শপ'],
  ['১-ক্লিক স্টুডিও ফটো এক্সপ্রেস', 'পাসপোর্ট মাপে ক্রপ ও উজ্জ্বল ছবি', 'studio', 'ছবি স্টুডিও'],
  ['দেশভিত্তিক পাসপোর্ট ও ভিসা ছবি', 'BD / Schengen / USA / Stamp মাপ', 'passport', 'ছবি স্টুডিও'],
  ['প্রিন্টের জন্য ছবি ডুপ্লিকেটর', 'এক A4 পাতায় একাধিক কপি শিট বানান', 'duplicate', 'প্রিন্ট শপ'],
  ['ব্যাকগ্রাউন্ড রিমুভার', 'ছবির একরঙা ব্যাকগ্রাউন্ড স্বচ্ছ (PNG) করুন', 'bgremove', 'ছবি স্টুডিও'],
  ['ছবি সোজা ও পার্সপেক্টিভ ফিক্স', 'বাঁকা-তেরা ছবি বা ডকুমেন্ট সোজা ও ক্রপ করুন', 'straighten', 'ছবি স্টুডিও'],
  ['সাদাকালো ফটোকপি ক্লিনার', 'ছবিকে পরিষ্কার সাদা-কালো প্রিন্ট করুন', 'clean', 'ছবি স্টুডিও'],
  ['ফটো এনহ্যান্সার ও শার্পনার', 'ছবি উজ্জ্বল ও স্পষ্ট করুন', 'enhance', 'ছবি স্টুডিও'],
  ['সিগনেচার বিল্ডার ও ক্লিনার', 'স্বাক্ষর আঁকুন বা সাদা ব্যাকগ্রাউন্ড মুছুন', 'signature', 'ছবি স্টুডিও'],
];

export const PASSPORT_PRESETS = {
  bd: { label: 'বাংলাদেশ পাসপোর্ট (45×55 mm)', wMm: 45, hMm: 55 },
  schengen: { label: 'শেনজেন / ইউরোপ (35×45 mm)', wMm: 35, hMm: 45 },
  usa: { label: 'USA / ভারত ভিসা (51×51 mm)', wMm: 51, hMm: 51 },
  stamp: { label: 'স্ট্যাম্প সাইজ (20×25 mm)', wMm: 20, hMm: 25 },
};

export function parsePages(spec, maxPages) {
  const ids = [];
  String(spec || '')
    .split(',')
    .forEach((part) => {
      const trimmed = part.trim();
      if (!trimmed) return;
      const [aStr, bStr] = trimmed.split('-');
      const a = Number(aStr);
      const b = bStr !== undefined ? Number(bStr) : undefined;
      if (!Number.isInteger(a) || a < 1) return;
      if (b !== undefined && Number.isInteger(b)) {
        const start = Math.min(a, b);
        const end = Math.max(a, b);
        for (let i = start; i <= end; i += 1) {
          if (i >= 1 && i <= maxPages) ids.push(i - 1);
        }
      } else if (a <= maxPages) {
        ids.push(a - 1);
      }
    });
  return [...new Set(ids)];
}

function loadBrowserImage(src) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ছবি লোড করা যায়নি।'));
    img.src = src;
  });
}

async function fileToCanvasImage(file) {
  const url = URL.createObjectURL(file);
  try {
    return await loadBrowserImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBytes(canvas, mime = 'image/jpeg', quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('ছবি এনকোড করা যায়নি।'));
          return;
        }
        resolve({
          bytes: await blob.arrayBuffer(),
          mime,
        });
      },
      mime,
      quality
    );
  });
}

async function embedAnyImageInPdf(pdf, file) {
  if (file.type === 'image/png') {
    return pdf.embedPng(await file.arrayBuffer());
  }
  if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
    return pdf.embedJpg(await file.arrayBuffer());
  }
  // Normalize WEBP, BMP, GIF, etc. via canvas into PNG/JPEG
  const img = await fileToCanvasImage(file);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  const { bytes } = await canvasToBytes(canvas, 'image/jpeg', 0.92);
  return pdf.embedJpg(bytes);
}

export async function renderPdfThumbnails(file, maxPages = 40) {
  const bytes = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const count = Math.min(pdf.numPages, maxPages);
  const thumbs = [];

  for (let i = 1; i <= count; i += 1) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 0.35 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport }).promise;
    thumbs.push({
      pageIndex: i - 1,
      pageNumber: i,
      rotation: 0,
      thumbUrl: canvas.toDataURL('image/jpeg', 0.7),
    });
  }
  return { totalPages: pdf.numPages, thumbs };
}

function cropImageToAspect(img, targetW, targetH, filter = 'none') {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.filter = filter;

  const srcRatio = img.width / img.height;
  const dstRatio = targetW / targetH;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (srcRatio > dstRatio) {
    sw = img.height * dstRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / dstRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
  return canvas;
}

function applyThresholdScan(ctx, width, height, threshold = 155) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = lum > threshold ? 255 : Math.max(0, Math.round(lum * 0.55));
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
  }
  ctx.putImageData(imgData, 0, 0);
}

function removeUniformBackground(ctx, width, height, tolerance = 38) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  // Sample 4 corners to estimate background color
  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4,
  ];
  let br = 0;
  let bg = 0;
  let bb = 0;
  for (const idx of corners) {
    br += d[idx];
    bg += d[idx + 1];
    bb += d[idx + 2];
  }
  br /= corners.length;
  bg /= corners.length;
  bb /= corners.length;

  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.sqrt(
      (d[i] - br) ** 2 + (d[i + 1] - bg) ** 2 + (d[i + 2] - bb) ** 2
    );
    if (dist < tolerance) {
      d[i + 3] = 0;
    } else if (dist < tolerance + 20) {
      d[i + 3] = Math.round(((dist - tolerance) / 20) * 255);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

function solveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let maxRow = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-10) throw new Error('কোণাগুলো সঠিক অবস্থানে দিন।');
    for (let j = col; j <= n; j += 1) M[col][j] /= pivot;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j += 1) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

function computeHomography(dstPts, srcPts) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i += 1) {
    const [u, v] = dstPts[i];
    const [x, y] = srcPts[i];
    A.push([u, v, 1, 0, 0, 0, -x * u, -x * v]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -y * u, -y * v]);
    b.push(y);
  }
  return solveLinearSystem(A, b);
}

export async function straightenImageToCanvas(file, opts = {}) {
  const img = await fileToCanvasImage(file);
  const {
    mode = 'rotate',
    fineAngle = 0,
    baseRotation = 0,
    flipH = false,
    flipV = false,
    bwClean = false,
    threshold = 152,
    corners = null, // [{x,y}, {x,y}, {x,y}, {x,y}] normalized 0..1: TL, TR, BR, BL
  } = opts;

  // Step 1: Draw original image to source canvas (capped at 1800px for speed & quality)
  const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
  const sw = Math.max(1, Math.round(img.width * scale));
  const sh = Math.max(1, Math.round(img.height * scale));
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = sw;
  srcCanvas.height = sh;
  const sctx = srcCanvas.getContext('2d');
  sctx.fillStyle = '#ffffff';
  sctx.fillRect(0, 0, sw, sh);
  sctx.drawImage(img, 0, 0, sw, sh);

  let outCanvas;

  if (mode === 'perspective' && Array.isArray(corners) && corners.length === 4) {
    const pts = corners.map((c) => [c.x * sw, c.y * sh]);
    const wTop = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
    const wBot = Math.hypot(pts[2][0] - pts[3][0], pts[2][1] - pts[3][1]);
    const hLeft = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]);
    const hRight = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
    let outW = Math.max(80, Math.round(Math.max(wTop, wBot)));
    let outH = Math.max(80, Math.round(Math.max(hLeft, hRight)));
    const outScale = Math.min(1, 1600 / Math.max(outW, outH));
    outW = Math.round(outW * outScale);
    outH = Math.round(outH * outScale);

    const h = computeHomography(
      [
        [0, 0],
        [outW - 1, 0],
        [outW - 1, outH - 1],
        [0, outH - 1],
      ],
      pts
    );

    const srcData = sctx.getImageData(0, 0, sw, sh).data;
    outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const octx = outCanvas.getContext('2d');
    const dstImg = octx.createImageData(outW, outH);
    const dst = dstImg.data;

    for (let v = 0; v < outH; v += 1) {
      for (let u = 0; u < outW; u += 1) {
        const denom = h[6] * u + h[7] * v + 1;
        const x = (h[0] * u + h[1] * v + h[2]) / denom;
        const y = (h[3] * u + h[4] * v + h[5]) / denom;
        const di = (v * outW + u) * 4;

        if (x >= 0 && x < sw - 1 && y >= 0 && y < sh - 1) {
          const x0 = Math.floor(x);
          const y0 = Math.floor(y);
          const dx = x - x0;
          const dy = y - y0;
          const i00 = (y0 * sw + x0) * 4;
          const i10 = i00 + 4;
          const i01 = i00 + sw * 4;
          const i11 = i01 + 4;
          for (let c = 0; c < 3; c += 1) {
            dst[di + c] = Math.round(
              srcData[i00 + c] * (1 - dx) * (1 - dy) +
                srcData[i10 + c] * dx * (1 - dy) +
                srcData[i01 + c] * (1 - dx) * dy +
                srcData[i11 + c] * dx * dy
            );
          }
          dst[di + 3] = 255;
        } else {
          dst[di] = 255;
          dst[di + 1] = 255;
          dst[di + 2] = 255;
          dst[di + 3] = 255;
        }
      }
    }
    octx.putImageData(dstImg, 0, 0);
  } else {
    const totalDeg = (Number(baseRotation) || 0) + (Number(fineAngle) || 0);
    const rad = (totalDeg * Math.PI) / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    const outW = Math.max(1, Math.round(sw * absCos + sh * absSin));
    const outH = Math.max(1, Math.round(sw * absSin + sh * absCos));

    outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const octx = outCanvas.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, outW, outH);
    octx.translate(outW / 2, outH / 2);
    octx.rotate(rad);
    octx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    octx.drawImage(srcCanvas, -sw / 2, -sh / 2);
  }

  if (bwClean) {
    const octx = outCanvas.getContext('2d');
    applyThresholdScan(octx, outCanvas.width, outCanvas.height, Number(threshold) || 152);
  }

  return outCanvas;
}

export async function processToolFiles(toolId, files, opts = {}) {
  const outputs = [];
  const baseName = files[0]?.name ? files[0].name.replace(/\.[^.]+$/, '') : 'output';

  if (toolId === 'straighten') {
    const f = files[0];
    if (!f || !f.type.startsWith('image/')) {
      throw new Error('সোজা করার জন্য একটি ছবি ফাইল দিন।');
    }
    const canvas = await straightenImageToCanvas(f, opts);
    if (opts.exportPdf) {
      const { bytes } = await canvasToBytes(canvas, 'image/jpeg', 0.93);
      const pdf = await PDFDocument.create();
      const jpg = await pdf.embedJpg(bytes);
      const page = pdf.addPage([595.28, 841.89]);
      const sc = Math.min(555 / jpg.width, 801 / jpg.height);
      page.drawImage(jpg, {
        x: (595.28 - jpg.width * sc) / 2,
        y: (841.89 - jpg.height * sc) / 2,
        width: jpg.width * sc,
        height: jpg.height * sc,
      });
      outputs.push({
        name: `${baseName}-straightened.pdf`,
        bytes: await pdf.save(),
        type: 'application/pdf',
      });
    } else {
      const { bytes } = await canvasToBytes(canvas, 'image/jpeg', 0.94);
      outputs.push({
        name: `${baseName}-straightened.jpg`,
        bytes,
        type: 'image/jpeg',
      });
    }
    return { outputs };
  }

  if (toolId === 'merge' || toolId === 'imgpdf') {
    const pdf = await PDFDocument.create();
    for (const f of files) {
      if (f.type === 'application/pdf') {
        const src = await PDFDocument.load(await f.arrayBuffer());
        const pages = await pdf.copyPages(src, src.getPageIndices());
        pages.forEach((p) => pdf.addPage(p));
      } else if (f.type.startsWith('image/')) {
        const im = await embedAnyImageInPdf(pdf, f);
        const page = pdf.addPage([595.28, 841.89]);
        const scale = Math.min(555 / im.width, 801 / im.height);
        page.drawImage(im, {
          x: (595.28 - im.width * scale) / 2,
          y: (841.89 - im.height * scale) / 2,
          width: im.width * scale,
          height: im.height * scale,
        });
      }
    }
    if (pdf.getPageCount() === 0) {
      throw new Error('বৈধ PDF বা ছবি ফাইল দিন।');
    }
    outputs.push({
      name: `${toolId === 'merge' ? 'merged' : 'images'}.pdf`,
      bytes: await pdf.save(),
      type: 'application/pdf',
    });
    return { outputs };
  }

  if (['rotate', 'delete', 'split', 'pagenum', 'watermark'].includes(toolId)) {
    const f = files[0];
    if (f.type !== 'application/pdf') {
      throw new Error('এই টুলের জন্য PDF ফাইল নির্বাচন করুন।');
    }
    const doc = await PDFDocument.load(await f.arrayBuffer());
    const n = doc.getPageCount();

    if (toolId === 'split') {
      const indexes = parsePages(opts.range, n);
      if (!indexes.length) {
        throw new Error(`১ থেকে ${n}-এর মধ্যে বৈধ পৃষ্ঠা নম্বর লিখুন।`);
      }
      const part = await PDFDocument.create();
      const copied = await part.copyPages(doc, indexes);
      copied.forEach((p) => part.addPage(p));
      outputs.push({
        name: `${baseName}-split.pdf`,
        bytes: await part.save(),
        type: 'application/pdf',
      });
      return { outputs };
    }

    if (toolId === 'rotate') {
      const ang = Number(opts.angle) || 90;
      doc.getPages().forEach((p) => {
        p.setRotation(degrees((p.getRotation().angle + ang) % 360));
      });
    } else if (toolId === 'delete') {
      const indexes = parsePages(opts.range, n).sort((a, b) => b - a);
      if (!indexes.length) {
        throw new Error(`১ থেকে ${n}-এর মধ্যে বৈধ পৃষ্ঠা নম্বর লিখুন।`);
      }
      if (indexes.length >= n) {
        throw new Error('সব পৃষ্ঠা একসাথে মুছে ফেলা যাবে না।');
      }
      indexes.forEach((i) => doc.removePage(i));
    } else if (toolId === 'pagenum' || toolId === 'watermark') {
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const rawText = (opts.water || 'ISLAM MEDICAL PRINT').replace(/[^\x20-\x7E]/g, '') || 'PRINT';
      doc.getPages().forEach((p, i) => {
        const { width, height } = p.getSize();
        if (toolId === 'pagenum') {
          p.drawText(`${i + 1} / ${n}`, {
            x: width - 58,
            y: 18,
            size: 11,
            font,
            color: rgb(0.35, 0.35, 0.35),
            opacity: 0.75,
          });
        } else {
          p.drawText(rawText, {
            x: Math.max(40, width * 0.2),
            y: height * 0.48,
            size: 28,
            font,
            color: rgb(0.45, 0.45, 0.45),
            opacity: 0.24,
            rotate: degrees(32),
          });
        }
      });
    }

    outputs.push({
      name: `${baseName}-${toolId}.pdf`,
      bytes: await doc.save(),
      type: 'application/pdf',
    });
    return { outputs };
  }

  if (toolId === 'organize') {
    const f = files[0];
    if (f.type !== 'application/pdf') {
      throw new Error('পৃষ্ঠা সাজাতে একটি PDF ফাইল দিন।');
    }
    const orderList = opts.organizedPages || [];
    if (!orderList.length) {
      throw new Error('অন্তত একটি পৃষ্ঠা রাখতে হবে।');
    }
    const src = await PDFDocument.load(await f.arrayBuffer());
    const outPdf = await PDFDocument.create();
    const indices = orderList.map((item) => item.pageIndex);
    const copied = await outPdf.copyPages(src, indices);
    copied.forEach((page, i) => {
      const rot = orderList[i].rotation || 0;
      if (rot) {
        page.setRotation(degrees((page.getRotation().angle + rot) % 360));
      }
      outPdf.addPage(page);
    });
    outputs.push({
      name: `${baseName}-organized.pdf`,
      bytes: await outPdf.save(),
      type: 'application/pdf',
    });
    return { outputs };
  }

  if (toolId === 'compress') {
    const f = files[0];
    if (f.type === 'application/pdf') {
      const level = opts.compressLevel || 'balanced';
      if (level === 'light') {
        const doc = await PDFDocument.load(await f.arrayBuffer());
        outputs.push({
          name: `${baseName}-compressed.pdf`,
          bytes: await doc.save({ useObjectStreams: true }),
          type: 'application/pdf',
        });
        return { outputs };
      }
      const scale = level === 'strong' ? 1.15 : 1.5;
      const quality = level === 'strong' ? 0.55 : 0.72;
      const srcPdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      const outPdf = await PDFDocument.create();
      for (let i = 1; i <= srcPdf.numPages; i += 1) {
        const page = await srcPdf.getPage(i);
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const { bytes } = await canvasToBytes(canvas, 'image/jpeg', quality);
        const jpg = await outPdf.embedJpg(bytes);
        const origVp = page.getViewport({ scale: 1 });
        const outPage = outPdf.addPage([origVp.width, origVp.height]);
        outPage.drawImage(jpg, { x: 0, y: 0, width: origVp.width, height: origVp.height });
      }
      outputs.push({
        name: `${baseName}-compressed.pdf`,
        bytes: await outPdf.save({ useObjectStreams: true }),
        type: 'application/pdf',
      });
      return { outputs };
    }
    throw new Error('PDF কম্প্রেস টুলের জন্য PDF ফাইল দিন (ছবির জন্য ছবি রিসাইজ টুল ব্যবহার করুন)।');
  }

  if (toolId === 'pdfimg') {
    const f = files[0];
    if (f.type !== 'application/pdf') {
      throw new Error('এই টুলের জন্য PDF ফাইল নির্বাচন করুন।');
    }
    const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
    const limit = Math.min(pdf.numPages, 25);
    for (let i = 1; i <= limit; i += 1) {
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const { bytes } = await canvasToBytes(canvas, 'image/png', 1);
      outputs.push({
        name: `${baseName}-page-${i}.png`,
        bytes,
        type: 'image/png',
      });
    }
    return { outputs };
  }

  if (toolId === 'handout') {
    const f = files[0];
    if (f.type !== 'application/pdf') {
      throw new Error('হ্যান্ডআউট তৈরি করতে একটি PDF ফাইল দিন।');
    }
    const perPage = Number(opts.handoutPerPage) || 4;
    const src = await PDFDocument.load(await f.arrayBuffer());
    const outPdf = await PDFDocument.create();
    const embedded = await outPdf.embedPages(src.getPages());

    const cols = perPage === 2 ? 1 : 2;
    const rows = perPage === 2 ? 2 : perPage === 6 ? 3 : 2;
    const pageW = 595.28;
    const pageH = 841.89;
    const margin = 24;
    const gap = 14;
    const cellW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
    const cellH = (pageH - margin * 2 - gap * (rows - 1)) / rows;

    for (let i = 0; i < embedded.length; i += perPage) {
      const sheet = outPdf.addPage([pageW, pageH]);
      for (let slot = 0; slot < perPage && i + slot < embedded.length; slot += 1) {
        const ep = embedded[i + slot];
        const col = slot % cols;
        const row = Math.floor(slot / cols);
        const x0 = margin + col * (cellW + gap);
        const y0 = pageH - margin - (row + 1) * cellH - row * gap;
        const scale = Math.min(cellW / ep.width, cellH / ep.height);
        const w = ep.width * scale;
        const h = ep.height * scale;
        sheet.drawPage(ep, {
          x: x0 + (cellW - w) / 2,
          y: y0 + (cellH - h) / 2,
          width: w,
          height: h,
        });
      }
    }
    outputs.push({
      name: `${baseName}-handout-${perPage}up.pdf`,
      bytes: await outPdf.save(),
      type: 'application/pdf',
    });
    return { outputs };
  }

  if (toolId === 'nid') {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595.28, 841.89]);
    // Standard ID card ~85.6x54mm => ~243x153pt; print comfortably at ~280x176pt
    const cardW = 285;
    const cardH = 180;
    const x = (595.28 - cardW) / 2;
    const positions = [530, 290];

    for (let i = 0; i < Math.min(files.length, 2); i += 1) {
      const f = files[i];
      if (!f.type.startsWith('image/')) {
        throw new Error('এনআইডি কার্ডের সামনে ও পেছনের ছবি (JPG/PNG) দিন।');
      }
      const im = await embedAnyImageInPdf(pdf, f);
      const y = positions[i];
      page.drawRectangle({
        x: x - 4,
        y: y - 4,
        width: cardW + 8,
        height: cardH + 8,
        borderColor: rgb(0.75, 0.78, 0.82),
        borderWidth: 1,
      });
      const scale = Math.min(cardW / im.width, cardH / im.height);
      const dw = im.width * scale;
      const dh = im.height * scale;
      page.drawImage(im, {
        x: x + (cardW - dw) / 2,
        y: y + (cardH - dh) / 2,
        width: dw,
        height: dh,
      });
    }
    outputs.push({
      name: 'nid-a4-print.pdf',
      bytes: await pdf.save(),
      type: 'application/pdf',
    });
    return { outputs };
  }

  if (toolId === 'passport' || toolId === 'duplicate' || toolId === 'studio') {
    const f = files[0];
    if (!f.type.startsWith('image/')) {
      throw new Error('অনুগ্রহ করে একটি ছবি ফাইল দিন।');
    }
    const img = await fileToCanvasImage(f);
    const preset = PASSPORT_PRESETS[opts.passportCountry || 'bd'] || PASSPORT_PRESETS.bd;
    const pxPerMm = 11.811; // ~300 DPI
    const targetW = Math.round(preset.wMm * pxPerMm);
    const targetH = Math.round(preset.hMm * pxPerMm);
    const filter = toolId === 'studio' ? 'brightness(1.06) contrast(1.09) saturate(1.06)' : 'none';
    const cropped = cropImageToAspect(img, targetW, targetH, filter);

    if (toolId === 'studio' || (toolId === 'passport' && opts.singlePhoto)) {
      const { bytes } = await canvasToBytes(cropped, 'image/jpeg', 0.94);
      outputs.push({
        name: `${baseName}-${toolId}.jpg`,
        bytes,
        type: 'image/jpeg',
      });
      return { outputs };
    }

    // Build printable A4 sheet PDF with N copies
    const copies = Number(opts.sheetCopies) || (toolId === 'passport' ? 12 : 12);
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595.28, 841.89]);
    const { bytes } = await canvasToBytes(cropped, 'image/jpeg', 0.94);
    const jpg = await pdf.embedJpg(bytes);

    const ptPerMm = 72 / 25.4;
    const photoW = toolId === 'passport' ? preset.wMm * ptPerMm : 112;
    const photoH = toolId === 'passport' ? preset.hMm * ptPerMm : 138;
    const gap = 12;
    const margin = 28;
    const cols = Math.max(1, Math.floor((595.28 - margin * 2 + gap) / (photoW + gap)));

    for (let i = 0; i < copies; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = margin + col * (photoW + gap);
      const y = 841.89 - margin - (row + 1) * photoH - row * gap;
      if (y < margin) break;
      page.drawImage(jpg, { x, y, width: photoW, height: photoH });
      page.drawRectangle({
        x,
        y,
        width: photoW,
        height: photoH,
        borderColor: rgb(0.85, 0.85, 0.85),
        borderWidth: 0.5,
      });
    }

    outputs.push({
      name: `${baseName}-a4-sheet.pdf`,
      bytes: await pdf.save(),
      type: 'application/pdf',
    });
    return { outputs };
  }

  if (toolId === 'scanner') {
    const pdf = await PDFDocument.create();
    for (const f of files) {
      if (!f.type.startsWith('image/')) {
        throw new Error('ডক স্ক্যানারের জন্য ছবি (JPG/PNG) নির্বাচন করুন।');
      }
      const img = await fileToCanvasImage(f);
      const w = Math.min(img.width, 1800);
      const h = Math.round((img.height * w) / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      applyThresholdScan(ctx, w, h, Number(opts.threshold) || 152);
      const { bytes } = await canvasToBytes(canvas, 'image/jpeg', 0.9);
      const jpg = await pdf.embedJpg(bytes);
      const page = pdf.addPage([595.28, 841.89]);
      const scale = Math.min(555 / jpg.width, 801 / jpg.height);
      page.drawImage(jpg, {
        x: (595.28 - jpg.width * scale) / 2,
        y: (841.89 - jpg.height * scale) / 2,
        width: jpg.width * scale,
        height: jpg.height * scale,
      });
    }
    outputs.push({
      name: `${baseName}-scanned.pdf`,
      bytes: await pdf.save(),
      type: 'application/pdf',
    });
    return { outputs };
  }

  if (toolId === 'resize' || toolId === 'clean' || toolId === 'enhance' || toolId === 'bgremove') {
    for (const f of files) {
      if (!f.type.startsWith('image/')) {
        throw new Error('এই টুলের জন্য ছবি ফাইল দিন।');
      }
      if (toolId === 'resize') {
        const format = opts.imgFormat || 'image/jpeg';
        const maxWidth = Number(opts.maxWidth) || 1600;
        const compressed = await imageCompression(f, {
          maxWidthOrHeight: maxWidth,
          maxSizeMB: Number(opts.targetMb) || 1,
          useWebWorker: true,
          fileType: format,
        });
        const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
        outputs.push({
          name: `${f.name.replace(/\.[^.]+$/, '')}-resized.${ext}`,
          bytes: await compressed.arrayBuffer(),
          type: format,
        });
        continue;
      }

      const img = await fileToCanvasImage(f);
      const w = Math.min(img.width, 1800);
      const h = Math.round((img.height * w) / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      if (toolId === 'clean') {
        ctx.drawImage(img, 0, 0, w, h);
        applyThresholdScan(ctx, w, h, Number(opts.threshold) || 155);
      } else if (toolId === 'enhance') {
        ctx.filter = 'contrast(1.14) brightness(1.06) saturate(1.1)';
        ctx.drawImage(img, 0, 0, w, h);
      } else if (toolId === 'bgremove') {
        ctx.drawImage(img, 0, 0, w, h);
        removeUniformBackground(ctx, w, h, Number(opts.tolerance) || 40);
      }

      const outMime = toolId === 'bgremove' ? 'image/png' : 'image/jpeg';
      const outExt = toolId === 'bgremove' ? 'png' : 'jpg';
      const { bytes } = await canvasToBytes(canvas, outMime, 0.92);
      outputs.push({
        name: `${f.name.replace(/\.[^.]+$/, '')}-${toolId}.${outExt}`,
        bytes,
        type: outMime,
      });
    }
    return { outputs };
  }

  if (toolId === 'signature') {
    if (opts.signatureDataUrl) {
      const res = await fetch(opts.signatureDataUrl);
      const blob = await res.blob();
      outputs.push({
        name: 'signature-transparent.png',
        bytes: await blob.arrayBuffer(),
        type: 'image/png',
      });
      return { outputs };
    }
    if (!files.length || !files[0].type.startsWith('image/')) {
      throw new Error('স্বাক্ষর আঁকুন অথবা স্বাক্ষরের ছবি আপলোড করুন।');
    }
    const img = await fileToCanvasImage(files[0]);
    const w = Math.min(img.width, 1200);
    const h = Math.round((img.height * w) / img.width);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const d = data.data;
    const cutoff = Number(opts.threshold) || 175;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum > cutoff) {
        d[i + 3] = 0;
      } else {
        d[i] = 15;
        d[i + 1] = 28;
        d[i + 2] = 63;
      }
    }
    ctx.putImageData(data, 0, 0);
    const { bytes } = await canvasToBytes(canvas, 'image/png', 1);
    outputs.push({
      name: `${baseName}-signature.png`,
      bytes,
      type: 'image/png',
    });
    return { outputs };
  }

  if (toolId === 'wordpdf') {
    const f = files[0];
    const result = await mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() });
    const htmlDoc = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${baseName}</title><style>body{font-family:Arial,sans-serif;max-width:780px;margin:32px auto;line-height:1.6;color:#111;padding:0 20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 8px}@media print{@page{size:A4;margin:18mm}}</style></head><body>${result.value}</body></html>`;
    return {
      outputs: [
        {
          name: `${baseName}.html`,
          bytes: new TextEncoder().encode(htmlDoc),
          type: 'text/html;charset=utf-8',
        },
      ],
      printableHtml: htmlDoc,
    };
  }

  throw new Error('অজানা টুল নির্বাচন করা হয়েছে।');
}
