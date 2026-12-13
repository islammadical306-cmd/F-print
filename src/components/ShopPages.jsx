import React, { useState } from 'react';
import { Bell, CheckCircle2, Cloud, Server, ShieldCheck, Store, Trash2 } from 'lucide-react';
import { playOrderChime } from '../utils/sound.js';

export function MyShopView({ settings, onSaveSettings }) {
  const [form, setForm] = useState({ ...settings });
  const [saving, setSaving] = useState(false);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(form);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel workpanel">
      <div className="panelhead">
        <div>
          <h2>আমার দোকান ও মূল্য তালিকা</h2>
          <p className="muted">এখানে সেভ করা তথ্য কাস্টমার QR পেজ ও পোস্টারে দেখাবে।</p>
        </div>
        <Store size={22} color="#137c62" />
      </div>

      <form onSubmit={save} className="shop-form">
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

        <div className="form-grid">
          <div className="field">
            <label>যোগাযোগের মোবাইল নম্বর</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="01XXXXXXXXX"
            />
          </div>
          <div className="field">
            <label>দোকানের অবস্থা</label>
            <select
              value={form.isOpen ? 'open' : 'closed'}
              onChange={(e) => setForm({ ...form, isOpen: e.target.value === 'open' })}
            >
              <option value="open">খোলা আছে (কাস্টমার আপলোড চালু)</option>
              <option value="closed">বন্ধ (নতুন আপলোড সাময়িক বন্ধ)</option>
            </select>
          </div>
        </div>

        <div className="form-grid">
          <div className="field">
            <label>সাদাকালো প্রিন্ট (প্রতি পাতা ৳)</label>
            <input
              type="number"
              min="0"
              value={form.bwPrice}
              onChange={(e) => setForm({ ...form, bwPrice: Number(e.target.value) })}
            />
          </div>
          <div className="field">
            <label>রঙিন প্রিন্ট (প্রতি পাতা ৳)</label>
            <input
              type="number"
              min="0"
              value={form.colorPrice}
              onChange={(e) => setForm({ ...form, colorPrice: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="field">
          <label>ঠিকানা</label>
          <input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="দোকানের ঠিকানা লিখুন"
          />
        </div>

        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'সেভ হচ্ছে…' : 'দোকানের তথ্য সেভ করুন'}
        </button>
      </form>
    </section>
  );
}

export function AnalyticsView({ orders, stats }) {
  const bwCount = orders.filter((o) => o.colorMode !== 'color').length;
  const colorCount = orders.filter((o) => o.colorMode === 'color').length;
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
          <small>সাদাকালো প্রিন্ট</small>
          <strong>{bwCount}</strong>
          <span>টি অর্ডার</span>
        </div>
        <div className="stat">
          <small>রঙিন প্রিন্ট</small>
          <strong>{colorCount}</strong>
          <span>টি অর্ডার</span>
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
                {o.colorMode === 'color' ? 'রঙিন' : 'সাদাকালো'})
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
            <b>কাউন্টার QR প্রিন্ট:</b> বাম মেনু থেকে <b>কাস্টম স্ট্যান্ডি পোস্টার</b> খুলে A4 পোস্টার প্রিন্ট করে কাউন্টারে রাখুন।
          </li>
          <li>
            <b>কাস্টমার আপলোড:</b> কাস্টমার মোবাইল দিয়ে QR স্ক্যান করলে <code>/upload</code> পেজ খুলবে; ফাইল পাঠালেই আপনার স্ক্রিনে সাউন্ড সহ অর্ডার চলে আসবে।
          </li>
          <li>
            <b>প্রিন্ট ও এডিট:</b> অর্ডার কার্ড থেকে সরাসরি <b>দেখুন / প্রিন্ট</b> বাটনে প্রিন্ট করুন অথবা <b>টুলস</b> বাটনে চাপ দিয়ে ফাইলটি NID A4 / পাসপোর্ট / মার্জ টুলে খুলুন।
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
            <b>Render (সবচেয়ে সহজ ও প্রস্তাবিত):</b> GitHub রিপোজিটরি Render-এ Web Service হিসেবে যুক্ত করলেই{' '}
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
