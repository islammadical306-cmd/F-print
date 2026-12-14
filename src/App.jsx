import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileText,
  Files,
  Image as ImageIcon,
  Languages,
  LayoutDashboard,
  Menu,
  QrCode,
  Settings,
  ShieldCheck,
  Store,
  Volume2,
  VolumeX,
} from 'lucide-react';
import CustomerPortal from './components/CustomerPortal.jsx';
import OrderQueue from './components/OrderQueue.jsx';
import ToolkitView from './components/ToolkitView.jsx';
import { QrGeneratorPanel, StandeePosterView } from './components/QrAndStandee.jsx';
import {
  AnalyticsView,
  GuideView,
  MyShopView,
  SettingsView,
} from './components/ShopPages.jsx';
import { playOrderChime } from './utils/sound.js';

const SIDEBAR_ITEMS = [
  { id: 'আমার দোকান', en: 'My Shop', icon: Store },
  { id: 'অর্ডার কিউ', en: 'Order Queue', icon: Files },
  { id: 'পিডিএফ ও কনভার্টার টুলস', en: 'PDF & Image Tools', icon: FileText },
  { id: 'কাউন্টার QR কোড', en: 'Counter QR Code', icon: QrCode },
  { id: 'কাস্টম স্ট্যান্ডি পোস্টার', en: 'Standee Poster', icon: ImageIcon },
  { id: 'দোকানদার সহায়িকা ও গাইড', en: 'Guide & Deploy', icon: ShieldCheck },
  { id: 'বিশ্লেষণ', en: 'Analytics', icon: LayoutDashboard },
  { id: 'সেটিংস', en: 'Settings', icon: Settings },
];

