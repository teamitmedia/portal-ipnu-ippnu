import { APP_VERSION, THEME_PALETTES, createInitialState, migrateAndMergeState } from './js/demo-data.js?v=6.3.0';
import {
  escapeHtml, formatRp, formatNowTimeWib, formatSkPeriod, renderSkStatusMeta, buildWaConfirmationUrl,
  compressFormalPhoto, downloadReceiptPng, downloadKtaCanvas, getTemplateDimensions, syncToGoogleSheet,
  renderOrgBadge, generateRealQrSvg, renderRichArticle, compressImageToDataUrl,
  parseCsvRobust, generateNextNia, generateNextSpNumber, renderCertificateHtml, renderIdCardHtml, renderKtaCardHtml
} from './js/renderers.js?v=6.3.0';
import { renderNewsStudio } from './js/news-studio.js?v=6.3.0';
import { renderCertDesigner } from './js/cert-designer.js?v=6.3.0';
import { renderIdCardDesigner } from './js/idcard-designer.js?v=6.3.0';
import { renderEventPanel, renderAttendanceScannerView, stopCameraScanner, stopMatrixPolling } from './js/event-panel.js?v=6.3.0';
import { renderAboutAndOrgPage, renderOrgAdminEditor } from './js/org-views.js?v=6.3.0';
import { renderNupediaTeaser, renderNupediaPage, renderNupediaAdminEditor } from './js/nupedia.js?v=6.3.0';
import {
  renderLandingCalendar, renderKuisAswajaPage, renderPelajarMartPage,
  renderRuangPelajarAdminEditor, cleanupQuizTimer
} from './js/ruang-pelajar.js?v=6.3.0';

async function loadSupabaseClient(url, key) {
  if (typeof window !== 'undefined' && window.google?.script?.run) return null;
  try {
    const mod = await import('https://esm.sh/@supabase/supabase-js@2');
    return typeof mod.createClient === 'function' ? mod.createClient(url, key) : null;
  } catch {
    return null;
  }
}

let supabase = null;
let isLiveMode = false;
let currentProfile = null;
let accessToken = null;
let heroTimer = null;
let heroIndex = 0;
let activeEventForReg = null;
let activeNewsId = null;
let activeMainTab = 'acc';
let kaderPage = 1;
const KADER_PAGE_SIZE = 20;

const STORAGE_KEY = 'nu_ta_portal_state_v4';
const LEGACY_KEYS = ['nu_ta_portal_state_v3'];

function loadPersistedState() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      for (const k of LEGACY_KEYS) {
        const old = localStorage.getItem(k);
        if (old) { raw = old; break; }
      }
    }
    if (!raw) return migrateAndMergeState(null);
    return migrateAndMergeState(JSON.parse(raw));
  } catch {
    return migrateAndMergeState(null);
  }
}

const state = loadPersistedState();

const REMOTE_GAS_URL = (typeof window !== 'undefined' && window.__PORTAL_GAS_URL__)
  ? String(window.__PORTAL_GAS_URL__).trim().replace(/\/+$/, '')
  : '';
const isGasNative = typeof window !== 'undefined' && Boolean(window.google && window.google.script && window.google.script.run);
const isGasRemote = !isGasNative && Boolean(REMOTE_GAS_URL && REMOTE_GAS_URL.startsWith('https://script.google.com/'));
const isGasMode = isGasNative || isGasRemote;
let gasHydrated = false;
let gasSaveTimer = null;
let gasSaveInFlight = false;
let gasSavePending = false;
let gasForceAllSheets = false;
let lastGasSnapshotJson = '';

function gasCall(fnName, ...args) {
  if (isGasNative) {
    return new Promise((resolve, reject) => {
      try {
        window.google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler((err) => reject(new Error(err?.message || String(err))))[fnName](...args);
      } catch (err) {
        reject(err);
      }
    });
  }
  if (isGasRemote) {
    const fetchWithTimeout = (url, opts = {}, ms = 15000) => {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
      return fetch(url, ctrl ? { ...opts, signal: ctrl.signal } : opts)
        .then(async (r) => {
          const txt = await r.text();
          try { return JSON.parse(txt); }
          catch { throw new Error('Respon server bukan JSON valid.'); }
        })
        .finally(() => { if (tid) clearTimeout(tid); });
    };
    if (fnName === 'gasGetState') {
      return fetchWithTimeout(`${REMOTE_GAS_URL}?action=get_state&_t=${Date.now()}`, {}, 12000);
    }
    const payload = fnName === 'gasSaveState'
      ? { action: 'save_state', stateJson: args[0], forceAll: Boolean(args[1]) }
      : (fnName === 'gasFetchImageDataUrl'
        ? { action: 'fetch_image', url: args[0] }
        : (fnName === 'gasRecordAttendance'
          ? { action: 'record_attendance', eventId: args[0], token: args[1], ticketCode: args[2], sessionName: args[3] }
          : (fnName === 'gasSendPasswordOtp'
            ? { action: 'send_password_otp', kaderId: args[0], email: args[1] }
            : (fnName === 'gasVerifyAndChangePassword'
              ? { action: 'verify_change_password', kaderId: args[0], otp: args[1], newPassword: args[2], email: args[3] }
              : { action: fnName, args }))));
    return fetchWithTimeout(REMOTE_GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }, 25000);
  }
  return Promise.reject(new Error('Apps Script tidak aktif.'));
}

let lastGasSyncAt = 0;

function setGasStatus(text) {
  // Sinkronisasi berjalan diam-diam di belakang layar (tanpa menampilkan banner teks di atas dashboard)
  const el = document.getElementById('envModeText');
  if (el) el.dataset.status = text;
}

function isUserActivelyEditing() {
  const ae = document.activeElement;
  if (!ae) return false;
  const tag = ae.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable;
}

async function silentPullFromGas(silent = true) {
  if (!isGasMode || !gasHydrated || gasSaveInFlight || gasSavePending) return false;
  if (silent && (document.hidden || isUserActivelyEditing())) return false;
  if (JSON.stringify(state) !== lastGasSnapshotJson) return false;
  try {
    const res = await gasCall('gasGetState');
    lastGasSyncAt = Date.now();
    if (res && res.ok && res.state) {
      const merged = migrateAndMergeState(res.state);
      const incoming = JSON.stringify(merged);
      if (incoming !== lastGasSnapshotJson) {
        Object.assign(state, merged);
        lastGasSnapshotJson = incoming;
        try { localStorage.setItem(STORAGE_KEY, incoming); } catch {}
        renderAll();
        if (!silent) showToast('Data berhasil diperbarui dari server!');
        return true;
      }
    }
  } catch {}
  return false;
}

function triggerSoftRefreshOnNav() {
  if (!isGasMode || !gasHydrated) return;
  if (Date.now() - lastGasSyncAt > 5000) {
    silentPullFromGas(true);
  }
}

function startGasAutoSync() {
  if (!isGasMode) return;
  setInterval(() => silentPullFromGas(true), 120000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastGasSyncAt > 60000) silentPullFromGas(true);
  });
}

// ---- JAM DIGITAL REAL-TIME (WIB) & JADWAL SHOLAT OTOMATIS TULUNGAGUNG ----
let cachedPrayerTimings = null;

async function fetchTulungagungPrayerTimes(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  const key = `nu_ta_prayer_${y}-${m}-${d}`;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved);
  } catch {}

  const clean = (t) => String(t || '').replace(/\s*\(.*?\)\s*/g, '').slice(0, 5);
  try {
    const res = await fetch(`https://api.aladhan.com/v1/timings/${d}-${m}-${y}?latitude=-8.0657&longitude=111.9025&method=20`);
    if (res.ok) {
      const json = await res.json();
      const t = json?.data?.timings;
      if (t?.Fajr && t?.Dhuhr && t?.Asr && t?.Maghrib && t?.Isha) {
        const out = { Subuh: clean(t.Fajr), Dzuhur: clean(t.Dhuhr), Ashar: clean(t.Asr), Maghrib: clean(t.Maghrib), Isya: clean(t.Isha), dateKey: `${y}-${m}-${d}` };
        try { localStorage.setItem(key, JSON.stringify(out)); } catch {}
        return out;
      }
    }
  } catch {}
  try {
    const res = await fetch(`https://api.myquran.com/v2/sholat/jadwal/1627/${y}/${m}/${d}`);
    if (res.ok) {
      const json = await res.json();
      const j = json?.data?.jadwal;
      if (j?.subuh && j?.dzuhur && j?.ashar && j?.maghrib && j?.isya) {
        const out = { Subuh: clean(j.subuh), Dzuhur: clean(j.dzuhur), Ashar: clean(j.ashar), Maghrib: clean(j.maghrib), Isya: clean(j.isya), dateKey: `${y}-${m}-${d}` };
        try { localStorage.setItem(key, JSON.stringify(out)); } catch {}
        return out;
      }
    }
  } catch {}
  return { Subuh: '04:05', Dzuhur: '11:32', Ashar: '14:52', Maghrib: '17:40', Isya: '18:52', dateKey: `${y}-${m}-${d}` };
}

function renderPrayerWidgetNow(now, timings) {
  const box = document.getElementById('prayerWidgetBox');
  if (!box || !timings) return;
  const order = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'];
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let nextName = 'Subuh';
  let diffMin = 0;
  let found = false;

  for (const name of order) {
    const [hh, mm] = String(timings[name] || '00:00').split(':').map(Number);
    const tMin = hh * 60 + mm;
    if (tMin > nowMin) {
      nextName = name;
      diffMin = tMin - nowMin;
      found = true;
      break;
    }
  }
  if (!found) {
    const [hh, mm] = String(timings.Subuh || '04:05').split(':').map(Number);
    diffMin = (24 * 60 - nowMin) + (hh * 60 + mm);
  }
  const dh = Math.floor(diffMin / 60);
  const dm = diffMin % 60;
  const cd = dh > 0 ? `${dh}j ${dm}m` : `${dm}m`;

  let hijri = '';
  try {
    hijri = new Intl.DateTimeFormat('id-ID-u-ca-islamic', { day: 'numeric', month: 'short', year: 'numeric' }).format(now);
  } catch {
    hijri = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  box.innerHTML = `
    <span class="hidden sm:inline px-2 py-0.5 rounded-full bg-white/10 text-[#a3e635] font-semibold">Tulungagung • ${escapeHtml(hijri)}</span>
    <span class="sm:hidden px-2 py-0.5 rounded-full bg-white/10 text-[#a3e635] font-semibold">${nextName} ${timings[nextName]} <span class="text-white/75">(-${cd})</span></span>
    ${order.map((name) => {
      const isNext = name === nextName;
      return `<span class="hidden sm:inline ${isNext ? 'px-2 py-0.5 rounded-full bg-[#a3e635]/15 text-[#a3e635] font-bold' : ''}">${name} <strong class="${isNext ? 'text-[#a3e635]' : 'text-white'}">${timings[name]}</strong>${isNext ? ` <span class="text-[10px] text-white/70">(-${cd})</span>` : ''}</span>`;
    }).join('')}
  `;
}

async function startLiveClockAndPrayer() {
  const refreshPrayer = async () => {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (!cachedPrayerTimings || cachedPrayerTimings.dateKey !== todayKey) {
      cachedPrayerTimings = await fetchTulungagungPrayerTimes(now);
    }
    renderPrayerWidgetNow(now, cachedPrayerTimings);
  };
  await refreshPrayer();
  setInterval(refreshPrayer, 60000);
}

function applyDriveMapToState(driveMap) {
  if (!Array.isArray(driveMap) || !driveMap.length) return false;
  let changed = false;
  for (const item of driveMap) {
    if (!item || !item.url) continue;
    if (item.target === 'settings' && item.field) {
      if (item.nested && state.settings?.[item.nested]) {
        state.settings[item.nested][item.field] = item.url;
        changed = true;
      } else if (state.settings) {
        state.settings[item.field] = item.url;
        changed = true;
      }
    } else if (item.col && Array.isArray(state[item.col])) {
      const row = state[item.col].find((r) => String(r.id) === String(item.id));
      if (row) {
        if (item.nested && row[item.nested]) {
          row[item.nested][item.field] = item.url;
          changed = true;
        } else if (item.field) {
          row[item.field] = item.url;
          changed = true;
        }
      }
    }
  }
  return changed;
}

async function flushGasSave(forceAll = false) {
  if (!isGasMode || !gasHydrated) return { skipped: true };
  if (forceAll) gasForceAllSheets = true;
  if (gasSaveInFlight) {
    gasSavePending = true;
    return { queued: true };
  }
  const snapshot = JSON.stringify(state);
  if (!gasForceAllSheets && snapshot === lastGasSnapshotJson) return { unchanged: true };

  gasSaveInFlight = true;
  const doForce = gasForceAllSheets;
  gasForceAllSheets = false;
  setGasStatus('Menyimpan ke Google Sheets & Drive...');
  try {
    const res = await gasCall('gasSaveState', snapshot, doForce);
    if (res && res.ok) {
      if (applyDriveMapToState(res.driveMap)) {
        lastGasSnapshotJson = JSON.stringify(state);
        try { localStorage.setItem(STORAGE_KEY, lastGasSnapshotJson); } catch {}
      } else {
        lastGasSnapshotJson = snapshot;
      }
      lastGasSyncAt = Date.now();
      setGasStatus(`Tersimpan otomatis (${res.savedAt || formatNowTimeWib()})`);
      return res;
    }
    setGasStatus('Gagal menyimpan ke Google Sheets — coba lagi');
    return res || { ok: false };
  } catch (err) {
    setGasStatus(`Gagal sinkron Sheets: ${err.message}`);
    return { ok: false, error: err.message };
  } finally {
    gasSaveInFlight = false;
    if (gasSavePending) {
      gasSavePending = false;
      scheduleGasSave();
    }
  }
}

function scheduleGasSave() {
  if (!isGasMode || !gasHydrated) return;
  clearTimeout(gasSaveTimer);
  gasSaveTimer = setTimeout(() => { flushGasSave(false); }, 850);
}

window.reloadFromGoogleSheets = async function () {
  if (!isGasMode) return location.reload();
  setGasStatus('Memuat data terbaru dari Google Sheets...');
  try {
    const res = await gasCall('gasGetState');
    if (res && res.ok && res.state) {
      const merged = migrateAndMergeState(res.state);
      Object.assign(state, merged);
      lastGasSnapshotJson = JSON.stringify(state);
      try { localStorage.setItem(STORAGE_KEY, lastGasSnapshotJson); } catch {}
      gasHydrated = true;
      renderAll();
      setGasStatus(`Terhubung ke Google Sheets & Drive (Diperbarui ${formatNowTimeWib()})`);
      showToast('Data terbaru berhasil dimuat dari Google Sheets!');
    } else {
      setGasStatus('Terhubung ke Google Sheets & Drive (Belum ada data tersimpan)');
      showToast('Belum ada data tersimpan di Spreadsheet. Klik Simpan untuk mulai.');
    }
  } catch (err) {
    setGasStatus(`Gagal memuat data: ${err.message}`);
    showToast('Gagal memuat data dari Google Sheets.');
  }
};

function persistLocalState() {
  if (isLiveMode) return;
  const serialized = JSON.stringify(state);
  try { localStorage.setItem(STORAGE_KEY, serialized); } catch {}
  if (isGasMode && gasHydrated && serialized !== lastGasSnapshotJson) {
    scheduleGasSave();
  }
}

window.resetLocalDemoData = function () {
  if (isGasMode) {
    if (!confirm('Muat ulang data terbaru dari Google Sheets? (Data di Spreadsheet tidak akan dihapus.)')) return;
    localStorage.removeItem(STORAGE_KEY);
    window.reloadFromGoogleSheets();
    return;
  }
  if (!confirm('Reset seluruh data preview lokal kembali ke data awal?')) return;
  localStorage.removeItem(STORAGE_KEY);
  LEGACY_KEYS.forEach(k => localStorage.removeItem(k));
  location.reload();
};

window.backupStateJson = function () {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup-portal-ipnu-ippnu-v${APP_VERSION}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  showToast('Backup JSON berhasil diunduh!');
};

function pushNotification({ target_role, target_key, title, message, status = 'info' }) {
  if (!Array.isArray(state.notifications)) state.notifications = [];
  const item = {
    id: Date.now() + Math.floor(Math.random() * 999),
    created_at: formatNowTimeWib(),
    target_role,
    target_key: String(target_key || ''),
    title,
    message,
    status,
    is_read: false
  };
  state.notifications.unshift(item);
  persistLocalState();
  syncToGoogleSheet(state.settings, { action: 'upsert', sheet: 'NOTIFIKASI_LOG', record: item });
}

function initInteractiveMotion() {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const splash = document.getElementById('pageSplashLoader');
  if (splash) {
    setTimeout(() => {
      splash.classList.add('splash-hidden');
      document.body.classList.add('page-ready');
    }, reduced ? 0 : 1450);
  } else {
    document.body.classList.add('page-ready');
  }

  // Scroll progress bar
  const bar = document.getElementById('scrollProgressBar');
  if (bar) {
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const doc = document.documentElement;
        const max = Math.max(1, doc.scrollHeight - doc.clientHeight);
        bar.style.width = Math.min(100, (window.scrollY / max) * 100) + '%';
        ticking = false;
      });
    }, { passive: true });
  }

  // Scroll reveal observer
  const reveals = document.querySelectorAll('.reveal, .reveal-left, .reveal-right, .reveal-scale');
  if (!reduced && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-visible'));
  }

  // Smooth hover 3D tilt pada Hero Holographic Card (tenang, tanpa naik-turun)
  if (!reduced && window.matchMedia?.('(pointer: fine)').matches) {
    const card = document.getElementById('heroHoloCard');
    if (card) {
      let curX = 0, curY = 0, tgtX = 0, tgtY = 0;
      let curRot = 11, tgtRot = 11;
      let curScl = 1, tgtScl = 1;
      let rafId = null;
      const tickCard = () => {
        const ease = 0.08;
        curX += (tgtX - curX) * ease;
        curY += (tgtY - curY) * ease;
        curRot += (tgtRot - curRot) * ease;
        curScl += (tgtScl - curScl) * ease;
        card.style.transform = `perspective(1100px) rotateY(${curX.toFixed(2)}deg) rotateX(${curY.toFixed(2)}deg) rotate(${curRot.toFixed(2)}deg) scale(${curScl.toFixed(4)})`;
        if (Math.abs(tgtX - curX) > 0.05 || Math.abs(tgtY - curY) > 0.05 || Math.abs(tgtRot - curRot) > 0.05 || Math.abs(tgtScl - curScl) > 0.001) {
          rafId = requestAnimationFrame(tickCard);
        } else {
          rafId = null;
        }
      };
      const wake = () => {
        card.classList.remove('hero-stage-enter');
        if (!rafId) rafId = requestAnimationFrame(tickCard);
      };
      card.addEventListener('pointerenter', () => {
        tgtRot = 6;
        tgtScl = 1.025;
        wake();
      });
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        tgtX = ((e.clientX - r.left) / r.width - 0.5) * 12;
        tgtY = -((e.clientY - r.top) / r.height - 0.5) * 10;
        wake();
      });
      card.addEventListener('pointerleave', () => {
        tgtX = 0; tgtY = 0;
        tgtRot = 11;
        tgtScl = 1;
        wake();
      });
    }

    // Magnetic micro-pull pada tombol CTA utama
    document.querySelectorAll('.magnetic-btn').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.16;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.2;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.transform = '';
      });
    });
    let auroraCurX = 14, auroraCurY = 10, auroraTgtX = 14, auroraTgtY = 10, aRaf = null;
    const animateAurora = () => {
      auroraCurX += (auroraTgtX - auroraCurX) * 0.04;
      auroraCurY += (auroraTgtY - auroraCurY) * 0.04;
      document.body.style.setProperty('--mx', auroraCurX.toFixed(1) + '%');
      document.body.style.setProperty('--my', auroraCurY.toFixed(1) + '%');
      if (Math.abs(auroraTgtX - auroraCurX) > 0.1 || Math.abs(auroraTgtY - auroraCurY) > 0.1) {
        aRaf = requestAnimationFrame(animateAurora);
      } else { aRaf = null; }
    };
    window.addEventListener('mousemove', (e) => {
      auroraTgtX = 10 + (e.clientX / window.innerWidth) * 70;
      auroraTgtY = 6 + (e.clientY / window.innerHeight) * 38;
      if (!aRaf) aRaf = requestAnimationFrame(animateAurora);
    }, { passive: true });

    // Spotlight glow lembut mengikuti kursor pada kartu interaktif
    document.addEventListener('mousemove', (e) => {
      const card = e.target.closest?.('.spotlight-card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--sx', `${e.clientX - r.left}px`);
      card.style.setProperty('--sy', `${e.clientY - r.top}px`);
    }, { passive: true });
  }

  // Tombol kembali ke atas otomatis muncul saat scroll ke bawah
  const topBtn = document.getElementById('scrollTopBtn');
  if (topBtn) {
    window.addEventListener('scroll', () => {
      topBtn.classList.toggle('is-shown', window.scrollY > 450);
    }, { passive: true });
  }

  // Animasi angka naik halus pada 3 kartu statistik hero (otomatis update bila data berubah)
  const statIds = ['heroStatPac', 'heroStatKader', 'heroStatEvent'];
  if (!reduced && 'IntersectionObserver' in window) {
    const statIo = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting || en.target.dataset.counted) return;
        en.target.dataset.counted = '1';
        const rawVal = String(en.target.dataset.targetVal || en.target.textContent || '').trim();
        if (!/^\d+$/.test(rawVal)) return;
        const target = parseInt(rawVal, 10);
        if (isNaN(target) || target <= 0) return;
        const start = performance.now();
        const dur = 750;
        const step = (now) => {
          const p = Math.min(1, (now - start) / dur);
          const eased = 1 - Math.pow(1 - p, 3);
          en.target.textContent = String(Math.round(target * eased));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        statIo.unobserve(en.target);
      });
    }, { threshold: 0.4 });
    statIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) statIo.observe(el);
    });
  }
}

window.toggleMobileNav = function () {
  const sheet = document.getElementById('mobileMoreSheet');
  const btn = document.getElementById('mobileMenuBtn');
  if (!sheet) return;
  const open = sheet.classList.toggle('sheet-open');
  if (btn) {
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.classList.toggle('is-active', open);
  }
};
window.closeMobileNav = function () {
  const sheet = document.getElementById('mobileMoreSheet');
  const btn = document.getElementById('mobileMenuBtn');
  sheet?.classList.remove('sheet-open');
  if (btn) {
    btn.setAttribute('aria-expanded', 'false');
    btn.classList.remove('is-active');
  }
};
window.toggleLoginPassword = function () {
  const inp = document.getElementById('loginPassword');
  const btn = document.getElementById('toggleLoginPassBtn');
  if (!inp || !btn) return;
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  btn.textContent = show ? 'Tutup' : 'Lihat';
};

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3200);
}

function bindComboSelect(selectId, manualId) {
  const sel = document.getElementById(selectId);
  const man = document.getElementById(manualId);
  if (!sel || !man) return;
  sel.addEventListener('change', () => {
    man.classList.toggle('hidden', sel.value !== '__manual__');
    if (sel.value === '__manual__') man.focus();
  });
}

function readComboValue(selectId, manualId, fallback = '') {
  const sel = document.getElementById(selectId);
  const man = document.getElementById(manualId);
  if (!sel) return fallback;
  if (sel.value === '__manual__') return (man?.value || '').trim() || fallback;
  return sel.value;
}

function setupAllCombos() {
  [
    ['aspPac', 'aspPacManual'],
    ['aspCategory', 'aspCategoryManual'],
    ['mrPac', 'mrPacManual'],
    ['kfPac', 'kfPacManual'],
    ['kfJenjang', 'kfJenjangManual'],
    ['wfTingkat', 'wfTingkatManual'],
    ['gfCategory', 'gfCategoryManual'],
    ['slCat', 'slCatManual'],
    ['subType', 'subTypeManual'],
    ['regPacSelect', 'regPacManual']
  ].forEach(([s, m]) => bindComboSelect(s, m));
}

function debounce(fn, ms = 220) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function applyThemeColor(colorKey) {
  const p = THEME_PALETTES[colorKey] || THEME_PALETTES.emerald;
  const root = document.documentElement.style;
  root.setProperty('--brand-50', p.c50);
  root.setProperty('--brand-100', p.c100);
  root.setProperty('--brand-500', p.c500);
  root.setProperty('--brand-600', p.c600);
  root.setProperty('--brand-700', p.c700);
  root.setProperty('--brand-950', p.c950);
}

async function initApp() {
  if (typeof window !== 'undefined') window.__PORTAL_BOOTED__ = true;

  // Jalankan transisi splash & animasi segera agar portal TIDAK PERNAH macet di layar loading
  try { initInteractiveMotion(); } catch (err) { console.error('[Motion]', err); }

  const hijriEl = document.getElementById('hijriTodayText');
  if (hijriEl) {
    try {
      hijriEl.textContent = new Intl.DateTimeFormat('id-ID-u-ca-islamic', {
        day: 'numeric', month: 'long', year: 'numeric'
      }).format(new Date());
    } catch {
      hijriEl.textContent = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    }
  }

  if (isGasMode) {
    isLiveMode = false;
    document.getElementById('localDemoLoginBox')?.classList.add('hidden');
    const resetBtn = document.querySelector('button[onclick="resetLocalDemoData()"]');
    if (resetBtn) resetBtn.textContent = 'Muat Ulang dari Sheet';
    setGasStatus('Memuat database dari Google Sheets...');
  }

  // Render langsung dari cache lokal / data awal agar halaman langsung siap di balik splash
  try { renderAll(); } catch (err) { console.error('[RenderInit]', err); }
  try { setupAllCombos(); } catch (err) { console.error('[Combos]', err); }
  try {
    if (!history.state || !history.state.view) {
      history.replaceState({ view: 'public', scrollId: '' }, '');
    }
  } catch {}
  try { checkAttendanceHashRoute(); } catch (err) { console.error('[Route]', err); }
  try { startLiveClockAndPrayer(); } catch (err) { console.error('[Prayer]', err); }
  try { startHeroTimer(); } catch {}

  window.addEventListener('hashchange', checkAttendanceHashRoute);
  window.addEventListener('popstate', (e) => {
    const accM = document.getElementById('memberAccountModal');
    const infoM = document.getElementById('infoModal');
    const regM = document.getElementById('regModal');
    if (accM && !accM.classList.contains('hidden')) {
      accM.classList.add('hidden');
      try { history.pushState({ view: currentViewName, scrollId: '' }, ''); } catch {}
      return;
    }
    if (infoM && !infoM.classList.contains('hidden')) {
      infoM.classList.add('hidden');
      try { history.pushState({ view: currentViewName, scrollId: '' }, ''); } catch {}
      return;
    }
    if (regM && !regM.classList.contains('hidden')) {
      regM.classList.add('hidden');
      try { history.pushState({ view: currentViewName, scrollId: '' }, ''); } catch {}
      return;
    }
    const st = e.state || { view: 'public', scrollId: '' };
    isRestoringHistory = true;
    try {
      if (st.view === 'news-detail' && st.newsId) {
        window.openNewsPage(st.newsId, { skipHistory: true });
      } else if (st.view === 'nupedia') {
        window.openNupediaItem(st.nupId || null, { skipHistory: true });
      } else if (st.view === 'ruang-pelajar') {
        window.navigateTo(st.rpTab === 'karya' ? 'pelajar-mart' : 'kuis-aswaja', '', { skipHistory: true });
      } else {
        window.navigateTo(st.view || 'public', st.scrollId || '', { skipHistory: true });
      }
    } finally {
      isRestoringHistory = false;
    }
  });

  // Sinkronisasi server di latar belakang (non-blocking)
  if (isGasMode) {
    try {
      const res = await gasCall('gasGetState');
      if (res && res.ok && res.state) {
        const merged = migrateAndMergeState(res.state);
        Object.assign(state, merged);
        lastGasSnapshotJson = JSON.stringify(state);
        try { localStorage.setItem(STORAGE_KEY, lastGasSnapshotJson); } catch {}
        gasHydrated = true;
        setGasStatus(`Terhubung ke Google Sheets & Drive (${res.savedAt || 'Online'})`);
        try { renderAll(); } catch (err) { console.error('[RenderAfterGas]', err); }
        try { checkAttendanceHashRoute(); } catch {}
      } else {
        gasHydrated = true;
        lastGasSnapshotJson = '';
        setGasStatus('Terhubung ke Google Sheets & Drive (Menyiapkan data awal...)');
        scheduleGasSave();
      }
    } catch (err) {
      gasHydrated = false;
      setGasStatus(`Mode offline sementara (${err.message})`);
    }
    lastGasSyncAt = Date.now();
    startGasAutoSync();
  } else {
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const cfg = await res.json();
        if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
          supabase = await loadSupabaseClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
          isLiveMode = Boolean(supabase);
        }
      }
    } catch {
      isLiveMode = false;
    }

    const envEl = document.getElementById('envModeText');
    if (envEl) {
      envEl.textContent = isLiveMode
        ? 'Terhubung ke Supabase + Google Sheets Sync (Live Mode)'
        : 'Mode Preview Lokal (Data tersimpan otomatis di browser)';
    }

    if (!isLiveMode) {
      document.getElementById('localDemoLoginBox')?.classList.remove('hidden');
    } else {
      await loadLiveData();
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session) {
        accessToken = sessionData.session.access_token;
        await fetchMyProfile(sessionData.session.user.id);
      }
      try { renderAll(); } catch (err) { console.error('[RenderLive]', err); }
    }
  }
}

