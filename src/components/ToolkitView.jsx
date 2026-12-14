import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  FileText,
  Printer,
  RotateCw,
  Scissors,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  WandSparkles,
} from 'lucide-react';
import {
  CATEGORIES,
  PASSPORT_PRESETS,
  TOOLS,
  processToolFiles,
  renderPdfThumbnails,
} from '../utils/tools.js';
import ImageStraightener from './ImageStraightener.jsx';

export default function ToolkitView({
  selected,
  setSelected,
  preloadedFile,
  onClearPreloaded,
  onNotify,
}) {
  const [category, setCategory] = useState('সব টুলস');
  const [query, setQuery] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  // Tool options
  const [angle, setAngle] = useState(90);
  const [range, setRange] = useState('1');
  const [water, setWater] = useState('ISLAM MEDICAL PRINT');
  const [compressLevel, setCompressLevel] = useState('balanced');
  const [handoutPerPage, setHandoutPerPage] = useState(4);
  const [passportCountry, setPassportCountry] = useState('bd');
  const [sheetCopies, setSheetCopies] = useState(12);
  const [singlePhoto, setSinglePhoto] = useState(false);
  const [threshold, setThreshold] = useState(155);
  const [tolerance, setTolerance] = useState(40);
  const [imgFormat, setImgFormat] = useState('image/jpeg');
  const [maxWidth, setMaxWidth] = useState(1600);
  const [targetMb, setTargetMb] = useState(1);

  // Organize pages state
  const [orgPages, setOrgPages] = useState([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);

  // Word printable preview
  const [wordHtml, setWordHtml] = useState('');

  // Signature pad state
  const sigCanvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawing, setHasDrawing] = useState(false);

  useEffect(() => {
    if (preloadedFile) {
      setFiles([preloadedFile]);
      setSelected((prev) => prev || (preloadedFile.type === 'application/pdf' ? 'split' : 'clean'));
      onClearPreloaded?.();
    }
  }, [preloadedFile, onClearPreloaded, setSelected]);

  useEffect(() => {
    if (selected === 'organize' && files[0]?.type === 'application/pdf') {
      setLoadingThumbs(true);
      renderPdfThumbnails(files[0])
        .then((res) => setOrgPages(res.thumbs))
        .catch(() => onNotify('PDF-এর পৃষ্ঠা প্রিভিউ লোড করা যায়নি।'))
        .finally(() => setLoadingThumbs(false));
    } else {
      setOrgPages([]);
    }
    setWordHtml('');
  }, [selected, files, onNotify]);

  useEffect(() => {
    if (selected === 'signature' && sigCanvasRef.current) {
      const c = sigCanvasRef.current;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
      setHasDrawing(false);
    }
  }, [selected]);

  const filtered = TOOLS.filter(
    (t) =>
      (category === 'সব টুলস' || t[3] === category) &&
      (t[0].toLowerCase().includes(query.toLowerCase()) ||
        t[1].toLowerCase().includes(query.toLowerCase()))
  );

  function pickFiles(e) {
    setFiles([...(e.target.files || [])]);
  }

  function startSig(e) {
    const c = sigCanvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    const x = ((pt.clientX - rect.left) * c.width) / rect.width;
    const y = ((pt.clientY - rect.top) * c.height) / rect.height;
    const ctx = c.getContext('2d');
    ctx.strokeStyle = '#0f1c3f';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  }

  function moveSig(e) {
    if (!isDrawing || !sigCanvasRef.current) return;
    const c = sigCanvasRef.current;
    const rect = c.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    const x = ((pt.clientX - rect.left) * c.width) / rect.width;
    const y = ((pt.clientY - rect.top) * c.height) / rect.height;
    const ctx = c.getContext('2d');
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawing(true);
  }

  function endSig() {
    setIsDrawing(false);
  }

  function clearSig() {
    const c = sigCanvasRef.current;
    if (!c) return;
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    setHasDrawing(false);
  }

  async function runTool(extraOpts = {}) {
    if (selected !== 'signature' && !files.length) {
      onNotify('আগে ফাইল নির্বাচন করুন।');
      return;
    }
    setBusy(true);
    try {
      const signatureDataUrl =
        selected === 'signature' && hasDrawing && sigCanvasRef.current
          ? sigCanvasRef.current.toDataURL('image/png')
          : '';

      const res = await processToolFiles(selected, files, {
        angle,
        range,
        water,
        compressLevel,
        handoutPerPage,
        passportCountry,
        sheetCopies,
        singlePhoto,
        threshold,
        tolerance,
        imgFormat,
        maxWidth,
        targetMb,
        organizedPages: orgPages,
        signatureDataUrl,
        ...extraOpts,
      });

      if (res.printableHtml) {
        setWordHtml(res.printableHtml);
      }

      res.outputs.forEach(({ name, bytes, type }) => {
        const url = URL.createObjectURL(new Blob([bytes], { type }));
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      });

      onNotify(`${res.outputs.length}টি ফাইল তৈরি হয়েছে এবং ডাউনলোড শুরু হয়েছে।`);
    } catch (e) {
      onNotify(e.message || 'ফাইল প্রসেস করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  function printWordPreview() {
    if (!wordHtml) return;
    const win = window.open('', '_blank', 'noopener');
    if (win) {
      win.document.write(wordHtml);
      win.document.close();
      setTimeout(() => win.print(), 400);
    }
  }

  const currentTool = TOOLS.find((t) => t[2] === selected);

  return (
    <>
      <section className="intro">
        <div>
          <span className="eyebrow">কাউন্টার টুলকিট</span>
          <h2>পিডিএফ ও কনভার্টার টুলস</h2>
          <p>
            কাউন্টারেই মার্জ, ভাগ, কম্প্রেস, এনআইডি A4, পাসপোর্ট শিট ও ফটো ক্লিন করুন। সব ফাইল আপনার ব্রাউজারেই প্রসেস হয়।
          </p>
        </div>
        <div className="secure">
          <ShieldCheck /> ফাইল লোকালেই থাকে
        </div>
      </section>

      <div className="toolbar">
        <div className="search">
          <Search />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="টুল খুঁজুন…"
          />
        </div>
        <div className="chips">
          {CATEGORIES.map((c) => (
            <button
              type="button"
              className={category === c ? 'chip on' : 'chip'}
              onClick={() => {
                setCategory(c);
                setSelected(null);
              }}
              key={c}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {selected ? (
        <section className="panel workpanel">
          <button
            type="button"
            className="back"
            onClick={() => {
              setSelected(null);
              setWordHtml('');
            }}
          >
            <ArrowLeft /> সব টুলসে ফিরুন
          </button>

          <h2>{currentTool?.[0]}</h2>
          <p className="muted">{currentTool?.[1]}</p>

          {selected === 'signature' && (
            <div className="sig-box">
              <div className="sig-head">
                <span>এখানে স্বাক্ষর আঁকুন (অথবা নিচে স্বাক্ষরের ছবি আপলোড করুন)</span>
                <button type="button" onClick={clearSig}>
                  মুছুন
                </button>
              </div>
              <canvas
                ref={sigCanvasRef}
                width={560}
                height={180}
                className="sig-canvas"
                onMouseDown={startSig}
                onMouseMove={moveSig}
                onMouseUp={endSig}
                onMouseLeave={endSig}
                onTouchStart={startSig}
                onTouchMove={moveSig}
                onTouchEnd={endSig}
              />
            </div>
          )}

          <label className="drop">
            <Upload />
            <b>ফাইল নির্বাচন করুন</b>
            <span>
              {selected === 'nid'
                ? 'সামনে ও পেছনের ২টি ছবি সিলেক্ট করুন'
                : 'এক বা একাধিক ফাইল এখানে নির্বাচন করুন'}
            </span>
            <input
              type="file"
              multiple
              accept={
                ['merge', 'imgpdf'].includes(selected)
                  ? '.pdf,image/*'
                  : selected === 'wordpdf'
                  ? '.docx'
                  : ['pdfimg', 'split', 'rotate', 'delete', 'organize', 'pagenum', 'watermark', 'compress', 'handout'].includes(selected)
                  ? '.pdf'
                  : 'image/*'
              }
              onChange={pickFiles}
            />
          </label>

          {files.length > 0 && (
            <div className="filelist">
              {files.map((f, i) => (
                <div key={`${f.name}-${i}`}>
                  <FileText size={16} /> <span className="fname">{f.name}</span>
                  <small>{(f.size / 1024).toFixed(0)} KB</small>
                </div>
              ))}
            </div>
          )}

          {selected === 'rotate' && (
            <div className="field">
              <label>ঘোরানোর কোণ</label>
              <select value={angle} onChange={(e) => setAngle(+e.target.value)}>
                <option value="90">৯০°</option>
                <option value="180">১৮০°</option>
                <option value="270">২৭০°</option>
              </select>
            </div>
          )}

          {['delete', 'split'].includes(selected) && (
            <div className="field">
              <label>পৃষ্ঠা নম্বর / রেঞ্জ (যেমন 1,3-5)</label>
              <input value={range} onChange={(e) => setRange(e.target.value)} />
            </div>
          )}

          {selected === 'watermark' && (
            <div className="field">
              <label>ওয়াটারমার্ক টেক্সট (ইংরেজি অক্ষরে)</label>
              <input value={water} onChange={(e) => setWater(e.target.value)} />
            </div>
          )}

          {selected === 'compress' && (
            <div className="field">
              <label>কম্প্রেশন মাত্রা</label>
              <select value={compressLevel} onChange={(e) => setCompressLevel(e.target.value)}>
                <option value="light">হালকা (শুধু স্ট্রিম অপটিমাইজ — টেক্সট ক্রিস্প থাকবে)</option>
                <option value="balanced">মাঝারি (প্রিন্টের জন্য আদর্শ — সাইজ অনেক কমবে)</option>
                <option value="strong">বেশি কম্প্রেস (সর্বনিম্ন ফাইল সাইজ)</option>
              </select>
            </div>
          )}

          {selected === 'handout' && (
            <div className="field">
              <label>প্রতি A4 পাতায় কয়টি পৃষ্ঠা</label>
              <select value={handoutPerPage} onChange={(e) => setHandoutPerPage(+e.target.value)}>
                <option value="2">২টি পৃষ্ঠা (2-up)</option>
                <option value="4">৪টি পৃষ্ঠা (4-up)</option>
                <option value="6">৬টি পৃষ্ঠা (6-up)</option>
              </select>
            </div>
          )}

          {selected === 'passport' && (
            <div className="form-grid">
              <div className="field">
                <label>দেশ / ছবির মাপ</label>
                <select value={passportCountry} onChange={(e) => setPassportCountry(e.target.value)}>
                  {Object.entries(PASSPORT_PRESETS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>আউটপুট ধরন</label>
                <select
                  value={singlePhoto ? 'single' : String(sheetCopies)}
                  onChange={(e) => {
                    if (e.target.value === 'single') {
                      setSinglePhoto(true);
                    } else {
                      setSinglePhoto(false);
                      setSheetCopies(+e.target.value);
                    }
                  }}
                >
                  <option value="single">শুধু ১টি ক্রপ করা ছবি (JPG)</option>
                  <option value="6">A4 পাতায় ৬ কপি শিট (PDF)</option>
                  <option value="12">A4 পাতায় ১২ কপি শিট (PDF)</option>
                  <option value="20">A4 পাতায় ২০ কপি শিট (PDF)</option>
                </select>
              </div>
            </div>
          )}

          {selected === 'duplicate' && (
            <div className="field">
              <label>A4 পাতায় কপি সংখ্যা</label>
              <select value={sheetCopies} onChange={(e) => setSheetCopies(+e.target.value)}>
                <option value="6">৬ কপি</option>
                <option value="8">৮ কপি</option>
                <option value="12">১২ কপি</option>
                <option value="20">২০ কপি</option>
              </select>
            </div>
          )}

          {['clean', 'scanner', 'signature'].includes(selected) && (
            <div className="field">
              <label>সাদাকালো থ্রেশহোল্ড ({threshold})</label>
              <input
                type="range"
                min="90"
                max="220"
                value={threshold}
                onChange={(e) => setThreshold(+e.target.value)}
              />
            </div>
          )}

          {selected === 'bgremove' && (
            <div className="field">
              <label>ব্যাকগ্রাউন্ড টলারেন্স ({tolerance})</label>
              <input
                type="range"
                min="15"
                max="95"
                value={tolerance}
                onChange={(e) => setTolerance(+e.target.value)}
              />
            </div>
          )}

          {selected === 'resize' && (
            <div className="form-grid three">
              <div className="field">
                <label>ফরম্যাট</label>
                <select value={imgFormat} onChange={(e) => setImgFormat(e.target.value)}>
                  <option value="image/jpeg">JPG</option>
                  <option value="image/png">PNG</option>
                  <option value="image/webp">WEBP</option>
                </select>
              </div>
              <div className="field">
                <label>সর্বোচ্চ প্রস্থ (px)</label>
                <input
                  type="number"
                  value={maxWidth}
                  onChange={(e) => setMaxWidth(+e.target.value)}
                />
              </div>
              <div className="field">
                <label>টার্গেট সাইজ (MB)</label>
                <input
                  type="number"
                  step="0.2"
                  min="0.1"
                  value={targetMb}
                  onChange={(e) => setTargetMb(+e.target.value)}
                />
              </div>
            </div>
          )}

          {selected === 'organize' && (
            <div className="org-wrap">
              {loadingThumbs && <p className="muted">পৃষ্ঠার থাম্বনেইল লোড হচ্ছে…</p>}
              {orgPages.length > 0 && (
                <div className="org-grid">
                  {orgPages.map((p, idx) => (
                    <div className="org-card" key={`${p.pageIndex}-${idx}`}>
                      <img
                        src={p.thumbUrl}
                        alt={`Page ${p.pageNumber}`}
                        style={{ transform: `rotate(${p.rotation}deg)` }}
                      />
                      <span>পৃষ্ঠা {p.pageNumber}</span>
                      <div className="org-btns">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...orgPages];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            setOrgPages(next);
                          }}
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orgPages.length - 1}
                          onClick={() => {
                            const next = [...orgPages];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            setOrgPages(next);
                          }}
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...orgPages];
                            next[idx] = { ...next[idx], rotation: (next[idx].rotation + 90) % 360 };
                            setOrgPages(next);
                          }}
                        >
                          <RotateCw size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={orgPages.length <= 1}
                          onClick={() => setOrgPages(orgPages.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {selected === 'straighten' && files[0] && (
            <ImageStraightener
              file={files[0]}
              busy={busy}
              onExport={(opts) => runTool(opts)}
            />
          )}

          {selected !== 'straighten' && (
            <div className="run-row">
              <button type="button" className="primary run" disabled={busy} onClick={() => runTool()}>
                {busy ? 'প্রসেস হচ্ছে…' : 'প্রসেস করুন ও ডাউনলোড'} <Download size={16} />
              </button>
              {wordHtml && (
                <button type="button" className="btn-ghost run" onClick={printWordPreview}>
                  <Printer size={16} /> প্রিন্ট / Save as PDF
                </button>
              )}
            </div>
          )}

          <p className="hint">
            নোট: আপনার ফাইল এই ব্রাউজারেই প্রসেস হয়। প্রসেস শেষে সরাসরি ডিভাইসে ডাউনলোড হবে।
          </p>
        </section>
      ) : (
        <div className="toolgrid">
          {filtered.map((t) => (
            <button
              type="button"
              className="toolcard"
              key={t[2]}
              onClick={() => {
                setSelected(t[2]);
                setFiles([]);
              }}
            >
              <div className="toolicon">
                {t[2].includes('pdf') || t[2] === 'merge' ? (
                  <FileText />
                ) : t[2] === 'split' ? (
                  <Scissors />
                ) : t[2] === 'rotate' ? (
                  <RotateCw />
                ) : t[2] === 'delete' ? (
                  <Trash2 />
                ) : (
                  <WandSparkles />
                )}
              </div>
              <b>{t[0]}</b>
              <p>{t[1]}</p>
              <span>টুল খুলুন →</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