export default function App() {
  const isUploadRoute =
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/upload') ||
      new URLSearchParams(window.location.search).get('mode') === 'upload');

  const [portalMode, setPortalMode] = useState(isUploadRoute);
  const [active, setActive] = useState('অর্ডার কিউ');
  const [selectedTool, setSelectedTool] = useState(null);
  const [preloadedFile, setPreloadedFile] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState({
    pendingCount: 0,
    readyCount: 0,
    completedToday: 0,
    revenueToday: 0,
  });
  const [settings, setSettings] = useState({
    shopName: 'ইসলাম মেডিকেল এন্ড ই-সেন্টার',
    tagline: 'প্রিন্ট ও ডিজিটাল সার্ভিস',
    phone: '',
    address: '',
    isOpen: true,
    autoDeleteMinutes: 15,
    bwPrice: 15,
    colorPrice: 20,
    soundEnabled: true,
    publicBaseUrl: '',
  });
  const [runtime, setRuntime] = useState({
    platform: 'node',
    persistentStorage: true,
    maxUploadMb: 25,
  });
  const [liveConnected, setLiveConnected] = useState(false);
  const [notice, setNotice] = useState('');
  const [lang, setLang] = useState('বাংলা');

  const soundEnabledRef = useRef(true);
  soundEnabledRef.current = settings.soundEnabled;
  const knownIdsRef = useRef(new Set());

  const showNotice = useCallback((text) => {
    setNotice(text);
    setTimeout(() => {
      setNotice((prev) => (prev === text ? '' : prev));
    }, 4500);
  }, []);

  const fetchState = useCallback(async (detectNew = false) => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = await res.json();
      if (data.settings) {
        setSettings((prev) =>
          JSON.stringify(prev) === JSON.stringify(data.settings) ? prev : data.settings
        );
      }
      if (data.stats) setStats(data.stats);
      if (data.runtime) setRuntime(data.runtime);
      if (Array.isArray(data.orders)) {
        if (detectNew && knownIdsRef.current.size > 0) {
          const added = data.orders.find((o) => !knownIdsRef.current.has(o.id));
          if (added && soundEnabledRef.current) {
            playOrderChime();
          }
        }
        knownIdsRef.current = new Set(data.orders.map((o) => o.id));
        setOrders(data.orders);
      }
    } catch {
      // Retry on next poll
    }
  }, []);

  useEffect(() => {
    if (portalMode) return undefined;
    let activeFlag = true;
    let es = null;

    async function initSync() {
      await fetchState(false);
      if (!activeFlag) return;
      // On Vercel serverless, use fast polling cleanly instead of long-lived SSE
      if (runtime.platform === 'vercel') {
        setLiveConnected(true);
        return;
      }
      try {
        es = new EventSource('/api/events');
        es.addEventListener('connected', () => setLiveConnected(true));
        es.onerror = () => setLiveConnected(false);

        es.addEventListener('order_created', (ev) => {
          const created = JSON.parse(ev.data);
          if (!knownIdsRef.current.has(created.id)) {
            knownIdsRef.current.add(created.id);
            if (soundEnabledRef.current) {
              playOrderChime();
            }
            showNotice(`নতুন অর্ডার এসেছে: ${created.token} (${created.customerName})`);
          }
          fetchState(false);
        });
        es.addEventListener('order_updated', () => fetchState(false));
        es.addEventListener('order_deleted', () => fetchState(false));
        es.addEventListener('orders_cleared', () => fetchState(false));
        es.addEventListener('settings_updated', (ev) => {
          setSettings(JSON.parse(ev.data));
        });
      } catch {
        setLiveConnected(true);
      }
    }

    initSync();
    const poll = setInterval(() => fetchState(true), runtime.platform === 'vercel' ? 2500 : 5000);

    return () => {
      activeFlag = false;
      es?.close();
      clearInterval(poll);
    };
  }, [portalMode, runtime.platform, fetchState, showNotice]);

  async function saveSettings(patch) {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.settings) {
      setSettings(data.settings);
      showNotice('সেটিংস আপডেট হয়েছে।');
    }
  }

  async function updateOrder(id, patch) {
    const res = await fetch(`/api/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      fetchState(false);
    }
  }

  async function deleteOrder(id) {
    const res = await fetch(`/api/orders/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showNotice('অর্ডার মুছে ফেলা হয়েছে।');
      fetchState(false);
    }
  }

  async function clearCompleted() {
    const res = await fetch('/api/orders/clear-completed', { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      showNotice(`${data.cleared || 0}টি সম্পন্ন অর্ডার ক্লিয়ার করা হয়েছে।`);
      fetchState(false);
    }
  }

  async function simulateOrder() {
    const res = await fetch('/api/orders/simulate', { method: 'POST' });
    if (res.ok) {
      showNotice('একটি টেস্ট অর্ডার কিউতে যোগ করা হয়েছে।');
      fetchState(false);
    } else {
      showNotice('টেস্ট অর্ডার তৈরি করা যায়নি।');
    }
  }

  async function openOrderFileInTools(fileUrl, fileMeta, targetTool = null) {
    try {
      const res = await fetch(fileUrl);
      const blob = await res.blob();
      const file = new File([blob], fileMeta.originalName || 'document', {
        type: fileMeta.mimeType || blob.type,
      });
      setPreloadedFile(file);
      setActive('পিডিএফ ও কনভার্টার টুলস');
      setSelectedTool(targetTool || (file.type === 'application/pdf' ? 'split' : 'straighten'));
      showNotice(`${file.name} টুলকিটে লোড হয়েছে।`);
    } catch {
      showNotice('ফাইলটি টুলকিটে লোড করা যায়নি।');
    }
  }

  if (portalMode) {
    return (
      <CustomerPortal
        onSwitchToCounter={() => {
          window.history.pushState({}, '', '/');
          setPortalMode(false);
        }}
      />
    );
  }

  const activeNav = SIDEBAR_ITEMS.find((s) => s.id === active);
  const pageTitle =
    selectedTool || (lang === 'EN' && activeNav ? activeNav.en : active);

  return (
    <div className="app">
      {mobileMenuOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brandmark">ই</div>
          <div>
            <b>{settings.shopName.split(' ').slice(0, 2).join(' ')}</b>
            <small>{settings.shopName.split(' ').slice(2).join(' ') || settings.tagline}</small>
          </div>
        </div>

        <div className="live">
          <i className={liveConnected ? 'on' : 'off'} />
          {liveConnected ? 'লাইভ সংযুক্ত' : 'সিঙ্ক সক্রিয়'}
          <span>{settings.isOpen ? 'খোলা' : 'বন্ধ'}</span>
        </div>

        <div className="shop">
          আমার দোকান <small>{settings.tagline}</small>
        </div>

        <nav>
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                type="button"
                key={item.id}
                className={active === item.id ? 'nav active' : 'nav'}
                onClick={() => {
                  setActive(item.id);
                  setSelectedTool(null);
                  setMobileMenuOpen(false);
                }}
              >
                <Icon />
                <span>{lang === 'EN' ? item.en : item.id}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebottom">
          অটো-ডিলিট: {settings.autoDeleteMinutes ? `${settings.autoDeleteMinutes}m` : 'বন্ধ'}{' '}
          <b>৳{Number(stats.revenueToday || 0)}</b>
          <small>লাইভ প্রিন্ট কাউন্টার ও টুলকিট</small>
        </div>
      </aside>

      <main>
        <header className="no-print">
          <button
            type="button"
            className="mobilemenu"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="মেনু"
          >
            <Menu />
          </button>
          <div>
            <h1>{pageTitle}</h1>
            <p>আপনার দোকানের ডিজিটাল প্রিন্ট ও ডকুমেন্ট সেন্টার</p>
          </div>
          <div className="headright">
            <button
              type="button"
              onClick={() =>
                saveSettings({ soundEnabled: !settings.soundEnabled })
              }
              title="সাউন্ড নোটিফিকেশন"
            >
              {settings.soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              {settings.soundEnabled ? 'সাউন্ড' : 'মিউট'}
            </button>
            <button
              type="button"
              onClick={() => setLang(lang === 'বাংলা' ? 'EN' : 'বাংলা')}
            >
              <Languages size={16} /> {lang}
            </button>
            <button type="button" onClick={simulateOrder}>
              সিমুলেট
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                window.history.pushState({}, '', '/upload');
                setPortalMode(true);
              }}
            >
              কাস্টমার পেজ
            </button>
          </div>
        </header>

        {notice && <div className="toast no-print">{notice}</div>}

        {active === 'অর্ডার কিউ' && !selectedTool && (
          <OrderQueue
            orders={orders}
            stats={stats}
            settings={settings}
            onUpdateOrder={updateOrder}
            onDeleteOrder={deleteOrder}
            onClearCompleted={clearCompleted}
            onOpenFileInTools={openOrderFileInTools}
            onSaveQrUrl={(url) => saveSettings({ publicBaseUrl: url })}
            onNotify={showNotice}
          />
        )}

        {(active === 'পিডিএফ ও কনভার্টার টুলস' || selectedTool) && (
          <ToolkitView
            selected={selectedTool}
            setSelected={setSelectedTool}
            preloadedFile={preloadedFile}
            onClearPreloaded={() => setPreloadedFile(null)}
            onNotify={showNotice}
          />
        )}

        {active === 'কাউন্টার QR কোড' && !selectedTool && (
          <QrGeneratorPanel
            settings={settings}
            onSaveUrl={(url) => saveSettings({ publicBaseUrl: url })}
            onNotify={showNotice}
          />
        )}

        {active === 'কাস্টম স্ট্যান্ডি পোস্টার' && !selectedTool && (
          <StandeePosterView settings={settings} />
        )}

        {active === 'আমার দোকান' && !selectedTool && (
          <MyShopView
            settings={settings}
            onSaveSettings={saveSettings}
            onSettingsSync={setSettings}
            onNotify={showNotice}
          />
        )}

        {active === 'বিশ্লেষণ' && !selectedTool && (
          <AnalyticsView orders={orders} stats={stats} />
        )}

        {active === 'দোকানদার সহায়িকা ও গাইড' && !selectedTool && (
          <GuideView runtime={runtime} />
        )}

        {active === 'সেটিংস' && !selectedTool && (
          <SettingsView
            settings={settings}
            onSaveSettings={saveSettings}
            onClearCompleted={clearCompleted}
            onNotify={showNotice}
          />
        )}

        <footer className="no-print">
          © {new Date().getFullYear()} {settings.shopName}{' '}
          <span>সুরক্ষিত ডিজিটাল প্রিন্ট সেবা</span>
        </footer>
      </main>
    </div>
  );
}