function checkAttendanceHashRoute() {
  // 1. Parameter dari Google Apps Script native (HtmlService)
  const gp = typeof window !== 'undefined' && window.__GAS_PARAMS__;
  if (gp && gp.page === 'absensi' && gp.event && gp.token) {
    const evId = Number(gp.event);
    const tok = String(gp.token);
    const sess = gp.sess ? String(gp.sess) : '';
    delete window.__GAS_PARAMS__;
    openAttendanceScanner(evId, tok, sess);
    return;
  }
  if (gp && gp.page === 'berita' && gp.id) {
    const newsId = Number(gp.id);
    delete window.__GAS_PARAMS__;
    window.openNewsPage(newsId);
    return;
  }
  if (gp && gp.page === 'nupedia') {
    const nupId = gp.id ? Number(gp.id) : null;
    delete window.__GAS_PARAMS__;
    window.openNupediaItem(nupId);
    return;
  }

  // 2. Query string standar (?page=absensi&event=...&token=...&sess=...) — aman di WhatsApp & HP
  try {
    const sp = new URLSearchParams(window.location.search || '');
    const page = sp.get('page');
    if (page === 'absensi' && sp.get('event') && sp.get('token')) {
      openAttendanceScanner(Number(sp.get('event')), sp.get('token'), sp.get('sess') || '');
      return;
    }
    if (page === 'berita' && sp.get('id')) {
      window.openNewsPage(Number(sp.get('id')));
      return;
    }
  if (sp.get('page') === 'verify') {
      window.navigateTo('verify');
      return;
    }
    if (page === 'nupedia') {
      const nid = sp.get('id');
      window.openNupediaItem(nid ? Number(nid) : null);
      return;
    }
  } catch {}

  // 3. Fallback hash lama (#absensi-1-TOKEN atau #absensi-1-TOKEN?sess=...)
  const rawHash = window.location.hash || '';
  const m = rawHash.match(/^#absensi-(\d+)-([^?&#]+)(?:\?(.*))?$/);
  if (m) {
    const qs = new URLSearchParams(m[3] || '');
    let tok = m[2] || '';
    try { tok = decodeURIComponent(tok); } catch {}
    const sess = qs.get('sess') || '';
    openAttendanceScanner(Number(m[1]), tok, sess);
    return;
  }
  const mb = rawHash.match(/^#berita-(\d+)$/);
  if (mb) {
    window.openNewsPage(Number(mb[1]));
    return;
  }
  const mn = rawHash.match(/^#nupedia-(\d+)$/);
  if (mn) {
    window.openNupediaItem(Number(mn[1]));
  }
}

window.openAttendanceScanner = function (eventId, token, initialSession = '') {
  navigateTo('attendance');
  renderAttendanceScannerView({
    eventId,
    token,
    initialSession,
    state,
    isLiveMode,
    supabase,
    showToast,
    onSaved: persistLocalState,
    onRecordAttendanceGas: isGasMode
      ? async (evId, tok, code, sess) => {
          const res = await gasCall('gasRecordAttendance', evId, tok, code, sess);
          if (res && res.ok && res.participant) {
            const localReg = state.registrations.find(x => Number(x.id) === Number(res.participant.id));
            if (localReg) {
              localReg.attended_at = res.participant.time;
              localReg.attendance_sessions = res.participant.attendance_sessions;
            }
            const evObj = state.events.find(e => Number(e.id) === Number(evId));
            if (evObj && Array.isArray(evObj.attendance_session_list) && !evObj.attendance_session_list.includes(res.participant.session)) {
              evObj.attendance_session_list.push(res.participant.session);
            }
            lastGasSnapshotJson = JSON.stringify(state);
            try { localStorage.setItem(STORAGE_KEY, lastGasSnapshotJson); } catch {}
          }
          return res;
        }
      : null,
    onBack: () => {
      try {
        if (window.location.hash.startsWith('#absensi-') || window.location.search.includes('page=absensi')) {
          history.replaceState(null, '', window.location.pathname);
        }
      } catch {}
      renderAll();
      navigateTo(currentProfile ? roleToView(currentProfile.role) : 'public');
    }
  });
};

async function loadLiveData() {
  const [setRes, wilRes, sldRes, evRes, newsRes, guideRes, modRes] = await Promise.all([
    supabase.from('site_settings').select('*').eq('id', 1).maybeSingle(),
    supabase.from('wilayah').select('*').order('kode'),
    supabase.from('hero_sliders').select('*').order('sort_order'),
    supabase.from('events').select('*').order('start_date', { ascending: true }),
    supabase.from('news').select('*').order('published_at', { ascending: false }),
    supabase.from('guidelines').select('*').order('id'),
    supabase.from('custom_modules').select('*').order('sort_order')
  ]);
  if (setRes.data) state.settings = { ...state.settings, ...setRes.data };
  if (wilRes.data?.length) state.wilayah = wilRes.data;
  if (sldRes.data?.length) state.sliders = sldRes.data;
  if (evRes.data) state.events = evRes.data;
  if (newsRes.data) state.news = newsRes.data;
  if (guideRes.data) state.guidelines = guideRes.data;
  if (modRes.data) state.custom_modules = modRes.data;
}

async function fetchMyProfile(userId) {
  const { data } = await supabase.from('profiles').select('*, wilayah(nama), events(title)').eq('id', userId).single();
  currentProfile = data || null;
  if (currentProfile) await loadProtectedData();
}

async function loadProtectedData() {
  if (!isLiveMode || !currentProfile) return;
  if (['admin_main', 'admin_pac', 'admin_pr'].includes(currentProfile.role)) {
    const [kRes, sRes] = await Promise.all([
      supabase.from('kaders').select('*').order('created_at', { ascending: false }),
      supabase.from('admin_submissions').select('*').order('created_at', { ascending: false })
    ]);
    if (kRes.data) state.kaders = kRes.data;
    if (sRes.data) state.admin_submissions = sRes.data;
  }
  if (currentProfile.role === 'admin_main') {
    const { data: asp } = await supabase.from('aspirations').select('*').order('created_at', { ascending: false });
    if (asp) state.aspirations = asp;
  }
  const { data: regs } = await supabase.from('registrations').select('*, events(title, start_date, kode_event)').order('created_at', { ascending: false });
  if (regs) state.registrations = regs;
}

function renderAll() {
  const flags = state.settings.feature_flags || {};
  applyThemeColor(state.settings.theme_color);

  document.getElementById('brandTitle').textContent = state.settings.site_title;
  document.getElementById('brandSub').textContent = state.settings.site_subtitle;
  document.getElementById('footerTitle').textContent = state.settings.site_subtitle;
  document.getElementById('footerAddress').textContent = state.settings.contact_address || '';

  const links = state.settings.social_links || [];
  document.getElementById('publicSocialLinksBar').innerHTML = links.map(l => `
    <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener" class="shrink-0 whitespace-nowrap px-3 py-1 rounded-full bg-white/10 hover:bg-[#a3e635] hover:text-[#181b2c] font-semibold text-white/85 transition">${escapeHtml(l.label)} &nearr;</a>
  `).join('');

  document.getElementById('footerContacts').innerHTML = `
    <span>WA: <strong class="text-white">${escapeHtml(state.settings.contact_wa)}</strong></span>
    <span>Email: <strong class="text-white">${escapeHtml(state.settings.contact_email)}</strong></span>
    ${links.slice(0, 3).map(l => `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener" class="text-[#a3e635] font-semibold hover:underline">${escapeHtml(l.label)}</a>`).join('')}
  `;

  const ov = state.settings.stat_overrides || {};
  const pacPkCount = String(ov.pac_pk || '').trim() || state.wilayah.filter(w => ['PAC', 'PR', 'PK'].includes(w.tingkat)).length;
  const kaderCount = String(ov.kader || '').trim() || state.kaders.length;
  const totalEvCount = String(ov.event || '').trim() || state.events.length;
  const setHeroStat = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.dataset.targetVal = String(val);
    el.textContent = String(val);
  };
  setHeroStat('heroStatPac', pacPkCount);
  setHeroStat('heroStatKader', kaderCount);
  setHeroStat('heroStatEvent', totalEvCount);

  document.getElementById('maintenanceBanner').classList.toggle('hidden', !state.settings.maintenance_mode);
  document.getElementById('envNoticeBar')?.classList.toggle('hidden', flags.show_prayer_widget === false);
  document.querySelector('[data-chub="pac"]')?.classList.toggle('hidden', flags.show_pac_directory === false);
  document.querySelector('[data-chub="aspirasi"]')?.classList.toggle('hidden', flags.show_aspiration_box === false);
  window.switchCommunityHubTab(activeCommunityTab);

  const safeRun = (label, fn) => {
    try { fn(); } catch (err) { console.error(`[Render:${label}]`, err); }
  };
  safeRun('selects', populateSelects);
  safeRun('headerAuth', renderHeaderAuth);
  safeRun('heroSlider', renderHeroSlider);
  safeRun('orgDeptBar', renderOrgDeptQuickBar);
  safeRun('customModules', renderCustomModulesPublic);
  safeRun('landingCalendar', () => renderLandingCalendar({
    mountId: 'landingCalendarMount',
    state,
    openRegModal: window.openRegModal,
    openEventDetailModal: window.openEventDetailModal
  }));
  safeRun('events', renderPublicEvents);
  safeRun('news', renderPublicNewsAndGuides);
  safeRun('nupedia', () => renderNupediaTeaser({
    mountId: 'nupediaTeaserMount',
    state,
    onOpenItem: window.openNupediaItem,
    onOpenAll: () => window.navigateTo('nupedia')
  }));
  safeRun('pacDir', renderPublicPacDirectory);

  const verEl = document.getElementById('appVersionBadge');
  if (verEl) verEl.textContent = APP_VERSION;

  if (currentProfile?.role === 'kader' || currentProfile?.role === 'admin_main') safeRun('kaderView', renderKaderView);
  if (currentProfile?.role === 'admin_main') safeRun('adminMain', renderAdminMainActiveTab);
  if (currentProfile?.role === 'admin_pac' || currentProfile?.role === 'admin_pr') safeRun('adminPac', renderAdminPac);
  if (currentProfile?.role === 'admin_event') safeRun('adminEvent', renderAdminEvent);
  persistLocalState();
}

function populateSelects() {
  const pacs = state.wilayah.filter(w => w.tingkat === 'PAC');
  const pacOpts = pacs.map(p => `<option value="${escapeHtml(p.nama)}">${escapeHtml(p.nama)}</option>`).join('');
  const pacOptsWithManual = pacOpts + '<option value="__manual__">Lainnya / Luar Daerah (Ketik Manual...)</option>';
  document.getElementById('regPacSelect').innerHTML = pacOptsWithManual;
  document.getElementById('aspPac').innerHTML = pacOptsWithManual;
  document.getElementById('mrPac').innerHTML = pacOptsWithManual;
  document.getElementById('kfPac').innerHTML = pacOptsWithManual;
  document.getElementById('filterKaderPac').innerHTML = `<option value="all">Semua PAC</option>` + pacOpts;
  document.getElementById('wfParent').innerHTML = state.wilayah
    .filter(w => w.tingkat === 'PC' || w.tingkat === 'PAC')
    .map(w => `<option value="${w.id}">${escapeHtml(w.nama)}</option>`).join('');
  document.getElementById('newUserWilayah').innerHTML = `<option value="">Pilih PAC/Wilayah...</option>` +
    state.wilayah.map(w => `<option value="${w.id}">${escapeHtml(w.nama)} (${w.tingkat})</option>`).join('');
  const newEvSel = document.getElementById('newUserEvent');
  if (newEvSel) {
    newEvSel.innerHTML = `<option value="">Event yang ditugaskan (kosongkan jika akan buat baru)</option>` +
      state.events.map(e => `<option value="${e.id}">${escapeHtml(e.title)} [${escapeHtml(e.approval_status)}]</option>`).join('');
  }
  document.getElementById('slideTargetEvent').innerHTML = state.events.map(e => `<option value="${e.id}">${escapeHtml(e.title)}</option>`).join('');
  document.getElementById('slideTargetNews').innerHTML = state.news.map(n => `<option value="${n.id}">${escapeHtml(n.title)}</option>`).join('');
}

function renderHeaderAuth() {
  const area = document.getElementById('headerAuthArea');
  if (!currentProfile) {
    area.innerHTML = `<button onclick="navigateTo('login')" class="px-5 py-2.5 rounded-full border-[1.5px] border-[#181b2c] text-[#181b2c] text-xs font-bold hover:bg-[#181b2c] hover:text-white transition cursor-pointer">Masuk Portal</button>`;
    return;
  }
  const targetView = roleToView(currentProfile.role);
  const shortName = String(currentProfile.full_name || 'Akun').split(' ').slice(0, 2).join(' ');
  area.innerHTML = `
    <button onclick="navigateTo('${targetView}')" class="px-3.5 py-2 rounded-full bg-brand-600 text-white text-xs font-bold shadow-xs hover:bg-brand-700 transition cursor-pointer max-w-[165px] truncate" title="Dashboard ${escapeHtml(currentProfile.full_name)}">${escapeHtml(shortName)}</button>
    <button onclick="logoutUser()" class="px-3.5 py-2 rounded-full border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-100 transition cursor-pointer">Keluar</button>
  `;
}

function roleToView(role) {
  if (role === 'admin_main') return 'admin-main';
  if (role === 'admin_pac' || role === 'admin_pr') return 'admin-pac';
  if (role === 'admin_event') return 'admin-event';
  return 'kader';
}

let currentViewName = 'public';
let isRestoringHistory = false;

window.navigateTo = function (view, scrollId, opts = {}) {
  const guard = {
    'kader': ['kader', 'admin_main'],
    'admin-main': ['admin_main'],
    'admin-pac': ['admin_pac', 'admin_pr', 'admin_main'],
    'admin-event': ['admin_event', 'admin_main']
  };
  if (guard[view]) {
    if (!currentProfile || !guard[view].includes(currentProfile.role)) {
      const box = document.getElementById('loginAlertBox');
      box.classList.remove('hidden');
      box.textContent = !currentProfile
        ? 'Akses terkunci: silakan login terlebih dahulu untuk membuka halaman ini.'
        : 'Hak akses tidak sesuai dengan peran akun Anda.';
      view = 'login';
    }
  }
  if (view === 'register-member') {
    document.getElementById('publicMemberRegForm')?.reset();
    document.getElementById('mrPhotoDataUrl').value = '';
    document.getElementById('mrPhotoPreviewBox').innerHTML = 'Foto Formal 3x4';
    document.getElementById('mrPhotoInfo').textContent = 'Belum ada foto dipilih.';
    document.getElementById('publicMemberRegForm')?.classList.remove('hidden');
    document.getElementById('memberRegSuccessBox')?.classList.add('hidden');
  }
  if (view === 'about-org') {
    renderAboutAndOrgPage({ state, onOpenDept: window.openDeptDetailModal });
  }
  if (view === 'nupedia') {
    renderNupediaPage({ mountId: 'nupediaPageMount', state, onSave: persistLocalState, showToast });
  }
  if (view === 'kuis-aswaja') {
    renderKuisAswajaPage({
      mountId: 'kuisAswajaMount',
      state,
      currentProfile,
      onSave: persistLocalState,
      showToast
    });
  }
  if (view === 'pelajar-mart') {
    renderPelajarMartPage({
      mountId: 'pelajarMartMount',
      state,
      currentProfile,
      onSave: persistLocalState,
      showToast,
      onRequireLogin: () => window.navigateTo('login')
    });
  }
  if (view !== 'kuis-aswaja') cleanupQuizTimer();
  if (view !== 'attendance') stopCameraScanner();
  if (view !== 'admin-event') stopMatrixPolling();
  document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
  const targetSection = document.getElementById('view-' + view) || document.getElementById('view-public');
  targetSection.classList.remove('hidden');

  if (!isRestoringHistory && !opts.skipHistory && (view !== currentViewName || Boolean(scrollId))) {
    try {
      history.pushState({
        view,
        scrollId: scrollId || '',
        newsId: view === 'news-detail' ? activeNewsId : null,
        nupId: opts.nupId || null,
        rpTab: opts.rpTab || null
      }, '');
    } catch {}
  }
  currentViewName = view;

  // Auto-refresh ringan di belakang layar setiap berpindah menu atau klik Beranda
  triggerSoftRefreshOnNav();

  // Sinkronisasi tab aktif di Desktop Nav & Mobile Bottom Nav
  const navKey = scrollId === 'eventsSection' ? 'events' : view;
  document.querySelectorAll('.nav-link-btn').forEach(b => {
    b.classList.toggle('nav-active', b.dataset.nav === navKey);
  });
  document.querySelectorAll('[data-bnav]').forEach(b => {
    if (b.dataset.bnav === 'more') return;
    b.classList.toggle('is-active', b.dataset.bnav === navKey);
  });
  window.closeMobileNav();

  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (scrollId) setTimeout(() => window.scrollToSection(scrollId), 120);
};

window.openNupediaItem = function (id, opts = {}) {
  window.navigateTo('nupedia', '', { skipHistory: Boolean(opts.skipHistory), nupId: id ? Number(id) : null });
  renderNupediaPage({
    mountId: 'nupediaPageMount',
    state,
    openItemId: id ? Number(id) : null,
    onSave: persistLocalState,
    showToast
  });
};

window.openRuangPelajar = function (tab = 'kuis', opts = {}) {
  window.navigateTo(tab === 'karya' ? 'pelajar-mart' : 'kuis-aswaja', '', { skipHistory: Boolean(opts.skipHistory) });
};

window.scrollToSection = function (id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

// ---- HERO SLIDER FLEKSIBEL (TRANSISI HALUS SLIDE + FADE) ----
let heroSlideDir = 'next';

function renderHeroSlider() {
  const active = state.sliders.filter(s => s.is_active);
  const list = active.length ? active : state.sliders;
  if (!list.length) return;
  if (heroIndex >= list.length) heroIndex = 0;
  const s = list[heroIndex];

  let actionBtnHtml = '';
  if (s.action_type !== 'none') {
    actionBtnHtml = `<button onclick="handleSliderAction(${s.id})" class="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 hover:text-brand-700 cursor-pointer"><span>${escapeHtml(s.cta_text || 'Buka Tautan')}</span><span aria-hidden="true">&rarr;</span></button>`;
  }

  const animCls = heroSlideDir === 'prev' ? 'slide-enter-prev' : 'slide-enter-next';
  const box = document.getElementById('heroSliderContainer');
  box.innerHTML = `
    <div class="${animCls} flex items-start justify-between gap-3.5">
      <div class="space-y-1.5 min-w-0">
        <span class="inline-block px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-bold">${escapeHtml(s.badge)}</span>
        <h2 class="font-display text-sm sm:text-base font-extrabold text-[#181b2c] leading-snug">${escapeHtml(s.title)}</h2>
        <p class="text-xs text-slate-500 line-clamp-2 leading-relaxed">${escapeHtml(s.description || '')}</p>
        ${actionBtnHtml ? `<div class="pt-0.5">${actionBtnHtml}</div>` : ''}
      </div>
      <img src="${escapeHtml(s.image_url)}" alt="${escapeHtml(s.title)}" class="hidden sm:block w-24 h-20 object-cover rounded-2xl border border-slate-200/80 shrink-0 bg-slate-100" />
    </div>
  `;
  document.getElementById('heroDots').innerHTML = list.map((_, idx) =>
    `<button onclick="goHeroSlide(${idx})" aria-label="Slide ${idx + 1}" class="h-2 rounded-full transition-all duration-300 cursor-pointer ${idx === heroIndex ? 'w-6 bg-brand-600' : 'w-2 bg-slate-300 hover:bg-slate-400'}"></button>`
  ).join('');
}

function renderOrgDeptQuickBar() {
  const bar = document.getElementById('orgDeptQuickBar');
  if (!bar) return;
  const depts = state.org_departments || [];
  bar.innerHTML = depts.map(d => `
    <button type="button" onclick="openDeptDetailModal(${d.id})" class="shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white hover:text-[#181b2c] text-white/90 text-xs font-bold border border-white/10 cursor-pointer">
      ${escapeHtml(d.short)}
    </button>
  `).join('');
}

window.openDeptDetailModal = function (id) {
  const d = (state.org_departments || []).find(x => x.id === Number(id));
  if (!d) return;
  document.getElementById('infoModalTitle').textContent = d.name;
  document.getElementById('infoModalBody').innerHTML = `
    <div class="space-y-3 text-xs">
      <div class="flex items-center gap-3">
        ${d.head_photo_url ? `<img src="${escapeHtml(d.head_photo_url)}" alt="${escapeHtml(d.name)}" class="w-12 h-12 rounded-full object-cover border-2 border-brand-100 shrink-0" />` : ''}
        <div class="flex flex-wrap items-center gap-2">${renderOrgBadge(d.org)}<span class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 font-bold">Struktur Cabang</span></div>
      </div>
      <p class="text-slate-600 leading-relaxed">${escapeHtml(d.desc || '')}</p>
      <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
        <div class="font-display font-extrabold text-sm text-[#181b2c]">Susunan Pengurus / Personel</div>
        <ul class="space-y-1.5">
          ${(d.members || []).map(m => `<li class="flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-brand-600 shrink-0"></span><span class="font-semibold text-slate-700">${escapeHtml(m)}</span></li>`).join('') || '<li class="text-slate-400">Belum ada data personel.</li>'}
        </ul>
      </div>
      <button onclick="closeInfoModal();navigateTo('about-org')" class="w-full py-2.5 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Lihat Topologi Struktur Utuh IPNU &amp; IPPNU &rarr;</button>
    </div>
  `;
  document.getElementById('infoModal').classList.remove('hidden');
};

window.handleSliderAction = function (slideId) {
  const s = state.sliders.find(x => x.id === slideId);
  if (!s) return;
  if (s.action_type === 'link' && s.action_url) {
    window.open(s.action_url, '_blank', 'noopener');
  } else if (s.action_type === 'news' && s.target_news_id) {
    window.openNewsPage(Number(s.target_news_id));
  } else if (s.action_type === 'event') {
    window.openRegModal(Number(s.target_event_id || 1));
  }
};

window.nextHeroSlide = function () {
  const len = Math.max(1, state.sliders.filter(s => s.is_active).length);
  heroSlideDir = 'next';
  heroIndex = (heroIndex + 1) % len;
  renderHeroSlider();
};
window.prevHeroSlide = function () {
  const len = Math.max(1, state.sliders.filter(s => s.is_active).length);
  heroSlideDir = 'prev';
  heroIndex = (heroIndex - 1 + len) % len;
  renderHeroSlider();
};
window.goHeroSlide = function (i) {
  heroSlideDir = i < heroIndex ? 'prev' : 'next';
  heroIndex = i;
  renderHeroSlider();
};
function startHeroTimer() {
  if (heroTimer) clearInterval(heroTimer);
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const ms = Number(state.settings.feature_flags?.slider_interval_ms || 5000);
  heroTimer = setInterval(window.nextHeroSlide, ms);
}

// ---- CUSTOM MODULES (NO-CODE) & KARD CAPSULE FEATURE CARDS ----
function renderCapsuleIcon(tone, svgPath) {
  const pillBg = tone === 'lime' ? 'bg-[#a3e635] text-[#181b2c]' : 'bg-brand-600 text-white';
  return `
    <div class="relative w-14 h-16 flex items-center justify-center mx-auto mb-1" aria-hidden="true">
      <div class="w-10 h-14 rounded-full ${pillBg} flex items-center justify-center shadow-md -translate-x-1">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">${svgPath}</svg>
      </div>
      <div class="absolute right-0 bottom-1 w-8 h-8 rounded-full bg-white/65 backdrop-blur-md border border-white shadow-xs"></div>
    </div>
  `;
}

function renderCustomModulesPublic() {
  const activeMods = state.custom_modules.filter(m => m.is_active);
  document.getElementById('navbarCustomSlot').innerHTML = activeMods
    .filter(m => m.placement === 'navbar')
    .map(m => `<button onclick="openCustomModule(${m.id})" class="hover:text-[#181b2c] transition cursor-pointer">${escapeHtml(m.title)}</button>`).join('');

  const quickMods = activeMods.filter(m => m.placement === 'quick_grid');
  document.getElementById('quickGridContainer').innerHTML = `
    <button onclick="scrollToSection('eventsSection')" class="porcelain-card porcelain-card-interactive rounded-[30px] px-5 py-7 text-center flex flex-col items-center gap-2 cursor-pointer">
      ${renderCapsuleIcon('brand', '<path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>')}
      <div class="font-display text-base font-extrabold text-[#181b2c]">Pengkaderan &amp; Event</div>
      <div class="text-xs text-slate-500 leading-relaxed">Registrasi kegiatan resmi, nota pembayaran, &amp; tiket QR</div>
    </button>
    <button onclick="navigateTo('login')" class="porcelain-card porcelain-card-interactive rounded-[30px] px-5 py-7 text-center flex flex-col items-center gap-2 cursor-pointer">
      ${renderCapsuleIcon('lime', '<rect x="3" y="5" width="18" height="14" rx="3"/><path stroke-linecap="round" d="M7 10h4m-4 4h6"/>')}
      <div class="font-display text-base font-extrabold text-[#181b2c]">KTA Digital &amp; NIA</div>
      <div class="text-xs text-slate-500 leading-relaxed">Kartu tanda anggota resmi IPNU &amp; IPPNU Kabupaten Tulungagung</div>
    </button>
    <button onclick="navigateTo('verify')" class="porcelain-card porcelain-card-interactive rounded-[30px] px-5 py-7 text-center flex flex-col items-center gap-2 cursor-pointer">
      ${renderCapsuleIcon('brand', '<path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>')}
      <div class="font-display text-base font-extrabold text-[#181b2c]">Cek KTA &amp; Sertifikat</div>
      <div class="text-xs text-slate-500 leading-relaxed">Validasi keaslian nomor sertifikat kegiatan dan NIA kader</div>
    </button>
    <button onclick="switchCommunityHubTab('pedoman');scrollToSection('communityHubSection')" class="porcelain-card porcelain-card-interactive rounded-[30px] px-5 py-7 text-center flex flex-col items-center gap-2 cursor-pointer">
      ${renderCapsuleIcon('lime', '<path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253"/>')}
      <div class="font-display text-base font-extrabold text-[#181b2c]">Pedoman &amp; Direktori</div>
      <div class="text-xs text-slate-500 leading-relaxed">Arsip PD/PRT, Mars, direktori PAC, &amp; kotak aspirasi</div>
    </button>
    ${quickMods.map((m, i) => `
      <button onclick="openCustomModule(${m.id})" class="porcelain-card porcelain-card-interactive rounded-[30px] px-5 py-7 text-center flex flex-col items-center gap-2 cursor-pointer">
        ${renderCapsuleIcon(i % 2 === 0 ? 'brand' : 'lime', '<path stroke-linecap="round" stroke-linejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/>')}
        <div class="font-display text-base font-extrabold text-[#181b2c]">${escapeHtml(m.title)}</div>
        <div class="text-xs text-slate-500 line-clamp-2 leading-relaxed">${escapeHtml(m.subtitle || '')}</div>
      </button>
    `).join('')}
  `;

  document.getElementById('customHomeSections').innerHTML = activeMods
    .filter(m => m.placement === 'home_section')
    .map(m => `
      <div class="porcelain-card rounded-[28px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="space-y-1">
          <span class="inline-block px-3 py-0.5 rounded-full bg-brand-50 text-brand-700 text-xs font-bold">${escapeHtml(m.badge || 'Fitur Tambahan')}</span>
          <h3 class="font-display text-lg font-extrabold text-[#181b2c]">${escapeHtml(m.title)}</h3>
          <p class="text-xs text-slate-500">${escapeHtml(m.subtitle || '')}</p>
        </div>
        <button onclick="openCustomModule(${m.id})" class="px-5 py-2.5 rounded-full bg-brand-600 text-white text-xs font-bold hover:bg-brand-700 shrink-0 cursor-pointer">Buka Layanan</button>
      </div>
    `).join('');
}

window.openCustomModule = function (id) {
  const m = state.custom_modules.find(x => x.id === id);
  if (!m) return;
  if (m.module_type === 'link' && m.target_url) {
    return window.open(m.target_url, '_blank', 'noopener');
  }
  document.getElementById('customModuleArticle').innerHTML = `
    <span class="inline-block px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-xs font-bold">${escapeHtml(m.badge || 'Program Cabang')}</span>
    <h1 class="text-xl sm:text-2xl font-bold text-slate-900">${escapeHtml(m.title)}</h1>
    <p class="text-xs sm:text-sm text-slate-500">${escapeHtml(m.subtitle || '')}</p>
    <div class="pt-3 border-t border-slate-200 text-xs sm:text-sm space-y-3">${renderRichArticle(m.content_body || '')}</div>
  `;
  navigateTo('custom-page');
};

// ---- PROGRESSIVE DISCLOSURE (TAMPILAN RINGKAS + LIHAT LEBIH BANYAK) ----
let showAllEvents = false;
let showAllNews = false;
let showAllPac = false;
let activeCommunityTab = 'pac';

window.toggleShowAllEvents = function () { showAllEvents = !showAllEvents; renderPublicEvents(); };
window.toggleShowAllNews = function () { showAllNews = !showAllNews; renderPublicNewsAndGuides(); };
window.toggleShowAllPac = function () { showAllPac = !showAllPac; renderPublicPacDirectory(); };
window.switchCommunityHubTab = function (tab) {
  activeCommunityTab = tab || 'pac';
  const map = { pac: 'pacDirectorySection', pedoman: 'pedomanSection', aspirasi: 'aspirationSection' };
  document.querySelectorAll('.chub-panel').forEach((p) => p.classList.add('hidden'));
  document.getElementById(map[activeCommunityTab] || 'pacDirectorySection')?.classList.remove('hidden');
  document.querySelectorAll('.chub-btn').forEach((b) => {
    const active = b.dataset.chub === activeCommunityTab;
    b.className = active
      ? 'chub-btn shrink-0 px-4 py-2 rounded-full bg-[#181b2c] text-white font-bold cursor-pointer'
      : 'chub-btn shrink-0 px-4 py-2 rounded-full bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 cursor-pointer';
  });
};

// ---- EVENTS, NEWS DETAIL, GUIDELINES, PAC DIRECTORY ----
function renderPublicEvents() {
  const q = document.getElementById('eventSearchInput').value.toLowerCase();
  const orgF = document.getElementById('eventOrgFilter')?.value || 'all';
  const type = document.getElementById('eventTypeFilter').value;
  const approved = (state.events || []).filter(e =>
    e && e.approval_status === 'approved' &&
    (orgF === 'all' || String(e.organisasi || 'IPNU & IPPNU').includes(orgF)) &&
    (type === 'all' || e.event_type === type) &&
    (String(e.title || '').toLowerCase().includes(q) || String(e.organizer_name || '').toLowerCase().includes(q))
  );
  const grid = document.getElementById('publicEventsGrid');
  const moreWrap = document.getElementById('eventsMoreWrap');
  const moreBtn = document.getElementById('toggleAllEventsBtn');
  if (!approved.length) {
    grid.innerHTML = `<div class="col-span-full p-5 rounded-2xl bg-white border border-slate-200 text-xs text-slate-500 text-center">Belum ada event sesuai pencarian.</div>`;
    moreWrap?.classList.add('hidden');
    return;
  }
  const hasFilter = Boolean(q || orgF !== 'all' || type !== 'all');
  const visible = (showAllEvents || hasFilter) ? approved : approved.slice(0, 3);
  if (moreWrap && moreBtn) {
    moreWrap.classList.toggle('hidden', hasFilter || approved.length <= 3);
    moreBtn.textContent = showAllEvents ? 'Tampilkan Lebih Ringkas' : `Lihat Semua Event (${approved.length})`;
  }
  grid.innerHTML = visible.map(ev => `
    <div class="p-5 rounded-[26px] bg-white border border-slate-200/80 hover:border-brand-500 flex flex-col justify-between gap-4 shadow-xs hover:shadow-lg transition">
      <div class="space-y-2.5">
        <div class="flex justify-between items-start text-xs gap-2">
          <div class="flex flex-wrap items-center gap-1.5">${renderOrgBadge(ev.organisasi)}<span class="px-2.5 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700 text-[11px]">${escapeHtml(ev.event_type)}</span></div>
          <span class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 font-extrabold shrink-0">${formatRp(ev.fee)}</span>
        </div>
        <div class="flex items-start gap-3">
          ${ev.logo_url
            ? `<img src="${escapeHtml(ev.logo_url)}" alt="Logo ${escapeHtml(ev.title)}" class="w-12 h-12 rounded-2xl object-cover border border-slate-200 shrink-0 bg-slate-50" />`
            : `<div class="w-12 h-12 rounded-2xl bg-[#181b2c] text-[#a3e635] font-display font-extrabold text-xs flex items-center justify-center shrink-0">${escapeHtml((ev.kode_event || 'EV').slice(0, 4))}</div>`
          }
          <div class="min-w-0">
            <h3 class="font-display text-base font-extrabold text-[#181b2c] leading-snug">${escapeHtml(ev.title)}</h3>
            <div class="text-xs text-slate-500 mt-0.5 leading-relaxed">${escapeHtml(ev.organizer_name)}<br/>${escapeHtml(ev.start_date)} • ${escapeHtml(ev.location)}</div>
          </div>
        </div>
        ${ev.allow_public ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold mr-1">Terbuka untuk Umum</span>` : ''}
        ${ev.letter_url ? `<a href="${escapeHtml(ev.letter_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-lime-50 border border-lime-200 text-lime-900 text-[10px] font-bold hover:bg-lime-100">Unduh Form Surat / Mandat &nearr;</a>` : ''}
      </div>
      <div class="flex gap-2 pt-1">
        <button onclick="openEventDetailModal(${ev.id})" class="px-4 py-2.5 rounded-full border border-slate-200 text-xs font-bold hover:border-brand-500 transition cursor-pointer">Detail</button>
        <button onclick="openRegModal(${ev.id})" class="flex-1 py-2.5 rounded-full bg-brand-600 text-white text-xs font-bold hover:bg-brand-700 shadow-xs transition cursor-pointer">Daftar Kegiatan</button>
      </div>
    </div>
  `).join('');
}

window.openEventDetailModal = function (id) {
  const ev = state.events.find(e => e.id === id);
  if (!ev) return;
  document.getElementById('infoModalTitle').textContent = ev.title;
  document.getElementById('infoModalBody').innerHTML = `
    <div class="flex flex-wrap items-center gap-3">
      ${ev.logo_url ? `<img src="${escapeHtml(ev.logo_url)}" alt="Logo Event" class="w-16 h-16 rounded-2xl object-cover border border-slate-200" />` : ''}
      <div class="flex flex-wrap gap-2">
        <span class="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 font-semibold">${escapeHtml(ev.event_type)}</span>
        <span class="px-2.5 py-1 rounded-lg bg-slate-100 font-semibold">${formatRp(ev.fee)}</span>
        <span class="px-2.5 py-1 rounded-lg bg-slate-100">Kuota: ${ev.quota || 80}</span>
      </div>
    </div>
    <div><strong>Penyelenggara:</strong> ${escapeHtml(ev.organizer_name)}</div>
    <div><strong>Tanggal:</strong> ${escapeHtml(ev.start_date)} ${ev.end_date ? 's.d. ' + escapeHtml(ev.end_date) : ''}</div>
    <div><strong>Lokasi:</strong> ${escapeHtml(ev.location)}</div>
    ${ev.letter_url ? `<div><a href="${escapeHtml(ev.letter_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-lime-100 text-lime-900 font-bold">Unduh Form Surat / Mandat &nearr;</a></div>` : ''}
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
      <div class="font-bold">Deskripsi Kegiatan:</div>
      <p class="text-slate-600">${escapeHtml(ev.description || 'Informasi kegiatan resmi IPNU IPPNU Kabupaten Tulungagung.')}</p>
      <div class="font-bold pt-2">Persyaratan:</div>
      <p class="text-slate-600">${escapeHtml(ev.requirements || 'Menghubungi panitia pelaksana.')}</p>
    </div>
    <button onclick="closeInfoModal();openRegModal(${ev.id})" class="w-full py-2.5 rounded-xl bg-brand-600 text-white font-semibold">Daftar Sekarang</button>
  `;
  document.getElementById('infoModal').classList.remove('hidden');
};

function renderPublicNewsAndGuides() {
  const q = document.getElementById('newsSearchInput').value.toLowerCase();
  const orgF = document.getElementById('newsOrgFilter')?.value || 'all';
  const tagFilter = document.getElementById('newsTagFilter').value;
  const published = (state.news || []).filter(n =>
    n && n.status === 'published' &&
    (orgF === 'all' || String(n.organisasi || 'IPNU & IPPNU').includes(orgF)) &&
    (tagFilter === 'all' || String(n.tag || '').includes(tagFilter)) &&
    (String(n.title || '').toLowerCase().includes(q) || String(n.summary || '').toLowerCase().includes(q))
  );

  const hasNewsFilter = Boolean(q || orgF !== 'all' || tagFilter !== 'all');
  const visibleNews = (showAllNews || hasNewsFilter) ? published : published.slice(0, 3);
  const newsMoreWrap = document.getElementById('newsMoreWrap');
  const newsMoreBtn = document.getElementById('toggleAllNewsBtn');
  if (newsMoreWrap && newsMoreBtn) {
    newsMoreWrap.classList.toggle('hidden', hasNewsFilter || published.length <= 3);
    newsMoreBtn.textContent = showAllNews ? 'Tampilkan Lebih Ringkas' : `Lihat Semua Berita (${published.length})`;
  }

  document.getElementById('publicNewsContainer').innerHTML = visibleNews.length
    ? visibleNews.map(n => `
      <article onclick="openNewsPage(${n.id})" tabindex="0" onkeydown="if(event.key==='Enter')openNewsPage(${n.id})" class="porcelain-card porcelain-card-interactive spotlight-card group hover:border-brand-500 rounded-[26px] overflow-hidden cursor-pointer flex flex-col justify-between transition duration-300">
        <div>
          <div class="relative h-44 w-full overflow-hidden bg-slate-900">
            <img src="${escapeHtml(n.thumbnail_url || './assets/slide-lakmud.svg')}" alt="${escapeHtml(n.title)}" class="w-full h-full object-cover transition duration-500 group-hover:scale-105" />
            <div class="absolute inset-0 bg-gradient-to-t from-[#181b2c]/80 via-[#181b2c]/15 to-transparent"></div>
            <div class="absolute top-3 left-3 flex items-center gap-1.5">
              ${renderOrgBadge(n.organisasi)}
              <span class="px-2.5 py-0.5 rounded-full bg-white/90 text-[#181b2c] text-[10px] font-extrabold">${escapeHtml(n.tag || 'Berita')}</span>
            </div>
            <span class="absolute bottom-2.5 right-3 text-[10px] font-bold text-white/85">${String(n.published_at || '').slice(0, 10)}</span>
          </div>
          <div class="p-4 sm:p-5 space-y-2">
            <h3 class="font-display text-base font-extrabold text-[#181b2c] leading-snug line-clamp-2 group-hover:text-brand-700 transition">${escapeHtml(n.title)}</h3>
            <p class="text-xs text-slate-500 line-clamp-2 leading-relaxed">${escapeHtml(n.summary)}</p>
          </div>
        </div>
        <div class="px-4 sm:px-5 py-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
          <span class="text-slate-500 font-semibold truncate max-w-[60%]">${escapeHtml(n.author_name || 'Redaksi LPJ PC')}</span>
          <span class="font-bold text-brand-600 shrink-0">Baca Artikel &rarr;</span>
        </div>
      </article>
    `).join('')
    : '<div class="col-span-full p-6 porcelain-card rounded-3xl text-xs text-slate-500 text-center">Belum ada berita sesuai filter.</div>';

  document.getElementById('publicGuidelinesContainer').innerHTML = state.guidelines.map(g => `
    <div class="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80 text-xs flex items-center justify-between gap-3">
      <div class="min-w-0 space-y-1">
        <div class="font-bold text-[#181b2c] truncate">${escapeHtml(g.title)}</div>
        <div class="flex items-center gap-1.5">${renderOrgBadge(g.organisasi)}<span class="text-slate-500">${escapeHtml(g.category)}</span></div>
      </div>
      <button onclick="openGuidelineModal(${g.id})" class="px-3.5 py-1.5 rounded-full bg-brand-50 text-brand-700 font-bold shrink-0 hover:bg-brand-100 transition cursor-pointer">Buka</button>
    </div>
  `).join('');
}

window.openNewsPage = function (id, opts = {}) {
  const article = state.news.find(n => n.id === id);
  if (!article) return;
  activeNewsId = id;
  const kwBadges = (article.keywords || '').split(',').map(k => k.trim()).filter(Boolean)
    .map(k => `<span class="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">#${escapeHtml(k)}</span>`).join('');

  document.getElementById('newsDetailArticle').innerHTML = `
    <figure>
      <img src="${escapeHtml(article.thumbnail_url || './assets/slide-lakmud.svg')}" alt="${escapeHtml(article.title)}" class="w-full max-h-80 object-cover bg-slate-100" />
      ${article.photo_caption ? `<figcaption class="px-6 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500 italic">${escapeHtml(article.photo_caption)}</figcaption>` : ''}
    </figure>
    <div class="p-6 sm:p-8 space-y-4">
      <div class="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 font-bold">${escapeHtml(article.tag)}</span>
        <span>${escapeHtml(article.location_name || 'Tulungagung')} • ${String(article.published_at || '').slice(0, 10)}</span>
        <span>• Pewarta: <strong>${escapeHtml(article.author_name || '-')}</strong></span>
        ${article.editor_name ? `<span>• Editor: <strong>${escapeHtml(article.editor_name)}</strong></span>` : ''}
        ${article.photographer_name ? `<span>• Foto: <strong>${escapeHtml(article.photographer_name)}</strong></span>` : ''}
      </div>
      <h1 class="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">${escapeHtml(article.title)}</h1>
      <p class="text-sm text-slate-600 font-medium border-b border-slate-200 pb-4">${escapeHtml(article.summary)}</p>
      <div class="text-xs sm:text-sm space-y-3">${renderRichArticle(article.content || article.summary)}</div>
      ${kwBadges ? `<div class="pt-4 border-t border-slate-200 flex flex-wrap gap-1.5 text-xs">${kwBadges}</div>` : ''}
    </div>
  `;

  const related = state.news.filter(n => n.id !== id && n.status === 'published').slice(0, 3);
  document.getElementById('relatedNewsGrid').innerHTML = related.map(r => `
    <div onclick="openNewsPage(${r.id})" class="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-brand-500 cursor-pointer space-y-1 text-xs">
      <span class="text-brand-600 font-semibold">${escapeHtml(r.tag)}</span>
      <div class="font-bold text-slate-900 leading-snug">${escapeHtml(r.title)}</div>
    </div>
  `).join('');

  navigateTo('news-detail', '', { skipHistory: Boolean(opts.skipHistory) });
};

window.copyCurrentNewsLink = function () {
  const gasBase = typeof window !== 'undefined' && window.__GAS_WEBAPP_URL__;
  const base = window.location.href.split('?')[0].split('#')[0];
  const url = `${gasBase || base}?page=berita&id=${activeNewsId || ''}`;
  navigator.clipboard?.writeText(url).catch(() => {});
  showToast('Link berita disalin!');
};

window.openGuidelineModal = function (id) {
  const g = state.guidelines.find(x => x.id === id);
  if (!g) return;
  document.getElementById('infoModalTitle').textContent = `${g.title} (${g.category})`;
  document.getElementById('infoModalBody').innerHTML = `
    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 whitespace-pre-line leading-relaxed text-slate-700">${escapeHtml(g.content_text || 'Silakan unduh dokumen melalui tautan di bawah.')}</div>
    ${g.file_url ? `<a href="${escapeHtml(g.file_url)}" target="_blank" rel="noopener" class="inline-block px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold">Buka / Unduh Dokumen</a>` : ''}
  `;
  document.getElementById('infoModal').classList.remove('hidden');
};
window.closeInfoModal = function () { document.getElementById('infoModal').classList.add('hidden'); };

function renderPublicPacDirectory() {
  const flags = state.settings.feature_flags || {};
  const pacs = state.wilayah.filter(w => w.tingkat === 'PAC');
  const prPkCount = state.wilayah.filter(w => w.tingkat === 'PR' || w.tingkat === 'PK').length;
  const ipnuCount = state.kaders.filter(k => (k.organisasi || (k.gender === 'P' ? 'IPPNU' : 'IPNU')) === 'IPNU').length;
  const ippnuCount = state.kaders.filter(k => (k.organisasi || (k.gender === 'P' ? 'IPPNU' : 'IPNU')) === 'IPPNU').length;

  const fmtSt = (st) => renderSkStatusMeta(st);
  const stFilter = document.getElementById('publicPacStatusFilter')?.value || 'all';
  const visiblePacs = pacs.filter(p => {
    if (stFilter === 'all') return true;
    return (p.sk_status_ipnu || p.sk_status || 'aktif') === stFilter || (p.sk_status_ippnu || p.sk_status || 'aktif') === stFilter;
  });

  document.getElementById('pacStatsSummary').classList.toggle('hidden', flags.show_pac_stats === false);
  document.getElementById('pacStatsSummary').innerHTML = `
    <span class="px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 font-semibold">${pacs.length} PAC</span>
    <span class="px-2.5 py-1 rounded-full bg-slate-100 font-semibold">${prPkCount} PR/PK</span>
    <span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">${ipnuCount} IPNU</span>
    <span class="px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 font-semibold">${ippnuCount} IPPNU</span>
  `;

  const shownPacs = (showAllPac || stFilter !== 'all') ? visiblePacs : visiblePacs.slice(0, 6);
  const pacMoreWrap = document.getElementById('pacMoreWrap');
  const pacMoreBtn = document.getElementById('toggleAllPacBtn');
  if (pacMoreWrap && pacMoreBtn) {
    pacMoreWrap.classList.toggle('hidden', stFilter !== 'all' || visiblePacs.length <= 6);
    pacMoreBtn.textContent = showAllPac ? 'Tampilkan Lebih Ringkas' : `Tampilkan Semua PAC (${visiblePacs.length})`;
  }

  document.getElementById('publicPacGrid').innerHTML = shownPacs.map(p => {
    const ipnuM = fmtSt(p.sk_status_ipnu || p.sk_status || 'aktif');
    const ippnuM = fmtSt(p.sk_status_ippnu || p.sk_status || 'aktif');
    return `
      <div class="p-3 rounded-2xl border border-slate-200 bg-white space-y-1.5 hover:border-brand-500 transition">
        <div class="font-bold text-[#181b2c] truncate">${escapeHtml(p.nama)}</div>
        <div class="space-y-1 text-[10px]">
          <div class="flex items-center justify-between gap-1">
            <span class="px-2 py-0.5 rounded-full border font-semibold ${ipnuM.cls}">IPNU: ${ipnuM.label}</span>
          </div>
          <div class="text-slate-400 pl-1">${escapeHtml(formatSkPeriod(p.sk_mulai_ipnu, p.sk_expired_ipnu))}</div>
          <div class="flex items-center justify-between gap-1 pt-0.5">
            <span class="px-2 py-0.5 rounded-full border font-semibold ${ippnuM.cls}">IPPNU: ${ippnuM.label}</span>
          </div>
          <div class="text-slate-400 pl-1">${escapeHtml(formatSkPeriod(p.sk_mulai_ippnu, p.sk_expired_ippnu))}</div>
        </div>
      </div>
    `;
  }).join('') || '<div class="col-span-full py-6 text-center text-slate-400">Tidak ada PAC dengan status terpilih.</div>';
}

// ---- ASPIRASI ----
document.getElementById('publicAspirationForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    organisasi: document.getElementById('aspOrg').value || 'IPNU',
    sender_name: document.getElementById('aspName').value.trim(),
    pac_name: readComboValue('aspPac', 'aspPacManual', 'Tulungagung'),
    phone_wa: document.getElementById('aspWa').value.trim(),
    category: readComboValue('aspCategory', 'aspCategoryManual', 'Saran & Aspirasi'),
    message: document.getElementById('aspMessage').value.trim(),
    status: 'baru',
    created_at: new Date().toISOString().slice(0, 10)
  };
  if (isLiveMode) {
    const { error } = await supabase.from('aspirations').insert(payload);
    if (error) return showToast(error.message);
  }
  state.aspirations.unshift({ id: Date.now(), ...payload });
  e.target.reset();
  if (currentProfile?.role === 'admin_main') renderAdminMainActiveTab();
  showToast('Aspirasi kamu berhasil dikirim ke PC Tulungagung!');
});

// ---- AUTH (LOGIN VIA EMAIL / USERNAME / NIA / NIK) ----
document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ident = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errBox = document.getElementById('loginErrorBox');
  errBox.classList.add('hidden');
  if (!isLiveMode) {
    const low = ident.toLowerCase();
    // 1. Cek akun admin (username / email)
    const admin = (state.users || []).find(u =>
      u.is_active !== false &&
      ((u.username && u.username.toLowerCase() === low) || (u.email && u.email.toLowerCase() === low)) &&
      (!u.password || u.password === password)
    );
    if (admin) {
      currentProfile = admin;
      renderAll();
      navigateTo(roleToView(admin.role));
      return showToast('Login berhasil sebagai ' + admin.full_name);
    }
    // 2. Cek akun anggota (username / NIA / NIK)
    const kader = (state.kaders || []).find(k =>
      ((k.username && k.username.toLowerCase() === low) ||
       (k.nia && k.nia.toLowerCase() === low) ||
       (k.nik && k.nik === ident)) &&
      (!k.password || k.password === password)
    );
    if (kader) {
      currentProfile = {
        id: 'kd-' + kader.id,
        full_name: kader.full_name,
        organisasi: kader.organisasi,
        tingkatan: kader.tingkatan,
        nia: kader.nia,
        phone_wa: kader.phone_wa,
        photo_url: kader.photo_url,
        role: 'kader',
        jenjang_terakhir: kader.jenjang_terakhir,
        wilayah: { nama: kader.pac_name }
      };
      renderAll();
      navigateTo('kader');
      return showToast('Selamat datang, ' + kader.full_name + '!');
    }
    errBox.classList.remove('hidden');
    errBox.textContent = isGasMode
      ? 'Email / Username / NIA / NIK atau password tidak cocok.'
      : 'Username / NIA / NIK atau password tidak cocok. (Demo password bawaan: 123, contoh username: fauzi_ipnu / admin_pc_ipnu).';
    return;
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email: ident, password });
  if (error || !data?.session) {
    errBox.classList.remove('hidden');
    errBox.textContent = error?.message || 'Login gagal.';
    return;
  }
  accessToken = data.session.access_token;
  await fetchMyProfile(data.session.user.id);
  if (!currentProfile) {
    errBox.classList.remove('hidden');
    errBox.textContent = 'Profil role belum dibuat di tabel profiles.';
    return;
  }
  renderAll();
  navigateTo(roleToView(currentProfile.role));
  showToast('Login berhasil sebagai ' + currentProfile.full_name);
});

