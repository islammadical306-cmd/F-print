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
              <FileText size={15} /> আপলোড করা PDF দেখুন
            </a>
          ) : (
            <img src={value} alt={label} />
          )}
        </div>
      )}

      <label className="asset-upload-btn">
        <Upload size={14} />
        <span>{uploading ? 'আপলোড হচ্ছে…' : value ? 'নতুন ফাইল পরিবর্তন করুন' : 'ফাইল আপলোড করুন'}</span>
        <input type="file" accept="image/*,.pdf" onChange={handleFile} disabled={uploading} />
      </label>
    </div>
  );
}

export function MyShopView({ settings, onSaveSettings, onSettingsSync, onNotify }) {
  const [subTab, setSubTab] = useState('rates');
  const [form, setForm] = useState(() => structuredClone(settings));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(structuredClone(settings));
  }, [settings]);

  const rates = form.rates || {};
  const photoStudio = rates.photoStudio || {};
  const binding = rates.binding || {};
  const bulk = rates.bulkDiscount || {};
  const payments = form.payments || {};

  function setRateField(key, val) {
    setForm((prev) => ({
      ...prev,
      rates: { ...prev.rates, [key]: val },
    }));
  }

  function setNestedRate(group, key, val) {
    setForm((prev) => ({
      ...prev,
      rates: {
        ...prev.rates,
        [group]: { ...prev.rates[group], [key]: val },
      },
    }));
  }

  function setPaymentField(key, val) {
    setForm((prev) => ({
      ...prev,
      payments: { ...prev.payments, [key]: val },
    }));
  }

  async function saveAll(e) {
    e?.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(form);
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    setForm(structuredClone(settings));
    onNotify('অসংরক্ষিত পরিবর্তন বাতিল করা হয়েছে।');
  }

  const badgeClass =
    form.verificationStatus === 'VERIFIED'
      ? 'ver-ok'
      : form.verificationStatus === 'SUBMITTED'
      ? 'ver-sub'
      : 'ver-pend';

  return (
    <section className="shop-profile-wrap">
      <div className="panel profile-header-card">
        <div className="profile-header-top">
          <div>
            <div className="profile-title-row">
              <h2>Shop Profile & Business Verification</h2>
              <span className={`ver-badge ${badgeClass}`}>
                {form.verificationStatus || 'PENDING VERIFICATION'}
              </span>
            </div>
            <p className="muted">
              Manage shop branding photos, trade license scan, owner NID & hours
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
            🏪 Shop Identity & Photo
          </button>
          <button
            type="button"
            className={subTab === 'verification' ? 'on' : ''}
            onClick={() => setSubTab('verification')}
          >
            📜 Trade License & Owner NID
          </button>
          <button
            type="button"
            className={subTab === 'rates' ? 'on' : ''}
            onClick={() => setSubTab('rates')}
          >
            🏷️ Rates & Bulk Discounts
          </button>
          <button
            type="button"
            className={subTab === 'payments' ? 'on' : ''}
            onClick={() => setSubTab('payments')}
          >
            💳 bKash & Nagad Accounts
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
                  value={form.shopName}
                  onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                />
              </div>
              <div className="field">
                <label>স্লোগান / সাবটাইটেল</label>
                <input
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                />
              </div>
            </div>

            <div className="form-grid three">
              <div className="field">
                <label>যোগাযোগের মোবাইল নম্বর</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="01XXXXXXXXX"
                />
              </div>
              <div className="field">
                <label>খোলা থাকার সময় (Hours)</label>
                <input
                  value={form.hours || ''}
                  onChange={(e) => setForm({ ...form, hours: e.target.value })}
                  placeholder="সকাল ৮:০০ - রাত ১০:০০"
                />
              </div>
              <div className="field">
                <label>দোকানের অবস্থা</label>
                <select
                  value={form.isOpen ? 'open' : 'closed'}
                  onChange={(e) => setForm({ ...form, isOpen: e.target.value === 'open' })}
                >
                  <option value="open">খোলা আছে (আপলোড চালু)</option>
                  <option value="closed">বন্ধ (আপলোড সাময়িক বন্ধ)</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label>দোকানের ঠিকানা</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="দোকানের পূর্ণ ঠিকানা লিখুন"
              />
            </div>

            <div className="form-grid asset-grid">
              <AssetUploader
                label="দোকানের লোগো / ব্র্যান্ডিং ছবি"
                field="shopLogoUrl"
                value={form.shopLogoUrl}
                onUploaded={onSettingsSync}
                onNotify={onNotify}
              />
              <AssetUploader
                label="দোকানের ব্যানার / কাউন্টার ছবি"
                field="shopBannerUrl"
                value={form.shopBannerUrl}
                onUploaded={onSettingsSync}
                onNotify={onNotify}
              />
            </div>
          </div>
        )}

        {subTab === 'verification' && (
          <div className="panel">
            <h3>📜 ট্রেড লাইসেন্স ও মালিকের NID ভেরিফিকেশন</h3>
            <div className="form-grid three">
              <div className="field">
                <label>মালিকের নাম (NID অনুযায়ী)</label>
                <input
                  value={form.ownerName || ''}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  placeholder="পূর্ণ নাম"
                />
              </div>
              <div className="field">
                <label>মালিকের NID নম্বর</label>
                <input
                  value={form.ownerNidNumber || ''}
                  onChange={(e) => setForm({ ...form, ownerNidNumber: e.target.value })}
                  placeholder="10 / 13 / 17 ডিজিট"
                />
              </div>
              <div className="field">
                <label>ট্রেড লাইসেন্স নম্বর</label>
                <input
                  value={form.tradeLicenseNumber || ''}
                  onChange={(e) => setForm({ ...form, tradeLicenseNumber: e.target.value })}
                  placeholder="লাইসেন্স নং"
                />
              </div>
            </div>

            <div className="form-grid three asset-grid">
              <AssetUploader
                label="ট্রেড লাইসেন্স স্ক্যান (PDF/ছবি)"
                field="tradeLicenseScanUrl"
                value={form.tradeLicenseScanUrl}
                onUploaded={onSettingsSync}
                onNotify={onNotify}
              />
              <AssetUploader
                label="মালিকের NID (সামনের দিক)"
                field="ownerNidFrontUrl"
                value={form.ownerNidFrontUrl}
                onUploaded={onSettingsSync}
                onNotify={onNotify}
              />
              <AssetUploader
                label="মালিকের NID (পেছনের দিক)"
                field="ownerNidBackUrl"
                value={form.ownerNidBackUrl}
                onUploaded={onSettingsSync}
                onNotify={onNotify}
              />
            </div>

            <div className="field verification-select-row">
              <label>ভেরিফিকেশন স্ট্যাটাস</label>
              <select
                value={form.verificationStatus || 'PENDING VERIFICATION'}
                onChange={(e) => setForm({ ...form, verificationStatus: e.target.value })}
              >
                <option value="PENDING VERIFICATION">PENDING VERIFICATION</option>
                <option value="SUBMITTED">SUBMITTED (রিভিউয়ের জন্য জমা হয়েছে)</option>
                <option value="VERIFIED">VERIFIED (যাচাইকৃত)</option>
              </select>
            </div>
          </div>
        )}

        {subTab === 'rates' && (
          <div className="rates-stack">
            <div className="panel">
              <h3>🏷️ Standard Sheet & Print Rates</h3>
              <div className="form-grid four-cols">
                <div className="field">
                  <label>B&W A4 Rate (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={rates.bwA4 ?? 15}
                    onChange={(e) => setRateField('bwA4', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>Color A4 Rate (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={rates.colorA4 ?? 20}
                    onChange={(e) => setRateField('colorA4', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>Legal Sheet Rate (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={rates.legalSheet ?? 3}
                    onChange={(e) => setRateField('legalSheet', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>A3 Sheet Rate (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={rates.a3Sheet ?? 15}
                    onChange={(e) => setRateField('a3Sheet', Number(e.target.value))}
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
                    step="0.5"
                    min="0"
                    value={photoStudio.passport4 ?? 30}
                    onChange={(e) => setNestedRate('photoStudio', 'passport4', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>Passport 8-Pack (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={photoStudio.passport8 ?? 50}
                    onChange={(e) => setNestedRate('photoStudio', 'passport8', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>Stamp 4-Pack (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={photoStudio.stamp4 ?? 20}
                    onChange={(e) => setNestedRate('photoStudio', 'stamp4', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>4R Photo 4x6&quot; (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={photoStudio.photo4R ?? 20}
                    onChange={(e) => setNestedRate('photoStudio', 'photo4R', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>A4 Photo Sheet (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={photoStudio.a4PhotoSheet ?? 60}
                    onChange={(e) => setNestedRate('photoStudio', 'a4PhotoSheet', Number(e.target.value))}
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
                    step="0.5"
                    min="0"
                    value={binding.spiral ?? 30}
                    onChange={(e) => setNestedRate('binding', 'spiral', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>Tape Binding (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={binding.tape ?? 20}
                    onChange={(e) => setNestedRate('binding', 'tape', Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>Hardcover Thesis (৳)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={binding.hardcover ?? 300}
                    onChange={(e) => setNestedRate('binding', 'hardcover', Number(e.target.value))}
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
                    step="0.5"
                    min="0"
                    value={rates.baseEditFee ?? 30}
                    onChange={(e) => setRateField('baseEditFee', Number(e.target.value))}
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
                    value={bulk.tier1MinPages ?? 50}
                    onChange={(e) =>
                      setNestedRate('bulkDiscount', 'tier1MinPages', Number(e.target.value))
                    }
                  />
                </div>
                <div className="field">
                  <label>Tier 1: Discount %</label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    value={bulk.tier1Percent ?? 10}
                    onChange={(e) =>
                      setNestedRate('bulkDiscount', 'tier1Percent', Number(e.target.value))
                    }
                  />
                </div>
                <div className="field">
                  <label>Tier 2: Min Pages</label>
                  <input
                    type="number"
                    min="1"
                    value={bulk.tier2MinPages ?? 100}
                    onChange={(e) =>
                      setNestedRate('bulkDiscount', 'tier2MinPages', Number(e.target.value))
                    }
                  />
                </div>
                <div className="field">
                  <label>Tier 2: Discount %</label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    value={bulk.tier2Percent ?? 15}
                    onChange={(e) =>
                      setNestedRate('bulkDiscount', 'tier2Percent', Number(e.target.value))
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
                <h3>💳 bKash Account</h3>
                <ActiveToggle
                  checked={Boolean(payments.bkashActive)}
                  onChange={(v) => setPaymentField('bkashActive', v)}
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>bKash Number</label>
                  <input
                    value={payments.bkashNumber || ''}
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
                    <option value="Agent">Agent</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="rate-card-head">
                <h3>💳 Nagad Account</h3>
                <ActiveToggle
                  checked={Boolean(payments.nagadActive)}
                  onChange={(v) => setPaymentField('nagadActive', v)}
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Nagad Number</label>
                  <input
                    value={payments.nagadNumber || ''}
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
                    <option value="Agent">Agent</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="field">
                <label>পেমেন্ট নির্দেশনা (কাস্টমার পোর্টালে দেখাবে)</label>
                <input
                  value={payments.paymentNote || ''}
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
            <b>দোকান ও রেট সেটআপ:</b> <b>আমার দোকান</b> মেনু থেকে দোকানের ছবি, ট্রেড লাইসেন্স, NID, প্রিন্ট রেট ও bKash/Nagad নম্বর সেট করুন।
          </li>
          <li>
            <b>কাউন্টার QR প্রিন্ট:</b> <b>কাস্টম স্ট্যান্ডি পোস্টার</b> খুলে A4 পোস্টার প্রিন্ট করে কাউন্টারে রাখুন।
          </li>
          <li>
            <b>বাঁকা-তেরা ছবি সোজা করা:</b> কাস্টমার বাঁকা ছবি পাঠালে অর্ডার কার্ডের <b>সোজা করুন</b> বাটনে চাপ দিন—৪ কোণা টেনে বা সূক্ষ্ম ঘোরানো দিয়ে একদম সোজা করে প্রিন্ট করতে পারবেন।
          </li>
          <li>
            <b>পিকআপ সম্পন্ন:</b> প্রিন্ট শেষ হলে <b>প্রিন্ট সম্পন্ন (রেডি)</b> চাপুন—কাস্টমারের মোবাইলেও সাথে সাথে "রেডি" স্ট্যাটাস দেখাবে।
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
