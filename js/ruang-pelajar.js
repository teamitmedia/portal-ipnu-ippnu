import { escapeHtml, renderOrgBadge, compressImageToDataUrl, normalizeWaPhone, formatRp } from './renderers.js?v=6.2.1';

let activeRpTab = 'kuis'; // 'kuis' | 'karya'
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let calOrgFilter = 'all';
let selectedCalDate = '';

// Quiz session state
let quizSession = null;

// Pelajar Mart filters
let karyaSearch = '';
let karyaCat = 'all';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function getAllCalendarItems(state) {
  const evItems = (state.events || [])
    .filter((e) => e.approval_status === 'approved' && e.start_date)
    .map((e) => ({
      id: `ev-${e.id}`,
      eventId: e.id,
      date: String(e.start_date).slice(0, 10),
      title: e.title,
      org: e.organisasi || 'IPNU & IPPNU',
      category: e.event_type || 'Event',
      location: e.location || 'Tulungagung',
      organizer: e.organizer_name || 'PC Tulungagung',
      fee: e.fee || 0,
      source: 'event'
    }));

  const agItems = (state.calendar_agendas || [])
    .filter((a) => a.date)
    .map((a) => ({
      id: `ag-${a.id}`,
      date: String(a.date).slice(0, 10),
      title: a.title,
      org: a.org || 'IPNU & IPPNU',
      category: a.category || 'Agenda',
      location: a.location || 'Tulungagung',
      organizer: 'Agenda Cabang',
      note: a.note || '',
      source: 'agenda'
    }));

  return [...evItems, ...agItems].sort((a, b) => a.date.localeCompare(b.date));
}

/** Kalender Agenda Bersama — ditampilkan langsung di Landing Page dengan tampilan lega & mudah dibaca */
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