window.demoLogin = function (role) {
  if (isLiveMode || isGasMode) return;
  const map = {
    admin_main: { id: 'demo-pc', full_name: 'Sekretaris PC Tulungagung', role: 'admin_main', jenjang_terakhir: 'Lakut', wilayah_id: 1, wilayah: { nama: 'PC Tulungagung' } },
    admin_pac: { id: 'demo-pac', full_name: 'Admin PAC Boyolangu', role: 'admin_pac', jenjang_terakhir: 'Lakmud', wilayah_id: 3, wilayah: { nama: 'PAC Boyolangu' } },
    admin_event: { id: 'demo-ev', full_name: 'Panitia LAKMUD 2026', role: 'admin_event', assigned_event_id: 1, events: { title: 'LAKMUD PC IPNU IPPNU Tulungagung 2026' } },
    kader: { id: 'kd-1', full_name: 'Ahmad Fauzi', nia: '13.04.02.26.01928', role: 'kader', jenjang_terakhir: 'Lakmud', wilayah: { nama: 'PAC Boyolangu' } }
  };
  currentProfile = map[role];
  renderAll();
  navigateTo(roleToView(role));
  showToast('Masuk mode demo sebagai ' + currentProfile.full_name);
};

window.logoutUser = async function () {
  if (isGasMode && gasHydrated) {
    clearTimeout(gasSaveTimer);
    await flushGasSave(false).catch(() => {});
  }
  if (isLiveMode && supabase) await supabase.auth.signOut();
  currentProfile = null;
  accessToken = null;
  renderAll();
  navigateTo('public');
  showToast('Berhasil keluar.');
};

// ---- PENDAFTARAN ANGGOTA BARU (WAJIB FOTO FORMAL AUTO-KOMPRES + RANTING/PAC/PC) ----
document.getElementById('mrPhotoInput')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const infoEl = document.getElementById('mrPhotoInfo');
  infoEl.textContent = 'Mengompres foto formal...';
  try {
    const { dataUrl, originalBytes, compressedBytes } = await compressFormalPhoto(file, 800, 280000);
    document.getElementById('mrPhotoDataUrl').value = dataUrl;
    document.getElementById('mrPhotoPreviewBox').innerHTML = `<img src="${escapeHtml(dataUrl)}" alt="Preview Foto Formal" class="w-full h-full object-cover" />`;
    const kbOrig = Math.max(1, Math.round(originalBytes / 1024));
    const kbNew = Math.max(1, Math.round(compressedBytes / 1024));
    infoEl.textContent = `Terkompres otomatis: ${kbOrig} KB → ${kbNew} KB (Siap simpan!)`;
  } catch (err) {
    infoEl.textContent = err.message || 'Gagal membaca foto.';
  }
});

document.getElementById('publicMemberRegForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const photoUrl = document.getElementById('mrPhotoDataUrl').value.trim();
  if (!photoUrl) return showToast('Wajib mengunggah foto formal anggota terlebih dahulu!');

  const organisasi = document.getElementById('mrOrg').value || 'IPNU';
  const tingkatan = document.getElementById('mrTingkatan').value || 'Ranting';
  const full_name = document.getElementById('mrName').value.trim();
  const nik = document.getElementById('mrNik').value.trim() || null;
  const pac_name = readComboValue('mrPac', 'mrPacManual', 'PAC Tulungagung');
  const pr_pk_name = document.getElementById('mrPrPk').value.trim();
  const phone_wa = document.getElementById('mrWa').value.trim();
  const jenjang_terakhir = document.getElementById('mrJenjang').value || 'Calon';
  const shirt_size = document.getElementById('mrShirt').value || 'L';
  const username = document.getElementById('mrUsername').value.trim().toLowerCase().replace(/\s+/g, '_');
  const password = document.getElementById('mrPassword').value;

  if (!username || username.length < 3 || !password || password.length < 3) {
    return showToast('Username dan password minimal 3 karakter!');
  }
  const dupUser = state.kaders.find(k => k.username && k.username.toLowerCase() === username) ||
    state.users.find(u => u.username && u.username.toLowerCase() === username);
  if (dupUser) return showToast(`Username "${username}" sudah dipakai. Silakan pilih username lain.`);

  const dup = state.kaders.find(k => (nik && k.nik === nik) || (k.phone_wa && k.phone_wa.replace(/\D/g, '') === phone_wa.replace(/\D/g, '')));
  if (dup) {
    return showToast(`Nomor WA / NIK sudah terdaftar atas nama ${dup.full_name} (NIA: ${dup.nia || '-'}).`);
  }

  const w = state.wilayah.find(x => x.nama === pac_name);
  const gen = generateNextNia(state.settings.numbering_settings, w?.kode_pac_angka || '01', organisasi);
  state.settings.numbering_settings[gen.counterKey] = gen.nextCounter;
  const nia = gen.code;

  const payload = {
    organisasi, tingkatan, nia, nik, username, password, full_name,
    gender: organisasi === 'IPPNU' ? 'P' : 'L',
    wilayah_id: w?.id || null,
    pac_name, pr_pk_name, phone_wa, jenjang_terakhir, shirt_size,
    email: (document.getElementById('mrEmail')?.value || '').trim(),
    health_notes: '-',
    photo_url: photoUrl,
    status_anggota: 'aktif',
    created_at: new Date().toISOString().slice(0, 10)
  };

  let savedKader = null;
  if (isLiveMode && supabase) {
    const { data, error } = await supabase.from('kaders').insert(payload).select('*').single();
    if (error) return showToast(error.message);
    savedKader = data;
    state.kaders.unshift(data);
  } else {
    savedKader = { id: Date.now(), ...payload };
    state.kaders.unshift(savedKader);
  }

  syncToGoogleSheet(state.settings, {
    action: 'upsert',
    sheet: 'DATABASE_ANGGOTA',
    record: { ...savedKader, photo_drive_url: savedKader.photo_url }
  });

  currentProfile = {
    id: 'kd-' + savedKader.id,
    full_name: savedKader.full_name,
    organisasi: savedKader.organisasi,
    tingkatan: savedKader.tingkatan,
    nia: savedKader.nia,
    phone_wa: savedKader.phone_wa,
    photo_url: savedKader.photo_url,
    role: 'kader',
    jenjang_terakhir: savedKader.jenjang_terakhir,
    wilayah: { nama: savedKader.pac_name }
  };

  pushNotification({
    target_role: 'kader',
    target_key: savedKader.nia,
    title: 'Selamat Datang! Keanggotaan Aktif',
    message: `Anda terdaftar sebagai anggota ${savedKader.organisasi} tingkat ${savedKader.tingkatan} (${savedKader.pac_name}) dengan NIA ${savedKader.nia}.`,
    status: 'success'
  });

  document.getElementById('publicMemberRegForm').classList.add('hidden');
  document.getElementById('memberRegSuccessBox').classList.remove('hidden');
  document.getElementById('memberRegSuccessDetail').innerHTML = `
    <div class="w-16 h-20 rounded-xl overflow-hidden border-2 border-emerald-300 mx-auto mb-2"><img src="${escapeHtml(photoUrl)}" alt="Foto" class="w-full h-full object-cover" /></div>
    <div><strong>${escapeHtml(full_name)}</strong> (${escapeHtml(organisasi)} • Tingkat ${escapeHtml(tingkatan)})</div>
    <div>NIA Resmi: <span class="font-mono font-extrabold text-emerald-950">${escapeHtml(nia)}</span></div>
    <div>Username Login: <span class="font-mono font-bold text-brand-700">${escapeHtml(username)}</span> (simpan untuk masuk kembali)</div>
    <div>Asal: ${escapeHtml(pac_name)} ${pr_pk_name ? '• ' + escapeHtml(pr_pk_name) : ''}</div>
  `;
  renderAll();
  showToast('Pendaftaran anggota berhasil! NIA & KTA aktif.');
});

// ---- PENDAFTARAN EVENT (WAJIB ANGGOTA + TRANSFER / QR MANUAL + NOTA + WA ADMIN) ----
let activePaymentResult = null;
let verifiedMemberForReg = null;

