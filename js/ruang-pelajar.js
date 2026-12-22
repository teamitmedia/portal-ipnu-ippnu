import { QUIZ_CATEGORIES } from './demo-data.js?v=6.3.0';
import { escapeHtml, renderOrgBadge, compressImageToDataUrl, normalizeWaPhone, formatRp } from './renderers.js?v=6.3.0';

// ---- KALENDER STATE ----
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let calOrgFilter = 'all';
let selectedCalDate = '';

// ---- KUIS ASWAJA STATE ----
const MAX_QUIZ_PER_SESSION = 20;
const QUIZ_TIMER_SECONDS = 25;
let quizSession = null;
let quizTimerHandle = null;
let lastQuizQuestionIds = [];
let quizRankFilter = 'Semua';

// ---- PELAJAR MART STATE ----
let karyaSearch = '';
let karyaCat = 'all';
let karyaSort = 'newest'; // 'newest' | 'popular'
let activeKaryaModalId = null;

// ---- ADMIN EDITOR STATE ----
let editingQuizId = null;
let adminQuizCatFilter = 'Semua';
let adminQuizSearch = '';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function stopQuizTimer() {
  if (quizTimerHandle) {
    clearInterval(quizTimerHandle);
    quizTimerHandle = null;
  }
}

export function cleanupQuizTimer() {
  stopQuizTimer();
}

function fisherYatesShuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Pilih maksimal 20 soal acak tiap sesi — prioritaskan soal yang BELUM muncul di sesi sebelumnya agar selalu terasa segar */
function pickFreshQuizSet(pool, maxCount = MAX_QUIZ_PER_SESSION) {
  if (!pool.length) return [];
  const lastSet = new Set(lastQuizQuestionIds);
  const unseen = fisherYatesShuffle(pool.filter((q) => !lastSet.has(q.id)));
  const seen = fisherYatesShuffle(pool.filter((q) => lastSet.has(q.id)));
  const chosen = [...unseen, ...seen].slice(0, Math.min(maxCount, pool.length));
  // Acak urutan pilihan A-D di tiap soal sambil menjaga indeks jawaban benar tetap akurat
  return fisherYatesShuffle(chosen).map((q) => {
    const opts = Array.isArray(q.options) ? q.options : [];
    const pairs = opts.map((text, idx) => ({ text, isCorrect: idx === Number(q.answer) }));
    const shuffled = fisherYatesShuffle(pairs);
    return {
      ...q,
      options: shuffled.map((p) => p.text),
      answer: Math.max(0, shuffled.findIndex((p) => p.isCorrect))
    };
  });
}

function getAllCalendarItems(state) {
  const evItems = (state.events || [])
    .filter((e) => e && e.approval_status === 'approved' && e.start_date)
    .map((e) => ({
      id: `ev-${e.id}`,
      eventId: e.id,
      date: String(e.start_date).slice(0, 10),
      title: e.title || 'Kegiatan',
      org: e.organisasi || 'IPNU & IPPNU',
      category: e.event_type || 'Event',
      location: e.location || 'Tulungagung',
      organizer: e.organizer_name || 'PC Tulungagung',
      fee: e.fee || 0,
      source: 'event'
    }));

  const agItems = (state.calendar_agendas || [])
    .filter((a) => a && a.date)
    .map((a) => ({
      id: `ag-${a.id}`,
      date: String(a.date).slice(0, 10),
      title: a.title || 'Agenda',
      org: a.org || 'IPNU & IPPNU',
      category: a.category || 'Agenda',
      location: a.location || 'Tulungagung',
      organizer: 'Agenda Cabang',
      note: a.note || '',
      source: 'agenda'
    }));

  return [...evItems, ...agItems].sort((a, b) => a.date.localeCompare(b.date));
}

