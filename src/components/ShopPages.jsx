import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cloud,
  FileText,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { playOrderChime } from '../utils/sound.js';

function ActiveToggle({ checked, onChange }) {
  return (
    <button
      type="button"
      className={`toggle-pill ${checked ? 'active' : 'inactive'}`}
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
    >
      <i />
      <span>{checked ? 'Active' : 'Inactive'}</span>
    </button>
  );
}

function AssetUploader({ label, field, value, onUploaded, onNotify }) {
  const [uploading, setUploading] = useState(false);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('field', field);
      fd.append('file', file);
      const res = await fetch('/api/shop/upload-asset', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        onNotify(data.error || 'ফাইল আপলোড করা যায়নি।');
        return;
      }
      onUploaded(data.settings);
      onNotify(`${label} আপলোড সম্পন্ন হয়েছে।`);
    } catch {
      onNotify('আপলোডের সময় নেটওয়ার্ক সমস্যা হয়েছে।');
    } finally {
      setUploading(false);
    }
  }

  const isPdf = value?.toLowerCase().endsWith('.pdf');

  return (
    <div className="asset-card">
      <div className="asset-top">
        <b>{label}</b>
        <span className={`mini-badge ${value ? 'ok' : 'wait'}`}>
          {value ? 'আপলোড করা আছে' : 'আপলোড বাকি'}
        </span>
      </div>

      {value && (
        <div className="asset-preview">
          {isPdf ? (
            <a href={value} target="_blank" rel="noreferrer" className="btn-link">
              <FileText size={15} /> আপলোড করা ফাইল দেখুন
            </a>
          ) : (
            <img src={value} alt={label} />
          )}
        </div>
      )}

      <label className="asset-upload-btn">
        <Upload size={14} />
        <span>{uploading ? 'আপলোড হচ্ছে…' : value ? 'নতুন ছবি পরিবর্তন করুন' : 'ছবি আপলোড করুন'}</span>
        <input type="file" accept="image/*" onChange={handleFile} disabled={uploading} />
      </label>
    </div>
  );
}

