import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Printer,
  Trash2,
  WandSparkles,
  X,
} from 'lucide-react';
import { QrGeneratorPanel } from './QrAndStandee.jsx';

const STATUS_BADGE = {
  pending: { text: 'অপেক্ষমাণ', cls: 'st-pending' },
  printing: { text: 'প্রিন্ট হচ্ছে', cls: 'st-printing' },
  ready: { text: 'রেডি (পিকআপ)', cls: 'st-ready' },
  picked_up: { text: 'হস্তান্তরিত', cls: 'st-done' },
  cancelled: { text: 'বাতিল', cls: 'st-cancel' },
};

function formatTimeAgo(iso) {
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 60) return `${diff} সেকেন্ড আগে`;
  if (diff < 3600) return `${Math.floor(diff / 60)} মিনিট আগে`;
  return new Date(iso).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' });
}

export default function OrderQueue({
  orders,
  stats,
  settings,
  onUpdateOrder,
  onDeleteOrder,
  onClearCompleted,
  onOpenFileInTools,
  onSaveQrUrl,
  onNotify,
}) {
  const [tab, setTab] = useState('pending');
  const [search, setSearch] = useState('');
  const [preview, setPreview] = useState(null);
  const [priceEdits, setPriceEdits] = useState({});
  const searchRef = useRef(null);

  useEffect(() => {
    function onKey(e) {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pendingOrders = orders.filter((o) => o.status === 'pending' || o.status === 'printing');
  const readyAndDoneOrders = orders.filter((o) => o.status === 'ready' || o.status === 'picked_up');

  const visibleOrders = orders.filter((o) => {
    if (tab === 'pending' && !['pending', 'printing'].includes(o.status)) return false;
    if (tab === 'done' && !['ready', 'picked_up'].includes(o.status)) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      o.token.toLowerCase().includes(q) ||
      o.authCode.toLowerCase().includes(q) ||
      (o.customerName || '').toLowerCase().includes(q) ||
      (o.customerPhone || '').toLowerCase().includes(q)
    );
  });

  const readyForPickup = orders.filter((o) => o.status === 'ready');

  function printFileUrl(url) {
    const win = window.open(url, '_blank', 'noopener');
    if (win) {
      setTimeout(() => {
        try {
          win.print();
        } catch {
          // User can print directly from opened browser tab
        }
      }, 700);
    } else {
      onNotify('পপআপ ব্লক করা হয়েছে—প্রিভিউ বাটনে ক্লিক করে প্রিন্ট করুন।');
    }
  }

  return (
    <>
      <div className="quickgrid">
        <div className="stat">
          <small>প্রিন্ট বাকি</small>
          <strong>{stats.pendingCount}</strong>
          <span>কিউতে অপেক্ষমাণ</span>
        </div>
        <div className="stat">
          <small>আজকে সম্পন্ন</small>
          <strong>{stats.completedToday}</strong>
          <span>রেডি ও হস্তান্তরিত</span>
        </div>
        <div className="stat">
          <small>আজকের মোট বিক্রি</small>
          <strong>৳{Number(stats.revenueToday || 0).toFixed(2)}</strong>
          <span>{stats.completedToday}টি অর্ডার</span>
        </div>
        <div className="stat">
          <small>অটো-ডিলিট টাইমার</small>
          <strong>{settings.autoDeleteMinutes ? `${settings.autoDeleteMinutes}m` : 'বন্ধ'}</strong>
          <span>অ্যাডমিন নীতি</span>
        </div>
      </div>

      <div className="tabs">
        <button
          type="button"
          className={tab === 'pending' ? 'selected' : ''}
          onClick={() => setTab('pending')}
        >
          বাকি <b>{pendingOrders.length}</b>
        </button>
        <button
          type="button"
          className={tab === 'done' ? 'selected' : ''}
          onClick={() => setTab('done')}
        >
          সম্পন্ন <b>{readyAndDoneOrders.length}</b>
        </button>
        <button
          type="button"
          className={tab === 'all' ? 'selected' : ''}
          onClick={() => setTab('all')}
        >
          সকল অর্ডার <b>{orders.length}</b>
        </button>
      </div>

      <section className="panel queue">
        <div className="panelhead">
          <h2>অর্ডার কিউ</h2>
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="টোকেন, অথ কোড, কাস্টমার... (/)"
          />
        </div>

        {visibleOrders.length === 0 ? (
          <div className="empty">
            <div className="emptyicon">
              <Printer />
            </div>
            <h3>বর্তমানে এই তালিকায় কোনো অর্ডার নেই</h3>
            <p>কাস্টমার QR স্ক্যান করে ফাইল আপলোড করলে সাউন্ড সহ রিয়েল-টাইমে এখানে যুক্ত হবে</p>
          </div>
        ) : (
          <div className="order-list">
            {visibleOrders.map((o) => {
              const badge = STATUS_BADGE[o.status] || STATUS_BADGE.pending;
              const currentPrice =
                priceEdits[o.id] !== undefined ? priceEdits[o.id] : String(o.price ?? 0);

              return (
                <article className="order-card" key={o.id}>
                  <div className="order-top">
                    <div className="order-id-row">
                      <span className="token-pill">{o.token}</span>
                      <span className="pin-pill">কোড: {o.authCode}</span>
                      <span className={`status-pill ${badge.cls}`}>{badge.text}</span>
                    </div>
                    <small className="muted">{formatTimeAgo(o.createdAt)}</small>
                  </div>

                  <div className="order-meta">
                    <b>{o.customerName}</b>
                    {o.customerPhone && <span> · {o.customerPhone}</span>}
                    <span className="specs">
                      {' '}
                      ·{' '}
                      {o.serviceType === 'photo_studio'
                        ? `ফটো স্টুডিও (${o.studioPackage || 'passport4'}) · ${o.copies} সেট`
                        : `${o.copies} কপি (${o.pageCount || 1} পাতা) · ${o.colorMode === 'color' ? 'রঙিন' : 'সাদাকালো'} · ${o.paperSize} · ${o.sides === 'double' ? 'উভয় পিঠ' : 'এক পিঠ'}`}
                    </span>
                    {o.bindingType && o.bindingType !== 'none' && (
                      <span className="pin-pill"> বাইন্ডিং: {o.bindingType}</span>
                    )}
                    {o.editAndPrint && <span className="pin-pill"> Edit &amp; Print</span>}
                    {o.paymentMethod && o.paymentMethod !== 'cash' ? (
                      <span className="pin-pill">
                        {' '}
                        {o.paymentMethod.toUpperCase()}
                        {o.paymentTrxId ? `: ${o.paymentTrxId}` : ''}
                      </span>
                    ) : (
                      <span className="pin-pill"> ক্যাশ</span>
                    )}
                    <button
                      type="button"
                      className={`pay-status-chip ${o.paymentStatus === 'paid' ? 'paid' : 'unpaid'}`}
                      onClick={() =>
                        onUpdateOrder(o.id, {
                          paymentStatus: o.paymentStatus === 'paid' ? 'unpaid' : 'paid',
                        })
                      }
                      title="ক্লিক করে পেমেন্ট পরিশোধিত/বাকি পরিবর্তন করুন"
                    >
                      {o.paymentStatus === 'paid' ? '✓ পরিশোধিত' : 'পেমেন্ট বাকি'}
                    </button>
                  </div>

                  {o.notes && <div className="order-note">নোট: {o.notes}</div>}

                  <div className="order-files">
                    {(o.files || []).map((f) => {
                      const fileUrl = `/api/orders/${o.id}/files/${f.id}`;
                      return (
                        <div className="order-file-row" key={f.id}>
                          <FileText size={15} />
                          <span className="fname">{f.originalName}</span>
                          <small>{(f.size / 1024).toFixed(0)} KB</small>
                          <div className="file-actions">
                            {f.deletedFromServer ? (
                              <span className="pin-pill">ডাউনলোড সম্পন্ন (সার্ভার থেকে মুছে ফেলা হয়েছে)</span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreview({ url: fileUrl, file: f, order: o })}
                                  title="প্রিভিউ ও প্রিন্ট"
                                >
                                  <Eye size={14} /> দেখুন
                                </button>
                                <button
                                  type="button"
                                  className="btn-print"
                                  onClick={() => printFileUrl(fileUrl)}
                                  title="সরাসরি প্রিন্ট"
                                >
                                  <Printer size={14} /> প্রিন্ট
                                </button>
                                <a
                                  href={`${fileUrl}?download=1`}
                                  download={f.originalName}
                                  onClick={() => {
                                    setTimeout(() => onNotify('ফাইল ডাউনলোড হয়েছে এবং সার্ভার থেকে মুছে ফেলা হয়েছে।'), 1200);
                                  }}
                                >
                                  <Download size={14} /> সেভ
                                </a>
                                <button
                                  type="button"
                                  onClick={() => onOpenFileInTools(fileUrl, f)}
                                  title="PDF/ছবি টুলে এডিট করুন"
                                >
                                  <WandSparkles size={14} /> টুলস
                                </button>
                                {f.mimeType?.startsWith('image/') && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenFileInTools(fileUrl, f, 'straighten')}
                                    title="বাঁকা ছবি সোজা ও ক্রপ করুন"
                                  >
                                    সোজা করুন
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="order-bottom">
                    <div className="price-edit">
                      <span>বিল ৳</span>
                      <input
                        type="number"
                        min="0"
                        value={currentPrice}
                        onChange={(e) =>
                          setPriceEdits({ ...priceEdits, [o.id]: e.target.value })
                        }
                        onBlur={() => {
                          if (priceEdits[o.id] !== undefined) {
                            onUpdateOrder(o.id, { price: Number(priceEdits[o.id]) || 0 });
                          }
                        }}
                      />
                    </div>
                    <div className="order-actions">
                      {o.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onUpdateOrder(o.id, { status: 'printing' })}
                        >
                          প্রিন্ট শুরু
                        </button>
                      )}
                      {['pending', 'printing'].includes(o.status) && (
                        <button
                          type="button"
                          className="primary-sm"
                          onClick={() =>
                            onUpdateOrder(o.id, {
                              status: 'ready',
                              price: Number(currentPrice) || 0,
                            })
                          }
                        >
                          প্রিন্ট সম্পন্ন (রেডি)
                        </button>
                      )}
                      {o.status === 'ready' && (
                        <button
                          type="button"
                          className="primary-sm"
                          onClick={() =>
                            onUpdateOrder(o.id, {
                              status: 'picked_up',
                              price: Number(currentPrice) || 0,
                            })
                          }
                        >
                          <CheckCircle2 size={14} /> হস্তান্তর সম্পন্ন
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-danger"
                        onClick={() => onDeleteOrder(o.id)}
                        title="অর্ডার মুছুন"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panelhead">
          <h2>সদ্য প্রিন্টেড (পিকআপের জন্য রেডি)</h2>
          <button type="button" onClick={onClearCompleted}>
            সব সম্পন্ন অর্ডার ক্লিয়ার
          </button>
        </div>
        {readyForPickup.length === 0 ? (
          <p className="muted">অর্ডার সম্পন্ন করলে কাউন্টার পিকআপের জন্য এখানে দেখাবে।</p>
        ) : (
          readyForPickup.map((d) => (
            <div className="order" key={d.id}>
              <CheckCircle2 size={17} color="#15946e" />
              <b>{d.token}</b> · {d.customerName} (কোড: {d.authCode}) · ৳{Number(d.price || 0)}
              <span>রেডি</span>
              <button
                type="button"
                onClick={() => onUpdateOrder(d.id, { status: 'picked_up' })}
              >
                পিকআপ দিন
              </button>
            </div>
          ))
        )}
      </section>

      <QrGeneratorPanel settings={settings} onSaveUrl={onSaveQrUrl} onNotify={onNotify} />

      {preview && (
        <div className="modal-backdrop" onClick={() => setPreview(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <b>
                {preview.order.token} — {preview.file.originalName}
              </b>
              <div className="modal-head-actions">
                <button
                  type="button"
                  className="primary"
                  onClick={() => printFileUrl(preview.url)}
                >
                  <Printer size={15} /> প্রিন্ট করুন
                </button>
                <button type="button" className="btn-ghost" onClick={() => setPreview(null)}>
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="modal-body">
              {preview.file.mimeType?.startsWith('image/') ? (
                <img src={preview.url} alt={preview.file.originalName} className="preview-img" />
              ) : (
                <iframe
                  src={preview.url}
                  title={preview.file.originalName}
                  className="preview-frame"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
