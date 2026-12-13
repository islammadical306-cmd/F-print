import React, { useEffect, useMemo, useState } from 'react';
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

export default function CustomerPortal({ onSwitchToCounter }) {
  const [shop, setShop] = useState({
    shopName: 'ইসলাম মেডিকেল এন্ড ই-সেন্টার',
    tagline: 'প্রিন্ট ও ডিজিটাল সার্ভিস',
    phone: '',
    isOpen: true,
    bwPrice: 3,
    colorPrice: 10,
  });
  const [runtime, setRuntime] = useState({ maxUploadMb: 25, platform: 'node' });
  const [files, setFiles] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [copies, setCopies] = useState(1);
  const [colorMode, setColorMode] = useState('bw');
  const [paperSize, setPaperSize] = useState('A4');
  const [sides, setSides] = useState('single');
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
        if (d.settings) setShop(d.settings);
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
    }, 3500);

    let es;
    try {
      es = new EventSource('/api/events');
      es.addEventListener('order_updated', (ev) => {
        const updated = JSON.parse(ev.data);
        if (updated.id === activeOrder.id) {
          setActiveOrder(updated);
        }
      });
      es.addEventListener('order_deleted', (ev) => {
        const info = JSON.parse(ev.data);
        if (info.id === activeOrder.id) {
          setActiveOrder(null);
          localStorage.removeItem('fprint_active_token');
        }
      });
    } catch {
      // Polling handles updates cleanly
    }

    return () => {
      clearInterval(poll);
      es?.close();
    };
  }, [activeOrder?.id, activeOrder?.token]);

  const estimatedTotal = useMemo(() => {
    const rate = colorMode === 'color' ? Number(shop.colorPrice || 10) : Number(shop.bwPrice || 3);
    const fileCount = Math.max(1, files.length);
    return rate * copies * fileCount;
  }, [colorMode, shop.colorPrice, shop.bwPrice, copies, files.length]);

  function onPickFiles(e) {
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
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!files.length) {
      setError('আগে প্রিন্ট করার ফাইল নির্বাচন করুন।');
      return;
    }
    setError('');
    setUploading(true);
    setProgress(0);

    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    fd.append('customerName', customerName);
    fd.append('customerPhone', customerPhone);
    fd.append('copies', String(copies));
    fd.append('colorMode', colorMode);
    fd.append('paperSize', paperSize);
    fd.append('sides', sides);
    fd.append('notes', notes);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/orders');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setProgress(Math.round((ev.loaded / ev.total) * 100));
      }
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

  return (
    <div className="portal-shell">
      <header className="portal-head">
        <div className="portal-brand">
          <div className="brandmark">ই</div>
          <div>
            <b>{shop.shopName}</b>
            <small>{shop.tagline}{shop.phone ? ` · ${shop.phone}` : ''}</small>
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
                <div
                  key={s.step}
                  className={`step-item ${meta.step >= s.step ? 'done' : ''}`}
                >
                  <div className="step-dot">{s.step}</div>
                  <small>{s.label}</small>
                </div>
              ))}
            </div>

            <div className="receipt-details">
              <div><span>গ্রাহক</span><b>{activeOrder.customerName}</b></div>
              <div><span>ফাইল</span><b>{activeOrder.files?.length || 0}টি</b></div>
              <div>
                <span>ধরন</span>
                <b>
                  {activeOrder.copies} কপি · {activeOrder.colorMode === 'color' ? 'রঙিন' : 'সাদাকালো'} · {activeOrder.paperSize}
                </b>
              </div>
              <div><span>বিল (আনুমানিক/নির্ধারিত)</span><b>৳{Number(activeOrder.price || 0).toFixed(0)}</b></div>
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
                      onClick={() => setFiles(files.filter((_, i) => i !== idx))}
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

            <div className="form-grid three">
              <div className="field">
                <label>কপি সংখ্যা</label>
                <div className="qty-box">
                  <button type="button" onClick={() => setCopies(Math.max(1, copies - 1))}>-</button>
                  <span>{copies}</span>
                  <button type="button" onClick={() => setCopies(Math.min(200, copies + 1))}>+</button>
                </div>
              </div>
              <div className="field">
                <label>প্রিন্টের ধরন</label>
                <select value={colorMode} onChange={(e) => setColorMode(e.target.value)}>
                  <option value="bw">সাদাকালো (৳{shop.bwPrice}/পাতা)</option>
                  <option value="color">রঙিন (৳{shop.colorPrice}/পাতা)</option>
                </select>
              </div>
              <div className="field">
                <label>কাগজের মাপ ও দিক</label>
                <div className="inline-selects">
                  <select value={paperSize} onChange={(e) => setPaperSize(e.target.value)}>
                    <option value="A4">A4</option>
                    <option value="Legal">Legal</option>
                    <option value="Photo">Photo</option>
                  </select>
                  <select value={sides} onChange={(e) => setSides(e.target.value)}>
                    <option value="single">এক পিঠ</option>
                    <option value="double">উভয় পিঠ</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="field">
              <label>বিশেষ নির্দেশনা (যদি থাকে)</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="যেমন: শুধু ১-৩ পাতা প্রিন্ট করবেন / পাসপোর্ট সাইজ"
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
                <small>আনুমানিক শুরু</small>
                <b>৳{estimatedTotal}+</b>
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
                <button
                  type="button"
                  onClick={() => fetchTrackedOrder(trackInput)}
                >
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
