import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileText,
  FlipHorizontal,
  FlipVertical,
  Grid,
  Printer,
  RotateCcw,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import { straightenImageToCanvas } from '../utils/tools.js';

const DEFAULT_CORNERS = [
  { x: 0.08, y: 0.08 },
  { x: 0.92, y: 0.08 },
  { x: 0.92, y: 0.92 },
  { x: 0.08, y: 0.92 },
];

export default function ImageStraightener({ file, onExport, busy }) {
  const [mode, setMode] = useState('rotate'); // 'rotate' | 'perspective'
  const [fineAngle, setFineAngle] = useState(0);
  const [baseRotation, setBaseRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [bwClean, setBwClean] = useState(false);
  const [threshold, setThreshold] = useState(152);
  const [corners, setCorners] = useState(DEFAULT_CORNERS);
  const [dragIdx, setDragIdx] = useState(null);
  const [imgUrl, setImgUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewing, setPreviewing] = useState(false);

  const stageRef = useRef(null);

  useEffect(() => {
    if (!file) {
      setImgUrl('');
      setPreviewUrl('');
      return undefined;
    }
    const u = URL.createObjectURL(file);
    setImgUrl(u);
    setPreviewUrl('');
    setCorners(DEFAULT_CORNERS);
    setFineAngle(0);
    setBaseRotation(0);
    setFlipH(false);
    setFlipV(false);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  // Live preview in rotate mode
  useEffect(() => {
    if (!file || mode !== 'rotate') return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const canvas = await straightenImageToCanvas(file, {
          mode: 'rotate',
          fineAngle,
          baseRotation,
          flipH,
          flipV,
          bwClean,
          threshold,
        });
        if (!cancelled) {
          setPreviewUrl(canvas.toDataURL('image/jpeg', 0.88));
        }
      } catch {
        // Ignore transient preview errors
      }
    }, 90);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [file, mode, fineAngle, baseRotation, flipH, flipV, bwClean, threshold]);

  async function renderPerspectivePreview() {
    if (!file) return;
    setPreviewing(true);
    try {
      const canvas = await straightenImageToCanvas(file, {
        mode: 'perspective',
        corners,
        bwClean,
        threshold,
      });
      setPreviewUrl(canvas.toDataURL('image/jpeg', 0.92));
    } finally {
      setPreviewing(false);
    }
  }

  function handlePointerMove(e) {
    if (dragIdx === null || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    const x = Math.max(0.01, Math.min(0.99, (pt.clientX - rect.left) / rect.width));
    const y = Math.max(0.01, Math.min(0.99, (pt.clientY - rect.top) / rect.height));
    setCorners((prev) => prev.map((c, idx) => (idx === dragIdx ? { x, y } : c)));
  }

  function currentOpts(exportPdf = false) {
    return {
      mode,
      fineAngle,
      baseRotation,
      flipH,
      flipV,
      bwClean,
      threshold,
      corners,
      exportPdf,
    };
  }

  async function handlePrintDirect() {
    if (!file) return;
    const canvas = await straightenImageToCanvas(file, currentOpts(false));
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    const win = window.open('', '_blank', 'noopener');
    if (win) {
      win.document.write(
        `<!doctype html><html><body style="margin:0;display:grid;place-items:center;min-height:100vh"><img src="${dataUrl}" style="max-width:100%;max-height:100vh"/></body></html>`
      );
      win.document.close();
      setTimeout(() => win.print(), 350);
    }
  }

  if (!file) return null;

  return (
    <div className="straighten-box">
      <div className="straighten-tabs">
        <button
          type="button"
          className={mode === 'rotate' ? 'on' : ''}
          onClick={() => {
            setMode('rotate');
          }}
        >
          সূক্ষ্ম ঘোরানো ও গ্রিড
        </button>
        <button
          type="button"
          className={mode === 'perspective' ? 'on' : ''}
          onClick={() => {
            setMode('perspective');
            setPreviewUrl('');
          }}
        >
          ৪ কোণা টেনে সোজা করুন (বাঁকা ছবি)
        </button>
      </div>

      {mode === 'rotate' ? (
        <div className="straighten-controls">
          <div className="btn-strip">
            <button type="button" onClick={() => setBaseRotation((baseRotation + 270) % 360)}>
              <RotateCcw size={14} /> ৯০° বামে
            </button>
            <button type="button" onClick={() => setBaseRotation((baseRotation + 90) % 360)}>
              <RotateCw size={14} /> ৯০° ডানে
            </button>
            <button type="button" onClick={() => setFlipH(!flipH)}>
              <FlipHorizontal size={14} /> উল্টান (H)
            </button>
            <button type="button" onClick={() => setFlipV(!flipV)}>
              <FlipVertical size={14} /> উল্টান (V)
            </button>
            <button type="button" className={showGrid ? 'on' : ''} onClick={() => setShowGrid(!showGrid)}>
              <Grid size={14} /> গ্রিড
            </button>
          </div>

          <div className="field">
            <label>সূক্ষ্ম কোণ (Fine Tilt): <b>{fineAngle}°</b></label>
            <input
              type="range"
              min="-45"
              max="45"
              step="0.5"
              value={fineAngle}
              onChange={(e) => setFineAngle(Number(e.target.value))}
            />
          </div>
        </div>
      ) : (
        <div className="straighten-controls">
          <p className="muted">
            ডকুমেন্ট বা NID-এর <b>৪টি কোণায়</b> নীল/সবুজ গোল বিন্দুগুলো টেনে বসান, তারপর <b>সোজা প্রিভিউ দেখুন</b> চাপুন।
          </p>
          <div className="btn-strip">
            <button type="button" className="primary-sm" onClick={renderPerspectivePreview} disabled={previewing}>
              <Sparkles size={14} /> {previewing ? 'সোজা হচ্ছে…' : 'সোজা প্রিভিউ দেখুন'}
            </button>
            <button
              type="button"
              onClick={() => {
                setCorners(DEFAULT_CORNERS);
                setPreviewUrl('');
              }}
            >
              কোণা রিসেট
            </button>
          </div>
        </div>
      )}

      <div className="clean-row">
        <label className="check-inline">
          <input
            type="checkbox"
            checked={bwClean}
            onChange={(e) => setBwClean(e.target.checked)}
          />
          <span>সাদাকালো ফটোকপি পরিষ্কার (Scan Clean)</span>
        </label>
        {bwClean && (
          <input
            type="range"
            min="90"
            max="220"
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            title="থ্রেশহোল্ড"
          />
        )}
      </div>

      <div className="straighten-stage-grid">
        {mode === 'perspective' && imgUrl && (
          <div
            ref={stageRef}
            className="perspective-stage"
            onMouseMove={handlePointerMove}
            onMouseUp={() => setDragIdx(null)}
            onMouseLeave={() => setDragIdx(null)}
            onTouchMove={handlePointerMove}
            onTouchEnd={() => setDragIdx(null)}
          >
            <img src={imgUrl} alt="Original" draggable={false} />
            <svg className="quad-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
              <polygon
                points={corners.map((c) => `${c.x * 100},${c.y * 100}`).join(' ')}
                fill="rgba(19, 124, 98, 0.14)"
                stroke="#137c62"
                strokeWidth="0.7"
              />
            </svg>
            {corners.map((c, idx) => (
              <button
                type="button"
                key={idx}
                className="corner-dot"
                style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
                onMouseDown={() => setDragIdx(idx)}
                onTouchStart={() => setDragIdx(idx)}
                title={['উপর-বাম', 'উপর-ডান', 'নিচ-ডান', 'নিচ-বাম'][idx]}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        )}

        {(previewUrl || (mode === 'rotate' && imgUrl)) && (
          <div className="preview-stage">
            <img src={previewUrl || imgUrl} alt="Straightened Preview" />
            {showGrid && mode === 'rotate' && <div className="align-grid" />}
          </div>
        )}
      </div>

      <div className="run-row">
        <button
          type="button"
          className="primary run"
          disabled={busy}
          onClick={() => onExport(currentOpts(false))}
        >
          <Download size={16} /> সোজা ছবি সেভ (JPG)
        </button>
        <button
          type="button"
          className="btn-ghost run"
          disabled={busy}
          onClick={() => onExport(currentOpts(true))}
        >
          <FileText size={16} /> A4 PDF বানান
        </button>
        <button
          type="button"
          className="btn-ghost run"
          disabled={busy}
          onClick={handlePrintDirect}
        >
          <Printer size={16} /> সরাসরি প্রিন্ট
        </button>
      </div>
    </div>
  );
}