function applyVerifiedMemberToForm(found) {
  verifiedMemberForReg = found;
  document.getElementById('regVerifiedKaderId').value = String(found.id || '');
  document.getElementById('regMemberNotFoundBox').classList.add('hidden');
  document.getElementById('regBeforeVerifyHint').classList.add('hidden');
  document.getElementById('regMemberVerifiedBanner').classList.remove('hidden');
  document.getElementById('regMemberPhotoThumb').innerHTML = found.photo_url
    ? `<img src="${escapeHtml(found.photo_url)}" alt="Foto" class="w-full h-full object-cover" />`
    : 'OK';
  document.getElementById('regMemberVerifiedText').innerHTML = `
    Terverifikasi: <strong>${escapeHtml(found.full_name)}</strong> (${escapeHtml(found.organisasi || 'IPNU')} • ${escapeHtml(found.tingkatan || 'Anggota')})<br/>
    <span class="font-mono text-[10px]">NIA: ${escapeHtml(found.nia || '-')}</span>
  `;
  document.getElementById('regLockedFieldsWrap').classList.remove('hidden');
  document.getElementById('regOrgSelect').value = found.organisasi || (found.gender === 'P' ? 'IPPNU' : 'IPNU');
  document.getElementById('regFullName').value = found.full_name || '';
  document.getElementById('regPhoneWa').value = found.phone_wa || '';
  document.getElementById('regPrPk').value = found.pr_pk_name || '';
  if (found.pac_name) document.getElementById('regPacSelect').value = found.pac_name;
}

let regMode = 'member';

window.switchRegMode = function (mode) {
  regMode = (mode === 'external' && activeEventForReg?.allow_public) ? 'external' : 'member';
  const tabM = document.getElementById('regTabMember');
  const tabE = document.getElementById('regTabExternal');
  const gate = document.getElementById('regMemberGateBox');
  const locked = document.getElementById('regLockedFieldsWrap');
  const roWrap = document.getElementById('regMemberReadonlyFields');
  const extWrap = document.getElementById('regExternalFieldsWrap');
  const hint = document.getElementById('regBeforeVerifyHint');
  if (tabM) tabM.className = `py-2 rounded-full cursor-pointer transition ${regMode === 'member' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:text-[#181b2c]'}`;
  if (tabE) tabE.className = `py-2 rounded-full cursor-pointer transition ${regMode === 'external' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-[#181b2c]'}`;
  if (regMode === 'external') {
    gate?.classList.add('hidden');
    roWrap?.classList.add('hidden');
    extWrap?.classList.remove('hidden');
    locked?.classList.remove('hidden');
    hint?.classList.add('hidden');
  } else {
    gate?.classList.remove('hidden');
    roWrap?.classList.remove('hidden');
    extWrap?.classList.add('hidden');
    if (verifiedMemberForReg) {
      locked?.classList.remove('hidden');
      hint?.classList.add('hidden');
    } else {
      locked?.classList.add('hidden');
      hint?.classList.remove('hidden');
    }
  }
};

window.openRegModal = function (eventId) {
  activeEventForReg = state.events.find(e => e.id === eventId) || state.events[0];
  if (!activeEventForReg) return;
  const ov = activeEventForReg.payment_override || 'manual';
  const effectiveFee = ov === 'free' ? 0 : Number(activeEventForReg.fee || 0);
  const bankTxt = activeEventForReg.payment_note || state.settings.bank_account_info || 'BRI 0110-01-xxxx a.n. PC IPNU Tulungagung';

  document.getElementById('modalEvName').textContent = `${activeEventForReg.title} (${formatRp(effectiveFee)})`;
  document.getElementById('eventRegForm').classList.remove('hidden');
  document.getElementById('qrisPaymentBox').classList.add('hidden');
  document.getElementById('regMemberVerifiedBanner').classList.add('hidden');
  document.getElementById('regMemberNotFoundBox').classList.add('hidden');
  document.getElementById('regLockedFieldsWrap').classList.add('hidden');
  document.getElementById('regBeforeVerifyHint').classList.remove('hidden');
  document.getElementById('regVerifiedKaderId').value = '';
  verifiedMemberForReg = null;
  regMode = 'member';

  // Tampilkan switcher Umum jika event dibuka untuk luar anggota Tulungagung
  const switcher = document.getElementById('regModeSwitcher');
  if (switcher) switcher.classList.toggle('hidden', !activeEventForReg.allow_public);
  ['regExtName', 'regExtOrigin', 'regExtPhoneWa', 'regExtPhotoUrl', 'regRekomUrl', 'regPrevCertUrl'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const extPrev = document.getElementById('regExtPhotoPreview');
  if (extPrev) extPrev.innerHTML = 'Foto 3×4';
  const extInfo = document.getElementById('regExtPhotoInfo');
  if (extInfo) extInfo.textContent = 'Belum ada foto dipilih.';
  const extReq = document.getElementById('regExtPhotoReqMark');
  if (extReq) {
    extReq.textContent = activeEventForReg.require_ext_photo ? '* (Wajib)' : '(opsional)';
    extReq.className = activeEventForReg.require_ext_photo ? 'text-rose-600 font-bold' : 'text-slate-400 font-normal';
  }

  // Pisahkan form tambahan event: lampiran berkas (type: 'file') vs isian teks/pilihan
  const showExtra = state.settings.feature_flags?.extra_reg_fields !== false;
  const globalFields = showExtra ? (state.settings.custom_reg_fields || []) : [];
  const allEvFields = activeEventForReg.event_custom_fields || [];
  const fileFields = allEvFields.filter(f => f.type === 'file');
  const otherFields = [...globalFields, ...allEvFields.filter(f => f.type !== 'file')];

  // Tampilkan lampiran berkas sesuai setting event (bawaan + berkas dinamis Admin Event)
  const needRekom = Boolean(activeEventForReg.require_rekom);
  const needPrev = Boolean(activeEventForReg.require_prev_cert);
  document.getElementById('regAttachmentsWrap')?.classList.toggle('hidden', !needRekom && !needPrev && !fileFields.length);
  document.getElementById('regRekomBox')?.classList.toggle('hidden', !needRekom);
  document.getElementById('regPrevCertBox')?.classList.toggle('hidden', !needPrev);

  const dynAttachSlot = document.getElementById('dynamicEventAttachmentsSlot');
  if (dynAttachSlot) {
    dynAttachSlot.innerHTML = fileFields.map((f, idx) => `
      <div class="space-y-1">
        <label class="block text-slate-600 font-semibold">${escapeHtml(f.label)} ${f.required ? '<span class="text-rose-600">*</span>' : '<span class="text-slate-400 font-normal">(opsional)</span>'}</label>
        <div class="flex gap-1.5">
          <input type="text" data-cf-file-url="${escapeHtml(f.key)}" data-cf-file-label="${escapeHtml(f.label)}" data-cf-required="${f.required ? '1' : '0'}" placeholder="Tempel link Drive/PDF atau upload foto →" class="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-[11px]" />
          <label class="px-3 py-2 rounded-xl bg-brand-50 text-brand-700 border border-brand-200 font-bold cursor-pointer shrink-0">Upload<input type="file" accept="image/*" data-cf-file-input="${idx}" data-cf-target-key="${escapeHtml(f.key)}" class="hidden" /></label>
        </div>
      </div>
    `).join('');
    dynAttachSlot.querySelectorAll('[data-cf-file-input]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const targetKey = inp.dataset.cfTargetKey;
        const urlEl = dynAttachSlot.querySelector(`[data-cf-file-url="${targetKey}"]`);
        try {
          if (urlEl) urlEl.value = await compressImageToDataUrl(f, 1800, 0.92, 1500000);
          showToast('Lampiran berkas siap dikirim!');
        } catch {
          showToast('Gagal membaca file berkas.');
        }
        e.target.value = '';
      });
    });
  }

  const paySec = document.getElementById('regPaymentMethodSection');
  const freeBox = document.getElementById('regFreeNoticeBox');
  const submitBtn = document.getElementById('regSubmitBtn');
  document.getElementById('regFeeBadge').textContent = formatRp(effectiveFee);
  document.getElementById('regBankPreviewText').textContent = bankTxt;

  if (effectiveFee <= 0) {
    paySec.classList.add('hidden');
    freeBox.classList.remove('hidden');
    submitBtn.textContent = 'Daftar & Ambil Tiket QR Gratis';
  } else {
    paySec.classList.remove('hidden');
    freeBox.classList.add('hidden');
    submitBtn.textContent = 'Daftar & Tampilkan Pembayaran';
    const defRadio = document.querySelector('input[name="regPayChoice"][value="transfer_bank"]');
    if (defRadio) defRadio.checked = true;
  }

  document.getElementById('dynamicRegFieldsSlot').innerHTML = otherFields.map(f => {
    const reqMark = f.required ? ' <span class="text-rose-600">*</span>' : '';
    if (f.type === 'select' && Array.isArray(f.options)) {
      return `<div><label class="block text-slate-600 font-semibold mb-1">${escapeHtml(f.label)}${reqMark}</label><select data-cf-key="${escapeHtml(f.key)}" data-cf-label="${escapeHtml(f.label)}" data-cf-required="${f.required ? '1' : '0'}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">${f.options.map(o => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join('')}</select></div>`;
    }
    return `<div><label class="block text-slate-600 font-semibold mb-1">${escapeHtml(f.label)}${reqMark}</label><input data-cf-key="${escapeHtml(f.key)}" data-cf-label="${escapeHtml(f.label)}" data-cf-required="${f.required ? '1' : '0'}" type="text" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>`;
  }).join('');

  // Auto-verifikasi jika user sudah login sebagai kader
  if (currentProfile?.role === 'kader') {
    const me = state.kaders.find(k => (currentProfile.nia && k.nia === currentProfile.nia) || k.full_name === currentProfile.full_name);
    if (me) {
      document.getElementById('autofillKey').value = me.nia || me.phone_wa || '';
      applyVerifiedMemberToForm(me);
    }
  } else {
    document.getElementById('autofillKey').value = '';
  }
  window.switchRegMode(regMode);

  document.getElementById('regModal').classList.remove('hidden');
};
window.closeRegModal = function () { document.getElementById('regModal').classList.add('hidden'); };

window.resumePaymentModal = function (regId) {
  const reg = state.registrations.find(x => x.id === Number(regId));
  if (!reg) return showToast('Data pendaftaran tidak ditemukan.');
  activeEventForReg = state.events.find(e => e.id === reg.event_id) || state.events[0];
  document.getElementById('modalEvName').textContent = `${activeEventForReg?.title || reg.events?.title || 'Event'} (${formatRp(reg.gross_amount)})`;
  document.getElementById('regModal').classList.remove('hidden');
  renderPaymentResultUI({
    mode: reg.payment_method,
    chosen_method: reg.payment_method,
    registration: reg,
    static_qris_url: activeEventForReg?.qris_image_url || state.settings.qris_image_url || '',
    bank_info: activeEventForReg?.payment_note || state.settings.bank_account_info
  });
};

window.copyTextToClipboard = function (txt, label = 'Teks') {
  navigator.clipboard?.writeText(txt).catch(() => {});
  showToast(`${label} berhasil disalin!`);
};

window.viewPaymentProofModal = function (regId) {
  const r = state.registrations.find(x => x.id === Number(regId));
  if (!r || !r.payment_proof_url) return showToast('Belum ada lampiran foto bukti pembayaran.');
  document.getElementById('infoModalTitle').textContent = `Bukti Pembayaran — ${r.full_name}`;
  document.getElementById('infoModalBody').innerHTML = `
    <div class="space-y-3 text-center">
      <img src="${escapeHtml(r.payment_proof_url)}" alt="Bukti Pembayaran" class="max-h-[65vh] mx-auto rounded-2xl border border-slate-200 shadow-sm" />
      <div class="text-xs text-slate-600">Order ID: <strong>${escapeHtml(r.order_id || '-')}</strong> • Nominal: <strong>${formatRp(r.gross_amount)}</strong> • Metode: <strong>${escapeHtml(r.payment_method)}</strong></div>
    </div>
  `;
  document.getElementById('infoModal').classList.remove('hidden');
};

window.viewParticipantDetailModal = function (regId) {
  const r = state.registrations.find(x => Number(x.id) === Number(regId));
  if (!r) return;
  const ev = state.events.find(e => e.id === r.event_id);
  const labelMap = {};
  [...(state.settings.custom_reg_fields || []), ...(ev?.event_custom_fields || [])].forEach(f => {
    labelMap[f.key] = f.label;
  });
  const isImg = (u) => typeof u === 'string' && (u.startsWith('data:image/') || u.includes('drive.google.com/thumbnail') || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(u));
  const fileItems = [];
  if (r.rekom_url) fileItems.push({ label: 'Surat Rekomendasi / Mandat', url: r.rekom_url });
  if (r.prev_cert_url) fileItems.push({ label: 'Sertifikat Pengkaderan Sebelumnya', url: r.prev_cert_url });
  Object.entries(r.custom_files || {}).forEach(([k, u]) => {
    if (u) fileItems.push({ label: labelMap[k] || k, url: u });
  });
  const answerRows = Object.entries(r.extra_answers || {}).filter(([, v]) => String(v || '').trim());

  document.getElementById('infoModalTitle').textContent = `Detail & Berkas Peserta — ${r.full_name}`;
  document.getElementById('infoModalBody').innerHTML = `
    <div class="space-y-4 text-xs">
      <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-4">
        ${r.photo_url
          ? `<img src="${escapeHtml(r.photo_url)}" alt="Foto ${escapeHtml(r.full_name)}" class="w-20 h-24 rounded-2xl object-cover border-2 border-white shadow-sm shrink-0" />`
          : `<div class="w-20 h-24 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-400 shrink-0">TANPA FOTO</div>`}
        <div class="space-y-1 min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">${renderOrgBadge(r.organisasi)} ${r.is_external ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">PESERTA UMUM</span>' : ''}</div>
          <div class="font-display text-base font-extrabold text-[#181b2c]">${escapeHtml(r.full_name)}</div>
          <div class="text-slate-600">${escapeHtml(r.pac_name)}${r.pr_pk_name ? ' • ' + escapeHtml(r.pr_pk_name) : ''}</div>
          <div class="font-mono text-[11px] text-slate-500">WA: ${escapeHtml(r.phone_wa || '-')} • NIA: ${escapeHtml(r.nia || '-')}</div>
        </div>
      </div>

      ${fileItems.length ? `
        <div class="space-y-2.5">
          <div class="font-bold text-[#181b2c]">Berkas Lampiran (${fileItems.length})</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            ${fileItems.map((it) => `
              <div class="p-3 rounded-2xl border border-slate-200 bg-white space-y-2">
                <div class="font-bold text-[#181b2c]">${escapeHtml(it.label)}</div>
                ${isImg(it.url) ? `<img src="${escapeHtml(it.url)}" alt="${escapeHtml(it.label)}" class="w-full h-40 object-contain rounded-xl bg-slate-50 border border-slate-100" />` : ''}
                <a href="${escapeHtml(it.url)}" target="_blank" rel="noopener" class="inline-block px-3 py-1.5 rounded-full bg-brand-50 text-brand-700 font-bold hover:bg-brand-100">Buka Berkas Penuh &nearr;</a>
              </div>
            `).join('')}
          </div>
        </div>
      ` : '<div class="text-slate-400">Tidak ada berkas lampiran tambahan.</div>'}

      ${answerRows.length ? `
        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
          <div class="font-bold text-[#181b2c]">Jawaban Form Tambahan</div>
          ${answerRows.map(([k, v]) => `<div><span class="text-slate-500">${escapeHtml(labelMap[k] || k)}:</span> <strong class="text-[#181b2c]">${escapeHtml(v)}</strong></div>`).join('')}
        </div>
      ` : ''}
    </div>
  `;
  document.getElementById('infoModal').classList.remove('hidden');
};

window.downloadRegNota = function (regId) {
  const reg = state.registrations.find(x => x.id === Number(regId));
  if (!reg) return;
  const ev = state.events.find(e => e.id === reg.event_id);
  downloadReceiptPng(reg, ev);
  showToast('Nota pembayaran berhasil diunduh (PNG)!');
};

function renderPaymentResultUI(result) {
  activePaymentResult = result;
  const reg = result.registration;
  const ev = activeEventForReg || state.events.find(e => e.id === reg.event_id) || state.events[0];
  const isVerifiedNow = reg.verification_status === 'verified';
  const chosen = result.chosen_method || reg.payment_method || 'transfer_bank';
  const bankInfo = result.bank_info || ev?.payment_note || state.settings.bank_account_info || 'BRI 0110-01-xxxx a.n. PC IPNU Tulungagung';
  const manualQrImg = result.static_qris_url || ev?.qris_image_url || state.settings.qris_image_url || '';

  document.getElementById('eventRegForm').classList.add('hidden');
  document.getElementById('qrisPaymentBox').classList.remove('hidden');

  const qrImg = document.getElementById('qrisQrImage');
  qrImg.classList.add('hidden');
  const visualSlot = document.getElementById('paymentVisualSlot');
  const ticketWrap = document.getElementById('participantTicketWrap');
  const autoQrBox = document.getElementById('participantAutoQrBox');
  const proofBox = document.getElementById('paymentProofActionBox');
  const proofBadge = document.getElementById('proofUploadedBadge');
  const changeSel = document.getElementById('changePayMethodSelect');

  proofBadge.classList.toggle('hidden', !reg.payment_proof_url);
  if (changeSel && ['transfer_bank', 'qris_manual', 'kolektif_tunai'].includes(chosen)) {
    changeSel.value = chosen;
  }

  // Wire Nota download & WA Admin Event auto-template
  document.getElementById('btnDownloadNota').onclick = () => {
    downloadReceiptPng(reg, ev);
    showToast('Nota pembayaran berhasil diunduh (PNG)!');
  };
  document.getElementById('btnSendWaAdmin').href = buildWaConfirmationUrl({ reg, ev, settings: state.settings });

  if (isVerifiedNow) {
    document.getElementById('regFinishTitle').textContent = 'Pendaftaran Lunas & Terverifikasi!';
    document.getElementById('qrisStatusText').textContent = 'Anda resmi terdaftar di Daftar Peserta. Tiket QR Presensi Anda sudah aktif di bawah ini:';
    visualSlot.innerHTML = '';
    autoQrBox.innerHTML = generateRealQrSvg(reg.ticket_qr_code);
    ticketWrap.classList.remove('hidden');
    proofBox.classList.add('hidden');
  } else {
    ticketWrap.classList.add('hidden');
    proofBox.classList.remove('hidden');

    if (chosen === 'qris_manual') {
      document.getElementById('regFinishTitle').textContent = 'Pembayaran via QR Manual Panitia';
      if (manualQrImg) {
        document.getElementById('qrisStatusText').textContent = 'Scan gambar kode QR resmi panitia di bawah ini sesuai nominal, lalu unggah bukti bayar dan kirim konfirmasi ke WA Admin Event.';
        visualSlot.innerHTML = `
          <div class="max-w-[290px] mx-auto rounded-3xl border-2 border-slate-200 bg-white p-4 shadow-md space-y-2.5 text-center">
            <div class="flex items-center justify-between border-b border-slate-100 pb-2">
              <span class="font-display font-extrabold text-sm text-[#181b2c]">QR PEMBAYARAN</span>
              <span class="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[10px] font-bold">Manual Panitia</span>
            </div>
            <img src="${escapeHtml(manualQrImg)}" alt="Kode QR Manual Panitia" class="w-56 max-h-64 mx-auto object-contain rounded-xl border border-slate-100" />
            <div class="pt-1 border-t border-slate-100">
              <div class="text-[10px] text-slate-500">Total Tagihan</div>
              <div class="font-display text-lg font-extrabold text-brand-600">${formatRp(reg.gross_amount)}</div>
            </div>
          </div>
        `;
      } else {
        document.getElementById('qrisStatusText').textContent = 'Gambar kode QR belum diunggah oleh panitia event ini.';
        visualSlot.innerHTML = `
          <div class="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2 text-left">
            <div class="font-bold">QR Manual Belum Diunggah Panitia</div>
            <p class="text-[11px]">Silakan ganti metode pembayaran ke <strong>Transfer Rekening Bank</strong> di bawah atau hubungi WA Admin Event.</p>
          </div>
        `;
      }
    } else if (chosen === 'transfer_bank' || chosen === 'manual') {
      document.getElementById('regFinishTitle').textContent = 'Pembayaran via Transfer Bank';
      document.getElementById('qrisStatusText').textContent = 'Silakan transfer sesuai nominal ke rekening resmi di bawah ini, lalu unggah bukti transfer & kirim nota ke WA Admin Event.';
      visualSlot.innerHTML = `
        <div class="p-4 rounded-2xl bg-brand-50/70 border border-brand-200 text-left space-y-2.5">
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-brand-700">Rekening Tujuan Resmi</div>
          <div class="font-display text-sm font-extrabold text-[#181b2c]">${escapeHtml(bankInfo)}</div>
          <div class="flex items-center justify-between pt-2 border-t border-brand-200/60">
            <div>
              <div class="text-[10px] text-slate-500">Nominal Transfer</div>
              <div class="font-display text-base font-extrabold text-brand-700">${formatRp(reg.gross_amount)}</div>
            </div>
            <button type="button" onclick="copyTextToClipboard('${escapeHtml(bankInfo)}', 'Info rekening')" class="px-3.5 py-1.5 rounded-full bg-brand-600 text-white font-bold text-[11px] cursor-pointer">Salin Rekening</button>
          </div>
        </div>
      `;
    } else {
      document.getElementById('regFinishTitle').textContent = 'Pembayaran Kolektif PAC / Tunai';
      document.getElementById('qrisStatusText').textContent = 'Data pendaftaran Anda tercatat di Antrean Validasi. Selesaikan pembayaran lewat koordinator PAC atau meja bendahara panitia.';
      visualSlot.innerHTML = `
        <div class="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-left space-y-1.5 text-amber-950">
          <div class="font-bold">Tunjukkan Nota / Order ID ke Bendahara</div>
          <div class="text-[11px] text-amber-800">Nominal: <strong>${formatRp(reg.gross_amount)}</strong> • Begitu divalidasi panitia, Tiket QR Presensi langsung aktif.</div>
        </div>
      `;
    }
  }

  const methodLabels = {
    free: 'Gratis',
    qris_manual: 'QR Manual Panitia',
    transfer_bank: 'Transfer Bank',
    manual: 'Transfer / Manual',
    kolektif_tunai: 'Kolektif PAC / Tunai'
  };

  document.getElementById('qrisOrderInfo').innerHTML = `
    <div><strong>Peserta:</strong> ${escapeHtml(reg.full_name)} (${escapeHtml(reg.organisasi || 'IPNU')} • ${escapeHtml(reg.pac_name)})</div>
    <div><strong>NIA:</strong> <span class="font-mono">${escapeHtml(reg.nia || '-')}</span> • <strong>Metode:</strong> ${escapeHtml(methodLabels[reg.payment_method] || reg.payment_method)}</div>
    <div><strong>Order ID:</strong> <span class="font-mono">${escapeHtml(reg.order_id)}</span> • <strong>Nominal:</strong> ${formatRp(reg.gross_amount)}</div>
    <div><strong>Kode QR Peserta:</strong> <span class="font-mono font-bold text-brand-700">${escapeHtml(reg.ticket_qr_code)}</span> (${isVerifiedNow ? 'Aktif' : 'Menunggu Validasi'})</div>
    ${reg.status_note ? `<div class="text-brand-700 font-semibold pt-0.5">Keterangan Panitia: ${escapeHtml(reg.status_note)}</div>` : ''}
    ${ev?.wa_group_url ? `<div class="pt-1"><a href="${escapeHtml(ev.wa_group_url)}" target="_blank" rel="noopener" class="text-brand-600 font-bold underline">Gabung Grup WhatsApp Peserta &nearr;</a></div>` : ''}
  `;
}

window.tryAutofillKader = async function () {
  const rawKey = document.getElementById('autofillKey').value.trim();
  if (!rawKey) return showToast('Masukkan NIA atau No. WA anggota terlebih dahulu.');
  const cleanDigits = rawKey.replace(/\D/g, '');
  let found = state.kaders.find(k =>
    (k.nia && k.nia.toUpperCase() === rawKey.toUpperCase()) ||
    (k.phone_wa && k.phone_wa.replace(/\D/g, '') === cleanDigits && cleanDigits.length >= 8)
  );
  if (!found && isLiveMode && supabase) {
    const { data } = await supabase.from('kaders').select('*').or(`nia.eq.${rawKey},phone_wa.eq.${rawKey}`).limit(1).maybeSingle();
    found = data;
  }
  if (!found) {
    verifiedMemberForReg = null;
    document.getElementById('regVerifiedKaderId').value = '';
    document.getElementById('regMemberVerifiedBanner').classList.add('hidden');
    document.getElementById('regLockedFieldsWrap').classList.add('hidden');
    document.getElementById('regMemberNotFoundBox').classList.remove('hidden');
    return;
  }
  applyVerifiedMemberToForm(found);
  showToast('Data anggota terverifikasi! Lanjutkan pilih metode pembayaran.');
};

document.getElementById('eventRegForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const isExternal = regMode === 'external' && Boolean(activeEventForReg?.allow_public);
  const rekomUrl = document.getElementById('regRekomUrl')?.value.trim() || '';
  const prevCertUrl = document.getElementById('regPrevCertUrl')?.value.trim() || '';
  if (activeEventForReg?.require_rekom && !rekomUrl) {
    return showToast('Harap lampirkan Surat Rekomendasi / Mandat (link atau upload foto).');
  }
  if (activeEventForReg?.require_prev_cert && !prevCertUrl) {
    return showToast('Harap lampirkan Sertifikat Pengkaderan Sebelumnya (link atau upload foto).');
  }

  let registrant = null;
  let regPhotoUrl = '';
  if (isExternal) {
    const extName = document.getElementById('regExtName')?.value.trim() || '';
    const extOrg = document.getElementById('regExtOrg')?.value || 'Umum';
    const extGender = document.getElementById('regExtGender')?.value || 'L';
    const extOrigin = document.getElementById('regExtOrigin')?.value.trim() || '';
    const extWa = document.getElementById('regExtPhoneWa')?.value.trim() || '';
    regPhotoUrl = document.getElementById('regExtPhotoUrl')?.value.trim() || '';
    if (!extName || !extOrigin || !extWa) {
      return showToast('Lengkapi Nama Lengkap, Asal Instansi/Daerah, dan No. WhatsApp aktif.');
    }
    if (activeEventForReg?.require_ext_photo && !regPhotoUrl) {
      return showToast('Harap unggah Foto Peserta terlebih dahulu.');
    }
    registrant = {
      id: null,
      organisasi: extOrg,
      gender: extGender,
      full_name: extName,
      pac_name: extOrigin,
      pr_pk_name: '',
      phone_wa: extWa,
      nia: 'UMUM'
    };
  } else {
    if (!verifiedMemberForReg) {
      return showToast('Wajib verifikasi NIA / No. WA anggota terdaftar terlebih dahulu!');
    }
    registrant = verifiedMemberForReg;
    regPhotoUrl = verifiedMemberForReg.photo_url || '';
  }

  // Validasi & kumpulkan lampiran berkas dinamis dari Admin Event
  const custom_files = {};
  for (const el of document.querySelectorAll('[data-cf-file-url]')) {
    const val = (el.value || '').trim();
    if (el.dataset.cfRequired === '1' && !val) {
      return showToast(`Harap lampirkan berkas "${el.dataset.cfFileLabel || el.dataset.cfFileUrl}" terlebih dahulu.`);
    }
    if (val) custom_files[el.dataset.cfFileUrl] = val;
  }

  // Cegah pendaftaran ganda pada event yang sama
  const normPhone = String(registrant.phone_wa || '').replace(/\D/g, '');
  const existing = state.registrations.find(r =>
    r.event_id === activeEventForReg.id &&
    ((!isExternal && registrant.nia && r.nia === registrant.nia) ||
     (normPhone && r.phone_wa && r.phone_wa.replace(/\D/g, '') === normPhone))
  );
  if (existing) {
    showToast('Anda sudah terdaftar pada event ini! Membuka kembali status & nota Anda.');
    return window.resumePaymentModal(existing.id);
  }

  const extra_answers = {};
  for (const el of document.querySelectorAll('[data-cf-key]')) {
    const val = (el.value || '').trim();
    if (el.dataset.cfRequired === '1' && !val) {
      return showToast(`Harap lengkapi kolom "${el.dataset.cfLabel || el.dataset.cfKey}".`);
    }
    extra_answers[el.dataset.cfKey] = val;
  }
  const chosenMethod = document.querySelector('input[name="regPayChoice"]:checked')?.value || 'transfer_bank';
  const payload = {
    event_id: activeEventForReg.id,
    kader_id: registrant.id,
    is_external: isExternal,
    organisasi: registrant.organisasi || 'IPNU',
    full_name: registrant.full_name,
    pac_name: registrant.pac_name,
    pr_pk_name: registrant.pr_pk_name || '',
    phone_wa: registrant.phone_wa,
    nia: isExternal ? 'UMUM' : (registrant.nia || null),
    photo_url: regPhotoUrl,
    rekom_url: rekomUrl,
    prev_cert_url: prevCertUrl,
    custom_files,
    chosen_method: chosenMethod,
    extra_answers
  };

  let result = null;
  if (isLiveMode) {
    const res = await fetch('/api/qris-create', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    result = await res.json();
    if (!res.ok) return showToast(result.error || 'Gagal memproses pendaftaran.');
  } else {
    const ov = activeEventForReg.payment_override || 'manual';
    const effectiveFee = ov === 'free' ? 0 : Number(activeEventForReg.fee || 0);
    const finalMethod = effectiveFee === 0 ? 'free' : chosenMethod;
    const reg = {
      id: Date.now(), ...payload, payment_method: finalMethod,
      payment_status: effectiveFee === 0 ? 'paid' : 'unpaid',
      order_id: 'NU-TA-' + String(Date.now()).slice(-7), gross_amount: effectiveFee,
      verification_status: effectiveFee === 0 ? 'verified' : 'pending',
      status_note: effectiveFee === 0 ? 'Pendaftaran gratis langsung terverifikasi.' : 'Menunggu pembayaran & konfirmasi ke WA Admin Event.',
      ticket_qr_code: 'TKT-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
      graduation_status: 'belum', attendance_sessions: [],
      created_at: new Date().toISOString().slice(0, 10),
      events: { title: activeEventForReg.title, start_date: activeEventForReg.start_date, kode_event: activeEventForReg.kode_event }
    };
    state.registrations.unshift(reg);
    result = {
      mode: finalMethod,
      chosen_method: finalMethod,
      registration: reg,
      static_qris_url: activeEventForReg.qris_image_url || state.settings.qris_image_url || '',
      bank_info: activeEventForReg.payment_note || state.settings.bank_account_info
    };
  }

  if (!isExternal) {
    pushNotification({
      target_role: 'kader',
      target_key: registrant.nia || registrant.phone_wa,
      title: `Pendaftaran ${activeEventForReg.title}`,
      message: result.registration.verification_status === 'verified'
        ? 'Anda resmi terdaftar di event ini. Tiket QR sudah aktif.'
        : `Tagihan ${formatRp(result.registration.gross_amount)} (Order ${result.registration.order_id}). Silakan selesaikan pembayaran & unggah bukti.`,
      status: result.registration.verification_status === 'verified' ? 'success' : 'warning'
    });
  }

  syncToGoogleSheet(state.settings, {
    action: 'upsert',
    sheet: 'PENDAFTARAN_EVENT',
    record: { ...result.registration, event_title: activeEventForReg.title }
  });

  persistLocalState();
  renderPaymentResultUI(result);
  if (currentProfile) renderAll();
});