/** Kalender Agenda Bersama — tampil langsung di Landing Page */
export function renderLandingCalendar({ mountId = 'landingCalendarMount', state, openRegModal, openEventDetailModal }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  const redraw = () => renderLandingCalendar({ mountId, state, openRegModal, openEventDetailModal });

  const allItems = getAllCalendarItems(state).filter((it) =>
    calOrgFilter === 'all' || String(it.org || '').includes(calOrgFilter)
  );
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayIso = new Date().toISOString().slice(0, 10);
  const monthPrefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;

  const byDate = {};
  allItems.forEach((it) => {
    if (!byDate[it.date]) byDate[it.date] = [];
    byDate[it.date].push(it);
  });

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push('<div class="h-11 sm:h-16 rounded-xl bg-slate-50/40"></div>');
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
    const dayEvents = byDate[iso] || [];
    const isToday = iso === todayIso;
    const isSel = iso === selectedCalDate;
    const hasEvent = dayEvents.length > 0;
    cells.push(`
      <button type="button" data-cal-day="${iso}" class="h-11 sm:h-16 p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
        isSel
          ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
          : (isToday
            ? 'border-[#181b2c] bg-lime-50/80 text-[#181b2c]'
            : (hasEvent ? 'border-brand-200 bg-brand-50/45 text-[#181b2c] hover:border-brand-500' : 'border-slate-200/70 bg-white text-slate-700 hover:border-slate-300'))
      }">
        <div class="flex items-center justify-between gap-1">
          <span class="text-xs font-extrabold leading-none">${d}</span>
          ${hasEvent ? `<span class="w-2 h-2 rounded-full ${isSel ? 'bg-[#a3e635]' : (dayEvents[0].source === 'event' ? 'bg-emerald-500' : 'bg-brand-600')}"></span>` : ''}
        </div>
        ${hasEvent ? `<div class="hidden sm:block truncate text-[9px] font-bold ${isSel ? 'text-white/90' : 'text-brand-700'}">${escapeHtml(dayEvents[0].title)}</div>` : ''}
      </button>
    `);
  }

  const monthItems = allItems.filter((it) => it.date.startsWith(monthPrefix));
  const focusedItems = selectedCalDate ? (byDate[selectedCalDate] || []) : (monthItems.length ? monthItems : allItems.slice(0, 4));
  const listHeading = selectedCalDate
    ? `Agenda ${selectedCalDate}`
    : (monthItems.length ? `Jadwal ${MONTH_NAMES[calMonth]} ${calYear}` : 'Agenda Terdekat');

  mount.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div class="lg:col-span-7 porcelain-card rounded-[28px] p-4 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 sm:gap-2">
            <button type="button" data-cal-nav="-1" aria-label="Bulan sebelumnya" class="w-8 h-8 rounded-full border border-slate-200 bg-white hover:bg-[#181b2c] hover:text-white font-bold transition cursor-pointer">&larr;</button>
            <h3 class="font-display text-sm sm:text-base font-extrabold text-[#181b2c] min-w-[138px] text-center">${MONTH_NAMES[calMonth]} ${calYear}</h3>
            <button type="button" data-cal-nav="1" aria-label="Bulan berikutnya" class="w-8 h-8 rounded-full border border-slate-200 bg-white hover:bg-[#181b2c] hover:text-white font-bold transition cursor-pointer">&rarr;</button>
            <button type="button" data-cal-today class="px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer">Hari Ini</button>
          </div>
          <select data-cal-org aria-label="Filter organisasi kalender" class="px-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-bold text-[#181b2c]">
            <option value="all" ${calOrgFilter === 'all' ? 'selected' : ''}>Semua</option>
            <option value="IPNU" ${calOrgFilter === 'IPNU' ? 'selected' : ''}>IPNU</option>
            <option value="IPPNU" ${calOrgFilter === 'IPPNU' ? 'selected' : ''}>IPPNU</option>
          </select>
        </div>

        <div class="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-[10px] font-bold uppercase text-slate-400">
          <div>Min</div><div>Sen</div><div>Sel</div><div>Rab</div><div>Kam</div><div>Jum</div><div>Sab</div>
        </div>
        <div class="grid grid-cols-7 gap-1 sm:gap-1.5">${cells.join('')}</div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-500"></span> Event Pendaftaran</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-brand-600"></span> Agenda Organisasi</span>
          </div>
          <span class="text-[10px] text-slate-400">Klik tanggal untuk melihat detail</span>
        </div>
      </div>

      <div class="lg:col-span-5 porcelain-card rounded-[28px] p-5 sm:p-6 space-y-3.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">${escapeHtml(listHeading)}</h3>
          ${selectedCalDate ? `<button type="button" data-cal-clear class="px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer">Tampilkan Bulan</button>` : ''}
        </div>

        <div class="space-y-2.5 max-h-[360px] overflow-y-auto pr-1 text-xs">
          ${focusedItems.map((it) => `
            <div class="p-3.5 rounded-2xl border border-slate-200/90 bg-white space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-[11px] font-bold text-brand-700">${escapeHtml(it.date)}</span>
                ${renderOrgBadge(it.org)}
              </div>
              <div class="font-display text-sm font-extrabold text-[#181b2c] leading-snug">${escapeHtml(it.title)}</div>
              <div class="text-[11px] text-slate-500">${escapeHtml(it.category)} • ${escapeHtml(it.location)}</div>
              ${it.note ? `<div class="text-[11px] text-slate-600">${escapeHtml(it.note)}</div>` : ''}
              ${it.source === 'event' ? `
                <div class="flex gap-2 pt-1.5">
                  <button type="button" data-cal-detail="${it.eventId}" class="px-3 py-1.5 rounded-full border border-slate-200 text-[11px] font-bold hover:border-brand-500 cursor-pointer">Detail</button>
                  <button type="button" data-cal-reg="${it.eventId}" class="flex-1 py-1.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold cursor-pointer">Daftar • ${formatRp(it.fee)}</button>
                </div>
              ` : ''}
            </div>
          `).join('') || '<div class="py-8 text-center text-slate-400">Belum ada jadwal di tanggal ini.</div>'}
        </div>
      </div>
    </div>
  `;

  mount.querySelectorAll('[data-cal-nav]').forEach((b) => b.addEventListener('click', () => {
    calMonth += Number(b.dataset.calNav);
    if (calMonth < 0) { calMonth = 11; calYear--; }
    if (calMonth > 11) { calMonth = 0; calYear++; }
    selectedCalDate = '';
    redraw();
  }));
  mount.querySelector('[data-cal-today]')?.addEventListener('click', () => {
    const n = new Date();
    calYear = n.getFullYear();
    calMonth = n.getMonth();
    selectedCalDate = '';
    redraw();
  });
  mount.querySelector('[data-cal-org]')?.addEventListener('change', (e) => {
    calOrgFilter = e.target.value;
    redraw();
  });
  mount.querySelectorAll('[data-cal-day]').forEach((b) => b.addEventListener('click', () => {
    selectedCalDate = selectedCalDate === b.dataset.calDay ? '' : b.dataset.calDay;
    redraw();
  }));
  mount.querySelector('[data-cal-clear]')?.addEventListener('click', () => {
    selectedCalDate = '';
    redraw();
  });
  mount.querySelectorAll('[data-cal-detail]').forEach((b) => b.addEventListener('click', () => openEventDetailModal?.(Number(b.dataset.calDetail))));
  mount.querySelectorAll('[data-cal-reg]').forEach((b) => b.addEventListener('click', () => openRegModal?.(Number(b.dataset.calReg))));
}

/* ============================================================================
 * 1. HALAMAN KHUSUS KUIS ASWAJA (TERPISAH — ACAK MAKS 20 SOAL, TIMER & STREAK)
 * ============================================================================ */
export function renderKuisAswajaPage({ mountId = 'kuisAswajaMount', state, currentProfile, onSave, showToast }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  stopQuizTimer();

  const redraw = () => renderKuisAswajaPage({ mountId, state, currentProfile, onSave, showToast });
  const allQ = (state.quiz_questions || []).filter(Boolean);
  const categoriesInBank = Array.from(new Set(allQ.map((q) => q.paket || 'Umum')));
  const scoresAll = [...(state.quiz_scores || [])].sort((a, b) => (b.score - a.score) || ((b.max_streak || 0) - (a.max_streak || 0)) || (b.correct - a.correct));
  const shownScores = (quizRankFilter === 'Semua' ? scoresAll : scoresAll.filter((s) => s.paket === quizRankFilter)).slice(0, 10);

  let mainStageHtml = '';

  if (!quizSession) {
    // ---- LOBI KUIS ----
    mainStageHtml = `
      <form data-quiz-start class="porcelain-card rounded-[30px] p-6 sm:p-7 space-y-5 text-xs">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1">
            <h2 class="font-display text-xl font-extrabold text-[#181b2c]">Mulai Sesi Kuis Baru</h2>
            <p class="text-slate-500 leading-relaxed">Sistem mengambil maksimal <strong>${MAX_QUIZ_PER_SESSION} soal acak</strong> dari <strong>${allQ.length} bank soal</strong> (urutan soal &amp; opsi A–D diacak setiap sesi agar tidak monoton).</p>
          </div>
          <span class="px-3 py-1 rounded-full bg-brand-50 text-brand-700 font-bold shrink-0">Bank: ${allQ.length} Soal</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block font-bold text-slate-700 mb-1">Nama Peserta *</label>
            <input name="q_name" type="text" required value="${escapeHtml(currentProfile?.full_name || '')}" placeholder="Nama lengkap" class="w-full px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white" />
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-1">Asal PAC / Sekolah / Instansi</label>
            <input name="q_pac" type="text" value="${escapeHtml(currentProfile?.wilayah?.nama || '')}" placeholder="Contoh: PAC Boyolangu / MAN 2" class="w-full px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white" />
          </div>
        </div>

        <div class="space-y-2">
          <label class="block font-bold text-slate-700">Pilih Cakupan Soal</label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label class="p-3.5 rounded-2xl border-2 border-brand-200 bg-brand-50/45 hover:border-brand-600 cursor-pointer flex items-start gap-3">
              <input type="radio" name="q_paket" value="Semua Kategori" checked class="mt-1 accent-brand-600" />
              <div class="min-w-0">
                <div class="font-display text-sm font-extrabold text-[#181b2c]">Campuran Semua Kategori</div>
                <div class="text-[11px] text-slate-500 mt-0.5">Hingga ${Math.min(MAX_QUIZ_PER_SESSION, allQ.length)} soal acak lintas semua materi NU, Aswaja, IPNU &amp; IPPNU.</div>
              </div>
            </label>
            <label class="p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-brand-500 cursor-pointer flex items-start gap-3">
              <input type="radio" name="q_paket" value="__by_cat__" class="mt-1 accent-brand-600" />
              <div class="flex-1 min-w-0 space-y-1.5">
                <div class="font-display text-sm font-extrabold text-[#181b2c]">Fokus Satu Kategori</div>
                <select name="q_single_cat" class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-[#181b2c]">
                  ${categoriesInBank.map((c) => {
                    const cnt = allQ.filter((q) => (q.paket || 'Umum') === c).length;
                    return `<option value="${escapeHtml(c)}">${escapeHtml(c)} (${cnt} soal)</option>`;
                  }).join('')}
                </select>
              </div>
            </label>
          </div>
        </div>

        <div class="space-y-2">
          <label class="block font-bold text-slate-700">Mode Tantangan</label>
          <div class="grid grid-cols-2 gap-2.5">
            <label class="p-3 rounded-2xl border border-slate-200 bg-white hover:border-brand-500 cursor-pointer flex items-center gap-2.5">
              <input type="radio" name="q_mode" value="timed" checked class="accent-brand-600" />
              <div>
                <div class="font-bold text-[#181b2c]">Mode Tantangan (${QUIZ_TIMER_SECONDS} dtk/soal)</div>
                <div class="text-[10px] text-slate-500">Hitung mundur + bonus skor beruntun</div>
              </div>
            </label>
            <label class="p-3 rounded-2xl border border-slate-200 bg-white hover:border-brand-500 cursor-pointer flex items-center gap-2.5">
              <input type="radio" name="q_mode" value="relaxed" class="accent-brand-600" />
              <div>
                <div class="font-bold text-[#181b2c]">Mode Belajar Santai</div>
                <div class="text-[10px] text-slate-500">Tanpa batas waktu, fokus pahami materi</div>
              </div>
            </label>
          </div>
        </div>

        <button type="submit" class="w-full sm:w-auto px-8 py-3.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold shadow-[0_12px_24px_-8px_rgba(99,56,246,0.45)] transition cursor-pointer">Mulai Tantangan Kuis &rarr;</button>
      </form>
    `;
  } else if (quizSession.finished) {
    // ---- HASIL & EVALUASI LENGKAP ----
    const total = Math.max(1, quizSession.list.length);
    const pct = Math.round((quizSession.correct / total) * 100);
    const rankMeta = pct >= 90
      ? ['Calon Instruktur Utama', 'bg-emerald-100 text-emerald-800']
      : (pct >= 75
        ? ['Kader Militan Aswaja', 'bg-brand-100 text-brand-700']
        : (pct >= 55
          ? ['Pelajar NU Aktif', 'bg-sky-100 text-sky-800']
          : ['Semangat Belajar', 'bg-amber-100 text-amber-800']));

    mainStageHtml = `
      <div class="space-y-4">
        <div class="porcelain-card rounded-[30px] p-6 sm:p-8 text-center space-y-4">
          <span class="inline-block px-3.5 py-1 rounded-full font-bold text-xs ${rankMeta[1]}">${rankMeta[0]}</span>
          <div class="font-display text-5xl sm:text-6xl font-extrabold text-brand-600">${pct}<span class="text-xl text-slate-400">/100</span></div>
          <div class="space-y-1">
            <div class="font-display text-base font-extrabold text-[#181b2c]">${escapeHtml(quizSession.name)}</div>
            <div class="text-xs text-slate-500">${escapeHtml(quizSession.pac)} • ${escapeHtml(quizSession.paket)}</div>
          </div>
          <div class="grid grid-cols-3 gap-2.5 max-w-md mx-auto pt-1 text-xs">
            <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
              <div class="font-display text-lg font-extrabold text-emerald-700">${quizSession.correct}/${total}</div>
              <div class="text-[10px] text-emerald-700 font-semibold">Jawaban Benar</div>
            </div>
            <div class="p-3 rounded-2xl bg-brand-50 border border-brand-200">
              <div class="font-display text-lg font-extrabold text-brand-700">${quizSession.maxStreak}×</div>
              <div class="text-[10px] text-brand-700 font-semibold">Rekor Beruntun</div>
            </div>
            <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <div class="font-display text-lg font-extrabold text-[#181b2c]">${quizSession.points}</div>
              <div class="text-[10px] text-slate-500 font-semibold">Total Poin</div>
            </div>
          </div>
          <div class="flex flex-wrap justify-center gap-2.5 pt-2">
            <button type="button" data-quiz-replay class="px-6 py-2.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer">Main Lagi (Soal Acak Baru)</button>
            <button type="button" data-quiz-reset class="px-5 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[#181b2c] text-xs font-bold cursor-pointer">Ganti Kategori / Mode</button>
            <button type="button" data-quiz-open-nupedia class="px-5 py-2.5 rounded-full bg-[#181b2c] text-[#a3e635] text-xs font-bold cursor-pointer">Pelajari di NUPEDIA &rarr;</button>
          </div>
        </div>

        <!-- Rekap Evaluasi Jawaban -->
        <div class="porcelain-card rounded-[28px] p-5 sm:p-6 space-y-3 text-xs">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">Rekap Evaluasi Jawaban (${total} Soal)</h3>
          <div class="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            ${(quizSession.history || []).map((h, i) => `
              <div class="p-3.5 rounded-2xl border ${h.isRight ? 'border-emerald-200 bg-emerald-50/45' : 'border-rose-200 bg-rose-50/45'} space-y-1">
                <div class="flex items-start justify-between gap-2">
                  <div class="font-bold text-[#181b2c]">${i + 1}. ${escapeHtml(h.question)}</div>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${h.isRight ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}">${h.isRight ? 'Benar' : (h.timedOut ? 'Waktu Habis' : 'Salah')}</span>
                </div>
                <div class="text-[11px] text-slate-600">
                  Jawaban benar: <strong class="text-emerald-800">${escapeHtml(h.correctText)}</strong>
                  ${!h.isRight && !h.timedOut ? ` • Pilihanmu: <span class="text-rose-700">${escapeHtml(h.chosenText)}</span>` : ''}
                </div>
                ${h.explanation ? `<div class="text-[11px] text-slate-500 leading-relaxed">${escapeHtml(h.explanation)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  } else {
    // ---- SOAL AKTIF ----
    const q = quizSession.list[quizSession.idx];
    const total = quizSession.list.length;
    const prog = Math.round(((quizSession.idx + (quizSession.answered ? 1 : 0)) / Math.max(1, total)) * 100);
    const timePct = Math.max(0, Math.round((quizSession.timeLeft / QUIZ_TIMER_SECONDS) * 100));

    mainStageHtml = `
      <div class="porcelain-card rounded-[30px] p-5 sm:p-7 space-y-4 text-xs">
        <!-- Status Bar -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-3 py-1 rounded-full bg-[#181b2c] text-[#a3e635] font-mono font-bold">Soal ${quizSession.idx + 1} / ${total}</span>
            <span class="px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 font-bold">${escapeHtml(q.paket || 'Aswaja')}</span>
          </div>
          <div class="flex items-center gap-2">
            ${quizSession.streak >= 2 ? `<span class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-extrabold">${quizSession.streak}× Beruntun</span>` : ''}
            <span class="px-2.5 py-1 rounded-full bg-slate-100 text-[#181b2c] font-bold">Poin: ${quizSession.points}</span>
            ${quizSession.timed ? `<span data-quiz-timer-badge class="px-3 py-1 rounded-full font-mono font-extrabold ${quizSession.timeLeft <= 7 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'}">${quizSession.timeLeft} dtk</span>` : ''}
          </div>
        </div>

        <!-- Bar Progress & Timer -->
        <div class="space-y-1">
          <div class="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div class="h-full rounded-full bg-brand-600 transition-all duration-300" style="width:${prog}%;"></div>
          </div>
          ${quizSession.timed ? `
            <div class="w-full h-1 rounded-full bg-slate-100 overflow-hidden">
              <div data-quiz-timer-bar class="h-full rounded-full transition-all duration-700 ${quizSession.timeLeft <= 7 ? 'bg-rose-500' : 'bg-[#a3e635]'}" style="width:${timePct}%;"></div>
            </div>
          ` : ''}
        </div>

        <!-- Pertanyaan -->
        <h3 class="font-display text-base sm:text-xl font-extrabold text-[#181b2c] leading-snug pt-1">${escapeHtml(q.question)}</h3>

        <!-- Pilihan A-D -->
        <div class="space-y-2.5">
          ${(q.options || []).map((opt, idx) => {
            let cls = 'border-slate-200 bg-white hover:border-brand-600 hover:bg-brand-50/30';
            let badgeCls = 'bg-slate-100 text-[#181b2c]';
            if (quizSession.answered) {
              if (idx === Number(q.answer)) {
                cls = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-bold';
                badgeCls = 'bg-emerald-600 text-white';
              } else if (idx === quizSession.selectedOpt) {
                cls = 'border-rose-400 bg-rose-50 text-rose-800';
                badgeCls = 'bg-rose-500 text-white';
              } else {
                cls = 'border-slate-100 bg-slate-50 opacity-55';
              }
            }
            return `
              <button type="button" data-quiz-opt="${idx}" ${quizSession.answered ? 'disabled' : ''} class="w-full text-left px-4 py-3.5 rounded-2xl border transition flex items-center gap-3 cursor-pointer ${cls}">
                <span class="w-7 h-7 rounded-full font-display font-extrabold flex items-center justify-center shrink-0 ${badgeCls}">${String.fromCharCode(65 + idx)}</span>
                <span class="leading-snug">${escapeHtml(opt)}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${quizSession.answered ? `
          <div class="p-4 rounded-2xl ${quizSession.selectedOpt === Number(q.answer) ? 'bg-emerald-50 border border-emerald-200 text-emerald-950' : 'bg-amber-50 border border-amber-200 text-amber-950'} space-y-1">
            <div class="font-bold">
              ${quizSession.selectedOpt === Number(q.answer)
                ? 'Tepat sekali!'
                : (quizSession.timedOut ? 'Waktu habis!' : 'Belum tepat — simak pembahasannya:')}
            </div>
            <div class="leading-relaxed text-slate-700">${escapeHtml(q.explanation || 'Terus pelajari khazanah Aswaja di NUPEDIA.')}</div>
          </div>
          <div class="flex items-center justify-between gap-2 pt-1">
            <button type="button" data-quiz-abort class="px-4 py-2 rounded-full bg-slate-100 text-slate-600 font-bold cursor-pointer">Keluar Sesi</button>
            <button type="button" data-quiz-next class="px-6 py-2.5 rounded-full bg-[#181b2c] hover:bg-brand-600 text-[#a3e635] hover:text-white font-bold transition cursor-pointer">
              ${quizSession.idx + 1 < total ? 'Soal Berikutnya →' : 'Lihat Hasil & Rekap →'}
            </button>
          </div>
        ` : `
          <div class="flex justify-end pt-1">
            <button type="button" data-quiz-abort class="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer">Batalkan Sesi</button>
          </div>
        `}
      </div>
    `;
  }

  mount.innerHTML = `
    <div class="space-y-6">
      <div class="navy-surface rounded-[30px] p-6 sm:p-8 text-white flex flex-wrap items-center justify-between gap-4 relative overflow-hidden">
        <div class="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-[#a3e635]/15 blur-3xl pointer-events-none" aria-hidden="true"></div>
        <div class="space-y-1.5 max-w-2xl relative z-10">
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">Kuis &amp; Tantangan <span class="text-[#a3e635]">Aswaja</span></h1>
          <p class="text-xs sm:text-sm text-white/75 leading-relaxed">Uji wawasan Sejarah NU, Aswaja, Ke-IPNU-IPPNU-an, dan persiapan kaderisasi. Tiap sesi mengambil maksimal ${MAX_QUIZ_PER_SESSION} soal acak berbeda!</p>
        </div>
        <div class="flex items-center gap-2 relative z-10 text-xs">
          <button type="button" onclick="navigateTo('public')" class="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer">&larr; Beranda</button>
          <button type="button" onclick="openNupediaItem(null)" class="px-4 py-2.5 rounded-full bg-[#a3e635] text-[#181b2c] font-extrabold cursor-pointer">Baca NUPEDIA</button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-8">${mainStageHtml}</div>

        <!-- Papan Skor Tertinggi -->
        <div class="lg:col-span-4 porcelain-card rounded-[28px] p-5 space-y-3.5 text-xs">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-display text-sm font-extrabold text-[#181b2c]">Papan Skor Tertinggi</h3>
            <select data-rank-filter class="px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-[11px] font-semibold">
              <option value="Semua" ${quizRankFilter === 'Semua' ? 'selected' : ''}>Semua</option>
              <option value="Semua Kategori" ${quizRankFilter === 'Semua Kategori' ? 'selected' : ''}>Campuran</option>
              ${categoriesInBank.map((c) => `<option value="${escapeHtml(c)}" ${quizRankFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
            </select>
          </div>
          <div class="space-y-2">
            ${shownScores.map((s, idx) => `
              <div class="p-2.5 rounded-2xl border border-slate-200 bg-white flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="w-7 h-7 rounded-full font-display font-extrabold flex items-center justify-center shrink-0 ${idx === 0 ? 'bg-[#a3e635] text-[#181b2c]' : (idx === 1 ? 'bg-[#181b2c] text-white' : 'bg-slate-100 text-slate-700')}">${idx + 1}</span>
                  <div class="min-w-0">
                    <div class="font-bold text-[#181b2c] truncate">${escapeHtml(s.name)}</div>
                    <div class="text-[10px] text-slate-400 truncate">${escapeHtml(s.pac || 'Tulungagung')} • ${escapeHtml(s.paket || 'Campuran')}</div>
                  </div>
                </div>
                <div class="text-right shrink-0">
                  <div class="font-display text-base font-extrabold text-brand-700 leading-none">${s.score}</div>
                  <div class="text-[9px] text-slate-400">${s.correct}/${s.total || MAX_QUIZ_PER_SESSION}</div>
                </div>
              </div>
            `).join('') || '<div class="text-slate-400 text-center py-6">Belum ada skor di kategori ini.</div>'}
          </div>
        </div>
      </div>
    </div>
  `;

  // Start countdown timer jika sesi aktif + timed + belum dijawab
  if (quizSession && !quizSession.finished && !quizSession.answered && quizSession.timed) {
    quizTimerHandle = setInterval(() => {
      if (!quizSession || quizSession.answered || quizSession.finished) {
        stopQuizTimer();
        return;
      }
      quizSession.timeLeft = Math.max(0, quizSession.timeLeft - 1);
      const badge = mount.querySelector('[data-quiz-timer-badge]');
      const bar = mount.querySelector('[data-quiz-timer-bar]');
      if (badge) {
        badge.textContent = `${quizSession.timeLeft} dtk`;
        badge.className = `px-3 py-1 rounded-full font-mono font-extrabold ${quizSession.timeLeft <= 7 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`;
      }
      if (bar) {
        bar.style.width = `${Math.max(0, Math.round((quizSession.timeLeft / QUIZ_TIMER_SECONDS) * 100))}%`;
        bar.className = `h-full rounded-full transition-all duration-700 ${quizSession.timeLeft <= 7 ? 'bg-rose-500' : 'bg-[#a3e635]'}`;
      }
      if (quizSession.timeLeft <= 0) {
        stopQuizTimer();
        const curQ = quizSession.list[quizSession.idx];
        quizSession.answered = true;
        quizSession.timedOut = true;
        quizSession.selectedOpt = -1;
        quizSession.streak = 0;
        quizSession.history.push({
          question: curQ.question,
          correctText: (curQ.options || [])[Number(curQ.answer)] || '-',
          chosenText: '-',
          explanation: curQ.explanation || '',
          isRight: false,
          timedOut: true
        });
        redraw();
      }
    }, 1000);
  }

  const startNewSession = ({ name, pac, paket, timed }) => {
    const pool = paket === 'Semua Kategori' ? allQ : allQ.filter((q) => (q.paket || 'Umum') === paket);
    if (!pool.length) return showToast('Belum ada soal di kategori ini.');
    const list = pickFreshQuizSet(pool, MAX_QUIZ_PER_SESSION);
    lastQuizQuestionIds = list.map((q) => q.id);
    quizSession = {
      name, pac, paket, timed,
      list,
      idx: 0,
      correct: 0,
      streak: 0,
      maxStreak: 0,
      points: 0,
      answered: false,
      timedOut: false,
      selectedOpt: -1,
      timeLeft: QUIZ_TIMER_SECONDS,
      history: [],
      finished: false
    };
    redraw();
  };

  mount.querySelector('[data-rank-filter]')?.addEventListener('change', (e) => {
    quizRankFilter = e.target.value;
    redraw();
  });

  mount.querySelector('[data-quiz-start]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const rawPaket = f.elements.q_paket.value;
    const paket = rawPaket === '__by_cat__' ? (f.elements.q_single_cat?.value || 'Semua Kategori') : 'Semua Kategori';
    startNewSession({
      name: f.elements.q_name.value.trim() || 'Pelajar NU',
      pac: f.elements.q_pac.value.trim() || 'Tulungagung',
      paket,
      timed: f.elements.q_mode.value === 'timed'
    });
  });

  mount.querySelectorAll('[data-quiz-opt]').forEach((b) => b.addEventListener('click', () => {
    if (!quizSession || quizSession.answered) return;
    stopQuizTimer();
    const choice = Number(b.dataset.quizOpt);
    const curQ = quizSession.list[quizSession.idx];
    const isRight = choice === Number(curQ.answer);
    quizSession.answered = true;
    quizSession.timedOut = false;
    quizSession.selectedOpt = choice;
    if (isRight) {
      quizSession.correct++;
      quizSession.streak++;
      quizSession.maxStreak = Math.max(quizSession.maxStreak, quizSession.streak);
      const speedBonus = quizSession.timed ? Math.round(quizSession.timeLeft * 2) : 0;
      const streakBonus = quizSession.streak >= 3 ? 25 : 0;
      quizSession.points += 100 + speedBonus + streakBonus;
    } else {
      quizSession.streak = 0;
    }
    quizSession.history.push({
      question: curQ.question,
      correctText: (curQ.options || [])[Number(curQ.answer)] || '-',
      chosenText: (curQ.options || [])[choice] || '-',
      explanation: curQ.explanation || '',
      isRight,
      timedOut: false
    });
    redraw();
  }));

  mount.querySelector('[data-quiz-next]')?.addEventListener('click', () => {
    if (!quizSession) return;
    if (quizSession.idx + 1 < quizSession.list.length) {
      quizSession.idx++;
      quizSession.answered = false;
      quizSession.timedOut = false;
      quizSession.selectedOpt = -1;
      quizSession.timeLeft = QUIZ_TIMER_SECONDS;
    } else {
      quizSession.finished = true;
      const score = Math.round((quizSession.correct / Math.max(1, quizSession.list.length)) * 100);
      if (!Array.isArray(state.quiz_scores)) state.quiz_scores = [];
      state.quiz_scores.unshift({
        id: Date.now(),
        name: quizSession.name,
        pac: quizSession.pac,
        paket: quizSession.paket,
        score,
        points: quizSession.points,
        max_streak: quizSession.maxStreak,
        correct: quizSession.correct,
        total: quizSession.list.length,
        date: new Date().toISOString().slice(0, 10)
      });
      state.quiz_scores = state.quiz_scores.slice(0, 50);
      onSave?.();
      showToast(`Sesi selesai! Skor ${score}/100 tersimpan ke papan peringkat.`);
    }
    redraw();
  });

  mount.querySelector('[data-quiz-replay]')?.addEventListener('click', () => {
    if (!quizSession) return;
    startNewSession({
      name: quizSession.name,
      pac: quizSession.pac,
      paket: quizSession.paket,
      timed: quizSession.timed
    });
  });
  mount.querySelector('[data-quiz-reset]')?.addEventListener('click', () => { stopQuizTimer(); quizSession = null; redraw(); });
  mount.querySelector('[data-quiz-abort]')?.addEventListener('click', () => { stopQuizTimer(); quizSession = null; redraw(); });
  mount.querySelector('[data-quiz-open-nupedia]')?.addEventListener('click', () => { window.openNupediaItem?.(null); });
}

/* ============================================================================
 * 2. HALAMAN KHUSUS PELAJAR MART & ETALASE KARYA (DESAIN EDITORIAL KREATIF)
 * ============================================================================ */
export function renderPelajarMartPage({
  mountId = 'pelajarMartMount',
  state,
  currentProfile,
  onSave,
  showToast,
  onRequireLogin
}) {
  const mount = document.getElementById(mountId);
  if (!mount) return;

  const redraw = () => renderPelajarMartPage({ mountId, state, currentProfile, onSave, showToast, onRequireLogin });
  const isLoggedIn = Boolean(currentProfile);
  const approved = (state.pelajar_works || []).filter((w) => w && (w.status || 'approved') === 'approved');
  const cats = ['all', 'UMKM & Produk', 'Kuliner Kader', 'Desain & Media', 'Karya Tulis & Esai', 'Jasa Kreatif'];

  const filtered = approved
    .filter((w) =>
      (karyaCat === 'all' || w.category === karyaCat) &&
      (!karyaSearch || `${w.title} ${w.creator_name} ${w.pac_name} ${w.description}`.toLowerCase().includes(karyaSearch.toLowerCase()))
    )
    .sort((a, b) => (karyaSort === 'popular'
      ? Number(b.likes || 0) - Number(a.likes || 0)
      : Number(b.id || 0) - Number(a.id || 0)));

  // Karya Pilihan (paling banyak diapresiasi) untuk Editorial Spotlight
  const spotlight = [...approved].sort((a, b) => Number(b.likes || 0) - Number(a.likes || 0))[0] || null;
  const uniqueCreators = new Set(approved.map((w) => String(w.creator_name || '').toLowerCase())).size;

  const creatorInitials = (name) => {
    const clean = String(name || 'NU').replace(/^(Rekanita|Rekan)\s+/i, '').trim().split(/\s+/);
    return ((clean[0]?.[0] || '') + (clean[1]?.[0] || '')).toUpperCase() || 'NU';
  };

  const modalItem = activeKaryaModalId ? approved.find((w) => Number(w.id) === Number(activeKaryaModalId)) : null;

  mount.innerHTML = `
    <div class="space-y-6">
      <!-- Creative Editorial Showcase Hero -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div class="lg:col-span-7 navy-surface rounded-[32px] p-6 sm:p-8 text-white flex flex-col justify-between gap-6 relative overflow-hidden">
          <div class="absolute -bottom-16 -right-12 w-56 h-56 rounded-full bg-brand-600/35 blur-3xl pointer-events-none" aria-hidden="true"></div>
          <div class="absolute top-6 right-8 w-20 h-20 rounded-full border border-[#a3e635]/20 pointer-events-none" aria-hidden="true"></div>
          <div class="space-y-3 relative z-10">
            <div class="flex items-center justify-between gap-2">
              <span class="px-3 py-1 rounded-full bg-white/10 text-[#a3e635] text-[11px] font-bold">Etalase Kreatif Pelajar NU</span>
              <button type="button" onclick="navigateTo('public')" class="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer">&larr; Beranda</button>
            </div>
            <h1 class="font-display text-2xl sm:text-4xl font-extrabold leading-[1.12]">
              Pelajar Mart &amp; <span class="text-[#a3e635]">Ruang Karya</span> Tulungagung
            </h1>
            <p class="text-xs sm:text-sm text-white/75 leading-relaxed max-w-xl">
              Dukung kemandirian ekonomi dan kreativitas pelajar NU — mulai dari konveksi jas, kuliner kader, desain kreatif, hingga karya tulis &amp; buku.
            </p>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/10 relative z-10">
            <div class="flex items-center gap-5 text-xs">
              <div><div class="font-display text-xl font-extrabold text-[#a3e635]">${approved.length}</div><div class="text-white/60 text-[11px]">Karya &amp; Produk</div></div>
              <div><div class="font-display text-xl font-extrabold text-white">${uniqueCreators}</div><div class="text-white/60 text-[11px]">Kreator Kader</div></div>
            </div>
            ${isLoggedIn
              ? `<button type="button" data-toggle-karya-form class="px-5 py-2.5 rounded-full bg-[#a3e635] hover:bg-lime-300 text-[#181b2c] text-xs font-extrabold shadow-md cursor-pointer">+ Pajang Karya / Produk</button>`
              : `<button type="button" data-karya-login-req class="px-5 py-2.5 rounded-full bg-[#a3e635] hover:bg-lime-300 text-[#181b2c] text-xs font-extrabold shadow-md cursor-pointer">Masuk untuk Ajukan Karya</button>`}
          </div>
        </div>

        <!-- Spotlight Karya Pilihan -->
        ${spotlight ? `
          <div data-open-karya="${spotlight.id}" class="lg:col-span-5 porcelain-card porcelain-card-interactive rounded-[32px] overflow-hidden flex flex-col justify-between cursor-pointer group">
            <div class="relative h-52 lg:h-56 bg-[#181b2c] overflow-hidden">
              <img src="${escapeHtml(spotlight.image_url || './assets/slide-lakmud.svg')}" alt="${escapeHtml(spotlight.title)}" class="w-full h-full object-cover transition duration-500 group-hover:scale-105" />
              <div class="absolute inset-0 bg-gradient-to-t from-[#181b2c]/90 via-[#181b2c]/25 to-transparent"></div>
              <span class="absolute top-4 left-4 px-3 py-1 rounded-full bg-[#a3e635] text-[#181b2c] text-[10px] font-extrabold uppercase tracking-wider">Karya Sorotan</span>
              <span class="absolute top-4 right-4 px-2.5 py-1 rounded-full bg-white/90 text-rose-600 text-[11px] font-extrabold">♥ ${Number(spotlight.likes || 0)}</span>
              <div class="absolute bottom-4 inset-x-4 text-white space-y-1">
                <div class="text-[10px] font-bold text-[#a3e635] uppercase">${escapeHtml(spotlight.category)}</div>
                <h2 class="font-display text-lg font-extrabold leading-snug line-clamp-2">${escapeHtml(spotlight.title)}</h2>
              </div>
            </div>
            <div class="p-4 sm:p-5 flex items-center justify-between gap-3 text-xs bg-white">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-9 h-9 rounded-full bg-brand-50 text-brand-700 font-display font-extrabold flex items-center justify-center shrink-0">${escapeHtml(creatorInitials(spotlight.creator_name))}</div>
                <div class="min-w-0">
                  <div class="font-bold text-[#181b2c] truncate">${escapeHtml(spotlight.creator_name)}</div>
                  <div class="text-[11px] text-slate-500 truncate">${escapeHtml(spotlight.pac_name)}</div>
                </div>
              </div>
              <span class="px-3 py-1.5 rounded-full bg-brand-600 text-white font-bold shrink-0">${escapeHtml(spotlight.price_label || 'Lihat')}</span>
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Form Ajukan Karya (Hanya Tampil Jika Sudah Login & Diklik) -->
      ${isLoggedIn ? `
        <form data-karya-submit-form class="hidden porcelain-card rounded-[28px] p-5 sm:p-6 space-y-3.5 text-xs border-2 border-brand-200">
          <div class="flex items-center justify-between gap-2">
            <div class="font-display text-base font-extrabold text-[#181b2c]">Ajukan Produk UMKM atau Karya Pelajar</div>
            <button type="button" data-toggle-karya-form class="px-3 py-1 rounded-full bg-slate-100 text-slate-600 font-bold cursor-pointer">Tutup</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input name="title" type="text" required placeholder="Judul Produk / Karya *" class="sm:col-span-2 px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <select name="category" class="px-3 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 font-semibold">
              <option>UMKM &amp; Produk</option><option>Kuliner Kader</option><option>Desain &amp; Media</option><option>Karya Tulis &amp; Esai</option><option>Jasa Kreatif</option>
            </select>
            <input name="creator_name" type="text" required value="${escapeHtml(currentProfile?.full_name || '')}" placeholder="Nama Kreator *" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <input name="pac_name" type="text" required value="${escapeHtml(currentProfile?.wilayah?.nama || '')}" placeholder="Asal PAC / PR / PK *" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <select name="organisasi" class="px-3 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 font-bold">
              <option value="IPNU & IPPNU">IPNU &amp; IPPNU</option><option value="IPNU">IPNU</option><option value="IPPNU">IPPNU</option>
            </select>
            <input name="price_label" type="text" placeholder="Harga / Label (mis: Rp 25.000 / Gratis)" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <input name="phone_wa" type="text" required value="${escapeHtml(currentProfile?.phone_wa || '')}" placeholder="No. WhatsApp *" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <input name="link_url" type="url" placeholder="Link Katalog / IG / Portofolio (opsional)" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
          </div>
          <textarea name="description" rows="2" required placeholder="Ceritakan keunggulan produk atau sinopsis karya..." class="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50"></textarea>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <label class="px-4 py-2 rounded-full bg-brand-50 text-brand-700 border border-brand-200 font-bold cursor-pointer">
                Upload Foto Produk / Cover
                <input type="file" accept="image/*" data-karya-img-file class="hidden" />
              </label>
              <input type="hidden" name="image_url" />
              <span data-karya-img-status class="text-[11px] text-slate-500">Opsional</span>
            </div>
            <button type="submit" class="px-6 py-2.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">Kirim Pengajuan</button>
          </div>
        </form>
      ` : ''}

      <!-- Toolbar Filter & Sortir -->
      <div class="porcelain-card rounded-[26px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div class="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-0.5">
          ${cats.map((c) => `
            <button type="button" data-karya-cat="${escapeHtml(c)}" class="shrink-0 px-3.5 py-2 rounded-full font-bold transition cursor-pointer ${karyaCat === c ? 'bg-[#181b2c] text-[#a3e635]' : 'bg-white border border-slate-200 text-slate-600 hover:border-brand-500'}">${c === 'all' ? 'Semua Karya' : escapeHtml(c)}</button>
          `).join('')}
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <input type="text" data-karya-search value="${escapeHtml(karyaSearch)}" placeholder="Cari produk, jasa, kreator..." class="px-4 py-2 rounded-full border border-slate-200 bg-slate-50 flex-1 sm:w-52" />
          <select data-karya-sort class="px-3.5 py-2 rounded-full border border-slate-200 bg-white font-bold text-[#181b2c]">
            <option value="newest" ${karyaSort === 'newest' ? 'selected' : ''}>Terbaru</option>
            <option value="popular" ${karyaSort === 'popular' ? 'selected' : ''}>Terpopuler</option>
          </select>
        </div>
      </div>

      <!-- Creative Gallery Grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        ${filtered.map((w) => {
          const wa = normalizeWaPhone(w.phone_wa || '');
          const waMsg = encodeURIComponent(`Assalamualaikum ${w.creator_name}, saya tertarik dengan "${w.title}" di Pelajar Mart Portal PC IPNU IPPNU Tulungagung.`);
          return `
            <article class="porcelain-card porcelain-card-interactive group rounded-[28px] overflow-hidden flex flex-col justify-between text-xs bg-white">
              <div data-open-karya="${w.id}" class="cursor-pointer">
                <div class="relative aspect-[4/3] bg-slate-900 overflow-hidden">
                  <img src="${escapeHtml(w.image_url || './assets/slide-pac.svg')}" alt="${escapeHtml(w.title)}" class="w-full h-full object-cover transition duration-500 group-hover:scale-105" />
                  <div class="absolute inset-0 bg-gradient-to-t from-[#181b2c]/85 via-[#181b2c]/10 to-transparent"></div>
                  <div class="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                    <span class="px-2.5 py-0.5 rounded-full bg-white/95 text-[#181b2c] text-[10px] font-bold shadow-xs">${escapeHtml(w.category)}</span>
                    ${renderOrgBadge(w.organisasi)}
                  </div>
                  <div class="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                    <span class="px-3 py-1 rounded-full bg-[#a3e635] text-[#181b2c] text-[11px] font-extrabold shadow-sm">${escapeHtml(w.price_label || 'Karya Pelajar')}</span>
                    <span class="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md text-white text-[10px] font-bold">Lihat Detail &rarr;</span>
                  </div>
                </div>
                <div class="p-4 sm:p-5 space-y-2.5">
                  <h3 class="font-display text-base font-extrabold text-[#181b2c] leading-snug line-clamp-2 group-hover:text-brand-700 transition">${escapeHtml(w.title)}</h3>
                  <p class="text-slate-500 leading-relaxed line-clamp-2">${escapeHtml(w.description || '')}</p>
                  <div class="flex items-center gap-2 pt-1">
                    <span class="w-7 h-7 rounded-full bg-brand-50 text-brand-700 font-display font-extrabold text-[10px] flex items-center justify-center shrink-0">${escapeHtml(creatorInitials(w.creator_name))}</span>
                    <div class="min-w-0">
                      <div class="font-bold text-[#181b2c] truncate text-[11px]">${escapeHtml(w.creator_name)}</div>
                      <div class="text-[10px] text-slate-400 truncate">${escapeHtml(w.pac_name)}</div>
                    </div>
                  </div>
                </div>
              </div>
              <div class="px-4 sm:px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-2 bg-slate-50/40">
                <button type="button" data-karya-like="${w.id}" class="px-3 py-1.5 rounded-full bg-white border border-rose-200 hover:bg-rose-50 text-rose-600 font-bold cursor-pointer">♥ ${Number(w.likes || 0)}</button>
                <div class="flex items-center gap-1.5">
                  ${w.link_url ? `<a href="${escapeHtml(w.link_url)}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-full bg-slate-100 text-[#181b2c] font-bold hover:bg-slate-200">Katalog &nearr;</a>` : ''}
                  ${wa ? `<a href="https://wa.me/${wa}?text=${waMsg}" target="_blank" rel="noopener" class="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold">Pesan WA</a>` : ''}
                </div>
              </div>
            </article>
          `;
        }).join('') || '<div class="col-span-full porcelain-card rounded-3xl p-10 text-center text-xs text-slate-400">Belum ada karya yang cocok dengan pencarianmu.</div>'}
      </div>

      <!-- Modal Detail Karya Kreatif -->
      ${modalItem ? (() => {
        const wa = normalizeWaPhone(modalItem.phone_wa || '');
        const waMsg = encodeURIComponent(`Assalamualaikum ${modalItem.creator_name}, saya melihat "${modalItem.title}" di Pelajar Mart Portal PC IPNU IPPNU Tulungagung.`);
        return `
          <div data-karya-modal-backdrop class="fixed inset-0 z-50 bg-[#181b2c]/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div class="bg-white rounded-[30px] w-full max-w-2xl overflow-hidden shadow-2xl border border-slate-100 max-h-[92vh] overflow-y-auto text-xs">
              <div class="relative aspect-[16/10] bg-slate-900">
                <img src="${escapeHtml(modalItem.image_url || './assets/slide-pac.svg')}" alt="${escapeHtml(modalItem.title)}" class="w-full h-full object-cover" />
                <button type="button" data-close-karya-modal class="absolute top-4 right-4 px-3.5 py-1.5 rounded-full bg-white/95 text-[#181b2c] font-bold shadow cursor-pointer">Tutup</button>
                <span class="absolute bottom-4 left-4 px-3.5 py-1.5 rounded-full bg-[#a3e635] text-[#181b2c] font-extrabold shadow">${escapeHtml(modalItem.price_label || 'Karya Pelajar')}</span>
              </div>
              <div class="p-6 space-y-4">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 font-bold">${escapeHtml(modalItem.category)}</span>
                  ${renderOrgBadge(modalItem.organisasi)}
                  <span class="text-slate-400">${escapeHtml(modalItem.created_at || '')}</span>
                </div>
                <h2 class="font-display text-xl sm:text-2xl font-extrabold text-[#181b2c] leading-snug">${escapeHtml(modalItem.title)}</h2>
                <p class="text-slate-600 text-xs sm:text-sm leading-relaxed whitespace-pre-line">${escapeHtml(modalItem.description || '')}</p>
                <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="w-10 h-10 rounded-full bg-brand-600 text-white font-display font-extrabold flex items-center justify-center shrink-0">${escapeHtml(creatorInitials(modalItem.creator_name))}</span>
                    <div class="min-w-0">
                      <div class="font-bold text-[#181b2c] truncate">${escapeHtml(modalItem.creator_name)}</div>
                      <div class="text-[11px] text-slate-500 truncate">${escapeHtml(modalItem.pac_name)}</div>
                    </div>
                  </div>
                  <button type="button" data-karya-like="${modalItem.id}" class="px-3.5 py-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold shrink-0 cursor-pointer">♥ ${Number(modalItem.likes || 0)} Suka</button>
                </div>
                <div class="flex flex-wrap gap-2 pt-1">
                  ${wa ? `<a href="https://wa.me/${wa}?text=${waMsg}" target="_blank" rel="noopener" class="flex-1 text-center py-3 px-5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold">Hubungi Kreator via WhatsApp</a>` : ''}
                  ${modalItem.link_url ? `<a href="${escapeHtml(modalItem.link_url)}" target="_blank" rel="noopener" class="py-3 px-5 rounded-full bg-[#181b2c] text-[#a3e635] font-bold">Buka Tautan / Katalog &nearr;</a>` : ''}
                </div>
              </div>
            </div>
          </div>
        `;
      })() : ''}
    </div>
  `;

  mount.querySelector('[data-karya-search]')?.addEventListener('input', (e) => { karyaSearch = e.target.value; redraw(); });
  mount.querySelector('[data-karya-sort]')?.addEventListener('change', (e) => { karyaSort = e.target.value; redraw(); });
  mount.querySelectorAll('[data-karya-cat]').forEach((b) => b.addEventListener('click', () => { karyaCat = b.dataset.karyaCat; redraw(); }));
  mount.querySelector('[data-karya-login-req]')?.addEventListener('click', () => {
    showToast('Silakan masuk akun terlebih dahulu untuk mengajukan karya atau produk.');
    onRequireLogin?.();
  });
  mount.querySelectorAll('[data-toggle-karya-form]').forEach((b) => b.addEventListener('click', () => {
    mount.querySelector('[data-karya-submit-form]')?.classList.toggle('hidden');
  }));
  mount.querySelectorAll('[data-open-karya]').forEach((el) => el.addEventListener('click', () => {
    activeKaryaModalId = Number(el.dataset.openKarya);
    redraw();
  }));
  mount.querySelector('[data-close-karya-modal]')?.addEventListener('click', () => {
    activeKaryaModalId = null;
    redraw();
  });
  mount.querySelector('[data-karya-modal-backdrop]')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) { activeKaryaModalId = null; redraw(); }
  });

  const kForm = mount.querySelector('[data-karya-submit-form]');
  if (kForm) {
    kForm.querySelector('[data-karya-img-file]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      kForm.elements.image_url.value = await compressImageToDataUrl(file, 1400, 0.90, 900000);
      const st = kForm.querySelector('[data-karya-img-status]');
      if (st) st.textContent = 'Foto siap dikirim.';
    });
    kForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!currentProfile) {
        showToast('Silakan masuk akun terlebih dahulu.');
        onRequireLogin?.();
        return;
      }
      const isAdmin = currentProfile.role === 'admin_main';
      if (!Array.isArray(state.pelajar_works)) state.pelajar_works = [];
      state.pelajar_works.unshift({
        id: Date.now(),
        title: kForm.elements.title.value.trim(),
        category: kForm.elements.category.value,
        creator_name: kForm.elements.creator_name.value.trim(),
        pac_name: kForm.elements.pac_name.value.trim(),
        organisasi: kForm.elements.organisasi.value,
        price_label: kForm.elements.price_label.value.trim() || 'Karya Pelajar',
        phone_wa: kForm.elements.phone_wa.value.trim(),
        link_url: kForm.elements.link_url.value.trim(),
        description: kForm.elements.description.value.trim(),
        image_url: kForm.elements.image_url.value || './assets/slide-pac.svg',
        likes: 1,
        status: isAdmin ? 'approved' : 'pending',
        created_at: new Date().toISOString().slice(0, 10)
      });
      onSave?.();
      showToast(isAdmin ? 'Karya tayang di Pelajar Mart!' : 'Pengajuan dikirim, menunggu persetujuan Admin PC.');
      redraw();
    });
  }

  mount.querySelectorAll('[data-karya-like]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const item = (state.pelajar_works || []).find((x) => Number(x.id) === Number(b.dataset.karyaLike));
    if (!item) return;
    item.likes = Number(item.likes || 0) + 1;
    onSave?.();
    redraw();
  }));
}