/** Halaman Ruang Pelajar — Fokus 2 fitur: Kuis Aswaja & Pelajar Mart (Ajukan Karya wajib Login) */
export function renderRuangPelajarPage({
  mountId = 'ruangPelajarMount',
  initialTab = null,
  state,
  currentProfile,
  onSave,
  showToast,
  onRequireLogin
}) {
  if (initialTab && ['kuis', 'karya'].includes(initialTab)) {
    activeRpTab = initialTab;
  } else if (!['kuis', 'karya'].includes(activeRpTab)) {
    activeRpTab = 'kuis';
  }
  const mount = document.getElementById(mountId);
  if (!mount) return;

  const redraw = () => renderRuangPelajarPage({
    mountId, initialTab: null, state, currentProfile, onSave, showToast, onRequireLogin
  });

  let bodyHtml = '';

  /* ==================== TAB 1: KUIS ASWAJA ==================== */
  if (activeRpTab === 'kuis') {
    const allQ = state.quiz_questions || [];
    const pakets = ['Semua Paket', ...Array.from(new Set(allQ.map((q) => q.paket || 'Umum')))];
    const scores = [...(state.quiz_scores || [])].sort((a, b) => (b.score - a.score) || (b.correct - a.correct)).slice(0, 8);

    let quizCardHtml = '';
    if (!quizSession) {
      quizCardHtml = `
        <form data-quiz-start class="porcelain-card rounded-[28px] p-6 space-y-4 text-xs">
          <div class="space-y-1">
            <h2 class="font-display text-xl font-extrabold text-[#181b2c]">Kuis Aswaja &amp; Ke-IPNU-IPPNU-an</h2>
            <p class="text-slate-500">Pilih paket soal untuk latihan Makesta, Lakmud, dan wawasan ke-NU-an lengkap dengan pembahasan.</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block font-bold text-slate-700 mb-1">Nama Peserta</label>
              <input name="q_name" type="text" required value="${escapeHtml(currentProfile?.full_name || '')}" placeholder="Nama lengkap" class="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">Asal PAC / Sekolah</label>
              <input name="q_pac" type="text" value="${escapeHtml(currentProfile?.wilayah?.nama || '')}" placeholder="Contoh: PAC Boyolangu" class="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            </div>
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-1.5">Paket Soal</label>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              ${pakets.map((pk, idx) => {
                const cnt = pk === 'Semua Paket' ? allQ.length : allQ.filter((q) => q.paket === pk).length;
                return `
                  <label class="p-3 rounded-2xl border border-slate-200 bg-white hover:border-brand-500 cursor-pointer flex flex-col justify-between gap-1">
                    <input type="radio" name="q_paket" value="${escapeHtml(pk)}" ${idx === 0 ? 'checked' : ''} class="accent-brand-600" />
                    <span class="font-bold text-[#181b2c] leading-tight">${escapeHtml(pk)}</span>
                    <span class="text-[10px] text-slate-400">${cnt} soal</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
          <button type="submit" class="px-6 py-3 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold shadow-sm cursor-pointer">Mulai Kuis &rarr;</button>
        </form>
      `;
    } else if (quizSession.finished) {
      const pct = Math.round((quizSession.correct / Math.max(1, quizSession.list.length)) * 100);
      const badge = pct >= 90 ? ['Calon Instruktur Utama', 'bg-emerald-100 text-emerald-800']
        : (pct >= 70 ? ['Kader Militan Aswaja', 'bg-brand-100 text-brand-700']
          : ['Semangat Belajar', 'bg-amber-100 text-amber-800']);
      quizCardHtml = `
        <div class="porcelain-card rounded-[28px] p-6 sm:p-8 text-center space-y-4">
          <span class="inline-block px-3.5 py-1 rounded-full font-bold text-xs ${badge[1]}">${badge[0]}</span>
          <div class="font-display text-5xl font-extrabold text-brand-600">${pct}<span class="text-xl text-slate-400">/100</span></div>
          <div class="text-sm font-bold text-[#181b2c]">${escapeHtml(quizSession.name)}</div>
          <p class="text-xs text-slate-500">Benar <strong>${quizSession.correct} dari ${quizSession.list.length}</strong> soal (${escapeHtml(quizSession.paket)}).</p>
          <div class="flex flex-wrap justify-center gap-2 pt-2">
            <button type="button" data-quiz-reset class="px-5 py-2.5 rounded-full bg-brand-600 text-white text-xs font-bold cursor-pointer">Ulangi Kuis</button>
            <button type="button" data-quiz-open-nupedia class="px-5 py-2.5 rounded-full bg-[#181b2c] text-[#a3e635] text-xs font-bold cursor-pointer">Baca NUPEDIA &rarr;</button>
          </div>
        </div>
      `;
    } else {
      const q = quizSession.list[quizSession.idx];
      const prog = Math.round(((quizSession.idx + (quizSession.answered ? 1 : 0)) / Math.max(1, quizSession.list.length)) * 100);
      quizCardHtml = `
        <div class="porcelain-card rounded-[28px] p-6 space-y-4 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-brand-700">Soal ${quizSession.idx + 1} / ${quizSession.list.length}</span>
            <span class="font-semibold text-slate-500">${escapeHtml(q.paket || 'Aswaja')} • Benar: ${quizSession.correct}</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div class="h-full rounded-full bg-brand-600 transition-all duration-300" style="width:${prog}%;"></div>
          </div>
          <h3 class="font-display text-base sm:text-lg font-extrabold text-[#181b2c] leading-snug">${escapeHtml(q.question)}</h3>
          <div class="space-y-2">
            ${(q.options || []).map((opt, idx) => {
              let cls = 'border-slate-200 bg-white hover:border-brand-500';
              if (quizSession.answered) {
                if (idx === Number(q.answer)) cls = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold';
                else if (idx === quizSession.selectedOpt) cls = 'border-rose-400 bg-rose-50 text-rose-800';
                else cls = 'border-slate-100 bg-slate-50 opacity-65';
              }
              return `
                <button type="button" data-quiz-opt="${idx}" ${quizSession.answered ? 'disabled' : ''} class="w-full text-left px-4 py-3 rounded-2xl border transition flex items-center gap-3 cursor-pointer ${cls}">
                  <span class="w-6 h-6 rounded-full bg-slate-100 text-[#181b2c] font-bold flex items-center justify-center shrink-0">${String.fromCharCode(65 + idx)}</span>
                  <span>${escapeHtml(opt)}</span>
                </button>
              `;
            }).join('')}
          </div>
          ${quizSession.answered ? `
            <div class="p-4 rounded-2xl ${quizSession.selectedOpt === Number(q.answer) ? 'bg-emerald-50 border border-emerald-200 text-emerald-900' : 'bg-amber-50 border border-amber-200 text-amber-900'} space-y-1">
              <div class="font-bold">${quizSession.selectedOpt === Number(q.answer) ? 'Jawaban tepat.' : 'Pembahasan:'}</div>
              <div class="leading-relaxed">${escapeHtml(q.explanation || '')}</div>
            </div>
            <div class="flex justify-end">
              <button type="button" data-quiz-next class="px-5 py-2.5 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">
                ${quizSession.idx + 1 < quizSession.list.length ? 'Lanjut →' : 'Lihat Skor →'}
              </button>
            </div>
          ` : ''}
        </div>
      `;
    }

    bodyHtml = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-8">${quizCardHtml}</div>
        <div class="lg:col-span-4 porcelain-card rounded-[28px] p-5 space-y-3 text-xs">
          <h3 class="font-display text-sm font-extrabold text-[#181b2c]">Papan Skor Tertinggi</h3>
          <div class="space-y-2">
            ${scores.map((s, idx) => `
              <div class="p-2.5 rounded-2xl border border-slate-200 bg-white flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="w-7 h-7 rounded-full font-display font-extrabold flex items-center justify-center shrink-0 ${idx === 0 ? 'bg-[#a3e635] text-[#181b2c]' : 'bg-slate-100 text-slate-700'}">${idx + 1}</span>
                  <div class="min-w-0">
                    <div class="font-bold text-[#181b2c] truncate">${escapeHtml(s.name)}</div>
                    <div class="text-[10px] text-slate-400 truncate">${escapeHtml(s.pac || 'Tulungagung')}</div>
                  </div>
                </div>
                <span class="font-display text-base font-extrabold text-brand-700 shrink-0">${s.score}</span>
              </div>
            `).join('') || '<div class="text-slate-400 text-center py-6">Belum ada skor tercatat.</div>'}
          </div>
        </div>
      </div>
    `;
  }

  /* ==================== TAB 2: PELAJAR MART & KARYA (AJUKAN WAJIB LOGIN) ==================== */
  if (activeRpTab === 'karya') {
    const isLoggedIn = Boolean(currentProfile);
    const approved = (state.pelajar_works || []).filter((w) => (w.status || 'approved') === 'approved');
    const cats = ['all', 'UMKM & Produk', 'Kuliner Kader', 'Desain & Media', 'Karya Tulis & Esai', 'Jasa Kreatif'];
    const filtered = approved.filter((w) =>
      (karyaCat === 'all' || w.category === karyaCat) &&
      (!karyaSearch || `${w.title} ${w.creator_name} ${w.pac_name} ${w.description}`.toLowerCase().includes(karyaSearch.toLowerCase()))
    );

    bodyHtml = `
      <div class="space-y-5">
        <div class="porcelain-card rounded-[26px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <input type="text" data-karya-search value="${escapeHtml(karyaSearch)}" placeholder="Cari produk atau karya..." class="px-4 py-2 rounded-full border border-slate-200 bg-slate-50 w-full sm:w-56" />
            <div class="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-0.5 max-w-full">
              ${cats.map((c) => `
                <button type="button" data-karya-cat="${escapeHtml(c)}" class="shrink-0 px-3 py-1.5 rounded-full font-bold cursor-pointer ${karyaCat === c ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-600'}">${c === 'all' ? 'Semua' : escapeHtml(c)}</button>
              `).join('')}
            </div>
          </div>
          ${isLoggedIn
            ? `<button type="button" data-toggle-karya-form class="px-4 py-2.5 rounded-full bg-[#181b2c] text-[#a3e635] font-bold shrink-0 cursor-pointer">+ Ajukan Karya / Produk</button>`
            : `<button type="button" data-karya-login-req class="px-4 py-2.5 rounded-full border border-[#181b2c] text-[#181b2c] hover:bg-[#181b2c] hover:text-white font-bold shrink-0 transition cursor-pointer">Masuk untuk Ajukan Karya</button>`}
        </div>

        ${isLoggedIn ? `
          <form data-karya-submit-form class="hidden porcelain-card rounded-[28px] p-5 sm:p-6 space-y-3 text-xs">
            <div class="font-display text-base font-extrabold text-[#181b2c]">Ajukan Produk UMKM atau Karya Pelajar</div>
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
              <input name="price_label" type="text" placeholder="Harga / Label (mis: Rp 25.000)" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
              <input name="phone_wa" type="text" required value="${escapeHtml(currentProfile?.phone_wa || '')}" placeholder="No. WhatsApp *" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
              <input name="link_url" type="url" placeholder="Link Katalog / IG (opsional)" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            </div>
            <textarea name="description" rows="2" required placeholder="Deskripsi singkat produk atau karya..." class="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50"></textarea>
            <div class="flex flex-wrap items-center gap-3">
              <label class="px-4 py-2 rounded-full bg-brand-50 text-brand-700 border border-brand-200 font-bold cursor-pointer">
                Pilih Foto
                <input type="file" accept="image/*" data-karya-img-file class="hidden" />
              </label>
              <input type="hidden" name="image_url" />
              <span data-karya-img-status class="text-[11px] text-slate-500">Opsional</span>
            </div>
            <button type="submit" class="px-6 py-2.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">Kirim Pengajuan</button>
          </form>
        ` : ''}

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          ${filtered.map((w) => {
            const wa = normalizeWaPhone(w.phone_wa || '');
            const waMsg = encodeURIComponent(`Assalamualaikum ${w.creator_name}, saya melihat "${w.title}" di Pelajar Mart Portal PC IPNU IPPNU Tulungagung.`);
            return `
              <article class="porcelain-card porcelain-card-interactive rounded-[26px] overflow-hidden flex flex-col justify-between text-xs">
                <div>
                  <div class="relative h-44 bg-slate-900 overflow-hidden">
                    <img src="${escapeHtml(w.image_url || './assets/slide-pac.svg')}" alt="${escapeHtml(w.title)}" class="w-full h-full object-cover" />
                    <div class="absolute inset-0 bg-gradient-to-t from-[#181b2c]/80 via-transparent to-transparent"></div>
                    <div class="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                      <span class="px-2.5 py-0.5 rounded-full bg-white/95 text-[#181b2c] text-[10px] font-bold">${escapeHtml(w.category)}</span>
                      ${renderOrgBadge(w.organisasi)}
                    </div>
                    <span class="absolute bottom-2.5 left-3 px-2.5 py-0.5 rounded-full bg-[#a3e635] text-[#181b2c] text-[10px] font-extrabold">${escapeHtml(w.price_label || 'Karya Pelajar')}</span>
                  </div>
                  <div class="p-4 space-y-1.5">
                    <h3 class="font-display text-base font-extrabold text-[#181b2c] leading-snug">${escapeHtml(w.title)}</h3>
                    <div class="text-[11px] font-semibold text-brand-700">${escapeHtml(w.creator_name)} • ${escapeHtml(w.pac_name)}</div>
                    <p class="text-slate-500 leading-relaxed line-clamp-3">${escapeHtml(w.description || '')}</p>
                  </div>
                </div>
                <div class="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button type="button" data-karya-like="${w.id}" class="px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer">♥ ${Number(w.likes || 0)}</button>
                  <div class="flex items-center gap-1.5">
                    ${w.link_url ? `<a href="${escapeHtml(w.link_url)}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-full bg-slate-100 text-[#181b2c] font-bold">Lihat &nearr;</a>` : ''}
                    ${wa ? `<a href="https://wa.me/${wa}?text=${waMsg}" target="_blank" rel="noopener" class="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold">Hubungi WA</a>` : ''}
                  </div>
                </div>
              </article>
            `;
          }).join('') || '<div class="col-span-full porcelain-card rounded-3xl p-8 text-center text-xs text-slate-400">Belum ada karya sesuai filter.</div>'}
        </div>
      </div>
    `;
  }

  mount.innerHTML = `
    <div class="space-y-6">
      <div class="navy-surface rounded-[28px] p-6 sm:p-8 text-white flex flex-wrap items-center justify-between gap-4">
        <div class="space-y-1.5 max-w-2xl">
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">Ruang Pelajar Tulungagung</h1>
          <p class="text-xs sm:text-sm text-white/75 leading-relaxed">Latihan wawasan Aswaja dan etalase karya serta UMKM kader IPNU IPPNU Kabupaten Tulungagung.</p>
        </div>
        <div class="flex gap-2 text-xs">
          <button type="button" data-rp-tab="kuis" class="px-4 py-2.5 rounded-full font-bold transition cursor-pointer ${activeRpTab === 'kuis' ? 'bg-[#a3e635] text-[#181b2c]' : 'bg-white/10 text-white hover:bg-white/20'}">Kuis Aswaja</button>
          <button type="button" data-rp-tab="karya" class="px-4 py-2.5 rounded-full font-bold transition cursor-pointer ${activeRpTab === 'karya' ? 'bg-[#a3e635] text-[#181b2c]' : 'bg-white/10 text-white hover:bg-white/20'}">Pelajar Mart &amp; Karya</button>
        </div>
      </div>
      ${bodyHtml}
    </div>
  `;

  mount.querySelectorAll('[data-rp-tab]').forEach((b) => b.addEventListener('click', () => {
    activeRpTab = b.dataset.rpTab;
    redraw();
  }));

  // Kuis handlers
  mount.querySelector('[data-quiz-start]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const paket = f.elements.q_paket.value;
    const pool = paket === 'Semua Paket' ? (state.quiz_questions || []) : (state.quiz_questions || []).filter((q) => q.paket === paket);
    if (!pool.length) return showToast('Belum ada soal di paket ini.');
    quizSession = {
      paket,
      name: f.elements.q_name.value.trim() || 'Pelajar NU',
      pac: f.elements.q_pac.value.trim() || 'Tulungagung',
      list: [...pool].sort(() => Math.random() - 0.5),
      idx: 0, correct: 0, answered: false, selectedOpt: -1, finished: false
    };
    redraw();
  });
  mount.querySelectorAll('[data-quiz-opt]').forEach((b) => b.addEventListener('click', () => {
    if (!quizSession || quizSession.answered) return;
    const choice = Number(b.dataset.quizOpt);
    quizSession.answered = true;
    quizSession.selectedOpt = choice;
    if (choice === Number(quizSession.list[quizSession.idx].answer)) quizSession.correct++;
    redraw();
  }));
  mount.querySelector('[data-quiz-next]')?.addEventListener('click', () => {
    if (!quizSession) return;
    if (quizSession.idx + 1 < quizSession.list.length) {
      quizSession.idx++;
      quizSession.answered = false;
      quizSession.selectedOpt = -1;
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
        correct: quizSession.correct,
        total: quizSession.list.length,
        date: new Date().toISOString().slice(0, 10)
      });
      state.quiz_scores = state.quiz_scores.slice(0, 40);
      onSave?.();
      showToast(`Skor ${score} tersimpan.`);
    }
    redraw();
  });
  mount.querySelector('[data-quiz-reset]')?.addEventListener('click', () => { quizSession = null; redraw(); });
  mount.querySelector('[data-quiz-open-nupedia]')?.addEventListener('click', () => { window.openNupediaItem?.(null); });

  // Pelajar Mart handlers
  mount.querySelector('[data-karya-search]')?.addEventListener('input', (e) => { karyaSearch = e.target.value; redraw(); });
  mount.querySelectorAll('[data-karya-cat]').forEach((b) => b.addEventListener('click', () => { karyaCat = b.dataset.karyaCat; redraw(); }));
  mount.querySelector('[data-karya-login-req]')?.addEventListener('click', () => {
    showToast('Silakan masuk akun terlebih dahulu untuk mengajukan karya/produk.');
    onRequireLogin?.();
  });
  mount.querySelector('[data-toggle-karya-form]')?.addEventListener('click', () => {
    mount.querySelector('[data-karya-submit-form]')?.classList.toggle('hidden');
  });
  const kForm = mount.querySelector('[data-karya-submit-form]');
  if (kForm) {
    kForm.querySelector('[data-karya-img-file]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      kForm.elements.image_url.value = await compressImageToDataUrl(file, 1100, 0.88);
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
      showToast(isAdmin ? 'Karya tayang di Pelajar Mart.' : 'Pengajuan dikirim, menunggu persetujuan Admin PC.');
      redraw();
    });
  }
  mount.querySelectorAll('[data-karya-like]').forEach((b) => b.addEventListener('click', () => {
    const item = (state.pelajar_works || []).find((x) => Number(x.id) === Number(b.dataset.karyaLike));
    if (!item) return;
    item.likes = Number(item.likes || 0) + 1;
    onSave?.();
    redraw();
  }));
}