// Ubah metode pembayaran saat belum lunas (agar layanan tidak hilang)
document.getElementById('changePayMethodSelect')?.addEventListener('change', async (e) => {
  if (!activePaymentResult?.registration) return;
  const nextMethod = e.target.value;
  const reg = activePaymentResult.registration;
  reg.payment_method = nextMethod;
  activePaymentResult.chosen_method = nextMethod;
  if (isLiveMode && supabase) {
    await supabase.from('registrations').update({ payment_method: nextMethod }).eq('id', reg.id);
  }
  persistLocalState();
  renderPaymentResultUI(activePaymentResult);
  showToast('Metode pembayaran diperbarui.');
});

// Upload Bukti Pembayaran oleh Peserta langsung dari Modal
document.getElementById('regProofFileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file || !activePaymentResult?.registration) return;
  const compressed = await compressImageToDataUrl(file, 1400, 0.90);
  const reg = activePaymentResult.registration;
  reg.payment_proof_url = compressed;
  reg.payment_status = 'pending_review';
  reg.status_note = 'Bukti pembayaran telah diunggah, menunggu validasi Admin Event.';
  if (isLiveMode && supabase) {
    await supabase.from('registrations').update({ payment_proof_url: compressed, payment_status: 'pending_review' }).eq('id', reg.id);
  }
  syncToGoogleSheet(state.settings, {
    action: 'upsert',
    sheet: 'PENDAFTARAN_EVENT',
    record: { ...reg, event_title: activeEventForReg?.title || '', payment_proof_drive_url: compressed }
  });
  e.target.value = '';
  persistLocalState();
  renderPaymentResultUI(activePaymentResult);
  if (currentProfile) renderAll();
  showToast('Bukti pembayaran berhasil dikirim ke Panitia!');
});

// ---- PORTAL KADER (KTA FOTO FORMAL + NOTIFIKASI + RIWAYAT TRANSFER & STATUS) ----
function renderKaderView() {
  if (!currentProfile) return;
  const masterKader = state.kaders.find(k =>
    (currentProfile.nia && k.nia === currentProfile.nia) ||
    k.full_name === currentProfile.full_name
  );
  const org = masterKader?.organisasi || currentProfile.organisasi || 'IPNU';
  const tingkatan = masterKader?.tingkatan || currentProfile.tingkatan || 'Anggota';
  const photo = masterKader?.photo_url || currentProfile.photo_url || '';

  document.getElementById('kaderCardOrgLabel').textContent = `KTA Digital ${org}`;
  document.getElementById('kaderCardTingkatanBadge').textContent = String(tingkatan).toUpperCase();
  document.getElementById('kaderCardName').textContent = masterKader?.full_name || currentProfile.full_name;
  document.getElementById('kaderCardMeta').textContent = `${masterKader?.nia || currentProfile.nia || 'Terdaftar'} • ${masterKader?.pac_name || currentProfile.wilayah?.nama || 'Tulungagung'}`;
  document.getElementById('kaderCardPhotoWrap').innerHTML = photo
    ? `<img src="${escapeHtml(photo)}" alt="Foto Formal" class="w-full h-full object-cover" />`
    : '<span class="text-[9px] text-slate-400">FOTO</span>';
  document.getElementById('kaderCardQrBox').innerHTML = generateRealQrSvg(masterKader?.nia || currentProfile.nia || currentProfile.full_name);
  const isAktif = (masterKader?.status_anggota || 'aktif') !== 'non_aktif';
  document.getElementById('kaderCardJenjang').textContent = `Tingkat ${tingkatan} • Jenjang: ${masterKader?.jenjang_terakhir || currentProfile.jenjang_terakhir || 'Makesta'}`;
  const stLine = document.getElementById('kaderCardStatusLine');
  if (stLine) {
    stLine.textContent = isAktif ? 'Status Keaktifan: Aktif' : 'Status Keaktifan: Non-Aktif (Hubungi PAC/PC)';
    stLine.className = `text-[11px] font-semibold mt-0.5 ${isAktif ? 'text-emerald-700' : 'text-rose-600'}`;
  }

  // Notifikasi khusus anggota ini
  const myKey = masterKader?.nia || currentProfile.nia || currentProfile.phone_wa || '';
  const myNotifs = (state.notifications || []).filter(n =>
    n.target_role === 'kader' && (!n.target_key || n.target_key === myKey || currentProfile.role === 'admin_main')
  );
  document.getElementById('kaderNotificationsList').innerHTML = myNotifs.map(n => {
    const tone = n.status === 'success' ? 'border-emerald-200 bg-emerald-50/70' : (n.status === 'warning' ? 'border-amber-200 bg-amber-50/70' : 'border-slate-200 bg-slate-50');
    return `
      <div class="p-3 rounded-2xl border ${tone} space-y-0.5">
        <div class="flex items-center justify-between gap-2">
          <strong class="text-[#181b2c]">${escapeHtml(n.title)}</strong>
          <span class="text-[10px] text-slate-400">${escapeHtml(n.created_at)}</span>
        </div>
        <div class="text-slate-600 text-[11px] leading-relaxed">${escapeHtml(n.message)}</div>
      </div>
    `;
  }).join('') || '<div class="text-slate-400 text-center py-4">Belum ada notifikasi.</div>';

  // Filter riwayat registrasi milik anggota ini (atau semua jika Admin Utama)
  const myRegs = currentProfile.role === 'admin_main'
    ? state.registrations
    : state.registrations.filter(r =>
        (masterKader?.id && r.kader_id === masterKader.id) ||
        (myKey && r.nia === myKey) ||
        (masterKader?.phone_wa && r.phone_wa === masterKader.phone_wa) ||
        r.full_name === currentProfile.full_name
      );

  const payLbl = {
    paid: ['bg-emerald-50 text-emerald-700', 'Lunas'],
    pending_review: ['bg-amber-50 text-amber-800', 'Menunggu Validasi'],
    unpaid: ['bg-rose-50 text-rose-700', 'Belum Terbayar']
  };

  document.getElementById('kaderRegistrationsList').innerHTML = myRegs.map(r => {
    const [pCls, pTxt] = payLbl[r.payment_status] || ['bg-slate-100 text-slate-600', r.payment_status];
    const isVerified = r.verification_status === 'verified';
    const evObj = state.events.find(e => e.id === r.event_id);
    return `
      <div class="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div class="flex flex-wrap items-center gap-1.5">${renderOrgBadge(r.organisasi)}<span class="font-bold text-[#181b2c]">${escapeHtml(r.events?.title || 'Kegiatan')}</span></div>
            <div class="text-slate-500 mt-0.5 text-[11px]">Order: <span class="font-mono">${escapeHtml(r.order_id || '-')}</span> • Metode: <strong>${escapeHtml(String(r.payment_method || '').replaceAll('_', ' '))}</strong> • <strong>${formatRp(r.gross_amount)}</strong></div>
            <div class="text-[11px] text-slate-600 mt-1">Keterangan: <em>${escapeHtml(r.status_note || (isVerified ? 'Resmi mengikuti event.' : 'Silakan selesaikan pembayaran & unggah bukti.'))}</em></div>
          </div>
          <div class="flex flex-col items-end gap-1">
            <span class="px-2.5 py-0.5 rounded-full font-bold text-[10px] ${pCls}">${pTxt}</span>
            <span class="px-2.5 py-0.5 rounded-full font-bold text-[10px] ${isVerified ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600'}">${isVerified ? 'Peserta Resmi' : 'Antrean Validasi'}</span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          ${!isVerified ? `<button onclick="resumePaymentModal(${r.id})" class="px-3.5 py-1.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer">Lanjutkan Pembayaran</button>` : ''}
          <button onclick="downloadRegNota(${r.id})" class="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[#181b2c] font-bold cursor-pointer">Download Nota</button>
          ${evObj?.letter_url ? `<a href="${escapeHtml(evObj.letter_url)}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-full bg-lime-100 text-lime-900 font-bold">Unduh Surat &nearr;</a>` : ''}
          ${isVerified ? `<button onclick="previewIdCardModal(${r.id})" class="px-3 py-1.5 rounded-full bg-brand-50 text-brand-700 font-bold cursor-pointer">QR &amp; ID Card</button>` : ''}
          ${r.certificate_code ? `<button onclick="previewCertificateModal(${r.id})" class="px-3 py-1.5 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Cetak Sertifikat</button>` : ''}
        </div>
      </div>
    `;
  }).join('') || '<div class="text-slate-400 text-center py-8">Belum ada riwayat event atau transaksi.</div>';

  // Ringkasan akun & isi data modal Edit Profil / Ubah Sandi
  const accSummary = document.getElementById('kaderAccountSummaryLine');
  if (accSummary && masterKader) {
    accSummary.textContent = `Username: ${masterKader.username || '-'} • Email: ${masterKader.email || 'belum diatur'}`;
  }
  const kpName = document.getElementById('kpFullName');
  if (kpName && masterKader) {
    kpName.value = masterKader.full_name || '';
    document.getElementById('kpUsername').value = masterKader.username || '';
    document.getElementById('kpWa').value = masterKader.phone_wa || '';
    document.getElementById('kpEmail').value = masterKader.email || '';
    document.getElementById('kpPrPk').value = masterKader.pr_pk_name || '';
    document.getElementById('kpPhotoDataUrl').value = '';
    document.getElementById('kpPhotoPreview').innerHTML = masterKader.photo_url
      ? `<img src="${escapeHtml(masterKader.photo_url)}" alt="Foto" class="w-full h-full object-cover" />`
      : 'FOTO';
    document.getElementById('kpPhotoStatus').textContent = masterKader.photo_url
      ? 'Foto aktif tersimpan. Upload foto baru untuk mengganti (foto lama di Drive otomatis terhapus).'
      : 'Belum ada foto formal tersimpan.';
    const otpMail = document.getElementById('kpOtpEmail');
    if (otpMail && !otpMail.value) otpMail.value = masterKader.email || '';
    const waReset = document.getElementById('kpWaResetLink');
    if (waReset) {
      const pcWa = String(state.settings.contact_wa || '081200001954').replace(/\D/g, '').replace(/^0/, '62');
      const txt = encodeURIComponent(`Assalamualaikum Admin PC, saya ${masterKader.full_name} (NIA: ${masterKader.nia || '-'}, Username: ${masterKader.username || '-'}) mohon bantuan reset kata sandi akun Portal Pelajar NU.`);
      waReset.href = `https://wa.me/${pcWa}?text=${txt}`;
    }
  }
}

let localDemoOtp = '';

window.resetMemberOtpStep = function () {
  document.getElementById('kpOtpStep1')?.classList.remove('hidden');
  document.getElementById('kpOtpStep2')?.classList.add('hidden');
  const codeInp = document.getElementById('kpOtpCode');
  if (codeInp) codeInp.value = '';
};

window.openMemberAccountModal = function (tab = 'profile') {
  const modal = document.getElementById('memberAccountModal');
  if (!modal) return;
  const isSec = tab === 'security';
  const profForm = document.getElementById('kaderEditProfileForm');
  const passForm = document.getElementById('kaderChangePassForm');
  const btnP = document.getElementById('btnMemberTabProfile');
  const btnS = document.getElementById('btnMemberTabSecurity');
  const titleEl = document.getElementById('memberAccountModalTitle');

  if (titleEl) titleEl.textContent = isSec ? 'Keamanan & Ganti Kata Sandi' : 'Edit Profil & Foto KTA';
  profForm?.classList.toggle('hidden', isSec);
  passForm?.classList.toggle('hidden', !isSec);
  if (btnP) btnP.className = !isSec ? 'py-2 rounded-full bg-[#181b2c] text-[#a3e635] transition cursor-pointer' : 'py-2 rounded-full text-slate-600 hover:text-[#181b2c] transition cursor-pointer';
  if (btnS) btnS.className = isSec ? 'py-2 rounded-full bg-[#181b2c] text-[#a3e635] transition cursor-pointer' : 'py-2 rounded-full text-slate-600 hover:text-[#181b2c] transition cursor-pointer';

  if (isSec) {
    const k = getActiveMemberKader();
    const otpMail = document.getElementById('kpOtpEmail');
    if (otpMail && k?.email && !otpMail.value) otpMail.value = k.email;
    window.resetMemberOtpStep();
  }
  modal.classList.remove('hidden');
};

window.closeMemberAccountModal = function () {
  document.getElementById('memberAccountModal')?.classList.add('hidden');
};

function getActiveMemberKader() {
  if (!currentProfile) return null;
  return state.kaders.find(k =>
    (currentProfile.nia && k.nia === currentProfile.nia) ||
    (currentProfile.username && k.username === currentProfile.username) ||
    k.full_name === currentProfile.full_name
  ) || null;
}

document.getElementById('kaderProfilePhotoInput')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const res = await compressFormalPhoto(file, 800, 280000);
    const dataUrl = typeof res === 'string' ? res : res.dataUrl;
    document.getElementById('kpPhotoDataUrl').value = dataUrl;
    document.getElementById('kpPhotoPreview').innerHTML = `<img src="${dataUrl}" alt="Foto Baru" class="w-full h-full object-cover" />`;
    document.getElementById('kpPhotoStatus').textContent = 'Foto baru siap disimpan (foto lama di Drive akan otomatis terhapus).';
  } catch {
    showToast('Gagal memproses foto. Coba file JPG/PNG lain.');
  }
  e.target.value = '';
});

document.getElementById('kaderEditProfileForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const k = getActiveMemberKader();
  if (!k) return showToast('Akun anggota tidak ditemukan di database kader.');

  const newName = document.getElementById('kpFullName').value.trim();
  const newUser = document.getElementById('kpUsername').value.trim();
  const newWa = document.getElementById('kpWa').value.trim();
  const newEmail = document.getElementById('kpEmail').value.trim();
  const newPrPk = document.getElementById('kpPrPk').value.trim();
  const newPhoto = document.getElementById('kpPhotoDataUrl').value;

  if (!newName) return showToast('Nama lengkap wajib diisi.');
  if (newUser) {
    const dup = state.kaders.find(x => x.id !== k.id && (x.username || '').toLowerCase() === newUser.toLowerCase());
    if (dup) return showToast('Username tersebut sudah digunakan anggota lain.');
  }

  if (newPhoto && newPhoto !== k.photo_url) {
    if (k.photo_url && !k.photo_url.startsWith('data:')) {
      k._prev_photo_url = k.photo_url;
    }
    k.photo_url = newPhoto;
  }
  k.full_name = newName;
  k.username = newUser || k.username;
  k.phone_wa = newWa;
  k.email = newEmail;
  k.pr_pk_name = newPrPk;

  if (currentProfile && currentProfile.role === 'kader') {
    currentProfile.full_name = k.full_name;
    currentProfile.username = k.username;
    currentProfile.phone_wa = k.phone_wa;
    currentProfile.email = k.email;
    currentProfile.photo_url = k.photo_url;
  }
  if (isLiveMode && supabase) {
    await supabase.from('kaders').update({
      full_name: k.full_name,
      username: k.username,
      phone_wa: k.phone_wa,
      email: k.email,
      pr_pk_name: k.pr_pk_name,
      photo_url: k.photo_url
    }).eq('id', k.id);
  }
  syncToGoogleSheet(state.settings, { action: 'upsert', sheet: 'DATABASE_ANGGOTA', record: k });
  renderAll();
  window.closeMemberAccountModal();
  showToast('Profil anggota diperbarui! Foto lama di Drive dibersihkan otomatis.');
});

async function sendMemberPasswordOtp(triggerBtn) {
  const k = getActiveMemberKader();
  if (!k) return showToast('Akun anggota tidak ditemukan.');
  const email = (document.getElementById('kpOtpEmail')?.value || '').trim();
  if (!email || !email.includes('@')) return showToast('Masukkan alamat email aktif terlebih dahulu.');
  const hint = document.getElementById('kpOtpHint');
  const sentLbl = document.getElementById('kpOtpSentEmailText');
  const origLabel = triggerBtn?.textContent || 'Kirim Kode OTP';
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Mengirim OTP...';
  }
  let okSent = false;
  try {
    if (isGasMode) {
      const res = await gasCall('gasSendPasswordOtp', k.id, email);
      if (res && res.ok) {
        okSent = true;
        if (hint) hint.innerHTML = `Kode OTP 6 digit telah dikirim ke <strong>${escapeHtml(email)}</strong>. Cek Inbox atau folder Spam (berlaku 10 menit).`;
        showToast('Kode OTP berhasil dikirim ke email!');
      } else {
        showToast(res?.error || 'Gagal mengirim OTP email. Pastikan izin email Apps Script sudah disetujui.');
      }
    } else {
      okSent = true;
      localDemoOtp = String(Math.floor(100000 + Math.random() * 900000));
      if (hint) hint.innerHTML = `Mode Preview Lokal — Kode OTP untuk <strong>${escapeHtml(email)}</strong>: <strong class="font-mono text-brand-700">${localDemoOtp}</strong>`;
      showToast('Kode OTP dibuat! Lanjutkan masukkan kode OTP.');
    }
    if (okSent) {
      if (sentLbl) sentLbl.textContent = email;
      document.getElementById('kpOtpStep1')?.classList.add('hidden');
      document.getElementById('kpOtpStep2')?.classList.remove('hidden');
      document.getElementById('kpOtpCode')?.focus();
    }
  } catch (err) {
    showToast(`Gagal mengirim OTP: ${err.message || err}`);
  } finally {
    setTimeout(() => {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = origLabel;
      }
    }, 5000);
  }
}

document.getElementById('kaderSendOtpBtn')?.addEventListener('click', (e) => sendMemberPasswordOtp(e.currentTarget));
document.getElementById('kaderResendOtpBtn')?.addEventListener('click', (e) => sendMemberPasswordOtp(e.currentTarget));

document.getElementById('kaderChangePassForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const k = getActiveMemberKader();
  if (!k) return showToast('Akun anggota tidak ditemukan.');
  const email = (document.getElementById('kpOtpEmail')?.value || '').trim();
  const otp = (document.getElementById('kpOtpCode')?.value || '').trim();
  const newPass = document.getElementById('kpNewPass')?.value || '';
  const confirmPass = document.getElementById('kpNewPassConfirm')?.value || '';

  if (newPass.length < 4) return showToast('Sandi baru minimal 4 karakter.');
  if (newPass !== confirmPass) return showToast('Konfirmasi sandi baru tidak cocok.');
  if (otp.length !== 6) return showToast('Masukkan 6 digit kode OTP dari email.');

  if (isGasMode) {
    showToast('Memverifikasi OTP & memperbarui sandi...');
    try {
      const res = await gasCall('gasVerifyAndChangePassword', k.id, otp, newPass, email);
      if (res && res.ok) {
        k.password = newPass;
        if (email) k.email = email;
        lastGasSnapshotJson = JSON.stringify(state);
        try { localStorage.setItem(STORAGE_KEY, lastGasSnapshotJson); } catch {}
        e.target.reset();
        document.getElementById('kpOtpEmail').value = k.email || '';
        window.resetMemberOtpStep();
        window.closeMemberAccountModal();
        showToast('Kata sandi berhasil diperbarui! Gunakan sandi baru saat login berikutnya.');
      } else {
        showToast(res?.error || 'Kode OTP tidak cocok atau sudah kedaluwarsa.');
      }
    } catch (err) {
      showToast(`Gagal verifikasi OTP: ${err.message || err}`);
    }
  } else {
    if (!localDemoOtp || otp !== localDemoOtp) return showToast('Kode OTP tidak cocok. Klik Kirim OTP terlebih dahulu.');
    k.password = newPass;
    if (email) k.email = email;
    localDemoOtp = '';
    e.target.reset();
    window.resetMemberOtpStep();
    window.closeMemberAccountModal();
    persistLocalState();
    showToast('Kata sandi berhasil diperbarui!');
  }
});

let htmlToImageLoader = null;
function loadHtmlToImage() {
  if (window.htmlToImage) return Promise.resolve(window.htmlToImage);
  if (!htmlToImageLoader) {
    htmlToImageLoader = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.min.js';
      s.onload = () => (window.htmlToImage ? resolve(window.htmlToImage) : reject(new Error('Library render PNG gagal dimuat.')));
      s.onerror = () => reject(new Error('Gagal memuat library render PNG (cek koneksi internet).'));
      document.head.appendChild(s);
    });
  }
  return htmlToImageLoader;
}

window.printModalSheet = function () {
  document.body.classList.add('printing-modal');
  const cleanup = () => document.body.classList.remove('printing-modal');
  window.addEventListener('afterprint', cleanup, { once: true });
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 1500);
  }, 80);
};

window.downloadSheetAsPng = async function (selector, fileName = 'dokumen.png', format = 'png', customWidth = 0) {
  const el = document.querySelector(selector);
  if (!el) return showToast('Elemen desain tidak ditemukan.');
  const isJpg = format === 'jpg' || format === 'jpeg';
  showToast(`Menyiapkan file ${isJpg ? 'JPG' : 'PNG'} berkualitas tinggi...`);
  let stage = null;
  try {
    const lib = await loadHtmlToImage();
    // Clone ke stage off-screen berukuran presisi agar tidak kepotong/tergeser oleh mx-auto atau layar HP sempit
    const isKta = el.classList.contains('kta-sheet');
    const isCert = el.classList.contains('cert-sheet');
    const isId = el.classList.contains('idcard-sheet');
    const paperW = Number(el.dataset.paperW || 0);
    const paperH = Number(el.dataset.paperH || 0);
    const hasPaperDim = paperW > 0 && paperH > 0;
    const isLandscapeId = isId && (hasPaperDim ? paperW >= paperH : el.className.includes('1.58/1'));
    const defaultW = isKta ? 540 : (isCert ? (hasPaperDim && paperH > paperW ? 720 : 960) : (isId ? (isLandscapeId ? 560 : 380) : Math.max(480, el.offsetWidth)));
    const targetW = Number(customWidth) > 0 ? Number(customWidth) : defaultW;

    stage = document.createElement('div');
    stage.style.cssText = `position:fixed;left:-4000px;top:0;width:${targetW}px;padding:0;margin:0;background:transparent;z-index:-1;pointer-events:none;`;
    const clone = el.cloneNode(true);
    clone.classList.remove('mx-auto', 'holo-shimmer', 'animate-float-gentle');
    clone.style.margin = '0';
    clone.style.transform = 'none';
    clone.style.width = `${targetW}px`;
    clone.style.maxWidth = 'none';
    if (hasPaperDim) {
      const targetH = Math.round(targetW * (paperH / paperW));
      clone.style.height = `${targetH}px`;
      clone.style.aspectRatio = `${paperW} / ${paperH}`;
    } else if (isKta) {
      clone.style.height = `${Math.round(targetW / 1.58)}px`;
      clone.style.minHeight = `${Math.round(targetW / 1.58)}px`;
    } else if (isCert) {
      clone.style.height = `${Math.round(targetW / 1.414)}px`;
    } else if (isId) {
      clone.style.height = isLandscapeId ? `${Math.round(targetW / 1.58)}px` : `${Math.round(targetW * 1.48)}px`;
    }
    stage.appendChild(clone);
    document.body.appendChild(stage);

    if (isGasMode) {
      const imgs = Array.from(clone.querySelectorAll('img'));
      for (const img of imgs) {
        const src = img.getAttribute('src') || '';
        if (src.includes('drive.google.com') && !src.startsWith('data:')) {
          const res = await gasCall('gasFetchImageDataUrl', src).catch(() => null);
          if (res && res.ok && res.dataUrl) img.src = res.dataUrl;
        }
      }
    }
    await Promise.all(Array.from(clone.querySelectorAll('img')).map((img) => (
      img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; })
    )));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const rect = clone.getBoundingClientRect();
    const renderOpts = {
      width: Math.ceil(rect.width),
      height: Math.ceil(rect.height),
      pixelRatio: 3,
      cacheBust: false,
      skipAutoScale: true,
      backgroundColor: '#ffffff',
      quality: 0.94,
      style: { margin: '0', transform: 'none' }
    };
    const dataUrl = isJpg ? await lib.toJpeg(clone, renderOpts) : await lib.toPng(clone, renderOpts);
    const outName = isJpg
      ? fileName.replace(/\.png$/i, '.jpg')
      : fileName;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = outName.replace(/[^a-zA-Z0-9._-]/g, '_');
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(`Desain ${isJpg ? 'JPG' : 'PNG'} utuh berhasil diunduh!`);
  } catch (err) {
    showToast('Gagal ekspor gambar langsung, beralih ke dialog Cetak/PDF...');
    window.printModalSheet();
  } finally {
    if (stage) stage.remove();
  }
};

window.downloadKtaCard = async function (kaderIdOrSelf, format = 'png') {
  let target = null;
  if (kaderIdOrSelf === 'self' && currentProfile) {
    target = state.kaders.find(x => (currentProfile.nia && x.nia === currentProfile.nia) || x.full_name === currentProfile.full_name)
      || { ...currentProfile, pac_name: currentProfile.wilayah?.nama || 'Tulungagung' };
  } else {
    target = state.kaders.find(x => Number(x.id) === Number(kaderIdOrSelf));
  }
  if (!target) return showToast('Data anggota tidak ditemukan.');
  showToast(`Membuat KTA Digital HD (${format.toUpperCase()})...`);
  try {
    const resolveDriveImg = isGasMode
      ? async (url) => {
          const res = await gasCall('gasFetchImageDataUrl', url).catch(() => null);
          return (res && res.ok && res.dataUrl) ? res.dataUrl : url;
        }
      : null;
    await downloadKtaCanvas(target, format, resolveDriveImg);
    showToast(`KTA Digital proporsional (${format.toUpperCase()}) berhasil diunduh!`);
  } catch (err) {
    showToast(`Gagal mengunduh KTA: ${err.message || err}`);
  }
};

window.previewKtaModal = function (kaderId) {
  const k = state.kaders.find(x => Number(x.id) === Number(kaderId));
  if (!k) return showToast('Data anggota tidak ditemukan.');
  document.getElementById('infoModalTitle').textContent = `KTA Digital — ${k.full_name}`;
  document.getElementById('infoModalBody').innerHTML = `
    <div class="space-y-4">
      ${renderKtaCardHtml(k)}
      <div class="no-print grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button type="button" onclick="downloadKtaCard(${k.id}, 'png')" class="w-full py-2.5 px-4 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">Download PNG (HD)</button>
        <button type="button" onclick="downloadKtaCard(${k.id}, 'jpg')" class="w-full py-2.5 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">Download JPG (HD)</button>
        <button type="button" onclick="printModalSheet()" class="w-full py-2.5 px-4 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Cetak / Simpan PDF</button>
      </div>
      <div class="no-print text-[10px] text-slate-500 text-center">Hasil PNG &amp; JPG dirender pada resolusi cetak HD <strong>1280 × 810 px</strong> (rasio resmi kartu 1.58:1) agar tajam dan proporsional di semua perangkat.</div>
    </div>
  `;
  document.getElementById('infoModal').classList.remove('hidden');
};

window.previewMyKta = function () {
  if (!currentProfile) return;
  const k = state.kaders.find(x => (currentProfile.nia && x.nia === currentProfile.nia) || x.full_name === currentProfile.full_name);
  if (k) return window.previewKtaModal(k.id);
  document.getElementById('infoModalTitle').textContent = `KTA Digital — ${currentProfile.full_name}`;
  document.getElementById('infoModalBody').innerHTML = `
    <div class="space-y-4">
      ${renderKtaCardHtml({ ...currentProfile, pac_name: currentProfile.wilayah?.nama || 'Tulungagung' })}
      <div class="no-print grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button type="button" onclick="downloadKtaCard('self', 'png')" class="w-full py-2.5 px-4 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">Download PNG (HD)</button>
        <button type="button" onclick="downloadKtaCard('self', 'jpg')" class="w-full py-2.5 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">Download JPG (HD)</button>
        <button type="button" onclick="printModalSheet()" class="w-full py-2.5 px-4 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Cetak / Simpan PDF</button>
      </div>
      <div class="no-print text-[10px] text-slate-500 text-center">Hasil PNG &amp; JPG dirender pada resolusi cetak HD <strong>1280 × 810 px</strong> (rasio resmi kartu 1.58:1).</div>
    </div>
  `;
  document.getElementById('infoModal').classList.remove('hidden');
};

