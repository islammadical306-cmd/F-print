import React, { useEffect, useMemo, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { upload as uploadBlob } from '@vercel/blob/client';
import {
  CheckCircle2,
  Clock3,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';

const STATUS_META = {
  pending: { label: 'অর্ডার কিউতে আছে', step: 1, tone: 'amber' },
  printing: { label: 'আপনার ফাইল প্রিন্ট হচ্ছে', step: 2, tone: 'blue' },
  ready: { label: 'প্রিন্ট সম্পন্ন — কাউন্টার থেকে সংগ্রহ করুন', step: 3, tone: 'green' },
  picked_up: { label: 'সংগ্রহ সম্পন্ন হয়েছে', step: 4, tone: 'slate' },
  cancelled: { label: 'অর্ডার বাতিল হয়েছে', step: 0, tone: 'red' },
};

const STUDIO_LABELS = {
  passport4: 'Passport 4-Pack',
  passport8: 'Passport 8-Pack',
  stamp4: 'Stamp 4-Pack',
  photo4R: '4R Photo 4x6"',
  a4PhotoSheet: 'A4 Photo Sheet',
};

function calcClientBreakdown(shop, opts, fileCount) {
  const rates = shop?.rates || {};
  const photoStudio = rates.photoStudio || {};
  const binding = rates.binding || {};
  const bulk = rates.bulkDiscount || {};

  const copies = Math.max(1, Number(opts.copies) || 1);
  const pages = Math.max(1, Number(opts.pageCount) || 1);

  let printSubtotal = 0;
  let discountPercent = 0;
  let discountAmount = 0;

  if (opts.serviceType === 'photo_studio' && rates.photoStudioActive) {
    printSubtotal = Number(photoStudio[opts.studioPackage] ?? 30) * copies;
  } else {
    let unit = opts.colorMode === 'color' ? Number(rates.colorA4 ?? 20) : Number(rates.bwA4 ?? 15);
    if (opts.paperSize === 'Legal') unit = Number(rates.legalSheet ?? 3);
    if (opts.paperSize === 'A3') unit = Number(rates.a3Sheet ?? 15);
    const totalPages = copies * pages;
    printSubtotal = unit * totalPages;

    if (rates.bulkDiscountActive) {
      if (totalPages >= Number(bulk.tier2MinPages ?? 100)) {
        discountPercent = Number(bulk.tier2Percent ?? 15);
      } else if (totalPages >= Number(bulk.tier1MinPages ?? 50)) {
        discountPercent = Number(bulk.tier1Percent ?? 10);
      }
      discountAmount = Math.round((printSubtotal * discountPercent) / 100);
    }
  }

  let bindingFee = 0;
  if (rates.bindingActive && opts.bindingType && opts.bindingType !== 'none') {
    bindingFee = Number(binding[opts.bindingType] ?? 0);
  }

  let editFee = 0;
  if (rates.editFeeActive && opts.editAndPrint) {
    editFee = Number(rates.baseEditFee ?? 30) * Math.max(1, fileCount);
  }

  const total = Math.max(0, printSubtotal - discountAmount + bindingFee + editFee);
  return { printSubtotal, discountPercent, discountAmount, bindingFee, editFee, total };
}

export default function CustomerPortal({ onSwitchToCounter }) {
  const [shop, setShop] = useState({
    shopName: 'ইসলাম মেডিকেল এন্ড ই-সেন্টার',
    tagline: 'প্রিন্ট ও ডিজিটাল সার্ভিস',
    phone: '',
    hours: '',
    isOpen: true,
    rates: {},
    payments: {},
  });
  const [runtime, setRuntime] = useState({ maxUploadMb: 25, platform: 'node' });
  const [files, setFiles] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [serviceType, setServiceType] = useState('normal');
  const [studioPackage, setStudioPackage] = useState('passport4');
  const [copies, setCopies] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [colorMode, setColorMode] = useState('bw');
  const [paperSize, setPaperSize] = useState('A4');
  const [sides, setSides] = useState('single');
  const [bindingType, setBindingType] = useState('none');
  const [editAndPrint, setEditAndPrint] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentTrxId, setPaymentTrxId] = useState('');
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);
  const [trackInput, setTrackInput] = useState('');
  const [showTracker, setShowTracker] = useState(false);

  useEffect(() => {
    fetch('/api/state')
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) {
          setShop(d.settings);
          const p = d.settings.payments || {};
          if (p.cashActive === false) {
            if (p.bkashActive && p.bkashNumber) setPaymentMethod('bkash');
            else if (p.nagadActive && p.nagadNumber) setPaymentMethod('nagad');
          }
        }
        if (d.runtime) setRuntime(d.runtime);
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const trackParam = params.get('track') || localStorage.getItem('fprint_active_token');
    if (trackParam) {
      fetchTrackedOrder(trackParam, true);
    }
  }, []);

  async function fetchTrackedOrder(tokenOrId, silent = false) {
    if (!tokenOrId) return;
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(tokenOrId.trim())}`);
      if (!res.ok) {
        if (!silent) setError('এই টোকেন নম্বরের কোনো অর্ডার পাওয়া যায়নি।');
        if (silent) localStorage.removeItem('fprint_active_token');
        return;
      }
      const data = await res.json();
      if (data.order) {
        setActiveOrder(data.order);
        if (data.shop) setShop(data.shop);
        localStorage.setItem('fprint_active_token', data.order.token);
        setError('');
      }
    } catch {
      if (!silent) setError('অর্ডারের তথ্য আনা যায়নি।');
    }
  }

  useEffect(() => {
    if (!activeOrder?.id) return undefined;
    const poll = setInterval(() => {
      fetchTrackedOrder(activeOrder.token, true);
    }, 3000);

    let es = null;
    if (runtime.platform !== 'vercel') {
      try {
        es = new EventSource('/api/events');
        es.addEventListener('order_updated', (ev) => {
          const updated = JSON.parse(ev.data);
          if (updated.id === activeOrder.id) setActiveOrder(updated);
        });
        es.addEventListener('order_deleted', (ev) => {
          const info = JSON.parse(ev.data);
          if (info.id === activeOrder.id) {
            setActiveOrder(null);
            localStorage.removeItem('fprint_active_token');
          }
        });
      } catch {
        // Polling handles updates
      }
    }

    return () => {
      clearInterval(poll);
      es?.close();
    };
  }, [activeOrder?.id, activeOrder?.token, runtime.platform]);

  async function detectTotalPages(fileList) {
    let total = 0;
    for (const f of fileList) {
      if (f.type === 'application/pdf') {
        try {
          const doc = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
          total += doc.getPageCount();
        } catch {
          total += 1;
        }
      } else {
        total += 1;
      }
    }
    return Math.max(1, total);
  }

  async function onPickFiles(e) {
    const list = [...(e.target.files || [])];
    if (!list.length) return;
    const merged = [...files, ...list].slice(0, 5);
    const totalMb = merged.reduce((s, f) => s + f.size, 0) / (1024 * 1024);
    if (totalMb > runtime.maxUploadMb) {
      setError(`মোট ফাইল সাইজ ${runtime.maxUploadMb} MB-এর কম হতে হবে।`);
      return;
    }
    setError('');
    setFiles(merged);
    const detected = await detectTotalPages(merged);
    setPageCount(detected);
  }

  const breakdown = useMemo(
    () =>
      calcClientBreakdown(
        shop,
        {
          serviceType,
          studioPackage,
          copies,
          pageCount,
          colorMode,
          paperSize,
          bindingType,
          editAndPrint,
        },
        files.length || 1
      ),
    [shop, serviceType, studioPackage, copies, pageCount, colorMode, paperSize, bindingType, editAndPrint, files.length]
  );

  async function handleSubmit(e) {
    e.preventDefault();
    if (!files.length) {
      setError('আগে প্রিন্ট করার ফাইল নির্বাচন করুন।');
      return;
    }
    setError('');
    setUploading(true);
    setProgress(0);

    if (runtime.useBlobClientUpload) {
      try {
        const blobFiles = [];
        const totalBytes = files.reduce((s, f) => s + f.size, 0) || 1;
        let uploadedBytes = 0;

        for (const f of files) {
          const safeName = (f.name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
          const blob = await uploadBlob(`fprint/uploads/${Date.now()}-${safeName}`, f, {
            access: 'private',
            handleUploadUrl: '/api/blob/upload',
            contentType: f.type || 'application/octet-stream',
            multipart: f.size > 4 * 1024 * 1024,
            onUploadProgress: (ev) => {
              const pct = Math.min(98, Math.round(((uploadedBytes + ev.loaded) / totalBytes) * 100));
              setProgress(pct);
            },
          });
          uploadedBytes += f.size;
          blobFiles.push({
            originalName: f.name,
            mimeType: f.type || 'application/octet-stream',
            size: f.size,
            blobPathname: blob.pathname,
          });
        }

        setProgress(99);
        const resp = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName,
            customerPhone,
            serviceType,
            studioPackage,
            copies,
            pageCount,
            colorMode,
            paperSize,
            sides,
            bindingType,
            editAndPrint,
            paymentMethod,
            paymentTrxId,
            notes,
            blobFiles,
          }),
        });
        const res = await resp.json();
        setUploading(false);
        if (resp.ok && res.order) {
          setActiveOrder(res.order);
          localStorage.setItem('fprint_active_token', res.order.token);
          setFiles([]);
          setNotes('');
          setPaymentTrxId('');
        } else {
          setError(res.error || 'ফাইল পাঠানো যায়নি।');
        }
      } catch (err) {
        setUploading(false);
        setError(err?.message || 'ফাইল আপলোডের সময় সমস্যা হয়েছে।');
      }
      return;
    }

    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    fd.append('customerName', customerName);
    fd.append('customerPhone', customerPhone);
    fd.append('serviceType', serviceType);
    fd.append('studioPackage', studioPackage);
    fd.append('copies', String(copies));
    fd.append('pageCount', String(pageCount));
    fd.append('colorMode', colorMode);
    fd.append('paperSize', paperSize);
    fd.append('sides', sides);
    fd.append('bindingType', bindingType);
    fd.append('editAndPrint', String(editAndPrint));
    fd.append('paymentMethod', paymentMethod);
    fd.append('paymentTrxId', paymentTrxId);
    fd.append('notes', notes);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/orders');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) setProgress(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.onload = () => {
      setUploading(false);
      try {
        const res = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && res.order) {
          setActiveOrder(res.order);
          localStorage.setItem('fprint_active_token', res.order.token);
          setFiles([]);
          setNotes('');
          setPaymentTrxId('');
        } else {
          setError(res.error || 'ফাইল পাঠানো যায়নি।');
        }
      } catch {
        setError('সার্ভার থেকে সঠিক উত্তর পাওয়া যায়নি।');
      }
    };
    xhr.onerror = () => {
      setUploading(false);
      setError('নেটওয়ার্ক সমস্যার কারণে ফাইল পাঠানো যায়নি।');
    };
    xhr.send(fd);
  }

  const meta = activeOrder ? STATUS_META[activeOrder.status] || STATUS_META.pending : null;
  const rates = shop.rates || {};
  const payments = shop.payments || {};

  return (
    <div className="portal-shell">
      <header className="portal-head">
        <div className="portal-brand">
          {shop.shopLogoUrl ? (
            <img src={shop.shopLogoUrl} alt={shop.shopName} className="portal-logo-img" />
          ) : (
            <div className="brandmark">ই</div>
          )}
          <div>
            <b>{shop.shopName}</b>
            <small>
              {shop.tagline}
              {shop.phone ? ` · ${shop.phone}` : ''}
              {shop.hours ? ` · ${shop.hours}` : ''}
            </small>
          </div>
        </div>
        <div className="portal-actions">
          <span className={`pill-status ${shop.isOpen ? 'open' : 'closed'}`}>
            <i /> {shop.isOpen ? 'দোকান খোলা' : 'দোকান বন্ধ'}
          </span>
          {onSwitchToCounter && (
            <button type="button" className="btn-ghost" onClick={onSwitchToCounter}>
              <Store size={15} /> কাউন্টার ড্যাশবোর্ড
            </button>
          )}
        </div>
      </header>

      <div className="portal-card">
        {activeOrder ? (
          <div className="receipt-box">
            <div className="receipt-top">
              <span className="eyebrow">আপনার প্রিন্ট টোকেন</span>
              <div className="token-big">{activeOrder.token}</div>
              <div className="pin-badge">পিকআপ কোড: <b>{activeOrder.authCode}</b></div>
            </div>

            <div className={`status-banner ${meta.tone}`}>
              {activeOrder.status === 'ready' ? <CheckCircle2 size={20} /> : <Clock3 size={20} />}
              <span>{meta.label}</span>
            </div>

            <div className="stepper">
              {[
                { step: 1, label: 'কিউতে' },
                { step: 2, label: 'প্রিন্ট হচ্ছে' },
                { step: 3, label: 'রেডি' },
                { step: 4, label: 'সংগ্রহ সম্পন্ন' },
              ].map((s) => (
                <div key={s.step} className={`step-item ${meta.step >= s.step ? 'done' : ''}`}>
                  <div className="step-dot">{s.step}</div>
                  <small>{s.label}</small>
                </div>
              ))}
            </div>

            <div className="receipt-details">
              <div><span>গ্রাহক</span><b>{activeOrder.customerName}</b></div>
              <div><span>ফাইল</span><b>{activeOrder.files?.length || 0}টি ({activeOrder.pageCount || 1} পাতা)</b></div>
              <div>
                <span>সার্ভিস</span>
                <b>
                  {activeOrder.serviceType === 'photo_studio'
                    ? `${STUDIO_LABELS[activeOrder.studioPackage] || 'Photo Studio'} · ${activeOrder.copies} সেট`
                    : `${activeOrder.copies} কপি · ${activeOrder.colorMode === 'color' ? 'রঙিন' : 'সাদাকালো'} · ${activeOrder.paperSize}`}
                </b>
              </div>
              {activeOrder.bindingType && activeOrder.bindingType !== 'none' && (
                <div><span>বাইন্ডিং</span><b>{activeOrder.bindingType}</b></div>
              )}
              {activeOrder.editAndPrint && (
                <div><span>এডিট ও প্রিন্ট</span><b>সক্রিয় (+৳{activeOrder.breakdown?.editFee || 0})</b></div>
              )}
              {activeOrder.breakdown?.discountAmount > 0 && (
                <div><span>বাল্ক ডিসকাউন্ট ({activeOrder.breakdown.discountPercent}%)</span><b>-৳{activeOrder.breakdown.discountAmount}</b></div>
              )}
              <div>
                <span>পেমেন্ট মাধ্যম</span>
                <b>
                  {activeOrder.paymentMethod === 'bkash'
                    ? `bKash${activeOrder.paymentTrxId ? ` (${activeOrder.paymentTrxId})` : ''}`
                    : activeOrder.paymentMethod === 'nagad'
                    ? `Nagad${activeOrder.paymentTrxId ? ` (${activeOrder.paymentTrxId})` : ''}`
                    : 'দোকানে ক্যাশ পেমেন্ট'}
                  {' · '}
                  {activeOrder.paymentStatus === 'paid' ? 'পরিশোধিত' : 'যাচাই/বাকি'}
                </b>
              </div>
              <div><span>মোট বিল</span><b>৳{Number(activeOrder.price || 0).toFixed(0)}</b></div>
            </div>

            <div className="receipt-buttons">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => fetchTrackedOrder(activeOrder.token)}
              >
                <RefreshCw size={15} /> স্ট্যাটাস রিফ্রেশ
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  localStorage.removeItem('fprint_active_token');
                  setActiveOrder(null);
                }}
              >
                নতুন ফাইল পাঠান
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="portal-form">
            <div className="portal-title">
              <h1>মোবাইল থেকে প্রিন্টের ফাইল পাঠান</h1>
              <p>ফাইল নির্বাচন করে অর্ডার পাঠালে সরাসরি দোকানের কম্পিউটারে চলে যাবে।</p>
            </div>

            {error && <div className="alert-error">{error}</div>}

            <label className="drop portal-drop">
              <Upload size={26} />
              <b>ফাইল বেছে নিন (PDF, ছবি বা Word)</b>
              <span>সর্বোচ্চ ৫টি ফাইল · মোট {runtime.maxUploadMb} MB পর্যন্ত</span>
              <input
                type="file"
                multiple
                accept=".pdf,image/*,.doc,.docx"
                onChange={onPickFiles}
              />
            </label>

            {files.length > 0 && (
              <div className="filelist">
                {files.map((f, idx) => (
                  <div key={`${f.name}-${idx}`}>
                    <FileText size={16} />
                    <span className="fname">{f.name}</span>
                    <small>{(f.size / 1024).toFixed(0)} KB</small>
                    <button
                      type="button"
                      className="icon-del"
                      onClick={async () => {
                        const next = files.filter((_, i) => i !== idx);
                        setFiles(next);
                        if (next.length) setPageCount(await detectTotalPages(next));
                      }}
                      aria-label="ফাইল সরান"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="form-grid">
              <div className="field">
                <label>আপনার নাম (ঐচ্ছিক)</label>
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="যেমন: রহিম উদ্দিন"
                />
              </div>
              <div className="field">
                <label>মোবাইল নম্বর (ঐচ্ছিক)</label>
                <input
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                />
              </div>
            </div>

            {rates.photoStudioActive && (
              <div className="service-switch">
                <button
                  type="button"
                  className={serviceType === 'normal' ? 'on' : ''}
                  onClick={() => setServiceType('normal')}
                >
                  📄 সাধারণ প্রিন্ট (A4 / Legal / A3)
                </button>
                <button
                  type="button"
                  className={serviceType === 'photo_studio' ? 'on' : ''}
                  onClick={() => setServiceType('photo_studio')}
                >
                  🖼️ ফটো স্টুডিও (Glossy Paper)
                </button>
              </div>
            )}

            {serviceType === 'photo_studio' && rates.photoStudioActive ? (
              <div className="form-grid">
                <div className="field">
                  <label>ফটো স্টুডিও প্যাকেজ</label>
                  <select value={studioPackage} onChange={(e) => setStudioPackage(e.target.value)}>
                    <option value="passport4">Passport 4-Pack (৳{rates.photoStudio?.passport4 ?? 30})</option>
                    <option value="passport8">Passport 8-Pack (৳{rates.photoStudio?.passport8 ?? 50})</option>
                    <option value="stamp4">Stamp 4-Pack (৳{rates.photoStudio?.stamp4 ?? 20})</option>
                    <option value="photo4R">4R Photo 4x6&quot; (৳{rates.photoStudio?.photo4R ?? 20})</option>
                    <option value="a4PhotoSheet">A4 Photo Sheet (৳{rates.photoStudio?.a4PhotoSheet ?? 60})</option>
                  </select>
                </div>
                <div className="field">
                  <label>সেট / কপি সংখ্যা</label>
                  <div className="qty-box">
                    <button type="button" onClick={() => setCopies(Math.max(1, copies - 1))}>-</button>
                    <span>{copies}</span>
                    <button type="button" onClick={() => setCopies(Math.min(200, copies + 1))}>+</button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="form-grid four-cols-mobile">
                <div className="field">
                  <label>কপি সংখ্যা</label>
                  <div className="qty-box">
                    <button type="button" onClick={() => setCopies(Math.max(1, copies - 1))}>-</button>
                    <span>{copies}</span>
                    <button type="button" onClick={() => setCopies(Math.min(200, copies + 1))}>+</button>
                  </div>
                </div>
                <div className="field">
                  <label>মোট পাতা (ফাইলে)</label>
                  <input
                    type="number"
                    min="1"
                    max="2000"
                    value={pageCount}
                    onChange={(e) => setPageCount(Math.max(1, Number(e.target.value) || 1))}
                  />
                </div>
                <div className="field">
                  <label>কাগজ ও রঙ</label>
                  <div className="inline-selects">
                    <select value={paperSize} onChange={(e) => setPaperSize(e.target.value)}>
                      <option value="A4">A4</option>
                      <option value="Legal">Legal (৳{rates.legalSheet ?? 3})</option>
                      <option value="A3">A3 (৳{rates.a3Sheet ?? 15})</option>
                    </select>
                    <select
                      value={colorMode}
                      onChange={(e) => setColorMode(e.target.value)}
                      disabled={paperSize !== 'A4'}
                    >
                      <option value="bw">সাদাকালো (৳{rates.bwA4 ?? 15})</option>
                      <option value="color">রঙিন (৳{rates.colorA4 ?? 20})</option>
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>পৃষ্ঠার দিক</label>
                  <select value={sides} onChange={(e) => setSides(e.target.value)}>
                    <option value="single">এক পিঠ</option>
                    <option value="double">উভয় পিঠ</option>
                  </select>
                </div>
              </div>
            )}

            <div className="form-grid">
              {rates.bindingActive && (
                <div className="field">
                  <label>বুক বাইন্ডিং (ঐচ্ছিক)</label>
                  <select value={bindingType} onChange={(e) => setBindingType(e.target.value)}>
                    <option value="none">বাইন্ডিং ছাড়া (৳0)</option>
                    <option value="spiral">Spiral Binding (+৳{rates.binding?.spiral ?? 30})</option>
                    <option value="tape">Tape Binding (+৳{rates.binding?.tape ?? 20})</option>
                    <option value="hardcover">Hardcover Thesis (+৳{rates.binding?.hardcover ?? 300})</option>
                  </select>
                </div>
              )}

              {rates.editFeeActive && (
                <div className="field">
                  <label>Edit &amp; Print (Word / Photoshop / বাঁকা ছবি সোজা)</label>
                  <label className="check-card">
                    <input
                      type="checkbox"
                      checked={editAndPrint}
                      onChange={(e) => setEditAndPrint(e.target.checked)}
                    />
                    <span>ফাইল এডিট করে প্রিন্ট করুন (+৳{rates.baseEditFee ?? 30}/ফাইল)</span>
                  </label>
                </div>
              )}
            </div>

            <div className="payment-box">
              <div className="payment-head">
                <b>💳 পেমেন্ট অপশন (অনলাইন বা সরাসরি দোকানে ক্যাশ)</b>
                {payments.paymentNote && <small>{payments.paymentNote}</small>}
              </div>

              <div className="pay-method-grid">
                {payments.cashActive !== false && (
                  <button
                    type="button"
                    className={`pay-option ${paymentMethod === 'cash' ? 'on' : ''}`}
                    onClick={() => setPaymentMethod('cash')}
                  >
                    <b>💵 সরাসরি দোকান ক্যাশ</b>
                    <small>প্রিন্ট নেওয়ার সময় নগদ দিন</small>
                  </button>
                )}
                {payments.bkashActive && payments.bkashNumber && (
                  <button
                    type="button"
                    className={`pay-option ${paymentMethod === 'bkash' ? 'on' : ''}`}
                    onClick={() => setPaymentMethod('bkash')}
                  >
                    <b>📱 bKash ({payments.bkashType || 'Personal'})</b>
                    <small>{payments.bkashNumber}</small>
                  </button>
                )}
                {payments.nagadActive && payments.nagadNumber && (
                  <button
                    type="button"
                    className={`pay-option ${paymentMethod === 'nagad' ? 'on' : ''}`}
                    onClick={() => setPaymentMethod('nagad')}
                  >
                    <b>📱 Nagad ({payments.nagadType || 'Personal'})</b>
                    <small>{payments.nagadNumber}</small>
                  </button>
                )}
              </div>

              {paymentMethod === 'bkash' && payments.bkashNumber && (
                <div className="online-pay-detail">
                  <div className="copy-num-row">
                    <span>
                      bKash নম্বরে <b>৳{breakdown.total}</b>{' '}
                      {payments.bkashType === 'Merchant' ? 'Payment' : 'Send Money'} করুন:{' '}
                      <b>{payments.bkashNumber}</b>
                    </span>
                    <button
                      type="button"
                      className="btn-copy-num"
                      onClick={() => navigator.clipboard?.writeText(payments.bkashNumber)}
                    >
                      নম্বর কপি
                    </button>
                  </div>
                  <div className="field">
                    <label>bKash Transaction ID (TrxID)</label>
                    <input
                      value={paymentTrxId}
                      onChange={(e) => setPaymentTrxId(e.target.value)}
                      placeholder="টাকা পাঠিয়ে TrxID দিন (যেমন: BKA8X...)"
                    />
                  </div>
                </div>
              )}

              {paymentMethod === 'nagad' && payments.nagadNumber && (
                <div className="online-pay-detail">
                  <div className="copy-num-row">
                    <span>
                      Nagad নম্বরে <b>৳{breakdown.total}</b>{' '}
                      {payments.nagadType === 'Merchant' ? 'Payment' : 'Send Money'} করুন:{' '}
                      <b>{payments.nagadNumber}</b>
                    </span>
                    <button
                      type="button"
                      className="btn-copy-num"
                      onClick={() => navigator.clipboard?.writeText(payments.nagadNumber)}
                    >
                      নম্বর কপি
                    </button>
                  </div>
                  <div className="field">
                    <label>Nagad Transaction ID (TrxID)</label>
                    <input
                      value={paymentTrxId}
                      onChange={(e) => setPaymentTrxId(e.target.value)}
                      placeholder="টাকা পাঠিয়ে TrxID দিন"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="field">
              <label>বিশেষ নির্দেশনা (যদি থাকে)</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="যেমন: শুধু ১-৩ পাতা প্রিন্ট করবেন / বাঁকা ছবি সোজা করে প্রিন্ট"
              />
            </div>

            {uploading && (
              <div className="progress-wrap">
                <div className="progress-bar" style={{ width: `${progress}%` }} />
                <small>আপলোড হচ্ছে… {progress}%</small>
              </div>
            )}

            <div className="portal-submit-row">
              <div className="est-price">
                <small>
                  আনুমানিক মোট বিল
                  {breakdown.discountAmount > 0 && ` (${breakdown.discountPercent}% বাল্ক ছাড় applied!)`}
                </small>
                <b>৳{breakdown.total}</b>
              </div>
              <button
                type="submit"
                className="primary submit-big"
                disabled={uploading || !shop.isOpen}
              >
                {uploading ? (
                  <>
                    <Loader2 size={18} className="spin" /> পাঠানো হচ্ছে…
                  </>
                ) : (
                  <>
                    <Printer size={18} /> কাউন্টারে ফাইল পাঠান
                  </>
                )}
              </button>
            </div>

            <div className="portal-foot-tools">
              <button
                type="button"
                className="link-btn"
                onClick={() => setShowTracker(!showTracker)}
              >
                <Search size={14} /> আগে পাঠানো অর্ডারের টোকেন দিয়ে খুঁজুন
              </button>
              <span className="secure-tag">
                <ShieldCheck size={14} /> প্রিন্টের পর ফাইল অটো-ডিলিট হয়
              </span>
            </div>

            {showTracker && (
              <div className="inline tracker-inline">
                <input
                  value={trackInput}
                  onChange={(e) => setTrackInput(e.target.value)}
                  placeholder="টোকেন লিখুন (যেমন: IMP-001)"
                />
                <button type="button" onClick={() => fetchTrackedOrder(trackInput)}>
                  খুঁজুন
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