/** Panel Kelola Ruang Pelajar di Dashboard Admin Utama PC (Tab 13) */
export function renderRuangPelajarAdminEditor({ mountId = 'ruangPelajarAdminMount', state, onSave, showToast }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  const redraw = () => renderRuangPelajarAdminEditor({ mountId, state, onSave, showToast });

  const works = state.pelajar_works || [];
  const questions = state.quiz_questions || [];
  const agendas = state.calendar_agendas || [];

  mount.innerHTML = `
    <div class="space-y-5 text-xs">
      <div class="porcelain-card rounded-3xl p-5 space-y-3">
        <h3 class="font-display text-base font-extrabold text-[#181b2c]">1. Moderasi Pelajar Mart &amp; Karya (${works.length})</h3>
        <div class="space-y-2 max-h-64 overflow-y-auto pr-1">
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

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="porcelain-card rounded-3xl p-5 space-y-3">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">2. Kalender Agenda Beranda (${agendas.length})</h3>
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

        <div class="porcelain-card rounded-3xl p-5 space-y-3">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">3. Bank Soal Kuis Aswaja (${questions.length})</h3>
          <form data-add-quiz-form class="space-y-2">
            <div class="grid grid-cols-2 gap-2">
              <input name="paket" type="text" required value="Dasar Makesta" placeholder="Nama Paket" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
              <select name="answer" class="px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold">
                <option value="0">Benar: A</option><option value="1">Benar: B</option><option value="2">Benar: C</option><option value="3">Benar: D</option>
              </select>
            </div>
            <input name="question" type="text" required placeholder="Pertanyaan..." class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            <div class="grid grid-cols-2 gap-1.5">
              <input name="opt0" type="text" required placeholder="Pilihan A" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <input name="opt1" type="text" required placeholder="Pilihan B" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <input name="opt2" type="text" required placeholder="Pilihan C" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <input name="opt3" type="text" required placeholder="Pilihan D" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
            </div>
            <input name="explanation" type="text" placeholder="Pembahasan singkat..." class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            <button type="submit" class="px-4 py-2 rounded-full bg-brand-600 text-white font-bold cursor-pointer">+ Tambah Soal</button>
          </form>
          <div class="space-y-1.5 max-h-48 overflow-y-auto pt-2 border-t border-slate-200">
            ${questions.map((q) => `
              <div class="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
                <div class="min-w-0 truncate"><span class="text-brand-700 font-bold">[${escapeHtml(q.paket)}]</span> ${escapeHtml(q.question)}</div>
                <button type="button" data-del-quiz="${q.id}" class="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold shrink-0 cursor-pointer">Hapus</button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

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
  mount.querySelector('[data-add-quiz-form]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (!Array.isArray(state.quiz_questions)) state.quiz_questions = [];
    state.quiz_questions.push({
      id: Date.now(),
      paket: f.elements.paket.value.trim() || 'Dasar Makesta',
      question: f.elements.question.value.trim(),
      options: [f.elements.opt0.value.trim(), f.elements.opt1.value.trim(), f.elements.opt2.value.trim(), f.elements.opt3.value.trim()],
      answer: Number(f.elements.answer.value || 0),
      explanation: f.elements.explanation.value.trim()
    });
    onSave?.(); showToast('Soal ditambahkan.'); redraw();
  });
  mount.querySelectorAll('[data-del-quiz]').forEach((b) => b.addEventListener('click', () => {
    state.quiz_questions = (state.quiz_questions || []).filter((x) => Number(x.id) !== Number(b.dataset.delQuiz));
    onSave?.(); showToast('Soal dihapus.'); redraw();
  }));
}