window.toggleKaderStatus = async function (kaderId) {
  const k = state.kaders.find(x => Number(x.id) === Number(kaderId));
  if (!k) return;
  const next = (k.status_anggota || 'aktif') === 'non_aktif' ? 'aktif' : 'non_aktif';
  k.status_anggota = next;
  if (isLiveMode && supabase) await supabase.from('kaders').update({ status_anggota: next }).eq('id', k.id);
  pushNotification({
    target_role: 'kader',
    target_key: k.nia || k.phone_wa,
    title: 'Perubahan Status Keaktifan Anggota',
    message: `Pengurus memperbarui status keaktifan Anda menjadi ${next === 'aktif' ? 'AKTIF' : 'NON-AKTIF'}.`,
    status: next === 'aktif' ? 'success' : 'warning'
  });
  syncToGoogleSheet(state.settings, { action: 'upsert', sheet: 'DATABASE_ANGGOTA', record: k });
  renderAll();
  showToast(`Status ${k.full_name} diubah menjadi ${next === 'aktif' ? 'Aktif' : 'Non-Aktif'}.`);
};

// ---- ADMIN UTAMA (LAZY RENDER PER TAB AGAR TIDAK LEMOT) ----
window.switchMainAdminTab = function (tab) {
  activeMainTab = tab;
  document.querySelectorAll('.mtab-panel').forEach(p => p.classList.add('hidden'));
  document.getElementById('mtab-' + tab).classList.remove('hidden');
  document.querySelectorAll('.mtab-btn').forEach(b => {
    const active = b.dataset.mtab === tab;
    b.className = active
      ? 'mtab-btn shrink-0 px-3.5 py-2 rounded-full bg-brand-600 text-white font-bold cursor-pointer'
      : 'mtab-btn shrink-0 px-3.5 py-2 rounded-full bg-white border border-slate-200 font-semibold cursor-pointer';
  });
  renderAdminMainActiveTab();
};

function renderAdminMainActiveTab() {
  if (activeMainTab === 'acc') renderAdminTabAcc();
  else if (activeMainTab === 'news') {
    renderNewsStudio({
      mountId: 'mainNewsStudioMount',
      role: 'admin_main',
      currentUserId: currentProfile?.id,
      currentUserName: currentProfile?.full_name,
      state, isLiveMode, supabase,
      onDataChange: renderAll, showToast, openNewsPage: window.openNewsPage
    });
  }
  else if (activeMainTab === 'slider') renderAdminTabSlider();
  else if (activeMainTab === 'cert') {
    renderCertDesigner({ mountId: 'certDesignerMount', state, isLiveMode, supabase, showToast, onSaved: persistLocalState });
    renderIdCardDesigner({ mountId: 'idCardDesignerMount', state, isLiveMode, supabase, showToast, onSaved: persistLocalState });
  }
  else if (activeMainTab === 'kaders') renderAdminTabKaders();
  else if (activeMainTab === 'wilayah') renderAdminTabWilayah();
  else if (activeMainTab === 'guidelines') renderAdminTabGuidelines();
  else if (activeMainTab === 'builder') renderAdminTabBuilder();
  else if (activeMainTab === 'settings') renderAdminTabSettings();
  else if (activeMainTab === 'org') {
    renderOrgAdminEditor({ mountId: 'orgAdminEditorMount', state, onSave: renderAll, showToast });
  }
  else if (activeMainTab === 'nupedia') {
    renderNupediaAdminEditor({ mountId: 'nupediaAdminEditorMount', state, onSave: renderAll, showToast });
  }
  else if (activeMainTab === 'ruang-pelajar') {
    renderRuangPelajarAdminEditor({ mountId: 'ruangPelajarAdminMount', state, onSave: renderAll, showToast });
  }
  else if (activeMainTab === 'users') {
    document.getElementById('adminUsersList').innerHTML = state.users.map(u => {
      const isSelf = u.role === 'admin_main' && u.username === 'admin_pc_ipnu';
      const active = u.is_active !== false;
      return `
        <div class="p-3 rounded-2xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="flex flex-wrap items-center gap-1.5">
              <strong>${escapeHtml(u.full_name)}</strong>
              <span class="text-slate-400">(${escapeHtml(u.username)})</span>
              <span class="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 font-bold text-[10px]">${escapeHtml(u.role)}</span>
              ${!active ? '<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-bold text-[10px]">Non-Aktif</span>' : ''}
            </div>
            <div class="text-slate-500 text-[11px] mt-0.5">${escapeHtml(u.wilayah?.nama || u.events?.title || 'PC Tulungagung')}</div>
          </div>
          <div class="flex items-center gap-1.5">
            ${!isSelf ? `
              <button onclick="toggleAdminUser('${escapeHtml(u.id)}')" class="px-2.5 py-1 rounded-full ${active ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'} font-bold cursor-pointer">${active ? 'Nonaktifkan' : 'Aktifkan'}</button>
              <button onclick="deleteAdminUser('${escapeHtml(u.id)}')" class="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-bold cursor-pointer">Hapus Akun</button>
            ` : '<span class="text-[10px] text-slate-400 font-semibold">Akun Utama</span>'}
          </div>
        </div>
      `;
    }).join('') || '<div class="text-slate-400">Belum ada akun admin.</div>';
  }
}

window.switchTemplateDesignerMode = function (mode) {
  const isCert = mode === 'cert';
  document.getElementById('certDesignerMount').classList.toggle('hidden', !isCert);
  document.getElementById('idCardDesignerMount').classList.toggle('hidden', isCert);
  document.getElementById('btnSwitchDesignCert').className = isCert
    ? 'px-5 py-2.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer'
    : 'px-5 py-2.5 rounded-full bg-white border border-slate-200 font-semibold cursor-pointer';
  document.getElementById('btnSwitchDesignIdCard').className = !isCert
    ? 'px-5 py-2.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer'
    : 'px-5 py-2.5 rounded-full bg-white border border-slate-200 font-semibold cursor-pointer';
};

function renderAdminTabAcc() {
  const pacCount = state.wilayah.filter(w => w.tingkat === 'PAC').length;
  const ipnu = state.kaders.filter(k => (k.organisasi || (k.gender === 'P' ? 'IPPNU' : 'IPNU')) === 'IPNU').length;
  const ippnu = state.kaders.filter(k => (k.organisasi || (k.gender === 'P' ? 'IPPNU' : 'IPNU')) === 'IPPNU').length;
  const newSubs = state.admin_submissions.filter(s => s.status === 'diajukan').length;
  document.getElementById('adminSummaryCards').innerHTML = `
    <div class="p-3.5 rounded-2xl bg-white border border-slate-200"><div class="text-lg font-bold text-brand-600">${state.kaders.length} Kader</div><div class="text-slate-500">IPNU: ${ipnu} • IPPNU: ${ippnu}</div></div>
    <div class="p-3.5 rounded-2xl bg-white border border-slate-200"><div class="text-lg font-bold">${pacCount} PAC</div><div class="text-slate-500">Tracking SP IPNU &amp; IPPNU</div></div>
    <div class="p-3.5 rounded-2xl bg-white border border-slate-200"><div class="text-lg font-bold">${state.events.length} Event</div><div class="text-slate-500">${state.news.length} Berita Liputan</div></div>
    <div class="p-3.5 rounded-2xl bg-white border border-slate-200"><div class="text-lg font-bold text-amber-600">${newSubs} Pengajuan SP/Surat</div><div class="text-slate-500">Format IPNU &amp; IPPNU</div></div>
  `;

  const pending = state.events.filter(e => e.approval_status === 'pending' || e.approval_status === 'revision');
  document.getElementById('pendingEventsContainer').innerHTML = pending.length
    ? pending.map(e => `
      <div class="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div class="flex flex-wrap items-center gap-1.5">${renderOrgBadge(e.organisasi)}<span class="font-bold text-[#181b2c]">${escapeHtml(e.title)}</span><span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-bold text-[10px]">${escapeHtml(e.approval_status)}</span></div>
            <div class="text-slate-500 text-[11px] mt-0.5">${escapeHtml(e.organizer_name)} • ${escapeHtml(e.start_date)} • ${escapeHtml(e.location)} • <strong>${formatRp(e.fee)}</strong></div>
          </div>
        </div>
        <input id="pcNoteEv-${e.id}" type="text" value="${escapeHtml(e.pc_note || '')}" placeholder="Catatan / keterangan untuk Admin Event..." class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-[11px]" />
        <div class="flex flex-wrap gap-1.5">
          <button onclick="decideEventApproval(${e.id}, 'approved')" class="px-3 py-1.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer">ACC &amp; Tayangkan</button>
          <button onclick="decideEventApproval(${e.id}, 'revision')" class="px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 font-bold cursor-pointer">Minta Revisi</button>
          <button onclick="decideEventApproval(${e.id}, 'rejected')" class="px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 font-bold cursor-pointer">Tolak</button>
        </div>
      </div>`).join('')
    : '<div class="text-slate-400 py-2">Tidak ada pengajuan event menunggu ACC.</div>';

  const allEvEl = document.getElementById('adminAllEventsList');
  if (allEvEl) {
    allEvEl.innerHTML = state.events.map(e => `
      <div class="p-3 rounded-2xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">${renderOrgBadge(e.organisasi)}<span class="font-bold truncate">${escapeHtml(e.title)}</span></div>
          <div class="text-[11px] text-slate-500">${escapeHtml(e.organizer_name)} • ${escapeHtml(e.start_date)} • Status: <strong class="uppercase">${escapeHtml(e.approval_status)}</strong></div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${e.approval_status === 'approved' ? `<button onclick="decideEventApproval(${e.id}, 'pending')" class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold cursor-pointer">Tarik</button>` : ''}
          <button onclick="deleteEventById(${e.id})" class="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-bold cursor-pointer">Hapus</button>
        </div>
      </div>
    `).join('') || '<div class="text-slate-400">Belum ada event.</div>';
  }

  document.getElementById('adminSubmissionsList').innerHTML = state.admin_submissions.map(s => `
    <div class="p-3 rounded-2xl border border-slate-200 bg-white space-y-2">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0 flex items-center gap-1.5">${renderOrgBadge(s.organisasi)}<span class="font-bold truncate">${escapeHtml(s.title)}</span></div>
        <select onchange="updateSubmissionStatus(${s.id}, this.value)" class="px-2.5 py-1 rounded-full border border-slate-200 font-semibold shrink-0 bg-slate-50">
          <option value="diajukan" ${s.status === 'diajukan' ? 'selected' : ''}>Diajukan</option>
          <option value="diproses" ${s.status === 'diproses' ? 'selected' : ''}>Diproses</option>
          <option value="selesai" ${s.status === 'selesai' ? 'selected' : ''}>Selesai</option>
          <option value="revisi" ${s.status === 'revisi' ? 'selected' : ''}>Revisi</option>
          <option value="ditolak" ${s.status === 'ditolak' ? 'selected' : ''}>Ditolak</option>
        </select>
      </div>
      <div class="flex gap-1.5">
        <input id="subReply-${s.id}" type="text" value="${escapeHtml(s.admin_reply || '')}" placeholder="Tulis catatan balasan untuk PAC..." class="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-[11px]" />
        <button onclick="saveSubmissionReply(${s.id})" class="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-[11px] cursor-pointer">Kirim Catatan</button>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 text-slate-500 text-[11px]">
        <span>${escapeHtml(s.wilayah_name)} • ${escapeHtml(s.submission_type)} ${s.drive_url ? `• <a href="${escapeHtml(s.drive_url)}" target="_blank" rel="noopener" class="text-brand-600 underline">Drive</a>` : ''}</span>
        <div class="flex items-center gap-1.5">
          ${s.nomor_sk_sp ? `<span class="font-mono text-slate-700 font-semibold">${escapeHtml(s.nomor_sk_sp)}</span>` : `<button onclick="assignSpNumber(${s.id})" class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 font-bold cursor-pointer">+ Terbitkan No. SP</button>`}
          <button onclick="deleteSubmission(${s.id})" class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold cursor-pointer">Hapus</button>
        </div>
      </div>
    </div>
  `).join('') || '<div class="text-slate-500">Belum ada pengajuan surat.</div>';
}

window.assignSpNumber = async function (subId) {
  const sub = state.admin_submissions.find(x => x.id === subId);
  if (!sub) return;
  const { code, nextCounter, counterKey } = generateNextSpNumber(state.settings.numbering_settings, sub.organisasi || 'IPNU');
  state.settings.numbering_settings[counterKey] = nextCounter;
  sub.nomor_sk_sp = code;
  sub.status = 'selesai';
  if (isLiveMode) {
    await supabase.from('admin_submissions').update({ nomor_sk_sp: code, status: 'selesai' }).eq('id', subId);
    await supabase.from('site_settings').update({ numbering_settings: state.settings.numbering_settings }).eq('id', 1);
  }
  renderAdminTabAcc();
  showToast(`Nomor SP ${sub.organisasi} diterbitkan: ${code}`);
};

window.updateSubmissionStatus = async function (id, status) {
  if (isLiveMode) await supabase.from('admin_submissions').update({ status }).eq('id', id);
  const sub = state.admin_submissions.find(x => x.id === id);
  if (sub) {
    sub.status = status;
    pushNotification({
      target_role: 'admin_pac',
      target_key: sub.wilayah_name,
      title: `Status Pengajuan: ${sub.title}`,
      message: `Admin PC memperbarui status menjadi ${status.toUpperCase()}.${sub.admin_reply ? ' Catatan: ' + sub.admin_reply : ''}`,
      status: status === 'selesai' ? 'success' : (status === 'revisi' || status === 'ditolak' ? 'warning' : 'info')
    });
    syncToGoogleSheet(state.settings, { action: 'upsert', sheet: 'PENGAJUAN_SURAT_SP', record: sub });
  }
  persistLocalState();
  showToast('Status pengajuan surat diperbarui menjadi: ' + status);
};

window.saveSubmissionReply = async function (id) {
  const sub = state.admin_submissions.find(x => x.id === id);
  if (!sub) return;
  const reply = document.getElementById('subReply-' + id)?.value.trim() || '';
  sub.admin_reply = reply;
  if (isLiveMode) await supabase.from('admin_submissions').update({ admin_reply: reply }).eq('id', id);
  pushNotification({
    target_role: 'admin_pac',
    target_key: sub.wilayah_name,
    title: `Balasan PC: ${sub.title}`,
    message: reply || 'Admin PC memperbarui catatan pengajuan Anda.',
    status: 'info'
  });
  persistLocalState();
  showToast('Catatan balasan dikirim ke notifikasi Admin PAC!');
};

window.deleteSubmission = async function (id) {
  if (!confirm('Hapus data pengajuan surat/SP ini?')) return;
  if (isLiveMode) await supabase.from('admin_submissions').delete().eq('id', id);
  state.admin_submissions = state.admin_submissions.filter(x => x.id !== id);
  syncToGoogleSheet(state.settings, { action: 'delete', sheet: 'PENGAJUAN_SURAT_SP', key: id });
  renderAll();
  showToast('Pengajuan surat dihapus.');
};

// Slider Fleksibel
window.toggleSlideActionFields = function () {
  const t = document.getElementById('slideActionType').value;
  document.getElementById('slideTargetEvent').classList.toggle('hidden', t !== 'event');
  document.getElementById('slideTargetNews').classList.toggle('hidden', t !== 'news');
  document.getElementById('slideActionUrl').classList.toggle('hidden', t !== 'link');
};
window.resetSliderForm = function () {
  document.getElementById('addSliderForm').reset();
  document.getElementById('slideEditId').value = '';
  toggleSlideActionFields();
};
function renderAdminTabSlider() {
  document.getElementById('sliderSpeedSelect').value = String(state.settings.feature_flags?.slider_interval_ms || 5000);
  document.getElementById('adminSlidersList').innerHTML = state.sliders.map((s, idx) => `
    <div class="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-3 min-w-0">
        <img src="${escapeHtml(s.image_url)}" class="w-14 h-9 object-cover rounded border border-slate-200 shrink-0" />
        <div class="min-w-0">
          <div class="font-bold truncate">${idx + 1}. ${escapeHtml(s.title)}</div>
          <div class="text-slate-500 truncate">Aksi: ${escapeHtml(s.action_type || 'event')} • ${escapeHtml(s.cta_text || '')}</div>
        </div>
      </div>
      <div class="flex items-center gap-1">
        <button onclick="editSliderItem(${s.id})" class="px-2 py-1 rounded bg-sky-50 text-sky-700 font-semibold">Edit</button>
        <button onclick="toggleSlider(${s.id})" class="px-2 py-1 rounded ${s.is_active ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500'} font-semibold">${s.is_active ? 'Aktif' : 'Off'}</button>
        <button onclick="deleteSlider(${s.id})" class="px-2 py-1 rounded bg-rose-50 text-rose-700 font-semibold">Hapus</button>
      </div>
    </div>
  `).join('');
}
window.editSliderItem = function (id) {
  const s = state.sliders.find(x => x.id === id);
  if (!s) return;
  document.getElementById('slideEditId').value = s.id;
  document.getElementById('slideBadgeIn').value = s.badge || '';
  document.getElementById('slideCtaIn').value = s.cta_text || '';
  document.getElementById('slideTitleIn').value = s.title || '';
  document.getElementById('slideDescIn').value = s.description || '';
  document.getElementById('slideActionType').value = s.action_type || 'event';
  toggleSlideActionFields();
  if (s.target_event_id) document.getElementById('slideTargetEvent').value = s.target_event_id;
  if (s.target_news_id) document.getElementById('slideTargetNews').value = s.target_news_id;
  document.getElementById('slideActionUrl').value = s.action_url || '';
  document.getElementById('slideImgIn').value = s.image_url || '';
};
window.updateSliderSpeed = async function (ms) {
  state.settings.feature_flags = { ...(state.settings.feature_flags || {}), slider_interval_ms: Number(ms) };
  if (isLiveMode) await supabase.from('site_settings').update({ feature_flags: state.settings.feature_flags }).eq('id', 1);
  startHeroTimer();
  showToast(`Kecepatan slider diubah menjadi ${Number(ms) / 1000} detik`);
};
document.getElementById('slideFileUpload').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  document.getElementById('slideImgIn').value = await compressImageToDataUrl(file, 2400, 0.96, 2000000);
  showToast('Foto banner dikompres & siap disimpan!');
});
document.getElementById('addSliderForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = document.getElementById('slideEditId').value ? Number(document.getElementById('slideEditId').value) : null;
  const actionType = document.getElementById('slideActionType').value;
  const payload = {
    badge: document.getElementById('slideBadgeIn').value.trim(),
    cta_text: document.getElementById('slideCtaIn').value.trim() || 'Lihat Detail',
    title: document.getElementById('slideTitleIn').value.trim(),
    description: document.getElementById('slideDescIn').value.trim(),
    action_type: actionType,
    target_event_id: actionType === 'event' ? Number(document.getElementById('slideTargetEvent').value) : null,
    target_news_id: actionType === 'news' ? Number(document.getElementById('slideTargetNews').value) : null,
    action_url: actionType === 'link' ? document.getElementById('slideActionUrl').value.trim() : '',
    image_url: document.getElementById('slideImgIn').value.trim() || './assets/slide-lakmud.svg',
    is_active: true
  };
  if (editId) {
    if (isLiveMode) await supabase.from('hero_sliders').update(payload).eq('id', editId);
    const idx = state.sliders.findIndex(x => x.id === editId);
    if (idx !== -1) state.sliders[idx] = { ...state.sliders[idx], ...payload };
    showToast('Banner slider diperbarui!');
  } else {
    if (isLiveMode) {
      const { data, error } = await supabase.from('hero_sliders').insert(payload).select('*').single();
      if (error) return showToast(error.message);
      state.sliders.push(data);
    } else {
      state.sliders.push({ id: Date.now(), ...payload });
    }
    showToast('Banner baru ditambahkan ke Slider!');
  }
  window.resetSliderForm();
  renderAll();
});

window.syncOrgGender = function () {};

// Kaders Pagination + Auto NIA per Organisasi (IPNU vs IPPNU)
function renderAdminTabKaders() {
  const kSearch = document.getElementById('filterKaderSearch').value.toLowerCase();
  const fp = document.getElementById('filterKaderPac').value;
  const fj = document.getElementById('filterKaderJenjang').value;
  const fo = document.getElementById('filterKaderOrg').value;
  const fs = document.getElementById('filterKaderStatus')?.value || 'all';
  const filtered = state.kaders.filter(k => {
    const kOrg = k.organisasi || (k.gender === 'P' ? 'IPPNU' : 'IPNU');
    const kSt = k.status_anggota || 'aktif';
    return (fp === 'all' || k.pac_name === fp) &&
      (fj === 'all' || k.jenjang_terakhir === fj) &&
      (fo === 'all' || kOrg === fo) &&
      (fs === 'all' || kSt === fs) &&
      ((k.full_name || '').toLowerCase().includes(kSearch) || (k.nia || '').toLowerCase().includes(kSearch) || (k.phone_wa || '').includes(kSearch));
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / KADER_PAGE_SIZE));
  if (kaderPage > totalPages) kaderPage = totalPages;
  const slice = filtered.slice((kaderPage - 1) * KADER_PAGE_SIZE, kaderPage * KADER_PAGE_SIZE);

  document.getElementById('adminKadersTableBody').innerHTML = slice.map(k => {
    const kOrg = k.organisasi || (k.gender === 'P' ? 'IPPNU' : 'IPNU');
    return `
      <tr class="border-b border-slate-100">
        <td class="py-2 pr-3 font-semibold">
          <div class="flex items-center gap-2">
            ${k.photo_url ? `<img src="${escapeHtml(k.photo_url)}" alt="Foto" class="w-7 h-9 rounded-lg object-cover border border-slate-200 shrink-0" />` : ''}
            <div>${renderOrgBadge(kOrg)} <span class="ml-1">${escapeHtml(k.full_name)}</span><div class="text-[10px] text-slate-400 font-normal">Tingkat ${escapeHtml(k.tingkatan || 'Ranting')}</div></div>
          </div>
        </td>
        <td class="py-2 pr-3 font-mono">${escapeHtml(k.nia || '-')}</td>
        <td class="py-2 pr-3">${escapeHtml(k.pac_name)} ${k.pr_pk_name ? '• ' + escapeHtml(k.pr_pk_name) : ''}</td>
        <td class="py-2 pr-3">${escapeHtml(k.jenjang_terakhir)}</td>
        <td class="py-2 pr-3">${escapeHtml(k.phone_wa)}</td>
        <td class="py-2 text-right space-x-1 whitespace-nowrap">
          <button onclick="toggleKaderStatus(${k.id})" class="px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${(k.status_anggota || 'aktif') === 'non_aktif' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'}">${(k.status_anggota || 'aktif') === 'non_aktif' ? 'Non-Aktif' : 'Aktif'}</button>
          <button onclick="previewKtaModal(${k.id})" class="px-2 py-1 rounded-full bg-brand-50 text-brand-700 text-[10px] font-bold cursor-pointer">KTA</button>
          <button onclick="editKader(${k.id})" class="px-2 py-1 rounded bg-sky-50 text-sky-700 font-semibold cursor-pointer">Edit</button>
          <button onclick="deleteKader(${k.id})" class="px-2 py-1 rounded bg-rose-50 text-rose-700 font-semibold cursor-pointer">Hapus</button>
        </td>
      </tr>
    `;
  }).join('');

  document.getElementById('kaderPaginationBar').innerHTML = `
    <span>Menampilkan ${slice.length} dari ${filtered.length} kader (Hal ${kaderPage}/${totalPages})</span>
    <div class="flex gap-1.5">
      <button ${kaderPage <= 1 ? 'disabled' : ''} onclick="changeKaderPage(-1)" class="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40">Prev</button>
      <button ${kaderPage >= totalPages ? 'disabled' : ''} onclick="changeKaderPage(1)" class="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40">Next</button>
    </div>
  `;
}
window.changeKaderPage = function (delta) { kaderPage += delta; renderAdminTabKaders(); };

window.fillAutoNiaTo = function (inputId, pacSelectId, orgSelectId) {
  const pacName = pacSelectId ? document.getElementById(pacSelectId).value : (currentProfile?.wilayah?.nama || 'PAC Boyolangu');
  const org = orgSelectId ? document.getElementById(orgSelectId).value : 'IPNU';
  const w = state.wilayah.find(x => x.nama === pacName);
  const { code, nextCounter, counterKey } = generateNextNia(state.settings.numbering_settings, w?.kode_pac_angka || '01', org);
  state.settings.numbering_settings[counterKey] = nextCounter;
  document.getElementById(inputId).value = code;
  showToast(`NIA ${org} otomatis dibuat: ${code}`);
};

// Wilayah dengan Tracking Status SP Terpisah (termasuk Non-Aktif), Periode Mulai-Berakhir, & Hapus
function renderAdminTabWilayah() {
  const pacs = state.wilayah.filter(w => w.tingkat === 'PAC' || w.tingkat === 'PR');
  const nonAktif = pacs.filter(p => (p.sk_status_ipnu || p.sk_status) === 'non_aktif' || (p.sk_status_ippnu || p.sk_status) === 'non_aktif');
  const naSel = document.getElementById('adminPacNonAktifDropdown');
  if (naSel) {
    naSel.innerHTML = `<option value="">PAC Non-Aktif (${nonAktif.length})</option>` +
      nonAktif.map(p => `<option value="${p.id}">${escapeHtml(p.nama)} (${escapeHtml(p.tingkat)})</option>`).join('');
  }
  const stFilter = document.getElementById('adminWilayahFilterStatus')?.value || 'all';
  const list = state.wilayah.filter(w => {
    if (stFilter === 'all') return true;
    return (w.sk_status_ipnu || w.sk_status || 'aktif') === stFilter || (w.sk_status_ippnu || w.sk_status || 'aktif') === stFilter;
  });

  document.getElementById('adminWilayahTable').innerHTML = list.map(w => {
    const stIpnu = w.sk_status_ipnu || w.sk_status || 'aktif';
    const stIppnu = w.sk_status_ippnu || w.sk_status || 'aktif';
    return `
      <div class="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="px-2 py-0.5 rounded-full bg-slate-100 font-bold mr-1 text-[10px]">${escapeHtml(w.tingkat)}</span>
            <strong>${escapeHtml(w.nama)}</strong> <span class="text-slate-400">(${escapeHtml(w.kode)})</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-slate-500 text-[11px]">WA: ${escapeHtml(w.contact_wa || '-')}</span>
            ${w.tingkat !== 'PC' ? `<button onclick="deleteWilayah(${w.id})" class="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-bold text-[10px] cursor-pointer">Hapus</button>` : ''}
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 border-t border-slate-100 text-[11px]">
          <div class="bg-emerald-50/50 px-2.5 py-2 rounded-xl space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-emerald-800">SP IPNU</span>
              <select onchange="updateWilayahDualSk(${w.id}, 'ipnu', this.value)" class="px-2 py-0.5 rounded-lg border border-emerald-200 bg-white font-semibold">
                <option value="aktif" ${stIpnu === 'aktif' ? 'selected' : ''}>Aktif</option>
                <option value="segera_habis" ${stIpnu === 'segera_habis' ? 'selected' : ''}>Segera Habis</option>
                <option value="demisioner" ${stIpnu === 'demisioner' ? 'selected' : ''}>Demisioner</option>
                <option value="non_aktif" ${stIpnu === 'non_aktif' ? 'selected' : ''}>Non-Aktif</option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-1">
              <input type="date" value="${escapeHtml(w.sk_mulai_ipnu || '')}" onchange="updateWilayahPeriod(${w.id}, 'ipnu', 'mulai', this.value)" title="Mulai SK IPNU" class="px-1.5 py-1 rounded border border-emerald-200 bg-white text-[10px]" />
              <input type="date" value="${escapeHtml(w.sk_expired_ipnu || '')}" onchange="updateWilayahPeriod(${w.id}, 'ipnu', 'expired', this.value)" title="Berakhir SK IPNU" class="px-1.5 py-1 rounded border border-emerald-200 bg-white text-[10px]" />
            </div>
          </div>
          <div class="bg-teal-50/50 px-2.5 py-2 rounded-xl space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-teal-800">SP IPPNU</span>
              <select onchange="updateWilayahDualSk(${w.id}, 'ippnu', this.value)" class="px-2 py-0.5 rounded-lg border border-teal-200 bg-white font-semibold">
                <option value="aktif" ${stIppnu === 'aktif' ? 'selected' : ''}>Aktif</option>
                <option value="segera_habis" ${stIppnu === 'segera_habis' ? 'selected' : ''}>Segera Habis</option>
                <option value="demisioner" ${stIppnu === 'demisioner' ? 'selected' : ''}>Demisioner</option>
                <option value="non_aktif" ${stIppnu === 'non_aktif' ? 'selected' : ''}>Non-Aktif</option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-1">
              <input type="date" value="${escapeHtml(w.sk_mulai_ippnu || '')}" onchange="updateWilayahPeriod(${w.id}, 'ippnu', 'mulai', this.value)" title="Mulai SK IPPNU" class="px-1.5 py-1 rounded border border-teal-200 bg-white text-[10px]" />
              <input type="date" value="${escapeHtml(w.sk_expired_ippnu || '')}" onchange="updateWilayahPeriod(${w.id}, 'ippnu', 'expired', this.value)" title="Berakhir SK IPPNU" class="px-1.5 py-1 rounded border border-teal-200 bg-white text-[10px]" />
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('') || '<div class="text-slate-400 text-center py-6">Tidak ada wilayah dengan filter ini.</div>';
}

window.updateWilayahDualSk = async function (id, orgKey, status) {
  const col = orgKey === 'ippnu' ? 'sk_status_ippnu' : 'sk_status_ipnu';
  if (isLiveMode) await supabase.from('wilayah').update({ [col]: status }).eq('id', id);
  const w = state.wilayah.find(x => x.id === id);
  if (w) {
    w[col] = status;
    syncToGoogleSheet(state.settings, { action: 'upsert', sheet: 'MASTER_WILAYAH', record: w });
  }
  renderPublicPacDirectory();
  renderAdminTabWilayah();
  persistLocalState();
  showToast(`Status SP ${orgKey.toUpperCase()} diperbarui!`);
};

window.updateWilayahPeriod = async function (id, orgKey, kind, val) {
  const col = kind === 'mulai'
    ? (orgKey === 'ippnu' ? 'sk_mulai_ippnu' : 'sk_mulai_ipnu')
    : (orgKey === 'ippnu' ? 'sk_expired_ippnu' : 'sk_expired_ipnu');
  const w = state.wilayah.find(x => x.id === id);
  if (!w) return;
  w[col] = val;
  if (isLiveMode) await supabase.from('wilayah').update({ [col]: val || null }).eq('id', id);
  syncToGoogleSheet(state.settings, { action: 'upsert', sheet: 'MASTER_WILAYAH', record: w });
  renderPublicPacDirectory();
  persistLocalState();
  showToast(`Periode SK ${orgKey.toUpperCase()} disimpan!`);
};

window.deleteWilayah = async function (id) {
  const w = state.wilayah.find(x => x.id === id);
  if (!w || w.tingkat === 'PC') return;
  if (!confirm(`Hapus data wilayah "${w.nama}" (${w.tingkat})?`)) return;
  if (isLiveMode) await supabase.from('wilayah').delete().eq('id', id);
  state.wilayah = state.wilayah.filter(x => x.id !== id);
  syncToGoogleSheet(state.settings, { action: 'delete', sheet: 'MASTER_WILAYAH', key: w.kode });
  renderAll();
  showToast(`Wilayah ${w.nama} dihapus.`);
};

function renderAdminTabGuidelines() {
  document.getElementById('adminGuidelinesList').innerHTML = state.guidelines.map(g => `
    <div class="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
      <div><strong>${escapeHtml(g.title)}</strong> <span class="text-slate-500">(${escapeHtml(g.category)})</span></div>
      <div class="space-x-1 shrink-0">
        <button onclick="editGuideline(${g.id})" class="px-2 py-1 rounded bg-sky-50 text-sky-700 font-semibold">Edit</button>
        <button onclick="deleteGuideline(${g.id})" class="px-2 py-1 rounded bg-rose-50 text-rose-700 font-semibold">Hapus</button>
      </div>
    </div>
  `).join('');
}

function renderAdminTabBuilder() {
  const flagLabels = {
    show_prayer_widget: 'Widget Jadwal Shalat & Kalender Hijriah',
    show_pac_stats: 'Statistik Sebaran PAC & Kader',
    show_pac_directory: 'Direktori PAC di Portal Publik',
    show_aspiration_box: 'Kotak Aspirasi Kader di Beranda',
    auto_publish_pac_news: 'Auto-Tayang Berita PAC tanpa antre ACC',
    auto_publish_pac_event: 'Auto-Tayang Event PAC tanpa antre ACC',
    extra_reg_fields: 'Pertanyaan Tambahan di Form Pendaftaran Event'
  };
  const flags = state.settings.feature_flags || {};
  document.getElementById('featureFlagsContainer').innerHTML = Object.entries(flagLabels).map(([k, lbl]) => `
    <label class="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2 cursor-pointer">
      <span>${lbl}</span>
      <input type="checkbox" ${flags[k] ? 'checked' : ''} onchange="toggleFeatureFlag('${k}', this.checked)" class="w-4 h-4 accent-emerald-600" />
    </label>
  `).join('');

  document.getElementById('customRegFieldsList').innerHTML = (state.settings.custom_reg_fields || []).map((f, idx) => `
    <div class="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
      <div><strong>${escapeHtml(f.label)}</strong> <span class="text-slate-500">(${escapeHtml(f.type)})</span></div>
      <button onclick="removeCustomRegField(${idx})" class="px-2 py-1 rounded bg-rose-50 text-rose-700 font-semibold">Hapus</button>
    </div>
  `).join('');

  document.getElementById('adminCustomModulesList').innerHTML = state.custom_modules.map(m => `
    <div class="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
      <div><strong>${escapeHtml(m.title)}</strong> <span class="text-slate-500">(${escapeHtml(m.placement)})</span></div>
      <div class="space-x-1 shrink-0">
        <button onclick="toggleCustomModule(${m.id})" class="px-2 py-1 rounded ${m.is_active ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500'} font-semibold">${m.is_active ? 'Aktif' : 'Off'}</button>
        <button onclick="deleteCustomModule(${m.id})" class="px-2 py-1 rounded bg-rose-50 text-rose-700 font-semibold">Hapus</button>
      </div>
    </div>
  `).join('');

  document.getElementById('adminAspirationsList').innerHTML = state.aspirations.map(a => `
    <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
      <div class="flex justify-between items-center gap-2 font-semibold">
        <span>${escapeHtml(a.sender_name)} (${escapeHtml(a.pac_name || '-')})</span>
        <div class="flex items-center gap-1.5">
          <span class="text-brand-600">${escapeHtml(a.category)}</span>
          <button type="button" onclick="deleteAspiration(${a.id})" class="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold cursor-pointer">Hapus</button>
        </div>
      </div>
      <div class="text-slate-600">${escapeHtml(a.message)}</div>
    </div>
  `).join('') || '<div class="text-slate-500">Belum ada aspirasi.</div>';
}

function renderAdminTabSettings() {
  document.getElementById('setSiteTitle').value = state.settings.site_title || '';
  document.getElementById('setSiteSub').value = state.settings.site_subtitle || '';
  document.getElementById('setThemeColor').value = state.settings.theme_color || 'emerald';
  document.getElementById('setAddress').value = state.settings.contact_address || '';
  document.getElementById('setWa').value = state.settings.contact_wa || '';
  document.getElementById('setEmail').value = state.settings.contact_email || '';
  document.getElementById('setMaintenance').checked = Boolean(state.settings.maintenance_mode);
  document.getElementById('setPayMode').value = 'manual';
  document.getElementById('setBankInfo').value = state.settings.bank_account_info || '';
  document.getElementById('setQrisImgUrl').value = state.settings.qris_image_url || '';
  document.getElementById('setWaTemplate').value = state.settings.wa_template || '';
  const ov = state.settings.stat_overrides || {};
  const spEl = document.getElementById('setStatPac');
  if (spEl) spEl.value = ov.pac_pk || '';
  const skEl = document.getElementById('setStatKader');
  if (skEl) skEl.value = ov.kader || '';
  const seEl = document.getElementById('setStatEvent');
  if (seEl) seEl.value = ov.event || '';
  const gasUrlEl = document.getElementById('setGasUrl');
  const gasTokEl = document.getElementById('setGasToken');
  if (isGasMode) {
    gasUrlEl.value = window.__GAS_WEBAPP_URL__ || REMOTE_GAS_URL || 'Terhubung langsung ke Spreadsheet ini (Apps Script Fullstack)';
    gasUrlEl.readOnly = true;
    gasTokEl.value = '';
    gasTokEl.placeholder = 'Tidak perlu token (berjalan langsung di Apps Script)';
    gasTokEl.readOnly = true;
  } else {
    gasUrlEl.value = state.settings.gas_webapp_url || '';
    gasTokEl.value = state.settings.gas_api_token || '';
  }

  const num = state.settings.numbering_settings || {};
  document.getElementById('numNiaAuto').checked = Boolean(num.nia_auto);
  document.getElementById('numNiaPatternIpnu').value = num.nia_pattern_ipnu || '13.04.{pac}.{tahun}.{urut}';
  document.getElementById('numNiaCounterIpnu').value = num.nia_counter_ipnu || 1930;
  document.getElementById('numNiaPatternIppnu').value = num.nia_pattern_ippnu || '35.04.{pac}.{tahun}.{urut}';
  document.getElementById('numNiaCounterIppnu').value = num.nia_counter_ippnu || 2115;
  document.getElementById('numSpPatternIpnu').value = num.sp_pattern_ipnu || 'SP/{urut}/PC/A.I/73.54/{bulan}/{tahun}';
  document.getElementById('numSpCounterIpnu').value = num.sp_counter_ipnu || 42;
  document.getElementById('numSpPatternIppnu').value = num.sp_pattern_ippnu || 'SP/{urut}/PC/A.II/74.55/{bulan}/{tahun}';
  document.getElementById('numSpCounterIppnu').value = num.sp_counter_ippnu || 38;
  document.getElementById('numCertPattern').value = num.cert_pattern || 'SERT-PC/{kode_event}/{organisasi}/{tahun}/{urut}';
  document.getElementById('numCertCounter').value = num.cert_counter || 85;

  const links = state.settings.social_links || [];
  document.getElementById('adminSocialLinksList').innerHTML = links.map((l, idx) => `
    <div class="p-2 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
      <div class="min-w-0 truncate"><span class="px-1.5 py-0.5 rounded bg-slate-100 mr-1">${escapeHtml(l.category)}</span><strong>${escapeHtml(l.label)}</strong> <span class="text-slate-400">${escapeHtml(l.url)}</span></div>
      <button type="button" onclick="removeSocialLink(${idx})" class="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold shrink-0">Hapus</button>
    </div>
  `).join('');
}

// Event ACC / Revisi / Tolak & Hapus (Pembuatan event hanya lewat Admin Event)
window.deleteAspiration = async function (id) {
  if (!confirm('Hapus aspirasi ini?')) return;
  if (isLiveMode) await supabase.from('aspirations').delete().eq('id', id);
  state.aspirations = state.aspirations.filter(a => a.id !== id);
  syncToGoogleSheet(state.settings, { action: 'delete', sheet: 'ASPIRASI_KADER', key: id });
  renderAll();
  showToast('Aspirasi dihapus.');
};

window.decideEventApproval = async function (id, status) {
  const ev = state.events.find(e => e.id === id);
  if (!ev) return;
  const noteInput = document.getElementById('pcNoteEv-' + id);
  const pcNote = noteInput ? noteInput.value.trim() : (ev.pc_note || '');
  ev.approval_status = status;
  ev.pc_note = pcNote;
  if (isLiveMode) await supabase.from('events').update({ approval_status: status, pc_note: pcNote }).eq('id', id);
  const lbl = status === 'approved' ? 'DISETUJUI & TAYANG' : (status === 'revision' ? 'PERLU REVISI' : (status === 'rejected' ? 'DITOLAK' : 'DITARIK KE DRAFT'));
  pushNotification({
    target_role: 'admin_event',
    target_key: ev.created_by || 'demo-ev',
    title: `Event ${lbl}: ${ev.title}`,
    message: pcNote || `Admin Utama PC mengubah status event menjadi ${lbl}.`,
    status: status === 'approved' ? 'success' : 'warning'
  });
  syncToGoogleSheet(state.settings, { action: 'upsert', sheet: 'DATA_EVENT', record: { ...ev, payment_mode: ev.payment_override || 'manual', qris_drive_url: ev.qris_image_url || '' } });
  renderAll();
  showToast(`Event ${ev.title}: ${lbl}!`);
};

window.deleteEventById = async function (id) {
  const ev = state.events.find(e => e.id === id);
  if (!ev) return;
  if (!confirm(`Hapus event "${ev.title}" secara permanen?`)) return;
  if (isLiveMode) await supabase.from('events').delete().eq('id', id);
  state.events = state.events.filter(e => e.id !== id);
  syncToGoogleSheet(state.settings, { action: 'delete', sheet: 'DATA_EVENT', key: id });
  renderAll();
  showToast('Event dihapus.');
};

window.syncAllToGoogleSheets = async function () {
  if (isGasMode) {
    showToast('Menyinkronkan seluruh sheet & Google Drive...');
    const res = await flushGasSave(true);
    if (res && res.ok) showToast(`Sinkronisasi penuh selesai! (${res.sheetsUpdated || 0} sheet diperbarui)`);
    else showToast('Gagal sinkronisasi ke Google Sheets.');
    return;
  }
  const url = document.getElementById('setGasUrl')?.value.trim() || state.settings.gas_webapp_url;
  if (!url) return showToast('Masukkan URL Web App Google Apps Script terlebih dahulu!');
  state.settings.gas_webapp_url = url;
  state.settings.gas_api_token = document.getElementById('setGasToken')?.value.trim() || '';
  showToast('Menyinkronkan data ke Google Sheets...');
  const r1 = await syncToGoogleSheet(state.settings, { action: 'bulk_sync', sheet: 'MASTER_WILAYAH', rows: state.wilayah });
  const r2 = await syncToGoogleSheet(state.settings, { action: 'bulk_sync', sheet: 'DATABASE_ANGGOTA', rows: state.kaders.map(k => ({ ...k, photo_drive_url: k.photo_url || '' })) });
  const r3 = await syncToGoogleSheet(state.settings, { action: 'bulk_sync', sheet: 'DATA_EVENT', rows: state.events.map(e => ({ ...e, payment_mode: e.payment_override || 'manual' })) });
  const r4 = await syncToGoogleSheet(state.settings, { action: 'bulk_sync', sheet: 'PENDAFTARAN_EVENT', rows: state.registrations.map(r => ({ ...r, event_title: r.events?.title || '' })) });
  const r5 = await syncToGoogleSheet(state.settings, { action: 'bulk_sync', sheet: 'PENGAJUAN_SURAT_SP', rows: state.admin_submissions });
  if (r1.ok === false || r2.ok === false) return showToast('Gagal terhubung ke Apps Script. Pastikan URL benar & akses = Siapa saja.');
  showToast(`Sinkronisasi selesai! (${r1.synced || 0} wilayah, ${r2.synced || 0} anggota, ${r3.synced || 0} event, ${r4.synced || 0} pendaftar, ${r5.synced || 0} surat)`);
};

window.toggleSlider = async function (id) {
  const s = state.sliders.find(x => x.id === id);
  if (!s) return;
  s.is_active = !s.is_active;
  if (isLiveMode) await supabase.from('hero_sliders').update({ is_active: s.is_active }).eq('id', id);
  renderAll();
};
window.deleteSlider = async function (id) {
  if (isLiveMode) await supabase.from('hero_sliders').delete().eq('id', id);
  state.sliders = state.sliders.filter(x => x.id !== id);
  renderAll();
};

// Kader CRUD + Smart CSV Import/Template + Foto Formal Auto-Kompres
document.getElementById('kfPhotoInput')?.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  try {
    const { dataUrl, compressedBytes } = await compressFormalPhoto(f, 800, 280000);
    document.getElementById('kfPhotoDataUrl').value = dataUrl;
    document.getElementById('kfPhotoLabel').textContent = `Foto OK (${Math.max(1, Math.round(compressedBytes / 1024))} KB)`;
  } catch (err) {
    showToast(err.message);
  }
});
window.resetKaderForm = function () {
  document.getElementById('adminKaderForm').reset();
  document.getElementById('kfId').value = '';
  document.getElementById('kfPhotoDataUrl').value = '';
  document.getElementById('kfPhotoLabel').textContent = 'Foto Formal (Auto-Kompres)';
};
window.editKader = function (id) {
  const k = state.kaders.find(x => x.id === id);
  if (!k) return;
  document.getElementById('kfId').value = k.id;
  document.getElementById('kfOrg').value = k.organisasi || (k.gender === 'P' ? 'IPPNU' : 'IPNU');
  document.getElementById('kfTingkatan').value = k.tingkatan || 'Ranting';
  document.getElementById('kfName').value = k.full_name || '';
  document.getElementById('kfNia').value = k.nia || '';
  document.getElementById('kfNik').value = k.nik || '';
  document.getElementById('kfPac').value = k.pac_name || '';
  document.getElementById('kfPr').value = k.pr_pk_name || '';
  document.getElementById('kfWa').value = k.phone_wa || '';
  document.getElementById('kfJenjang').value = k.jenjang_terakhir || 'Calon';
  document.getElementById('kfShirt').value = k.shirt_size || '';
  document.getElementById('kfHealth').value = k.health_notes || '';
  document.getElementById('kfPhotoDataUrl').value = k.photo_url || '';
  document.getElementById('kfPhotoLabel').textContent = k.photo_url ? 'Foto Tersimpan (Ganti)' : 'Foto Formal (Auto-Kompres)';
};
window.deleteKader = async function (id) {
  if (isLiveMode) await supabase.from('kaders').delete().eq('id', id);
  state.kaders = state.kaders.filter(x => x.id !== id);
  renderAll();
  showToast('Data kader dihapus.');
};