function toNum(val, fallback) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function MyShopView({ settings, onSaveSettings, onSettingsSync, onNotify }) {
  const [subTab, setSubTab] = useState('rates');
  const [form, setForm] = useState(() => structuredClone(settings));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync only when user has no unsaved edits in progress
  useEffect(() => {
    if (!dirty) {
      setForm(structuredClone(settings));
    }
  }, [settings, dirty]);

  const rates = form.rates || {};
  const photoStudio = rates.photoStudio || {};
  const binding = rates.binding || {};
  const bulk = rates.bulkDiscount || {};
  const payments = form.payments || {};

  function updateForm(updater) {
    setDirty(true);
    setForm((prev) => updater(prev));
  }

  function setRateField(key, val) {
    updateForm((prev) => ({
      ...prev,
      rates: { ...(prev.rates || {}), [key]: val },
    }));
  }

  function setNestedRate(group, key, val) {
    updateForm((prev) => ({
      ...prev,
      rates: {
        ...(prev.rates || {}),
        [group]: { ...((prev.rates || {})[group] || {}), [key]: val },
      },
    }));
  }

  function setPaymentField(key, val) {
    updateForm((prev) => ({
      ...prev,
      payments: { ...(prev.payments || {}), [key]: val },
    }));
  }

  async function saveAll(e) {
    e?.preventDefault();
    setSaving(true);
    try {
      const r = form.rates || {};
      const ps = r.photoStudio || {};
      const bd = r.binding || {};
      const bk = r.bulkDiscount || {};
      const normalized = {
        ...form,
        rates: {
          ...r,
          bwA4: toNum(r.bwA4, 15),
          colorA4: toNum(r.colorA4, 20),
          legalSheet: toNum(r.legalSheet, 3),
          a3Sheet: toNum(r.a3Sheet, 15),
          baseEditFee: toNum(r.baseEditFee, 30),
          photoStudio: {
            passport4: toNum(ps.passport4, 30),
            passport8: toNum(ps.passport8, 50),
            stamp4: toNum(ps.stamp4, 20),
            photo4R: toNum(ps.photo4R, 20),
            a4PhotoSheet: toNum(ps.a4PhotoSheet, 60),
          },
          binding: {
            spiral: toNum(bd.spiral, 30),
            tape: toNum(bd.tape, 20),
            hardcover: toNum(bd.hardcover, 300),
          },
          bulkDiscount: {
            tier1MinPages: toNum(bk.tier1MinPages, 50),
            tier1Percent: toNum(bk.tier1Percent, 10),
            tier2MinPages: toNum(bk.tier2MinPages, 100),
            tier2Percent: toNum(bk.tier2Percent, 15),
          },
        },
      };
      await onSaveSettings(normalized);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    setDirty(false);
    setForm(structuredClone(settings));
    onNotify('অসংরক্ষিত পরিবর্তন বাতিল করা হয়েছে।');
  }

  return (
    <section className="shop-profile-wrap">
      <div className="panel profile-header-card">
        <div className="profile-header-top">
          <div>
            <div className="profile-title-row">
              <h2>আমার দোকান ও প্রিন্ট রেট সেটআপ</h2>
              {dirty && <span className="ver-badge ver-pend">পরিবর্তন সেভ করা বাকি</span>}
            </div>
            <p className="muted">
              দোকানের ছবি, সময়সূচি, প্রিন্ট রেট, বাল্ক ডিসকাউন্ট এবং অনলাইন ও ক্যাশ পেমেন্ট নিয়ন্ত্রণ করুন
            </p>
          </div>
          <span className={`pill-status ${form.isOpen ? 'open' : 'closed'}`}>
            <i /> {form.isOpen ? 'দোকান খোলা' : 'দোকান বন্ধ'}
          </span>
        </div>

        <div className="profile-subtabs">
          <button
            type="button"
            className={subTab === 'identity' ? 'on' : ''}
            onClick={() => setSubTab('identity')}
          >
            🏪 Shop Identity &amp; Photo
          </button>
          <button
            type="button"
            className={subTab === 'rates' ? 'on' : ''}
            onClick={() => setSubTab('rates')}
          >
            🏷️ Rates &amp; Bulk Discounts
          </button>
          <button
            type="button"
            className={subTab === 'payments' ? 'on' : ''}
            onClick={() => setSubTab('payments')}
          >
            💳 bKash, Nagad &amp; Cash Payment
          </button>
        </div>
      </div>

      <form onSubmit={saveAll}>
        {subTab === 'identity' && (
          <div className="panel">
            <h3>🏪 দোকানের পরিচয়, সময়সূচি ও ব্র্যান্ডিং ছবি</h3>
            <div className="form-grid">
              <div className="field">
                <label>দোকানের নাম</label>
                <input
                  value={form.shopName ?? ''}
                  onChange={(e) => updateForm((p) => ({ ...p, shopName: e.target.value }))}
                />
              </div>
              <div className="field">
                <label>স্লোগান / সাবটাইটেল</label>
                <input
                  value={form.tagline ?? ''}
                  onChange={(e) => updateForm((p) => ({ ...p, tagline: e.target.value }))}
                />
              </div>
            </div>

            <div className="form-grid three">
              <div className="field">
                <label>যোগাযোগের মোবাইল নম্বর</label>
                <input
                  type="tel"
                  value={form.phone ?? ''}
                  onChange={(e) => updateForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="01XXXXXXXXX"
                />
              </div>
              <div className="field">
                <label>খোলা থাকার সময় (Hours)</label>
                <input
                  value={form.hours ?? ''}
                  onChange={(e) => updateForm((p) => ({ ...p, hours: e.target.value }))}
                  placeholder="সকাল ৮:০০ - রাত ১০:০০"
                />
              </div>
              <div className="field">
                <label>দোকানের অবস্থা</label>
                <select
                  value={form.isOpen ? 'open' : 'closed'}
                  onChange={(e) =>
                    updateForm((p) => ({ ...p, isOpen: e.target.value === 'open' }))
                  }
                >
                  <option value="open">খোলা আছে (আপলোড চালু)</option>
                  <option value="closed">বন্ধ (আপলোড সাময়িক বন্ধ)</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label>দোকানের ঠিকানা</label>
              <input
                value={form.address ?? ''}
                onChange={(e) => updateForm((p) => ({ ...p, address: e.target.value }))}
                placeholder="দোকানের পূর্ণ ঠিকানা লিখুন"
              />
            </div>

            <div className="form-grid asset-grid">
              <AssetUploader
                label="দোকানের লোগো / ব্র্যান্ডিং ছবি"
                field="shopLogoUrl"
                value={form.shopLogoUrl}
                onUploaded={(s) => {
                  onSettingsSync(s);
                  setForm((p) => ({ ...p, shopLogoUrl: s.shopLogoUrl }));
                }}
                onNotify={onNotify}
              />
              <AssetUploader
                label="দোকানের ব্যানার / কাউন্টার ছবি"
                field="shopBannerUrl"
                value={form.shopBannerUrl}
                onUploaded={(s) => {
                  onSettingsSync(s);
                  setForm((p) => ({ ...p, shopBannerUrl: s.shopBannerUrl }));
                }}
                onNotify={onNotify}
              />
            </div>
          </div>
        )}

        {subTab === 'rates' && (
          <div className="rates-stack">
            <div className="panel">
              <h3>🏷️ Standard Sheet &amp; Print Rates</h3>
              <div className="form-grid four-cols">
                <div className="field">
                  <label>B&amp;W A4 Rate (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={rates.bwA4 ?? ''}
                    onChange={(e) => setRateField('bwA4', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Color A4 Rate (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={rates.colorA4 ?? ''}
                    onChange={(e) => setRateField('colorA4', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Legal Sheet Rate (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={rates.legalSheet ?? ''}
                    onChange={(e) => setRateField('legalSheet', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>A3 Sheet Rate (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={rates.a3Sheet ?? ''}
                    onChange={(e) => setRateField('a3Sheet', e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="rate-card-head">
                <h3>🖼️ Photo Studio Rates (Glossy Paper)</h3>
                <ActiveToggle
                  checked={Boolean(rates.photoStudioActive)}
                  onChange={(v) => setRateField('photoStudioActive', v)}
                />
              </div>
              <div className="form-grid five-cols">
                <div className="field">
                  <label>Passport 4-Pack (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={photoStudio.passport4 ?? ''}
                    onChange={(e) => setNestedRate('photoStudio', 'passport4', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Passport 8-Pack (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={photoStudio.passport8 ?? ''}
                    onChange={(e) => setNestedRate('photoStudio', 'passport8', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Stamp 4-Pack (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={photoStudio.stamp4 ?? ''}
                    onChange={(e) => setNestedRate('photoStudio', 'stamp4', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>4R Photo 4x6&quot; (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={photoStudio.photo4R ?? ''}
                    onChange={(e) => setNestedRate('photoStudio', 'photo4R', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>A4 Photo Sheet (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={photoStudio.a4PhotoSheet ?? ''}
                    onChange={(e) => setNestedRate('photoStudio', 'a4PhotoSheet', e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="rate-card-head">
                <h3>📖 Book Binding Extra Rates</h3>
                <ActiveToggle
                  checked={Boolean(rates.bindingActive)}
                  onChange={(v) => setRateField('bindingActive', v)}
                />
              </div>
              <div className="form-grid three">
                <div className="field">
                  <label>Spiral Binding (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={binding.spiral ?? ''}
                    onChange={(e) => setNestedRate('binding', 'spiral', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Tape Binding (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={binding.tape ?? ''}
                    onChange={(e) => setNestedRate('binding', 'tape', e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Hardcover Thesis (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={binding.hardcover ?? ''}
                    onChange={(e) => setNestedRate('binding', 'hardcover', e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="rate-card-head">
                <h3>✏️ Document Editing Fee (Word / Photoshop)</h3>
                <ActiveToggle
                  checked={Boolean(rates.editFeeActive)}
                  onChange={(v) => setRateField('editFeeActive', v)}
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Base Edit Charge / File (৳)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={rates.baseEditFee ?? ''}
                    onChange={(e) => setRateField('baseEditFee', e.target.value)}
                  />
                </div>
              </div>
              <p className="muted">
                Added to normal print rates when customer chooses Edit &amp; Print.
              </p>
            </div>

            <div className="panel">
              <div className="rate-card-head">
                <h3>Auto Bulk Discount Rules</h3>
                <ActiveToggle
                  checked={Boolean(rates.bulkDiscountActive)}
                  onChange={(v) => setRateField('bulkDiscountActive', v)}
                />
              </div>
              <div className="form-grid four-cols">
                <div className="field">
                  <label>Tier 1: Min Pages</label>
                  <input
                    type="number"
                    min="1"
                    value={bulk.tier1MinPages ?? ''}
                    onChange={(e) =>
                      setNestedRate('bulkDiscount', 'tier1MinPages', e.target.value)
                    }
                  />
                </div>
                <div className="field">
                  <label>Tier 1: Discount %</label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    value={bulk.tier1Percent ?? ''}
                    onChange={(e) =>
                      setNestedRate('bulkDiscount', 'tier1Percent', e.target.value)
                    }
                  />
                </div>
                <div className="field">
                  <label>Tier 2: Min Pages</label>
                  <input
                    type="number"
                    min="1"
                    value={bulk.tier2MinPages ?? ''}
                    onChange={(e) =>
                      setNestedRate('bulkDiscount', 'tier2MinPages', e.target.value)
                    }
                  />
                </div>
                <div className="field">
                  <label>Tier 2: Discount %</label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    value={bulk.tier2Percent ?? ''}
                    onChange={(e) =>
                      setNestedRate('bulkDiscount', 'tier2Percent', e.target.value)
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {subTab === 'payments' && (
          <div className="rates-stack">
            <div className="panel">
              <div className="rate-card-head">
                <h3>💵 সরাসরি দোকান ক্যাশ পেমেন্ট (Cash at Counter)</h3>
                <ActiveToggle
                  checked={payments.cashActive !== false}
                  onChange={(v) => setPaymentField('cashActive', v)}
                />
              </div>
              <p className="muted">
                চালু থাকলে কাস্টমার অর্ডার পাঠানোর সময় &ldquo;সরাসরি দোকানে ক্যাশ পেমেন্ট&rdquo; অপশন নির্বাচন করতে পারবে।
              </p>
            </div>

            <div className="panel">
              <div className="rate-card-head">
                <h3>💳 bKash Account (অনলাইন পেমেন্ট)</h3>
                <ActiveToggle
                  checked={Boolean(payments.bkashActive)}
                  onChange={(v) => setPaymentField('bkashActive', v)}
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>bKash Number</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={payments.bkashNumber ?? ''}
                    onChange={(e) => setPaymentField('bkashNumber', e.target.value)}
                    placeholder="01XXXXXXXXX"
                  />
                </div>
                <div className="field">
                  <label>Account Type</label>
                  <select
                    value={payments.bkashType || 'Personal'}
                    onChange={(e) => setPaymentField('bkashType', e.target.value)}
                  >
                    <option value="Personal">Personal (Send Money)</option>
                    <option value="Merchant">Merchant (Payment)</option>
                    <option value="Agent">Agent (Cash Out)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="rate-card-head">
                <h3>💳 Nagad Account (অনলাইন পেমেন্ট)</h3>
                <ActiveToggle
                  checked={Boolean(payments.nagadActive)}
                  onChange={(v) => setPaymentField('nagadActive', v)}
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Nagad Number</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={payments.nagadNumber ?? ''}
                    onChange={(e) => setPaymentField('nagadNumber', e.target.value)}
                    placeholder="01XXXXXXXXX"
                  />
                </div>
                <div className="field">
                  <label>Account Type</label>
                  <select
                    value={payments.nagadType || 'Personal'}
                    onChange={(e) => setPaymentField('nagadType', e.target.value)}
                  >
                    <option value="Personal">Personal (Send Money)</option>
                    <option value="Merchant">Merchant (Payment)</option>
                    <option value="Agent">Agent (Cash Out)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="field">
                <label>পেমেন্ট নির্দেশনা (কাস্টমার পোর্টালে দেখাবে)</label>
                <input
                  value={payments.paymentNote ?? ''}
                  onChange={(e) => setPaymentField('paymentNote', e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        <div className="profile-footer-bar">
          <button type="button" className="btn-ghost" onClick={handleCancel}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={saving}>
            {saving ? 'সেভ হচ্ছে…' : 'সব তথ্য সেভ করুন'}
          </button>
        </div>
      </form>
    </section>
  );
}

export function AnalyticsView({ orders, stats }) {
  const bwCount = orders.filter((o) => o.colorMode !== 'color').length;
  const colorCount = orders.filter((o) => o.colorMode === 'color').length;
  const studioCount = orders.filter((o) => o.serviceType === 'photo_studio').length;
  const totalFiles = orders.reduce((s, o) => s + (o.files?.length || 0), 0);

  return (
    <>
      <div className="quickgrid">
        <div className="stat">
          <small>মোট অর্ডার (সক্রিয় কিউ)</small>
          <strong>{orders.length}</strong>
          <span>{totalFiles}টি ফাইল</span>
        </div>
        <div className="stat">
          <small>আজকের মোট আয়</small>
          <strong>৳{Number(stats.revenueToday || 0).toFixed(2)}</strong>
          <span>{stats.completedToday}টি অর্ডার সম্পন্ন</span>
        </div>
        <div className="stat">
          <small>সাদাকালো / রঙিন</small>
          <strong>{bwCount} / {colorCount}</strong>
          <span>প্রিন্ট অনুপাত</span>
        </div>
        <div className="stat">
          <small>ফটো স্টুডিও অর্ডার</small>
          <strong>{studioCount}</strong>
          <span>গ্লসি ফটো সার্ভিস</span>
        </div>
      </div>
      <section className="panel">
        <h2>সাম্প্রতিক অর্ডার সারাংশ</h2>
        {orders.length === 0 ? (
          <p className="muted">এখনো কোনো অর্ডার আসেনি।</p>
        ) : (
          <div className="analytics-list">
            {orders.slice(0, 12).map((o) => (
              <div className="order" key={o.id}>
                <b>{o.token}</b> · {o.customerName} · {o.copies} কপি (
                {o.serviceType === 'photo_studio'
                  ? 'ফটো স্টুডিও'
                  : o.colorMode === 'color'
                  ? 'রঙিন'
                  : 'সাদাকালো'}
                )
                <span>৳{Number(o.price || 0)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export function GuideView({ runtime }) {
  return (
    <div className="guide-grid">
      <section className="panel">
        <h2>দোকানদার ব্যবহার গাইড</h2>
        <ol className="guide-steps">
          <li>
            <b>দোকান ও রেট সেটআপ:</b> <b>আমার দোকান</b> মেনু থেকে দোকানের ছবি, প্রিন্ট রেট, বাইন্ডিং রেট, বাল্ক ডিসকাউন্ট ও bKash/Nagad/ক্যাশ পেমেন্ট সেট করুন।
          </li>
          <li>
            <b>কাউন্টার QR প্রিন্ট:</b> <b>কাস্টম স্ট্যান্ডি পোস্টার</b> খুলে A4 পোস্টার প্রিন্ট করে কাউন্টারে রাখুন।
          </li>
          <li>
            <b>বাঁকা-তেরা ছবি সোজা করা:</b> কাস্টমার বাঁকা ছবি পাঠালে অর্ডার কার্ডের <b>সোজা করুন</b> বাটনে চাপ দিন—৪ কোণা টেনে বা সূক্ষ্ম ঘোরানো দিয়ে একদম সোজা করে প্রিন্ট করতে পারবেন।
          </li>
          <li>
            <b>পিকআপ সম্পন্ন:</b> প্রিন্ট শেষ হলে <b>প্রিন্ট সম্পন্ন (রেডি)</b> চাপুন—কাস্টমারের মোবাইলেও সাথে সাথে &ldquo;রেডি&rdquo; স্ট্যাটাস দেখাবে।
          </li>
        </ol>
      </section>

      <section className="panel">
        <h2><Cloud size={17} /> Render ও Vercel ডিপ্লয়মেন্ট তথ্য</h2>
        <p className="muted">
          বর্তমান রানটাইম: <b>{runtime.platform}</b> · পার্সিস্টেন্ট স্টোরেজ:{' '}
          <b>{runtime.persistentStorage ? 'সক্রিয়' : 'সাময়িক (Ephemeral)'}</b> · সর্বোচ্চ আপলোড:{' '}
          <b>{runtime.maxUploadMb} MB</b>
        </p>
        <ul className="guide-steps">
          <li>
            <b>Render (প্রস্তাবিত):</b> GitHub রিপোজিটরি Render-এ Web Service হিসেবে যুক্ত করলেই{' '}
            <code>render.yaml</code> অনুযায়ী অটো-বিল্ড হবে। বড় ফাইল (25 MB পর্যন্ত) ও রিয়েল-টাইম SSE সরাসরি কাজ করবে।
          </li>
          <li>
            <b>Vercel:</b> <code>vercel.json</code> ও <code>api/index.js</code> যুক্ত করা আছে। Vercel serverless-এ ফাইল সাইজ সীমা 4 MB এবং স্থায়ী অর্ডারের জন্য Upstash Redis env vars (<code>UPSTASH_REDIS_REST_URL</code>, <code>UPSTASH_REDIS_REST_TOKEN</code>) যুক্ত করা উত্তম।
          </li>
        </ul>
      </section>
    </div>
  );
}

export function SettingsView({ settings, onSaveSettings, onClearCompleted, onNotify }) {
  return (
    <section className="panel workpanel">
      <h2><ShieldCheck size={18} /> সিস্টেম সেটিংস ও অ্যাডমিন নীতি</h2>

      <div className="setting-row">
        <div>
          <b>নতুন অর্ডারে সাউন্ড নোটিফিকেশন</b>
          <p className="muted">কাস্টমার ফাইল পাঠালে কাউন্টার পিসিতে বেল সাউন্ড বাজবে।</p>
        </div>
        <div className="setting-actions">
          <button
            type="button"
            onClick={() => {
              playOrderChime();
              onNotify('সাউন্ড টেস্ট চালানো হয়েছে।');
            }}
          >
            <Bell size={14} /> টেস্ট
          </button>
          <button
            type="button"
            className={settings.soundEnabled ? 'primary' : ''}
            onClick={() => onSaveSettings({ soundEnabled: !settings.soundEnabled })}
          >
            {settings.soundEnabled ? 'চালু আছে' : 'বন্ধ আছে'}
          </button>
        </div>
      </div>

      <div className="setting-row">
        <div>
          <b>অটো-ডিলিট টাইমার (প্রাইভেসি নীতি)</b>
          <p className="muted">অর্ডার সম্পন্ন বা হস্তান্তরের কতক্ষণ পর ফাইল সার্ভার থেকে স্বয়ংক্রিয়ভাবে মুছে যাবে।</p>
        </div>
        <select
          value={settings.autoDeleteMinutes}
          onChange={(e) => onSaveSettings({ autoDeleteMinutes: Number(e.target.value) })}
        >
          <option value={15}>১৫ মিনিট (সুপারিশকৃত)</option>
          <option value={30}>৩০ মিনিট</option>
          <option value={60}>১ ঘণ্টা</option>
          <option value={120}>২ ঘণ্টা</option>
          <option value={0}>বন্ধ (ম্যানুয়াল)</option>
        </select>
      </div>

      <div className="setting-row">
        <div>
          <b>সম্পন্ন অর্ডার ও ফাইল পরিষ্কার করুন</b>
          <p className="muted">সব রেডি/হস্তান্তরিত অর্ডারের ফাইল সার্ভার থেকে এখনই মুছে ফেলুন।</p>
        </div>
        <button type="button" className="btn-danger-text" onClick={onClearCompleted}>
          <Trash2 size={14} /> এখনই ক্লিয়ার করুন
        </button>
      </div>

      <div className="setting-note">
        <Server size={15} />
        <span>লোকাল টুলকিটের সব PDF/ছবি প্রসেসিং শুধু আপনার ব্রাউজারেই হয়।</span>
        <CheckCircle2 size={15} color="#137c62" />
      </div>
    </section>
  );
}