/* ============================================================================
 * 3. PANEL KELOLA ADMIN PC (PELAJAR MART, KALENDER, & BANK SOAL EDITABLE + KATEGORI)
 * ============================================================================ */
export function renderRuangPelajarAdminEditor({ mountId = 'ruangPelajarAdminMount', state, onSave, showToast }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  const redraw = () => renderRuangPelajarAdminEditor({ mountId, state, onSave, showToast });

  const works = state.pelajar_works || [];
  const questions = state.quiz_questions || [];
  const agendas = state.calendar_agendas || [];

  const allCats = Array.from(new Set([...QUIZ_CATEGORIES, ...questions.map((q) => q.paket).filter(Boolean)]));
  const editItem = editingQuizId ? questions.find((q) => Number(q.id) === Number(editingQuizId)) : null;
  const editCatKnown = editItem ? allCats.includes(editItem.paket) : true;

  const filteredQuestions = questions.filter((q) =>
    (adminQuizCatFilter === 'Semua' || (q.paket || 'Umum') === adminQuizCatFilter) &&
    (!adminQuizSearch || `${q.question} ${q.paket} ${(q.options || []).join(' ')}`.toLowerCase().includes(adminQuizSearch.toLowerCase()))
  );

  mount.innerHTML = `
    <div class="space-y-5 text-xs">
      <!-- 1. Bank Soal Kuis Aswaja (Kategori + Tambah + Edit + Filter) -->
      <div class="porcelain-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-base font-extrabold text-[#181b2c]">1. Bank Soal Kuis Aswaja (${questions.length} Soal)</h3>
            <p class="text-[11px] text-slate-500">Tambahkan soal sebanyak mungkin dengan kategori rapi. Setiap sesi peserta otomatis mengambil maksimal <strong>${MAX_QUIZ_PER_SESSION} soal acak</strong> agar tidak monoton.</p>
          </div>
          ${editItem ? `<span class="px-3 py-1 rounded-full bg-amber-100 text-amber-900 font-bold">Sedang Mengedit Soal #${editItem.id}</span>` : ''}
        </div>

        <form data-quiz-admin-form class="p-4 rounded-2xl ${editItem ? 'bg-amber-50/70 border-2 border-amber-300' : 'bg-slate-50 border border-slate-200'} space-y-3">
          <div class="font-bold text-[#181b2c]">${editItem ? 'Edit Soal Kuis' : 'Tambah Soal Baru ke Bank Soal'}</div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label class="block text-[11px] font-bold text-slate-600 mb-1">Kategori Soal *</label>
              <select name="paket_select" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold">
                ${allCats.map((c) => `<option value="${escapeHtml(c)}" ${(editItem ? editItem.paket === c : c === 'Aswaja') ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                <option value="__manual__" ${editItem && !editCatKnown ? 'selected' : ''}>+ Kategori Baru (Ketik Manual)...</option>
              </select>
              <input name="paket_manual" type="text" value="${editItem && !editCatKnown ? escapeHtml(editItem.paket) : ''}" placeholder="Ketik nama kategori baru..." class="${editItem && !editCatKnown ? '' : 'hidden'} w-full px-3 py-2 rounded-xl border border-slate-200 bg-white mt-1.5" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-bold text-slate-600 mb-1">Kunci Jawaban Benar *</label>
              <select name="answer" class="w-full sm:w-52 px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold text-brand-700">
                <option value="0" ${Number(editItem?.answer || 0) === 0 ? 'selected' : ''}>Jawaban Benar: A</option>
                <option value="1" ${Number(editItem?.answer) === 1 ? 'selected' : ''}>Jawaban Benar: B</option>
                <option value="2" ${Number(editItem?.answer) === 2 ? 'selected' : ''}>Jawaban Benar: C</option>
                <option value="3" ${Number(editItem?.answer) === 3 ? 'selected' : ''}>Jawaban Benar: D</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-1">Pertanyaan *</label>
            <textarea name="question" rows="2" required placeholder="Tulis pertanyaan kuis..." class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white">${escapeHtml(editItem?.question || '')}</textarea>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input name="opt0" type="text" required value="${escapeHtml(editItem?.options?.[0] || '')}" placeholder="Pilihan A *" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            <input name="opt1" type="text" required value="${escapeHtml(editItem?.options?.[1] || '')}" placeholder="Pilihan B *" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            <input name="opt2" type="text" required value="${escapeHtml(editItem?.options?.[2] || '')}" placeholder="Pilihan C *" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            <input name="opt3" type="text" required value="${escapeHtml(editItem?.options?.[3] || '')}" placeholder="Pilihan D *" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          </div>

          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-1">Pembahasan Singkat (tampil setelah peserta menjawab)</label>
            <input name="explanation" type="text" value="${escapeHtml(editItem?.explanation || '')}" placeholder="Jelaskan alasan jawaban benar..." class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          </div>

          <div class="flex flex-wrap gap-2">
            <button type="submit" class="px-5 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">${editItem ? 'Simpan Perubahan Soal' : '+ Tambahkan ke Bank Soal'}</button>
            ${editItem ? `<button type="button" data-cancel-edit-quiz class="px-4 py-2 rounded-full bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer">Batal Edit</button>` : ''}
          </div>
        </form>

        <!-- Filter & Daftar Soal -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div class="flex flex-wrap items-center gap-2">
            <select data-admin-quiz-cat class="px-3 py-1.5 rounded-full border border-slate-200 bg-white font-semibold">
              <option value="Semua" ${adminQuizCatFilter === 'Semua' ? 'selected' : ''}>Semua Kategori (${questions.length})</option>
              ${allCats.map((c) => {
                const cnt = questions.filter((q) => (q.paket || 'Umum') === c).length;
                return `<option value="${escapeHtml(c)}" ${adminQuizCatFilter === c ? 'selected' : ''}>${escapeHtml(c)} (${cnt})</option>`;
              }).join('')}
            </select>
            <input type="text" data-admin-quiz-search value="${escapeHtml(adminQuizSearch)}" placeholder="Cari isi soal..." class="px-3.5 py-1.5 rounded-full border border-slate-200 bg-white w-48" />
          </div>
          <span class="text-[11px] text-slate-400">Menampilkan ${filteredQuestions.length} soal</span>
        </div>

        <div class="space-y-2 max-h-80 overflow-y-auto pr-1">
          ${filteredQuestions.map((q, idx) => `
            <div class="p-3 rounded-2xl bg-white border ${Number(editingQuizId) === Number(q.id) ? 'border-amber-400 ring-2 ring-amber-100' : 'border-slate-200'} flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 font-bold text-[10px]">${escapeHtml(q.paket || 'Umum')}</span>
                  <strong class="text-[#181b2c]">${idx + 1}. ${escapeHtml(q.question)}</strong>
                </div>
                <div class="text-[11px] text-emerald-700 font-semibold">Kunci (${String.fromCharCode(65 + Number(q.answer || 0))}): ${escapeHtml((q.options || [])[Number(q.answer || 0)] || '-')}</div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-edit-quiz="${q.id}" class="px-3 py-1 rounded-full bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold cursor-pointer">Edit</button>
                <button type="button" data-del-quiz="${q.id}" class="px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer">Hapus</button>
              </div>
            </div>
          `).join('') || '<div class="text-center text-slate-400 py-6">Tidak ada soal di filter ini.</div>'}
        </div>
      </div>

      <!-- 2. Moderasi Pelajar Mart & 3. Kalender Agenda -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="porcelain-card rounded-3xl p-5 space-y-3">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">2. Moderasi Pelajar Mart &amp; Karya (${works.length})</h3>
          <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
            ${works.map((w) => `
              <div class="p-3 rounded-2xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <strong>${escapeHtml(w.title)}</strong>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${w.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}">${escapeHtml(w.status || 'approved')}</span>
                  </div>
                  <div class="text-[11px] text-slate-500">${escapeHtml(w.creator_name)} (${escapeHtml(w.pac_name)}) • ${escapeHtml(w.category)}</div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${w.status !== 'approved' ? `<button type="button" data-acc-work="${w.id}" class="px-3 py-1 rounded-full bg-emerald-600 text-white font-bold cursor-pointer">ACC</button>` : ''}
                  <button type="button" data-del-work="${w.id}" class="px-3 py-1 rounded-full bg-rose-50 text-rose-700 font-bold cursor-pointer">Hapus</button>
                </div>
              </div>
            `).join('') || '<div class="text-slate-400">Belum ada karya terdaftar.</div>'}
          </div>
        </div>

        <div class="porcelain-card rounded-3xl p-5 space-y-3">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">3. Kalender Agenda Beranda (${agendas.length})</h3>
          <form data-add-cal-form class="space-y-2">
            <input name="title" type="text" required placeholder="Judul Agenda" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            <div class="grid grid-cols-2 gap-2">
              <input name="date" type="date" required class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
              <select name="org" class="px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold">
                <option value="IPNU & IPPNU">IPNU &amp; IPPNU</option><option value="IPNU">IPNU</option><option value="IPPNU">IPPNU</option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <input name="category" type="text" value="Rapat / Koordinasi" placeholder="Kategori" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
              <input name="location" type="text" placeholder="Lokasi" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            </div>
            <input name="note" type="text" placeholder="Catatan singkat (opsional)" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            <button type="submit" class="px-4 py-2 rounded-full bg-brand-600 text-white font-bold cursor-pointer">+ Tambah Agenda</button>
          </form>
          <div class="space-y-1.5 max-h-48 overflow-y-auto pt-2 border-t border-slate-200">
            ${agendas.map((a) => `
              <div class="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
                <div class="min-w-0 truncate"><strong>${escapeHtml(a.date)}</strong> — ${escapeHtml(a.title)}</div>
                <button type="button" data-del-cal="${a.id}" class="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold shrink-0 cursor-pointer">Hapus</button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  // Quiz Admin Form Handlers
  const qForm = mount.querySelector('[data-quiz-admin-form]');
  if (qForm) {
    const sel = qForm.elements.paket_select;
    const man = qForm.elements.paket_manual;
    sel?.addEventListener('change', () => {
      man?.classList.toggle('hidden', sel.value !== '__manual__');
      if (sel.value === '__manual__') man?.focus();
    });
    qForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const paketVal = sel.value === '__manual__' ? (man.value.trim() || 'Umum') : sel.value;
      const record = {
        paket: paketVal,
        question: qForm.elements.question.value.trim(),
        options: [
          qForm.elements.opt0.value.trim(),
          qForm.elements.opt1.value.trim(),
          qForm.elements.opt2.value.trim(),
          qForm.elements.opt3.value.trim()
        ],
        answer: Number(qForm.elements.answer.value || 0),
        explanation: qForm.elements.explanation.value.trim()
      };
      if (!Array.isArray(state.quiz_questions)) state.quiz_questions = [];
      if (editingQuizId) {
        const idx = state.quiz_questions.findIndex((x) => Number(x.id) === Number(editingQuizId));
        if (idx !== -1) state.quiz_questions[idx] = { ...state.quiz_questions[idx], ...record };
        editingQuizId = null;
        showToast('Perubahan soal berhasil disimpan!');
      } else {
        state.quiz_questions.unshift({ id: Date.now(), ...record });
        showToast('Soal baru berhasil ditambahkan ke Bank Soal!');
      }
      onSave?.();
      redraw();
    });
  }

  mount.querySelector('[data-cancel-edit-quiz]')?.addEventListener('click', () => {
    editingQuizId = null;
    redraw();
  });
  mount.querySelectorAll('[data-edit-quiz]').forEach((b) => b.addEventListener('click', () => {
    editingQuizId = Number(b.dataset.editQuiz);
    redraw();
    mount.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  mount.querySelectorAll('[data-del-quiz]').forEach((b) => b.addEventListener('click', () => {
    const id = Number(b.dataset.delQuiz);
    if (Number(editingQuizId) === id) editingQuizId = null;
    state.quiz_questions = (state.quiz_questions || []).filter((x) => Number(x.id) !== id);
    onSave?.();
    showToast('Soal dihapus.');
    redraw();
  }));
  mount.querySelector('[data-admin-quiz-cat]')?.addEventListener('change', (e) => {
    adminQuizCatFilter = e.target.value;
    redraw();
  });
  mount.querySelector('[data-admin-quiz-search]')?.addEventListener('input', (e) => {
    adminQuizSearch = e.target.value;
    redraw();
  });

  // Pelajar Mart & Calendar Handlers
  mount.querySelectorAll('[data-acc-work]').forEach((b) => b.addEventListener('click', () => {
    const item = (state.pelajar_works || []).find((x) => Number(x.id) === Number(b.dataset.accWork));
    if (item) { item.status = 'approved'; onSave?.(); showToast('Karya tayang.'); redraw(); }
  }));
  mount.querySelectorAll('[data-del-work]').forEach((b) => b.addEventListener('click', () => {
    state.pelajar_works = (state.pelajar_works || []).filter((x) => Number(x.id) !== Number(b.dataset.delWork));
    onSave?.(); showToast('Karya dihapus.'); redraw();
  }));
  mount.querySelector('[data-add-cal-form]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (!Array.isArray(state.calendar_agendas)) state.calendar_agendas = [];
    state.calendar_agendas.push({
      id: Date.now(),
      title: f.elements.title.value.trim(),
      date: f.elements.date.value,
      org: f.elements.org.value,
      category: f.elements.category.value.trim() || 'Agenda',
      location: f.elements.location.value.trim() || 'Tulungagung',
      note: f.elements.note.value.trim()
    });
    onSave?.(); showToast('Agenda ditambahkan.'); redraw();
  });
  mount.querySelectorAll('[data-del-cal]').forEach((b) => b.addEventListener('click', () => {
    state.calendar_agendas = (state.calendar_agendas || []).filter((x) => Number(x.id) !== Number(b.dataset.delCal));
    onSave?.(); showToast('Agenda dihapus.'); redraw();
  }));
}