document.getElementById('adminKaderForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = document.getElementById('kfId').value ? Number(document.getElementById('kfId').value) : null;
  const organisasi = document.getElementById('kfOrg').value || 'IPNU';
  let nia = document.getElementById('kfNia').value.trim() || null;
  const nik = document.getElementById('kfNik').value.trim() || null;
  const phone_wa = document.getElementById('kfWa').value.trim();
  const pacName = readComboValue('kfPac', 'kfPacManual', 'PAC Tulungagung');

  if (!editId && !nia && state.settings.numbering_settings?.nia_auto) {
    const w = state.wilayah.find(x => x.nama === pacName);
    const gen = generateNextNia(state.settings.numbering_settings, w?.kode_pac_angka || '01', organisasi);
    nia = gen.code;
    state.settings.numbering_settings[gen.counterKey] = gen.nextCounter;
  }
  if (!editId) {
    const dup = state.kaders.find(k => (nia && k.nia === nia) || (nik && k.nik === nik) || k.phone_wa === phone_wa);
    if (dup) return showToast(`Data sudah terdaftar atas nama ${dup.full_name}.`);
  }

  const payload = {
    organisasi,
    tingkatan: document.getElementById('kfTingkatan').value || 'Ranting',
    gender: organisasi === 'IPPNU' ? 'P' : 'L',
    full_name: document.getElementById('kfName').value.trim(),
    nia, nik,
    pac_name: pacName, pr_pk_name: document.getElementById('kfPr').value.trim(),
    phone_wa, jenjang_terakhir: readComboValue('kfJenjang', 'kfJenjangManual', 'Calon'),
    shirt_size: document.getElementById('kfShirt').value.trim(),
    health_notes: document.getElementById('kfHealth').value.trim(),
    photo_url: document.getElementById('kfPhotoDataUrl').value || ''
  };

  if (editId) {
    if (isLiveMode) await supabase.from('kaders').update(payload).eq('id', editId);
    const idx = state.kaders.findIndex(x => x.id === editId);
    if (idx !== -1) state.kaders[idx] = { ...state.kaders[idx], ...payload };
    showToast('Data kader diperbarui!');
  } else {
    if (isLiveMode) {
      const { data, error } = await supabase.from('kaders').insert(payload).select('*').single();
      if (error) return showToast(error.message);
      state.kaders.unshift(data);
    } else {
      state.kaders.unshift({ id: Date.now(), ...payload });
    }
    showToast('Kader baru disimpan!');
  }
  window.resetKaderForm();
  renderAll();
});

window.downloadTemplateCsv = function (kind) {
  const csv = kind === 'wilayah'
    ? 'kode,nama,tingkat,parent_pac,sk_status,sk_expired_at,contact_wa\r\nPR-BYL-02,PR Moyoketen,PR,PAC Boyolangu,aktif,2027-10-01,081234560011'
    : 'organisasi,full_name,nia,nik,gender,pac_name,pr_pk_name,jenjang_terakhir,phone_wa,shirt_size,health_notes\r\nIPNU,Ahmad Fauzi,13.04.02.26.01928,3504011205060001,L,PAC Boyolangu,PR Beji,Lakmud,081234567890,L,-\r\nIPPNU,Siti Aminah,35.04.03.26.02114,3504035102080003,P,PAC Kedungwaru,PK MAN 2 Tulungagung,Makesta,085712341122,M,-';
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `template-import-${kind}-tulungagung.csv`;
  a.click();
  showToast(`Template CSV ${kind} berhasil diunduh!`);
};

document.getElementById('csvKaderInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const { rows } = parseCsvRobust(await file.text());
    let imported = 0; let skipped = 0;
    const validBatch = [];
    for (const r of rows) {
      const full_name = r.full_name || r.nama_lengkap || r.nama || '';
      const phone_wa = r.phone_wa || r.no_wa || r.wa || '-';
      if (!full_name) { skipped++; continue; }
      const nia = r.nia || null;
      const nik = r.nik || null;
      const dup = state.kaders.find(k => (nia && k.nia === nia) || (nik && k.nik === nik));
      if (dup) { skipped++; continue; }
      const rawOrg = (r.organisasi || '').toUpperCase();
      const gender = rawOrg === 'IPPNU' ? 'P' : ((r.gender || r.jk || 'L').toUpperCase().startsWith('P') ? 'P' : 'L');
      const organisasi = rawOrg === 'IPPNU' || gender === 'P' ? 'IPPNU' : 'IPNU';
      validBatch.push({
        organisasi, full_name, nia, nik, gender,
        pac_name: r.pac_name || r.pac || 'PAC Tulungagung',
        pr_pk_name: r.pr_pk_name || r.pr_pk || '',
        jenjang_terakhir: r.jenjang_terakhir || r.jenjang || 'Makesta',
        phone_wa, shirt_size: r.shirt_size || '', health_notes: r.health_notes || ''
      });
      imported++;
    }
    if (isLiveMode && validBatch.length) {
      const { error } = await supabase.from('kaders').upsert(validBatch, { onConflict: 'nia', ignoreDuplicates: true });
      if (error) return showToast(error.message);
      await loadProtectedData();
    } else {
      state.kaders.unshift(...validBatch.map((x, idx) => ({ id: Date.now() + idx, ...x })));
    }
    e.target.value = '';
    renderAll();
    showToast(`Import selesai: ${imported} kader masuk, ${skipped} dilewati (duplikat/kosong).`);
  } catch {
    showToast('File CSV tidak valid. Gunakan tombol Download Template CSV.');
  }
});

document.getElementById('csvWilayahInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const { rows } = parseCsvRobust(await file.text());
    let count = 0;
    const batch = [];
    for (const r of rows) {
      if (!r.nama || !r.kode) continue;
      const parent = state.wilayah.find(w => w.nama === (r.parent_pac || ''));
      batch.push({
        kode: r.kode, nama: r.nama, tingkat: r.tingkat || 'PR',
        parent_id: parent?.id || 1, sk_status: r.sk_status || 'aktif',
        sk_expired_at: r.sk_expired_at || null, contact_wa: r.contact_wa || ''
      });
      count++;
    }
    if (isLiveMode && batch.length) {
      await supabase.from('wilayah').upsert(batch, { onConflict: 'kode' });
      await loadLiveData();
    } else {
      state.wilayah.push(...batch.map((x, i) => ({ id: Date.now() + i, ...x })));
    }
    e.target.value = '';
    renderAll();
    showToast(`Berhasil import ${count} data PR/PK!`);
  } catch {
    showToast('Gagal membaca CSV wilayah.');
  }
});

// Wilayah, Guidelines, Builder, Settings, Social Links, Numbering
document.getElementById('wilayahForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const st = document.getElementById('wfSkStatus').value;
  const mulai = document.getElementById('wfSkMulai').value || null;
  const exp = document.getElementById('wfSkExp').value || null;
  const payload = {
    kode: document.getElementById('wfKode').value.trim(),
    nama: document.getElementById('wfNama').value.trim(),
    tingkat: readComboValue('wfTingkat', 'wfTingkatManual', 'PR'),
    parent_id: Number(document.getElementById('wfParent').value) || 1,
    sk_status: st,
    sk_status_ipnu: st,
    sk_status_ippnu: st,
    sk_mulai_at: mulai,
    sk_mulai_ipnu: mulai,
    sk_mulai_ippnu: mulai,
    sk_expired_at: exp,
    sk_expired_ipnu: exp,
    sk_expired_ippnu: exp,
    contact_wa: document.getElementById('wfWa').value.trim()
  };
  if (isLiveMode) {
    const { data, error } = await supabase.from('wilayah').insert(payload).select('*').single();
    if (error) return showToast(error.message);
    state.wilayah.push(data);
  } else state.wilayah.push({ id: Date.now(), ...payload });
  syncToGoogleSheet(state.settings, { action: 'upsert', sheet: 'MASTER_WILAYAH', record: payload });
  e.target.reset();
  renderAll();
  showToast('Data wilayah tersimpan!');
});
window.updateWilayahSk = async function (id, status) {
  if (isLiveMode) await supabase.from('wilayah').update({ sk_status: status }).eq('id', id);
  const w = state.wilayah.find(x => x.id === id);
  if (w) w.sk_status = status;
  renderPublicPacDirectory();
  showToast('Status SK wilayah diperbarui.');
};

document.getElementById('guidelineForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const editId = document.getElementById('gfId').value ? Number(document.getElementById('gfId').value) : null;
  const payload = {
    organisasi: document.getElementById('gfOrg').value || 'IPNU & IPPNU',
    title: document.getElementById('gfTitle').value.trim(),
    category: readComboValue('gfCategory', 'gfCategoryManual', 'Pedoman'),
    file_url: document.getElementById('gfFileUrl').value.trim(),
    content_text: document.getElementById('gfText').value.trim()
  };
  if (editId) {
    if (isLiveMode) await supabase.from('guidelines').update(payload).eq('id', editId);
    const idx = state.guidelines.findIndex(x => x.id === editId);
    if (idx !== -1) state.guidelines[idx] = { ...state.guidelines[idx], ...payload };
  } else {
    if (isLiveMode) { const { data } = await supabase.from('guidelines').insert(payload).select('*').single(); if (data) state.guidelines.push(data); }
    else state.guidelines.push({ id: Date.now(), ...payload });
  }
  e.target.reset(); document.getElementById('gfId').value = '';
  renderAll(); showToast('Dokumen disimpan!');
});
window.editGuideline = function (id) {
  const g = state.guidelines.find(x => x.id === id);
  if (!g) return;
  document.getElementById('gfId').value = g.id; document.getElementById('gfTitle').value = g.title;
  document.getElementById('gfCategory').value = g.category; document.getElementById('gfFileUrl').value = g.file_url || '';
  document.getElementById('gfText').value = g.content_text || '';
};
window.deleteGuideline = async function (id) {
  if (isLiveMode) await supabase.from('guidelines').delete().eq('id', id);
  state.guidelines = state.guidelines.filter(x => x.id !== id); renderAll();
};

window.toggleFeatureFlag = async function (key, val) {
  state.settings.feature_flags = { ...(state.settings.feature_flags || {}), [key]: val };
  if (isLiveMode) await supabase.from('site_settings').update({ feature_flags: state.settings.feature_flags }).eq('id', 1);
  renderAll(); showToast('Fitur portal diperbarui!');
};
document.getElementById('addCustomFieldForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const label = document.getElementById('cfLabel').value.trim();
  const type = document.getElementById('cfType').value;
  const optsRaw = document.getElementById('cfOptions').value.trim();
  const nextFields = [...(state.settings.custom_reg_fields || []), {
    key: label.toLowerCase().replace(/[^a-z0-9]+/g, '_'), label, type,
    options: type === 'select' ? optsRaw.split(',').map(s => s.trim()).filter(Boolean) : undefined
  }];
  state.settings.custom_reg_fields = nextFields;
  if (isLiveMode) await supabase.from('site_settings').update({ custom_reg_fields: nextFields }).eq('id', 1);
  e.target.reset(); renderAll(); showToast('Pertanyaan pendaftaran ditambahkan!');
});
window.removeCustomRegField = async function (idx) {
  state.settings.custom_reg_fields = (state.settings.custom_reg_fields || []).filter((_, i) => i !== idx);
  if (isLiveMode) await supabase.from('site_settings').update({ custom_reg_fields: state.settings.custom_reg_fields }).eq('id', 1);
  renderAll();
};
document.getElementById('customModuleForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    title: document.getElementById('cmTitle').value.trim(),
    subtitle: document.getElementById('cmSub').value.trim(),
    badge: document.getElementById('cmBadge').value.trim() || 'Program',
    module_type: document.getElementById('cmType').value,
    placement: document.getElementById('cmPlacement').value,
    target_url: document.getElementById('cmUrl').value.trim(),
    content_body: document.getElementById('cmBody').value.trim(),
    is_active: true
  };
  if (isLiveMode) { const { data } = await supabase.from('custom_modules').insert(payload).select('*').single(); if (data) state.custom_modules.push(data); }
  else state.custom_modules.push({ id: Date.now(), ...payload });
  e.target.reset(); renderAll(); showToast('Fitur tambahan dipasang ke Portal!');
});
window.toggleCustomModule = async function (id) {
  const m = state.custom_modules.find(x => x.id === id);
  if (!m) return; m.is_active = !m.is_active;
  if (isLiveMode) await supabase.from('custom_modules').update({ is_active: m.is_active }).eq('id', id);
  renderAll();
};
window.deleteCustomModule = async function (id) {
  if (isLiveMode) await supabase.from('custom_modules').delete().eq('id', id);
  state.custom_modules = state.custom_modules.filter(x => x.id !== id); renderAll();
};

document.getElementById('setQrisFileUpload').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  document.getElementById('setQrisImgUrl').value = await compressImageToDataUrl(file, 1200, 0.90);
  showToast('Gambar QRIS Bendahara siap disimpan!');
});

