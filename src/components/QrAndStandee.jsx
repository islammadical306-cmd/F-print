import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, ExternalLink, Printer, QrCode } from 'lucide-react';

export function useQrImage(url) {
  const [qrUrl, setQrUrl] = useState('');
  useEffect(() => {
    if (!url) return;
    QRCode.toDataURL(url, {
      width: 420,
      margin: 2,
      color: { dark: '#102a43', light: '#ffffff' },
    })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [url]);
  return qrUrl;
}

export function QrGeneratorPanel({ settings, onSaveUrl, onNotify }) {
  const defaultUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/upload` : 'https://your-shop.onrender.com/upload';
  const [urlInput, setUrlInput] = useState(settings.publicBaseUrl || defaultUrl);
  const qrDataUrl = useQrImage(urlInput);

  useEffect(() => {
    if (settings.publicBaseUrl) {
      setUrlInput(settings.publicBaseUrl);
    } else if (typeof window !== 'undefined') {
      setUrlInput(`${window.location.origin}/upload`);
    }
  }, [settings.publicBaseUrl]);

  function downloadQr() {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'shop-upload-qr.png';
    a.click();
    onNotify('QR কোড PNG ডাউনলোড হয়েছে।');
  }

  function copyLink() {
    navigator.clipboard?.writeText(urlInput).then(() => {
      onNotify('কাস্টমার আপলোড লিংক কপি হয়েছে।');
    });
  }

  return (
    <section className="panel qr-panel">
      <div className="qr-grid">
        <div>
          <h2>কাউন্টার QR কোড · Customer Upload QR</h2>
          <p className="muted">
            কাস্টমার মোবাইল ক্যামেরা দিয়ে এই QR স্ক্যান করলেই সরাসরি আপনার কাউন্টারে ফাইল পাঠাতে পারবে।
          </p>
          <div className="inline qr-input-row">
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://your-shop.onrender.com/upload"
            />
            <button
              type="button"
              onClick={() => onSaveUrl(urlInput)}
            >
              URL সেভ
            </button>
          </div>
          <div className="qr-btns">
            <button type="button" className="primary" onClick={downloadQr} disabled={!qrDataUrl}>
              <Download size={15} /> QR সেভ (PNG)
            </button>
            <button type="button" onClick={copyLink}>
              <Copy size={15} /> লিংক কপি
            </button>
            <a className="btn-link" href="/upload" target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> কাস্টমার পেজ খুলুন
            </a>
          </div>
        </div>
        <div className="qr-preview-box">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="Shop QR Code" />
          ) : (
            <QrCode size={72} />
          )}
          <small>স্ক্যান করে ফাইল পাঠান</small>
        </div>
      </div>
    </section>
  );
}

export function StandeePosterView({ settings }) {
  const uploadUrl =
    settings.publicBaseUrl ||
    (typeof window !== 'undefined' ? `${window.location.origin}/upload` : '');
  const qrDataUrl = useQrImage(uploadUrl);

  return (
    <section className="panel standee-wrap">
      <div className="panelhead no-print">
        <div>
          <h2>কাস্টম কাউন্টার স্ট্যান্ডি পোস্টার (A4 প্রিন্ট)</h2>
          <p className="muted">প্রিন্ট করে লেমিনেট করে দোকানের কাউন্টারে রাখুন।</p>
        </div>
        <button type="button" className="primary" onClick={() => window.print()}>
          <Printer size={16} /> পোস্টার প্রিন্ট করুন
        </button>
      </div>

      <div className="standee-poster">
        <div className="poster-head">
          <div className="poster-mark">ই</div>
          <div>
            <h1>{settings.shopName}</h1>
            <p>{settings.tagline}{settings.phone ? ` · ${settings.phone}` : ''}</p>
          </div>
        </div>

        <div className="poster-banner">মোবাইল থেকে সরাসরি প্রিন্টের ফাইল পাঠান!</div>

        <div className="poster-qr">
          {qrDataUrl && <img src={qrDataUrl} alt="Counter QR" />}
          <span className="poster-url">{uploadUrl}</span>
        </div>

        <div className="poster-steps">
          <div><b>১.</b> মোবাইলের ক্যামেরা বা QR স্ক্যানার দিয়ে কোডটি স্ক্যান করুন</div>
          <div><b>২.</b> PDF, ছবি বা ডকুমেন্ট ফাইল সিলেক্ট করে কপি সংখ্যা দিন</div>
          <div><b>৩.</b> স্ক্রিনে পাওয়া টোকেন নম্বর কাউন্টারে দেখিয়ে প্রিন্ট সংগ্রহ করুন</div>
        </div>

        <div className="poster-footer">
          সাদাকালো A4: ৳{settings.rates?.bwA4 ?? settings.bwPrice}/পাতা · রঙিন A4: ৳{settings.rates?.colorA4 ?? settings.colorPrice}/পাতা · Legal: ৳{settings.rates?.legalSheet ?? 3} · অটো-ডিলিট সুরক্ষা সক্রিয়
        </div>
      </div>
    </section>
  );
}