document.getElementById('settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const updates = {
    site_title: document.getElementById('setSiteTitle').value.trim(),
    site_subtitle: document.getElementById('setSiteSub').value.trim(),
    theme_color: document.getElementById('setThemeColor').value,
    contact_address: document.getElementById('setAddress').value.trim(),
    contact_wa: document.getElementById('setWa').value.trim(),
    contact_email: document.getElementById('setEmail').value.trim(),
    maintenance_mode: document.getElementById('setMaintenance').checked,
    payment_mode: 'manual',
    bank_account_info: document.getElementById('setBankInfo').value.trim(),
    qris_image_url: document.getElementById('setQrisImgUrl').value.trim(),
    gas_webapp_url: document.getElementById('setGasUrl').value.trim(),
    gas_api_token: document.getElementById('setGasToken').value.trim(),
    wa_template: document.getElementById('setWaTemplate').value.trim(),
    stat_overrides: {
      pac_pk: (document.getElementById('setStatPac')?.value || '').trim(),
      kader: (document.getElementById('setStatKader')?.value || '').trim(),
      event: (document.getElementById('setStatEvent')?.value || '').trim()
    }
  };
  if (isLiveMode) await supabase.from('site_settings').update(updates).eq('id', 1);
  state.settings = { ...state.settings, ...updates };
  renderAll(); showToast('Pengaturan portal & QRIS disimpan!');
});

document.getElementById('numberingForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const numbering_settings = {
    nia_auto: document.getElementById('numNiaAuto').checked,
    nia_pattern_ipnu: document.getElementById('numNiaPatternIpnu').value.trim(),
    nia_counter_ipnu: Number(document.getElementById('numNiaCounterIpnu').value || 1),
    nia_pattern_ippnu: document.getElementById('numNiaPatternIppnu').value.trim(),
    nia_counter_ippnu: Number(document.getElementById('numNiaCounterIppnu').value || 1),
    sp_pattern_ipnu: document.getElementById('numSpPatternIpnu').value.trim(),
    sp_counter_ipnu: Number(document.getElementById('numSpCounterIpnu').value || 1),
    sp_pattern_ippnu: document.getElementById('numSpPatternIppnu').value.trim(),
    sp_counter_ippnu: Number(document.getElementById('numSpCounterIppnu').value || 1),
    cert_pattern: document.getElementById('numCertPattern').value.trim(),
    cert_counter: Number(document.getElementById('numCertCounter').value || 1)
  };
  state.settings.numbering_settings = numbering_settings;
  if (isLiveMode) await supabase.from('site_settings').update({ numbering_settings }).eq('id', 1);
  showToast('Format penomoran IPNU & IPPNU berhasil disimpan!');
});

document.getElementById('addSocialLinkForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const next = [...(state.settings.social_links || []), {
    label: document.getElementById('slLabel').value.trim(),
    category: readComboValue('slCat', 'slCatManual', 'Lainnya'),
    url: document.getElementById('slUrl').value.trim()
  }];
  state.settings.social_links = next;
  if (isLiveMode) await supabase.from('site_settings').update({ social_links: next }).eq('id', 1);
  e.target.reset(); renderAll(); showToast('Link ekosistem ditambahkan!');
});
window.removeSocialLink = async function (idx) {
  state.settings.social_links = (state.settings.social_links || []).filter((_, i) => i !== idx);
  if (isLiveMode) await supabase.from('site_settings').update({ social_links: state.settings.social_links }).eq('id', 1);
  renderAll();
};

document.getElementById('createUserForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    email: document.getElementById('newUserEmail').value.trim(),
    password: document.getElementById('newUserPass').value,
    username: document.getElementById('newUserUsername').value.trim(),
    full_name: document.getElementById('newUserName').value.trim(),
    role: document.getElementById('newUserRole').value,
    wilayah_id: document.getElementById('newUserWilayah').value || null,
    assigned_event_id: document.getElementById('newUserEvent')?.value ? Number(document.getElementById('newUserEvent').value) : null
  };
  if (!isLiveMode) {
    state.users.push({ id: 'u-' + Date.now(), ...body, wilayah: { nama: 'Wilayah Terpilih' }, is_active: true });
    e.target.reset(); persistLocalState(); renderAdminMainActiveTab();
    return showToast('Akun simulasi ditambahkan!');
  }
  const res = await fetch('/api/admin-users', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` }, body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || 'Gagal membuat akun.');
  e.target.reset(); showToast('Akun pengelola berhasil dibuat!');
});

window.toggleAdminUser = async function (id) {
  const u = state.users.find(x => String(x.id) === String(id));
  if (!u) return;
  const next = !(u.is_active !== false);
  if (isLiveMode) {
    const res = await fetch('/api/admin-users', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
      body: JSON.stringify({ id, is_active: next })
    });
    if (!res.ok) return showToast('Gagal mengubah status akun.');
  }
  u.is_active = next;
  renderAdminMainActiveTab();
  persistLocalState();
  showToast(`Akun ${u.full_name} ${next ? 'diaktifkan' : 'dinonaktifkan'}.`);
};

window.deleteAdminUser = async function (id) {
  const u = state.users.find(x => String(x.id) === String(id));
  if (!u) return;
  if (!confirm(`Hapus akun "${u.full_name}" (${u.role}) secara permanen?`)) return;
  if (isLiveMode) {
    const res = await fetch(`/api/admin-users?id=${encodeURIComponent(id)}`, {
      method: 'DELETE', headers: { 'Authorization': `Bearer ${accessToken}` }
    });
    if (!res.ok) return showToast('Gagal menghapus akun admin.');
  }
  state.users = state.users.filter(x => String(x.id) !== String(id));
  renderAdminMainActiveTab();
  persistLocalState();
  showToast(`Akun ${u.full_name} dihapus.`);
};

// ---- ADMIN PAC / PR (NOTIFIKASI STATUS PENGAJUAN KE PC — TANPA BUAT EVENT) ----
function renderAdminPac() {
  if (!currentProfile) return;
  const myWil = currentProfile.wilayah?.nama || 'PAC Boyolangu';
  document.getElementById('pacDashTitle').textContent = `Dashboard ${myWil}`;

  const notifs = (state.notifications || []).filter(n =>
    n.target_role === 'admin_pac' && (!n.target_key || n.target_key === myWil)
  );
  const mySubs = state.admin_submissions.filter(s => !currentProfile.wilayah_id || s.wilayah_id === currentProfile.wilayah_id || s.wilayah_name === myWil);
  const notifHtml = [
    ...mySubs.map(s => `
      <div class="p-3 rounded-2xl border ${s.status === 'selesai' ? 'border-emerald-200 bg-emerald-50/70' : (s.status === 'revisi' || s.status === 'ditolak' ? 'border-rose-200 bg-rose-50/70' : 'border-amber-200 bg-amber-50/60')} space-y-1">
        <div class="flex items-center justify-between gap-2">
          <strong class="text-[#181b2c] truncate">${escapeHtml(s.title)}</strong>
          <span class="px-2 py-0.5 rounded-full bg-white text-[10px] font-extrabold uppercase shrink-0">${escapeHtml(s.status)}</span>
        </div>
        <div class="text-[11px] text-slate-600">${s.admin_reply ? `Catatan PC: "${escapeHtml(s.admin_reply)}"` : 'Menunggu tanggapan Admin Utama PC.'}</div>
        ${s.nomor_sk_sp ? `<div class="font-mono text-[10px] font-bold text-brand-700">No. SP: ${escapeHtml(s.nomor_sk_sp)}</div>` : ''}
      </div>
    `),
    ...notifs.map(n => `
      <div class="p-2.5 rounded-2xl border border-slate-200 bg-slate-50 space-y-0.5">
        <div class="flex justify-between text-[11px]"><strong>${escapeHtml(n.title)}</strong><span class="text-slate-400">${escapeHtml(n.created_at)}</span></div>
        <div class="text-[11px] text-slate-600">${escapeHtml(n.message)}</div>
      </div>
    `)
  ].join('');
  const pacNotifEl = document.getElementById('pacNotificationsList');
  if (pacNotifEl) pacNotifEl.innerHTML = notifHtml || '<div class="text-slate-400 py-4 text-center">Belum ada notifikasi dari PC.</div>';

  document.getElementById('pacSubmissionsList').innerHTML = mySubs.map(s => `
    <div class="p-2 rounded-lg bg-slate-50 border border-slate-200 flex justify-between items-center gap-2">
      <span class="truncate font-medium">${renderOrgBadge(s.organisasi)} <span class="ml-1">${escapeHtml(s.title)}</span> ${s.nomor_sk_sp ? `<span class="font-mono text-slate-500">(${escapeHtml(s.nomor_sk_sp)})</span>` : ''}</span>
      <span class="px-2 py-0.5 rounded bg-brand-50 text-brand-700 font-semibold shrink-0">${escapeHtml(s.status)}</span>
    </div>
  `).join('');

  renderNewsStudio({
    mountId: 'pacNewsStudioMount',
    role: currentProfile.role,
    currentUserId: currentProfile.id,
    currentUserName: currentProfile.full_name,
    state, isLiveMode, supabase,
    onDataChange: renderAll, showToast, openNewsPage: window.openNewsPage
  });

  renderPacMembersMonitor();
}

function renderPacMembersMonitor() {
  const box = document.getElementById('pacMembersMonitorList');
  if (!box || !currentProfile) return;
  const myWil = currentProfile.wilayah?.nama || 'PAC Boyolangu';
  const q = (document.getElementById('pacMemberSearch')?.value || '').toLowerCase();
  const stF = document.getElementById('pacMemberStatusFilter')?.value || 'all';
  const members = state.kaders.filter(k =>
    (k.pac_name === myWil || currentProfile.role === 'admin_main') &&
    (stF === 'all' || (k.status_anggota || 'aktif') === stF) &&
    ((k.full_name || '').toLowerCase().includes(q) || (k.nia || '').toLowerCase().includes(q))
  );
  box.innerHTML = members.map(k => {
    const isAktif = (k.status_anggota || 'aktif') !== 'non_aktif';
    return `
      <div class="p-3 rounded-2xl border border-slate-200 bg-white flex flex-col justify-between gap-2">
        <div class="flex items-center gap-2.5">
          ${k.photo_url ? `<img src="${escapeHtml(k.photo_url)}" alt="Foto" class="w-10 h-12 rounded-xl object-cover border border-slate-200 shrink-0" />` : `<div class="w-10 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-[9px] text-slate-400 shrink-0">FOTO</div>`}
          <div class="min-w-0">
            <div class="font-bold text-[#181b2c] truncate">${escapeHtml(k.full_name)}</div>
            <div class="text-[10px] font-mono text-slate-500 truncate">${escapeHtml(k.nia || '-')}</div>
            <div class="flex items-center gap-1 mt-0.5">${renderOrgBadge(k.organisasi)}<span class="text-[10px] text-slate-500">${escapeHtml(k.tingkatan || 'Ranting')}</span></div>
          </div>
        </div>
        <div class="flex items-center justify-between gap-1.5 pt-1.5 border-t border-slate-100">
          <button onclick="toggleKaderStatus(${k.id})" class="px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${isAktif ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${isAktif ? 'Aktif (Ubah)' : 'Non-Aktif (Ubah)'}</button>
          <button onclick="previewKtaModal(${k.id})" class="px-2.5 py-1 rounded-full bg-brand-600 text-white text-[10px] font-bold cursor-pointer">Cetak KTA</button>
        </div>
      </div>
    `;
  }).join('') || '<div class="col-span-full text-slate-400 text-center py-6">Belum ada anggota terdaftar di wilayah ini.</div>';
}

document.getElementById('pacSubmissionForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    organisasi: document.getElementById('subOrg').value || 'IPNU',
    wilayah_id: currentProfile?.wilayah_id || 3,
    wilayah_name: currentProfile?.wilayah?.nama || 'PAC Boyolangu',
    submission_type: readComboValue('subType', 'subTypeManual', 'Pengesahan SK/SP'),
    title: document.getElementById('subTitle').value.trim(),
    drive_url: document.getElementById('subDriveUrl').value.trim(),
    status: 'diajukan',
    created_at: new Date().toISOString().slice(0, 10)
  };
  if (isLiveMode) { const { data } = await supabase.from('admin_submissions').insert(payload).select('*').single(); if (data) state.admin_submissions.unshift(data); }
  else state.admin_submissions.unshift({ id: Date.now(), ...payload });
  e.target.reset(); renderAdminPac(); showToast('Pengajuan surat/SK dikirim ke PC!');
});

// ---- ADMIN EVENT (PANITIA) -> DELEGASI KE event-panel.js ----
function renderAdminEvent() {
  renderEventPanel({
    state,
    currentProfile,
    isLiveMode,
    supabase,
    showToast,
    onDataChange: renderAll,
    previewCertificateModal: window.previewCertificateModal,
    bulkPrintGraduatedCerts: window.bulkPrintGraduatedCerts,
    previewIdCardModal: window.previewIdCardModal,
    bulkPrintIdCards: window.bulkPrintIdCards,
    downloadExport: window.downloadExport,
    openAttendanceScanner: window.openAttendanceScanner,
    pushNotification,
    persistLocalState,
    onSaveNow: () => (isGasMode ? flushGasSave(false) : Promise.resolve({ ok: true })),
    onRequestRefresh: (silent = true) => silentPullFromGas(silent)
  });
}

window.previewIdCardModal = function (regId) {
  const r = state.registrations.find(x => x.id === regId);
  if (!r) return;
  const ev = state.events.find(e => e.id === r.event_id);
  const tpl = ev?.idcard_template || state.settings.idcard_template;
  const dim = getTemplateDimensions(tpl, 'idcard');
  const safeName = (r.full_name || 'peserta').replace(/[^a-zA-Z0-9_-]/g, '_');
  const printOpts = { showBg: true, showQr: true, showCode: true, width: 0 };

  document.getElementById('infoModalTitle').textContent = `Cetak QR & ID Card — ${r.full_name}`;
  const body = document.getElementById('infoModalBody');
  const paint = () => {
    body.innerHTML = `
      <div class="no-print p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-[11px]">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-bold text-[#181b2c]">Pilihan Cetak ID Card:</span>
          <span class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 font-mono font-bold text-[10px]">Kertas: ${dim.label}</span>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold"><input type="checkbox" data-po="showBg" ${printOpts.showBg ? 'checked' : ''} class="accent-brand-600" /> Tampilkan Latar / Desain</label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold"><input type="checkbox" data-po="showQr" ${printOpts.showQr ? 'checked' : ''} class="accent-brand-600" /> Tampilkan QR Absensi</label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold"><input type="checkbox" data-po="showCode" ${printOpts.showCode ? 'checked' : ''} class="accent-brand-600" /> Tampilkan Kode Tiket</label>
          <select data-po-width class="px-2.5 py-1 rounded-xl border border-slate-200 bg-white font-semibold">
            <option value="0" ${printOpts.width === 0 ? 'selected' : ''}>Resolusi Standar</option>
            <option value="540" ${printOpts.width === 540 ? 'selected' : ''}>Resolusi Tinggi / HD</option>
          </select>
        </div>
      </div>
      <div id="idCardPrintStage">${renderIdCardHtml(r, tpl, ev?.title, printOpts)}</div>
      <div class="no-print grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button type="button" data-dl-fmt="png" class="w-full py-2.5 px-4 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">Download PNG</button>
        <button type="button" data-dl-fmt="jpg" class="w-full py-2.5 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">Download JPG</button>
        <button type="button" onclick="printModalSheet()" class="w-full py-2.5 px-4 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Cetak / Simpan PDF</button>
      </div>
      <div class="no-print text-[10px] text-slate-500 text-center">Matikan <strong>Tampilkan Latar / Desain</strong> jika ingin mencetak teks &amp; QR ke kertas blangko ID Card yang sudah dicetak sebelumnya.</div>
    `;
    body.querySelectorAll('[data-po]').forEach(cb => cb.addEventListener('change', () => {
      printOpts[cb.dataset.po] = cb.checked;
      paint();
    }));
    body.querySelector('[data-po-width]')?.addEventListener('change', (e) => {
      printOpts.width = Number(e.target.value || 0);
    });
    body.querySelectorAll('[data-dl-fmt]').forEach(btn => btn.addEventListener('click', () => {
      const fmt = btn.dataset.dlFmt;
      window.downloadSheetAsPng('#idCardPrintStage .idcard-sheet', `IDCARD-${safeName}.${fmt}`, fmt, printOpts.width);
    }));
  };
  paint();
  document.getElementById('infoModal').classList.remove('hidden');
};

window.bulkPrintIdCards = function (eventId) {
  const ev = state.events.find(e => e.id === (eventId || currentProfile?.assigned_event_id || 1));
  const official = state.registrations.filter(r => (!ev || r.event_id === ev.id) && r.verification_status === 'verified');
  if (!official.length) return showToast('Belum ada peserta resmi tervalidasi untuk dicetak ID Card-nya.');
  const tpl = ev?.idcard_template || state.settings.idcard_template;
  document.getElementById('infoModalTitle').textContent = `Cetak Massal ID Card (${official.length} Peserta Resmi)`;
  document.getElementById('infoModalBody').innerHTML = `
    <div class="no-print p-3 rounded-xl bg-brand-50 text-brand-700 flex flex-wrap items-center justify-between gap-2">
      <span>Seluruh ID Card peserta resmi otomatis memuat QR Code unik masing-masing. Saat cetak/PDF, centang <strong>Grafis latar belakang</strong>.</span>
      <button type="button" onclick="printModalSheet()" class="px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold shrink-0 cursor-pointer">Print Semua ID Card</button>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
      ${official.map(r => renderIdCardHtml(r, tpl, ev?.title)).join('')}
    </div>
  `;
  document.getElementById('infoModal').classList.remove('hidden');
};

window.previewCertificateModal = function (regId) {
  const r = state.registrations.find(x => x.id === regId);
  if (!r) return;
  const ev = state.events.find(e => e.id === r.event_id);
  const tpl = ev?.certificate_template || state.settings.certificate_template;
  const dim = getTemplateDimensions(tpl, 'cert');
  const safeName = (r.full_name || 'peserta').replace(/[^a-zA-Z0-9_-]/g, '_');
  const printOpts = { showBg: true, showQr: true, showCode: true, width: dim.isLandscape ? 960 : 720 };

  document.getElementById('infoModalTitle').textContent = `Cetak E-Sertifikat — ${r.full_name}`;
  const body = document.getElementById('infoModalBody');
  const paint = () => {
    body.innerHTML = `
      <div class="no-print p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-[11px]">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-bold text-[#181b2c]">Pilihan Cetak Sertifikat:</span>
          <span class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 font-mono font-bold text-[10px]">Kertas: ${dim.label}</span>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold"><input type="checkbox" data-po="showBg" ${printOpts.showBg ? 'checked' : ''} class="accent-brand-600" /> Tampilkan Latar / Desain</label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold"><input type="checkbox" data-po="showQr" ${printOpts.showQr ? 'checked' : ''} class="accent-brand-600" /> Tampilkan QR Verifikasi</label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold"><input type="checkbox" data-po="showCode" ${printOpts.showCode ? 'checked' : ''} class="accent-brand-600" /> Tampilkan Nomor Sertifikat</label>
          <select data-po-width class="px-2.5 py-1 rounded-xl border border-slate-200 bg-white font-semibold">
            <option value="${dim.isLandscape ? 960 : 720}" ${printOpts.width === (dim.isLandscape ? 960 : 720) ? 'selected' : ''}>Resolusi Standar</option>
            <option value="${dim.isLandscape ? 1280 : 960}" ${printOpts.width === (dim.isLandscape ? 1280 : 960) ? 'selected' : ''}>Resolusi Ultra HD (Siap Cetak)</option>
          </select>
        </div>
      </div>
      <div id="certPrintStage">${renderCertificateHtml(r, tpl, ev?.title, printOpts)}</div>
      <div class="no-print grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button type="button" data-dl-fmt="png" class="w-full py-2.5 px-4 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">Download PNG</button>
        <button type="button" data-dl-fmt="jpg" class="w-full py-2.5 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">Download JPG</button>
        <button type="button" onclick="printModalSheet()" class="w-full py-2.5 px-4 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Cetak / Simpan PDF</button>
      </div>
      <div class="no-print text-[10px] text-slate-500 text-center">Matikan <strong>Tampilkan Latar / Desain</strong> untuk mode blangko polos (cetak nama &amp; nomor saja ke kertas sertifikat fisik). Untuk PDF pilih <strong>Landscape</strong> &amp; centang <strong>Background graphics</strong>.</div>
    `;
    body.querySelectorAll('[data-po]').forEach(cb => cb.addEventListener('change', () => {
      printOpts[cb.dataset.po] = cb.checked;
      paint();
    }));
    body.querySelector('[data-po-width]')?.addEventListener('change', (e) => {
      printOpts.width = Number(e.target.value || 960);
    });
    body.querySelectorAll('[data-dl-fmt]').forEach(btn => btn.addEventListener('click', () => {
      const fmt = btn.dataset.dlFmt;
      window.downloadSheetAsPng('#certPrintStage .cert-sheet', `SERTIFIKAT-${safeName}.${fmt}`, fmt, printOpts.width);
    }));
  };
  paint();
  document.getElementById('infoModal').classList.remove('hidden');
};

window.bulkPrintGraduatedCerts = function () {
  const grads = state.registrations.filter(r => r.certificate_code);
  if (!grads.length) return showToast('Belum ada peserta yang diterbitkan nomor sertifikatnya.');
  document.getElementById('infoModalTitle').textContent = `Cetak Masal (${grads.length} Sertifikat)`;
  document.getElementById('infoModalBody').innerHTML = `
    <div class="no-print p-3 rounded-xl bg-brand-50 text-brand-700 flex flex-wrap items-center justify-between gap-2">
      <span>Semua sertifikat otomatis terisi sesuai nama &amp; nomor masing-masing. Pilih <strong>Landscape</strong> &amp; centang <strong>Grafis latar belakang</strong> saat cetak/PDF.</span>
      <button type="button" onclick="printModalSheet()" class="px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold shrink-0 cursor-pointer">Print Semua</button>
    </div>
    <div class="space-y-4">
      ${grads.map(r => {
        const ev = state.events.find(e => e.id === r.event_id);
        const tpl = ev?.certificate_template || state.settings.certificate_template;
        return `<div class="page-break">${renderCertificateHtml(r, tpl, ev?.title)}</div>`;
      }).join('')}
    </div>
  `;
  document.getElementById('infoModal').classList.remove('hidden');
};

// ---- EXPORT & VERIFY ----
window.downloadExport = function (type) {
  if (isLiveMode && accessToken) {
    fetch(`/api/export-sheets?type=${type}`, { headers: { 'Authorization': `Bearer ${accessToken}` } })
      .then(r => r.blob()).then(blob => {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = `rekap-${type}-tulungagung.csv`; a.click();
      });
    return;
  }
  const rows = type === 'kaders'
    ? [['NIA', 'NIK', 'Nama', 'L/P', 'PAC', 'PR/PK', 'Jenjang', 'No WA', 'Kaos'], ...state.kaders.map(k => [k.nia || '', k.nik || '', k.full_name, k.gender || 'L', k.pac_name, k.pr_pk_name || '', k.jenjang_terakhir, k.phone_wa, k.shirt_size || ''])]
    : [['Nama', 'PAC', 'Metode', 'Bayar', 'Verifikasi', 'Sertifikat'], ...state.registrations.map(r => [r.full_name, r.pac_name, r.payment_method, r.payment_status, r.verification_status, r.certificate_code || ''])];
  const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = `rekap-${type}-tulungagung.csv`; a.click();
  showToast('File CSV siap dibuka di Excel atau Google Sheets!');
};

window.runPublicVerify = async function () {
  const code = document.getElementById('verifyCodeInput').value.trim();
  const box = document.getElementById('verifyResultBox');
  box.classList.remove('hidden');
  if (isLiveMode) {
    const { data } = await supabase.rpc('verify_certificate_or_nia', { p_code: code });
    if (data?.found) {
      box.className = 'p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs space-y-1';
      box.innerHTML = `<div class="font-bold">VALID (${escapeHtml(data.type.toUpperCase())})</div><div>Nama: ${escapeHtml(data.full_name)} (${escapeHtml(data.pac_name)})</div><div>Keterangan: ${escapeHtml(data.detail)}</div>`;
      return;
    }
  } else {
    const reg = state.registrations.find(r =>
      (r.certificate_code || '').toUpperCase() === code.toUpperCase() ||
      (r.order_id || '').toUpperCase() === code.toUpperCase() ||
      (r.ticket_qr_code || '').toUpperCase() === code.toUpperCase()
    );
    if (reg) {
      const isVerified = reg.verification_status === 'verified';
      box.className = 'p-4 rounded-2xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs space-y-2';
      box.innerHTML = `
        <div class="font-bold">VALID — ${reg.certificate_code ? 'E-SERTIFIKAT RESMI' : (isVerified ? 'PESERTA RESMI TERVERIFIKASI' : 'TAGIHAN / PENDAFTARAN EVENT')}</div>
        <div>Nama: <strong>${escapeHtml(reg.full_name)}</strong> (${escapeHtml(reg.pac_name)}) • Kegiatan: ${escapeHtml(reg.events?.title || '-')}</div>
        <div>Order ID: <span class="font-mono">${escapeHtml(reg.order_id || '-')}</span> • Status: <strong>${escapeHtml(reg.payment_status)}</strong></div>
        <div class="flex flex-wrap gap-2 pt-1">
          ${!isVerified ? `<button onclick="resumePaymentModal(${reg.id})" class="px-3.5 py-1.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer">Lanjutkan Pembayaran</button>` : ''}
          <button onclick="downloadRegNota(${reg.id})" class="px-3.5 py-1.5 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Download Nota</button>
          ${reg.certificate_code ? `<button onclick="previewCertificateModal(${reg.id})" class="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white font-bold cursor-pointer">Lihat / Download Sertifikat</button>` : ''}
        </div>
      `;
      return;
    }
    const kad = state.kaders.find(k => (k.nia || '').toUpperCase() === code.toUpperCase());
    if (kad) {
      box.className = 'p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs space-y-1';
      box.innerHTML = `<div class="font-bold">VALID — KTA KADER AKTIF</div><div>Nama: ${escapeHtml(kad.full_name)} (${escapeHtml(kad.pac_name)})</div><div>Jenjang: Alumni ${escapeHtml(kad.jenjang_terakhir)}</div>`;
      return;
    }
  }
  box.className = 'p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-xs';
  box.textContent = 'Data sertifikat atau NIA tidak ditemukan.';
};

document.getElementById('eventSearchInput').addEventListener('input', debounce(renderPublicEvents, 180));
document.getElementById('eventOrgFilter').addEventListener('change', renderPublicEvents);
document.getElementById('eventTypeFilter').addEventListener('change', renderPublicEvents);
document.getElementById('newsSearchInput').addEventListener('input', debounce(renderPublicNewsAndGuides, 180));
document.getElementById('newsOrgFilter').addEventListener('change', renderPublicNewsAndGuides);
document.getElementById('newsTagFilter').addEventListener('change', renderPublicNewsAndGuides);
document.getElementById('filterKaderSearch').addEventListener('input', debounce(() => { kaderPage = 1; renderAdminTabKaders(); }, 180));
document.getElementById('filterKaderPac').addEventListener('change', () => { kaderPage = 1; renderAdminTabKaders(); });
document.getElementById('filterKaderJenjang').addEventListener('change', () => { kaderPage = 1; renderAdminTabKaders(); });
document.getElementById('filterKaderOrg').addEventListener('change', () => { kaderPage = 1; renderAdminTabKaders(); });
document.getElementById('filterKaderStatus')?.addEventListener('change', () => { kaderPage = 1; renderAdminTabKaders(); });
document.getElementById('pacMemberSearch')?.addEventListener('input', debounce(renderPacMembersMonitor, 180));
document.getElementById('pacMemberStatusFilter')?.addEventListener('change', renderPacMembersMonitor);
document.getElementById('restoreJsonInput')?.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  try {
    const parsed = JSON.parse(await f.text());
    const merged = migrateAndMergeState(parsed);
    Object.assign(state, merged);
    persistLocalState();
    renderAll();
    showToast('Restore JSON berhasil dengan migrasi aman!');
  } catch {
    showToast('File JSON backup tidak valid.');
  }
  e.target.value = '';
});
document.getElementById('publicPacStatusFilter')?.addEventListener('change', renderPublicPacDirectory);
document.getElementById('regExtPhotoFile')?.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  try {
    const res = await compressFormalPhoto(f, 800, 280000);
    const dataUrl = typeof res === 'string' ? res : res.dataUrl;
    document.getElementById('regExtPhotoUrl').value = dataUrl;
    const prev = document.getElementById('regExtPhotoPreview');
    if (prev) prev.innerHTML = `<img src="${dataUrl}" alt="Foto Peserta" class="w-full h-full object-cover" />`;
    const info = document.getElementById('regExtPhotoInfo');
    if (info) info.textContent = 'Foto peserta siap dikirim.';
    showToast('Foto peserta siap dikirim!');
  } catch {
    showToast('Gagal memproses foto peserta.');
  }
  e.target.value = '';
});
['regRekomFile:regRekomUrl:Surat rekomendasi', 'regPrevCertFile:regPrevCertUrl:Sertifikat sebelumnya'].forEach((spec) => {
  const [fId, uId, lbl] = spec.split(':');
  document.getElementById(fId)?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      document.getElementById(uId).value = await compressImageToDataUrl(f, 1800, 0.92, 1500000);
      showToast(`${lbl} siap dikirim!`);
    } catch { showToast(`Gagal membaca file ${lbl.toLowerCase()}.`); }
    e.target.value = '';
  });
});
document.getElementById('adminWilayahFilterStatus')?.addEventListener('change', renderAdminTabWilayah);
document.getElementById('adminPacNonAktifDropdown')?.addEventListener('change', (e) => {
  if (e.target.value) {
    document.getElementById('adminWilayahFilterStatus').value = 'non_aktif';
    renderAdminTabWilayah();
  }
});

initApp();
