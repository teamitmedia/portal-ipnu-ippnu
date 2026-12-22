import { escapeHtml, renderOrgBadge, compressImageToDataUrl, normalizeWaPhone, formatRp } from './renderers.js';

let activeRpTab = 'kalender'; // 'kalender' | 'surat' | 'kuis' | 'karya'
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let calOrgFilter = 'all';
let selectedCalDate = '';

// Quiz session state
let quizSession = null; // { paket, name, pac, list, idx, correct, answered, selectedOpt, finished }

// Pelajar Mart filters
let karyaSearch = '';
let karyaCat = 'all';

// Generator Surat state
const letterDraft = {
  org: 'IPNU',
  tingkatan: 'PAC',
  wilayah: 'Boyolangu',
  alamat: 'Sekretariat PAC IPNU IPPNU Boyolangu, Kabupaten Tulungagung',
  jenis: 'undangan',
  nomor: '',
  lampiran: '-',
  hal: 'Undangan Kegiatan',
  tujuan: 'Rekan/Rekanita Pengurus PR/PK Se-Kecamatan Boyolangu',
  acara: 'Masa Kesetiaan Anggota (MAKESTA) & Rapat Koordinasi',
  hari_tanggal: 'Minggu, 10 Januari 2027',
  waktu: '08.00 WIB s.d. Selesai',
  tempat: 'Aula MWC NU Kecamatan Boyolangu',
  catatan: 'Dimohon hadir 15 menit sebelum acara dimulai dengan mengenakan seragam/batik organisasi.',
  ketua: 'Ahmad Fauzi',
  sekretaris: 'Bagus Setiawan'
};

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function getTodayHijri() {
  try {
    return new Intl.DateTimeFormat('id-ID-u-ca-islamic', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  } catch {
    return '1448 H';
  }
}

function getTodayMasehi() {
  const d = new Date();
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()} M`;
}

function defaultLetterNumber(org, tingkatan) {
  const now = new Date();
  const bln = ROMAN_MONTHS[now.getMonth()];
  const thn = String(now.getFullYear()).slice(-2);
  const lvl = tingkatan || 'PAC';
  if (org === 'IPPNU') return `014/${lvl}/A/7455/${bln}/${thn}`;
  if (org === 'IPNU & IPPNU') return `014/${lvl}/A/7354-7455/${bln}/${thn}`;
  return `014/${lvl}/A/7354/${bln}/${thn}`;
}

function buildLetterBodyParagraphs(d) {
  const map = {
    undangan: {
      hal: `Undangan ${d.acara || 'Kegiatan'}`,
      pembuka: `Salam silaturahmi kami sampaikan, semoga Allah SWT senantiasa melimpahkan rahmat dan hidayah-Nya dalam setiap gerak pengabdian kita.`,
      isi: `Sehubungan dengan akan dilaksanakannya kegiatan <strong>${escapeHtml(d.acara)}</strong> oleh ${escapeHtml(d.tingkatan)} ${escapeHtml(d.org)} ${escapeHtml(d.wilayah)}, kami bermaksud mengundang Bapak/Ibu/Rekan/Rekanita untuk berkenan hadir pada:`,
      penutup: `Demikian surat undangan ini kami sampaikan. Atas perhatian dan kehadirannya kami ucapkan terima kasih.`
    },
    narasumber: {
      hal: `Permohonan Narasumber / Pelatih ${d.acara || ''}`.trim(),
      pembuka: `Salam silaturahmi kami haturkan, teriring doa semoga Bapak/Ibu/Rekan/Rekanita senantiasa dalam lindungan dan rahmat Allah SWT.`,
      isi: `Dalam rangka menyukseskan kegiatan <strong>${escapeHtml(d.acara)}</strong>, kami memohon kesediaan Bapak/Ibu/Rekan/Rekanita untuk berkenan hadir sebagai <strong>Narasumber / Pemateri</strong> pada jadwal berikut:`,
      penutup: `Besar harapan kami atas kesediaan Bapak/Ibu/Rekan/Rekanita. Atas perhatian dan kerja samanya kami haturkan terima kasih.`
    },
    mandat: {
      hal: `Surat Mandat / Delegasi ${d.acara || ''}`.trim(),
      pembuka: `Berdasarkan hasil musyawarah Pengurus Harian ${escapeHtml(d.tingkatan)} ${escapeHtml(d.org)} ${escapeHtml(d.wilayah)}, dengan ini kami memberikan mandat resmi kepada nama/delegasi yang tercantum untuk mewakili organisasi dalam kegiatan <strong>${escapeHtml(d.acara)}</strong>:`,
      isi: `Adapun rincian pelaksanaan kegiatan sebagaimana dimaksud adalah sebagai berikut:`,
      penutup: `Demikian surat mandat ini dibuat agar dapat dipergunakan sebagaimana mestinya serta dilaksanakan dengan penuh tanggung jawab.`
    },
    rekomendasi: {
      hal: `Surat Rekomendasi Peserta ${d.acara || 'Pengkaderan'}`,
      pembuka: `Salam silaturahmi kami sampaikan, semoga Allah SWT senantiasa memberikan petunjuk dan keberkahan dalam perjuangan pelajar NU.`,
      isi: `Dengan ini Pimpinan ${escapeHtml(d.tingkatan)} ${escapeHtml(d.org)} ${escapeHtml(d.wilayah)} memberikan <strong>Rekomendasi Resmi</strong> kepada kader kami (<strong>${escapeHtml(d.tujuan)}</strong>) untuk mengikuti kegiatan <strong>${escapeHtml(d.acara)}</strong> yang diselenggarakan pada:`,
      penutup: `Demikian surat rekomendasi ini kami berikan untuk digunakan sebagai syarat administrasi pendaftaran kegiatan tersebut.`
    },
    izin: {
      hal: `Permohonan Izin Tempat / Dispensasi ${d.acara || ''}`.trim(),
      pembuka: `Salam silaturahmi kami haturkan, semoga Allah SWT senantiasa melimpahkan kesehatan serta kesuksesan dalam menjalankan tugas sehari-hari.`,
      isi: `Sehubungan dengan penyelenggaraan kegiatan <strong>${escapeHtml(d.acara)}</strong>, kami mengajukan permohonan izin penggunaan tempat / dispensasi kegiatan bagi pelajar NU yang akan dilaksanakan pada:`,
      penutup: `Demikian surat permohonan ini kami ajukan. Atas izin dan dukungan Bapak/Ibu kami ucapkan terima kasih.`
    }
  };
  return map[d.jenis] || map.undangan;
}

function renderLetterPreviewHtml(d) {
  const b = buildLetterBodyParagraphs(d);
  const orgTitle = d.org === 'IPPNU'
    ? 'IKATAN PELAJAR PUTRI NAHDLATUL ULAMA'
    : (d.org === 'IPNU & IPPNU'
      ? 'IKATAN PELAJAR NAHDLATUL ULAMA &amp; IKATAN PELAJAR PUTRI NAHDLATUL ULAMA'
      : 'IKATAN PELAJAR NAHDLATUL ULAMA');
  const lvlTitle = d.tingkatan === 'PC'
    ? 'PIMPINAN CABANG'
    : (d.tingkatan === 'PR' ? 'PIMPINAN RANTING' : (d.tingkatan === 'PK' ? 'PIMPINAN KOMISARIAT' : 'PIMPINAN ANAK CABANG'));
  const nomor = (d.nomor || '').trim() || defaultLetterNumber(d.org, d.tingkatan);
  const hal = (d.hal || '').trim() || b.hal;
  const accent = d.org === 'IPPNU' ? '#0f766e' : '#065f46';
  const motto = d.org === 'IPPNU' ? 'Belajar • Berjuang • Bertaqwa (IPPNU)' : 'Belajar • Berjuang • Bertaqwa';

  return `
    <div class="letter-sheet bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-lg p-6 sm:p-10 mx-auto max-w-[740px] leading-relaxed" style="font-family:'Times New Roman',Georgia,serif;font-size:13px;">
      <!-- KOP SURAT -->
      <div class="text-center pb-3 mb-4" style="border-bottom:3.5px double ${accent};">
        <div style="font-weight:800;font-size:13px;letter-spacing:0.06em;color:${accent};">${lvlTitle}</div>
        <div style="font-weight:900;font-size:16px;letter-spacing:0.03em;color:${accent};">${orgTitle}</div>
        <div style="font-weight:800;font-size:13px;color:#0f172a;">${escapeHtml((d.wilayah || 'TULUNGAGUNG').toUpperCase())}</div>
        <div style="font-size:10.5px;color:#475569;margin-top:3px;font-family:'Plus Jakarta Sans',sans-serif;">${escapeHtml(d.alamat || 'Kabupaten Tulungagung, Jawa Timur')}</div>
      </div>

      <!-- NOMOR & TANGGAL -->
      <div class="flex flex-wrap justify-between gap-2 mb-4" style="font-size:12.5px;">
        <table style="border-collapse:collapse;">
          <tr><td style="padding-right:8px;">Nomor</td><td>: <strong>${escapeHtml(nomor)}</strong></td></tr>
          <tr><td style="padding-right:8px;">Lampiran</td><td>: ${escapeHtml(d.lampiran || '-')}</td></tr>
          <tr><td style="padding-right:8px;">Perihal</td><td>: <strong><u>${escapeHtml(hal)}</u></strong></td></tr>
        </table>
        <div class="text-right" style="font-size:12px;">
          <div>Tulungagung, <u>${escapeHtml(getTodayHijri())}</u></div>
          <div>${escapeHtml(getTodayMasehi())}</div>
        </div>
      </div>

      <!-- TUJUAN -->
      <div class="mb-4">
        <div>Kepada Yang Terhormat,</div>
        <div style="font-weight:700;">${escapeHtml(d.tujuan || 'Bapak/Ibu/Rekan/Rekanita')}</div>
        <div>di — <em>Tempat</em></div>
      </div>

      <!-- SALAM & ISI -->
      <p style="font-style:italic;font-weight:700;margin-bottom:8px;">Assalamu’alaikum Warahmatullahi Wabarakatuh</p>
      <p style="margin-bottom:8px;text-align:justify;text-indent:28px;">${b.pembuka}</p>
      <p style="margin-bottom:10px;text-align:justify;text-indent:28px;">${b.isi}</p>

      <table class="mb-3" style="margin-left:28px;border-collapse:collapse;">
        <tr><td style="padding:2px 14px 2px 0;font-weight:700;">Hari / Tanggal</td><td>: ${escapeHtml(d.hari_tanggal || '-')}</td></tr>
        <tr><td style="padding:2px 14px 2px 0;font-weight:700;">Waktu</td><td>: ${escapeHtml(d.waktu || '-')}</td></tr>
        <tr><td style="padding:2px 14px 2px 0;font-weight:700;">Tempat</td><td>: ${escapeHtml(d.tempat || '-')}</td></tr>
        <tr><td style="padding:2px 14px 2px 0;font-weight:700;">Agenda</td><td>: ${escapeHtml(d.acara || '-')}</td></tr>
      </table>

      ${d.catatan ? `<p style="margin-bottom:8px;text-align:justify;text-indent:28px;">${escapeHtml(d.catatan)}</p>` : ''}
      <p style="margin-bottom:8px;text-align:justify;text-indent:28px;">${b.penutup}</p>
      <p style="font-style:italic;font-weight:700;margin-bottom:2px;">Wallahul Muwaffiq Ilaa Aqwamith Thariq</p>
      <p style="font-style:italic;font-weight:700;margin-bottom:18px;">Wassalamu’alaikum Warahmatullahi Wabarakatuh</p>

      <!-- TANDA TANGAN -->
      <div class="text-center mb-2" style="font-weight:700;font-size:12px;">
        ${lvlTitle} ${escapeHtml(d.org)} ${escapeHtml((d.wilayah || '').toUpperCase())}
      </div>
      <div class="grid grid-cols-2 gap-6 text-center pt-1">
        <div>
          <div style="font-weight:700;">Ketua</div>
          <div style="height:56px;"></div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(d.ketua || '.......................')}</div>
        </div>
        <div>
          <div style="font-weight:700;">Sekretaris</div>
          <div style="height:56px;"></div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(d.sekretaris || '.......................')}</div>
        </div>
      </div>

      <div class="mt-6 pt-2 text-center" style="border-top:1px dashed #cbd5e1;font-size:10px;color:#64748b;font-family:'Plus Jakarta Sans',sans-serif;">
        ${motto} • Dicetak melalui Portal PC IPNU IPPNU Kabupaten Tulungagung
      </div>
    </div>
  `;
}

function buildLetterWaText(d) {
  const b = buildLetterBodyParagraphs(d);
  const hal = (d.hal || '').trim() || b.hal;
  const nomor = (d.nomor || '').trim() || defaultLetterNumber(d.org, d.tingkatan);
  return [
    `*Assalamu'alaikum Warahmatullahi Wabarakatuh*`,
    `Kepada Yth. *${d.tujuan}*`,
    ``,
    `Perihal: *${hal}*`,
    `Nomor: ${nomor}`,
    ``,
    `Menginformasikan kegiatan *${d.acara}* oleh ${d.tingkatan} ${d.org} ${d.wilayah}:`,
    `• Hari/Tgl: ${d.hari_tanggal}`,
    `• Waktu: ${d.waktu}`,
    `• Tempat: ${d.tempat}`,
    d.catatan ? `• Catatan: ${d.catatan}` : '',
    ``,
    `Atas perhatian dan kehadirannya kami sampaikan terima kasih.`,
    `*Wallahul Muwaffiq Ilaa Aqwamith Thariq*`,
    `*Wassalamu'alaikum Warahmatullahi Wabarakatuh*`,
    `_${d.tingkatan} ${d.org} ${d.wilayah}_`
  ].filter(Boolean).join('\n');
}

function getAllCalendarItems(state) {
  const evItems = (state.events || [])
    .filter((e) => e.approval_status === 'approved' && e.start_date)
    .map((e) => ({
      id: `ev-${e.id}`,
      eventId: e.id,
      date: String(e.start_date).slice(0, 10),
      endDate: e.end_date ? String(e.end_date).slice(0, 10) : '',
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
      endDate: '',
      title: a.title,
      org: a.org || 'IPNU & IPPNU',
      category: a.category || 'Agenda',
      location: a.location || 'Tulungagung',
      organizer: 'Agenda Bersama',
      note: a.note || '',
      source: 'agenda'
    }));

  return [...evItems, ...agItems].sort((a, b) => a.date.localeCompare(b.date));
}

function renderHeroBanner(tab) {
  const meta = {
    kalender: {
      badge: 'Kalender Bersama Se-Tulungagung',
      title: 'Kalender Agenda & Jadwal Kaderisasi',
      sub: 'Pantau seluruh jadwal Makesta, Lakmud, rapat koordinasi, dan Harlah NU dalam satu kalender agar kegiatan antar PAC tidak saling bentrok.',
      icon: `
        <svg class="w-14 h-14 rp-float-icon text-[#a3e635]" viewBox="0 0 64 64" fill="none">
          <rect x="8" y="14" width="48" height="42" rx="12" fill="rgba(255,255,255,0.12)" stroke="#a3e635" stroke-width="2.5"/>
          <path d="M8 26h48" stroke="#a3e635" stroke-width="2.5"/>
          <path d="M22 8v12M42 8v12" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          <circle cx="22" cy="36" r="3" fill="#ffffff"/>
          <circle cx="32" cy="36" r="3" fill="#a3e635"/>
          <circle cx="42" cy="36" r="3" fill="#ffffff"/>
          <circle cx="22" cy="46" r="3" fill="#a3e635"/>
          <circle cx="32" cy="46" r="3" fill="#ffffff"/>
        </svg>
      `
    },
    surat: {
      badge: 'Administrasi Instan IPNU & IPPNU',
      title: 'Generator Surat Resmi Otomatis',
      sub: 'Buat draf surat undangan, permohonan pemateri, mandat, rekomendasi, atau izin kegiatan berformat resmi lengkap dengan Kop Surat & tanda tangan — siap cetak PDF atau kirim WA.',
      icon: `
        <svg class="w-14 h-14 rp-float-icon text-[#a3e635]" viewBox="0 0 64 64" fill="none">
          <rect x="12" y="8" width="34" height="46" rx="8" fill="rgba(255,255,255,0.12)" stroke="#ffffff" stroke-width="2.4"/>
          <path d="M20 20h18M20 28h18M20 36h11" stroke="#a3e635" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M40 42l12-12 4 4-12 12-6 2 2-6z" fill="#a3e635" stroke="#181b2c" stroke-width="1.8"/>
        </svg>
      `
    },
    kuis: {
      badge: 'Belajar Sambil Bermain • Tryout Makesta',
      title: 'Kuis Interaktif Aswaja & Ke-IPNU-IPPNU-an',
      sub: 'Uji pemahaman sejarah NU, trilogi pelajar, dan keorganisasian lengkap dengan pembahasan setiap soal dan papan skor tertinggi se-Tulungagung.',
      icon: `
        <svg class="w-14 h-14 rp-float-icon text-[#a3e635]" viewBox="0 0 64 64" fill="none">
          <path d="M32 10c-10 0-17 7-17 16 0 6 3 10 7 13v5h20v-5c4-3 7-7 7-13 0-9-7-16-17-16z" fill="rgba(255,255,255,0.12)" stroke="#a3e635" stroke-width="2.5"/>
          <path d="M24 50h16M27 55h10" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M32 20v8M28 24h8" stroke="#a3e635" stroke-width="2.5" stroke-linecap="round"/>
        </svg>
      `
    },
    karya: {
      badge: 'Ekonomi & Kreativitas Pelajar Tulungagung',
      title: 'Pelajar Mart & Etalase Karya Kader',
      sub: 'Temukan produk UMKM kader, jasa desain/media, konveksi jas IPNU/IPPNU, hingga karya tulis pelajar NU Tulungagung — atau promosikan karyamu secara gratis!',
      icon: `
        <svg class="w-14 h-14 rp-float-icon text-[#a3e635]" viewBox="0 0 64 64" fill="none">
          <path d="M14 24h36l-3 28a6 6 0 01-6 5H23a6 6 0 01-6-5l-3-28z" fill="rgba(255,255,255,0.12)" stroke="#ffffff" stroke-width="2.4"/>
          <path d="M23 24v-4a9 9 0 0118 0v4" stroke="#a3e635" stroke-width="2.8" stroke-linecap="round"/>
          <circle cx="32" cy="39" r="5" fill="#a3e635"/>
        </svg>
      `
    }
  };
  const m = meta[tab] || meta.kalender;
  return `
    <div class="navy-surface rounded-[28px] p-6 sm:p-8 text-white relative overflow-hidden">
      <div class="floating-orb-deco absolute -right-10 -top-10 w-44 h-44 rounded-full bg-brand-600/35 blur-2xl pointer-events-none"></div>
      <div class="floating-orb-deco-alt absolute left-10 -bottom-12 w-36 h-36 rounded-full bg-[#a3e635]/20 blur-2xl pointer-events-none"></div>
      <div class="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div class="space-y-2 max-w-2xl">
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[#a3e635] text-[10px] font-extrabold uppercase tracking-wider">
            <span class="w-1.5 h-1.5 rounded-full bg-[#a3e635] live-pulse-dot"></span>
            ${m.badge}
          </span>
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">${m.title}</h1>
          <p class="text-xs sm:text-sm text-white/75 leading-relaxed">${m.sub}</p>
        </div>
        <div class="shrink-0 w-20 h-20 rounded-3xl bg-white/10 border border-white/15 flex items-center justify-center shadow-lg">
          ${m.icon}
        </div>
      </div>
    </div>
  `;
}

export function renderRuangPelajarPage({
  mountId = 'ruangPelajarMount',
  initialTab = null,
  state,
  currentProfile,
  onSave,
  showToast,
  openRegModal,
  openEventDetailModal,
  printModalSheet
}) {
  if (initialTab && ['kalender', 'surat', 'kuis', 'karya'].includes(initialTab)) {
    activeRpTab = initialTab;
  }
  const mount = document.getElementById(mountId);
  if (!mount) return;

  const redraw = () => renderRuangPelajarPage({
    mountId, initialTab: null, state, currentProfile, onSave, showToast,
    openRegModal, openEventDetailModal, printModalSheet
  });

  const tabDefs = [
    ['kalender', '1. Kalender Agenda'],
    ['surat', '2. Generator Surat'],
    ['kuis', '3. Kuis Aswaja'],
    ['karya', '4. Pelajar Mart & Karya']
  ];

  let bodyHtml = '';

  /* ==================== TAB 1: KALENDER AGENDA BERSAMA ==================== */
  if (activeRpTab === 'kalender') {
    const allItems = getAllCalendarItems(state).filter((it) =>
      calOrgFilter === 'all' || String(it.org || '').includes(calOrgFilter)
    );
    const firstDay = new Date(calYear, calMonth, 1).getDay(); // 0 = Minggu
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const todayIso = new Date().toISOString().slice(0, 10);
    const monthPrefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;

    const byDate = {};
    allItems.forEach((it) => {
      if (!byDate[it.date]) byDate[it.date] = [];
      byDate[it.date].push(it);
    });

    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push('<div class="h-14 sm:h-20 rounded-xl bg-slate-50/50"></div>');
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      const dayEvents = byDate[iso] || [];
      const isToday = iso === todayIso;
      const isSel = iso === selectedCalDate;
      cells.push(`
        <button type="button" data-cal-day="${iso}" class="h-14 sm:h-20 p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${isSel ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-200' : (isToday ? 'border-[#a3e635] bg-lime-50/60' : 'border-slate-200/80 bg-white hover:border-brand-500')}">
          <div class="flex items-center justify-between">
            <span class="text-[11px] sm:text-xs font-extrabold ${isToday ? 'text-brand-700' : 'text-[#181b2c]'}">${d}</span>
            ${dayEvents.length ? `<span class="px-1.5 py-0.5 rounded-full bg-brand-600 text-white text-[9px] font-bold">${dayEvents.length}</span>` : ''}
          </div>
          <div class="space-y-0.5 overflow-hidden">
            ${dayEvents.slice(0, 2).map((ev) => `
              <div class="truncate text-[9px] font-bold px-1 rounded ${ev.source === 'event' ? 'bg-emerald-100 text-emerald-800' : 'bg-violet-100 text-violet-800'}">${escapeHtml(ev.title)}</div>
            `).join('')}
          </div>
        </button>
      `);
    }

    const monthItems = allItems.filter((it) => it.date.startsWith(monthPrefix));
    const focusedItems = selectedCalDate ? (byDate[selectedCalDate] || []) : monthItems;

    bodyHtml = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-8 porcelain-card rounded-[28px] p-4 sm:p-6 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <button type="button" data-cal-nav="-1" class="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-[#181b2c] hover:text-white font-bold cursor-pointer">&larr;</button>
              <h2 class="font-display text-base sm:text-lg font-extrabold text-[#181b2c] min-w-[155px] text-center">${MONTH_NAMES[calMonth]} ${calYear}</h2>
              <button type="button" data-cal-nav="1" class="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-[#181b2c] hover:text-white font-bold cursor-pointer">&rarr;</button>
              <button type="button" data-cal-today class="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[11px] font-bold cursor-pointer">Bulan Ini</button>
            </div>
            <select data-cal-org class="px-3.5 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-bold">
              <option value="all" ${calOrgFilter === 'all' ? 'selected' : ''}>IPNU &amp; IPPNU</option>
              <option value="IPNU" ${calOrgFilter === 'IPNU' ? 'selected' : ''}>IPNU</option>
              <option value="IPPNU" ${calOrgFilter === 'IPPNU' ? 'selected' : ''}>IPPNU</option>
            </select>
          </div>
          <div class="grid grid-cols-7 gap-1 sm:gap-2 text-center text-[10px] font-extrabold uppercase text-slate-400">
            <div>Min</div><div>Sen</div><div>Sel</div><div>Rab</div><div>Kam</div><div>Jum</div><div>Sab</div>
          </div>
          <div class="grid grid-cols-7 gap-1 sm:gap-2">${cells.join('')}</div>
          <div class="flex flex-wrap items-center gap-3 pt-1 text-[10px] text-slate-500">
            <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Event Pendaftaran Resmi</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-brand-600"></span> Agenda PC / Harlah NU</span>
          </div>
        </div>

        <div class="lg:col-span-4 porcelain-card rounded-[28px] p-5 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="font-display text-sm font-extrabold text-[#181b2c]">${selectedCalDate ? `Agenda Tanggal ${selectedCalDate}` : `Jadwal ${MONTH_NAMES[calMonth]} ${calYear}`}</h3>
              <p class="text-[11px] text-slate-500">${focusedItems.length} kegiatan ditemukan</p>
            </div>
            ${selectedCalDate ? `<button type="button" data-cal-clear class="px-2.5 py-1 rounded-full bg-slate-100 text-[10px] font-bold cursor-pointer">Semua Bulan</button>` : ''}
          </div>
          <div class="space-y-2.5 max-h-[430px] overflow-y-auto pr-1 text-xs">
            ${focusedItems.map((it) => `
              <div class="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-1">
                  <span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">${escapeHtml(it.date)}</span>
                  ${renderOrgBadge(it.org)}
                </div>
                <div class="font-display font-extrabold text-[#181b2c]">${escapeHtml(it.title)}</div>
                <div class="text-[11px] text-slate-500">${escapeHtml(it.category)} • ${escapeHtml(it.location)}</div>
                ${it.note ? `<div class="text-[11px] text-slate-600 italic">${escapeHtml(it.note)}</div>` : ''}
                ${it.source === 'event' ? `
                  <div class="flex gap-1.5 pt-1">
                    <button type="button" data-cal-detail="${it.eventId}" class="px-3 py-1 rounded-full border border-slate-200 text-[10px] font-bold cursor-pointer">Detail</button>
                    <button type="button" data-cal-reg="${it.eventId}" class="flex-1 py-1 rounded-full bg-brand-600 text-white text-[10px] font-bold cursor-pointer">Daftar (${formatRp(it.fee)})</button>
                  </div>
                ` : ''}
              </div>
            `).join('') || '<div class="py-6 text-center text-slate-400">Tidak ada agenda di tanggal/bulan ini.</div>'}
          </div>
          <div class="pt-3 border-t border-slate-200 space-y-2">
            <div class="text-[11px] font-bold text-[#181b2c]">Agenda Mendatang Lainnya:</div>
            <div class="space-y-1.5 text-[11px]">
              ${allItems.slice(0, 4).map((it) => `
                <button type="button" data-cal-jump="${it.date}" class="w-full text-left p-2 rounded-xl bg-slate-50 hover:bg-brand-50 flex items-center justify-between gap-2 cursor-pointer">
                  <span class="truncate font-semibold text-[#181b2c]">${escapeHtml(it.title)}</span>
                  <span class="font-mono text-[10px] text-brand-700 shrink-0">${escapeHtml(it.date)}</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* ==================== TAB 2: GENERATOR SURAT RESMI ==================== */
  if (activeRpTab === 'surat') {
    bodyHtml = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form data-letter-form class="lg:col-span-5 porcelain-card rounded-[28px] p-5 space-y-3 text-xs">
          <div class="flex items-center justify-between">
            <h2 class="font-display text-base font-extrabold text-[#181b2c]">Isi Data Surat Resmi</h2>
            <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">Format IPNU/IPPNU</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-bold text-slate-600 mb-1">Organisasi</label>
              <select name="org" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold">
                <option value="IPNU" ${letterDraft.org === 'IPNU' ? 'selected' : ''}>IPNU (Kode 7354)</option>
                <option value="IPPNU" ${letterDraft.org === 'IPPNU' ? 'selected' : ''}>IPPNU (Kode 7455)</option>
                <option value="IPNU & IPPNU" ${letterDraft.org === 'IPNU & IPPNU' ? 'selected' : ''}>Bersama (IPNU-IPPNU)</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">Jenis Surat</label>
              <select name="jenis" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold">
                <option value="undangan" ${letterDraft.jenis === 'undangan' ? 'selected' : ''}>Undangan Kegiatan</option>
                <option value="narasumber" ${letterDraft.jenis === 'narasumber' ? 'selected' : ''}>Permohonan Pemateri</option>
                <option value="mandat" ${letterDraft.jenis === 'mandat' ? 'selected' : ''}>Surat Mandat / Delegasi</option>
                <option value="rekomendasi" ${letterDraft.jenis === 'rekomendasi' ? 'selected' : ''}>Surat Rekomendasi</option>
                <option value="izin" ${letterDraft.jenis === 'izin' ? 'selected' : ''}>Permohonan Izin Tempat</option>
              </select>
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block font-bold text-slate-600 mb-1">Tingkatan</label>
              <select name="tingkatan" class="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-bold">
                <option value="PC" ${letterDraft.tingkatan === 'PC' ? 'selected' : ''}>PC</option>
                <option value="PAC" ${letterDraft.tingkatan === 'PAC' ? 'selected' : ''}>PAC</option>
                <option value="PR" ${letterDraft.tingkatan === 'PR' ? 'selected' : ''}>PR</option>
                <option value="PK" ${letterDraft.tingkatan === 'PK' ? 'selected' : ''}>PK</option>
              </select>
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-slate-600 mb-1">Nama Wilayah / Lembaga</label>
              <input name="wilayah" type="text" value="${escapeHtml(letterDraft.wilayah)}" placeholder="mis: Boyolangu / MAN 2 Tulungagung" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            </div>
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">Alamat Kop Surat</label>
            <input name="alamat" type="text" value="${escapeHtml(letterDraft.alamat)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-bold text-slate-600 mb-1">Nomor Surat (Kosong = Auto)</label>
              <input name="nomor" type="text" value="${escapeHtml(letterDraft.nomor)}" placeholder="${escapeHtml(defaultLetterNumber(letterDraft.org, letterDraft.tingkatan))}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">Lampiran</label>
              <input name="lampiran" type="text" value="${escapeHtml(letterDraft.lampiran)}" placeholder="- atau 1 bendel" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            </div>
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">Perihal (Kosong = Otomatis)</label>
            <input name="hal" type="text" value="${escapeHtml(letterDraft.hal)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">Kepada Yth. / Nama Kader Direkomendasikan</label>
            <input name="tujuan" type="text" value="${escapeHtml(letterDraft.tujuan)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">Nama Acara / Kegiatan</label>
            <input name="acara" type="text" value="${escapeHtml(letterDraft.acara)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-bold text-slate-600 mb-1">Hari / Tanggal</label>
              <input name="hari_tanggal" type="text" value="${escapeHtml(letterDraft.hari_tanggal)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">Waktu</label>
              <input name="waktu" type="text" value="${escapeHtml(letterDraft.waktu)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            </div>
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">Tempat Pelaksanaan</label>
            <input name="tempat" type="text" value="${escapeHtml(letterDraft.tempat)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">Catatan Tambahan (Opsional)</label>
            <textarea name="catatan" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white">${escapeHtml(letterDraft.catatan)}</textarea>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-bold text-slate-600 mb-1">Nama Ketua</label>
              <input name="ketua" type="text" value="${escapeHtml(letterDraft.ketua)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">Nama Sekretaris</label>
              <input name="sekretaris" type="text" value="${escapeHtml(letterDraft.sekretaris)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            </div>
          </div>
        </form>

        <div class="lg:col-span-7 space-y-3">
          <div class="porcelain-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="font-bold text-[#181b2c]">Pratinjau Langsung Kertas A4</span>
            <div class="flex flex-wrap gap-2">
              <button type="button" data-letter-copy-wa class="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">Salin Teks WA</button>
              <button type="button" data-letter-print class="px-4 py-2 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Cetak / Simpan PDF</button>
            </div>
          </div>
          <div id="letterLivePreview">${renderLetterPreviewHtml(letterDraft)}</div>
        </div>
      </div>
    `;
  }

  /* ==================== TAB 3: KUIS / TRYOUT ASWAJA ==================== */
  if (activeRpTab === 'kuis') {
    const allQ = state.quiz_questions || [];
    const pakets = ['Semua Paket', ...Array.from(new Set(allQ.map((q) => q.paket || 'Umum')))];
    const scores = [...(state.quiz_scores || [])].sort((a, b) => (b.score - a.score) || (b.correct - a.correct)).slice(0, 8);

    let quizCardHtml = '';
    if (!quizSession) {
      quizCardHtml = `
        <form data-quiz-start class="porcelain-card rounded-[28px] p-6 space-y-4 text-xs">
          <div class="space-y-1">
            <span class="inline-block px-3 py-1 rounded-full bg-brand-50 text-brand-700 font-bold text-[10px]">Siap Uji Wawasan?</span>
            <h2 class="font-display text-xl font-extrabold text-[#181b2c]">Mulai Kuis Aswaja &amp; Ke-IPNU-IPPNU-an</h2>
            <p class="text-slate-500">Pilih paket materi lalu jawab pertanyaan pilihan ganda. Pembahasan muncul otomatis di setiap soal!</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block font-bold text-slate-600 mb-1">Nama Peserta *</label>
              <input name="q_name" type="text" required value="${escapeHtml(currentProfile?.full_name || '')}" placeholder="Nama lengkap kamu" class="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">Asal PAC / Sekolah</label>
              <input name="q_pac" type="text" value="${escapeHtml(currentProfile?.wilayah?.nama || '')}" placeholder="mis: PAC Boyolangu" class="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            </div>
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1.5">Pilih Paket Soal</label>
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
          <button type="submit" class="px-6 py-3 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold shadow-md cursor-pointer">Mulai Kuis Sekarang &rarr;</button>
        </form>
      `;
    } else if (quizSession.finished) {
      const pct = Math.round((quizSession.correct / Math.max(1, quizSession.list.length)) * 100);
      const badge = pct >= 90 ? ['Calon Instruktur Utama', 'bg-emerald-100 text-emerald-800']
        : (pct >= 70 ? ['Kader Militan Aswaja', 'bg-brand-100 text-brand-700']
          : ['Pelajar Semangat Belajar', 'bg-amber-100 text-amber-800']);
      quizCardHtml = `
        <div class="porcelain-card rounded-[28px] p-6 sm:p-8 text-center space-y-4">
          <span class="inline-block px-3.5 py-1 rounded-full font-extrabold text-xs ${badge[1]}">${badge[0]}</span>
          <div class="font-display text-5xl font-extrabold text-brand-600">${pct}<span class="text-xl text-slate-400">/100</span></div>
          <div class="text-sm font-bold text-[#181b2c]">Selamat, ${escapeHtml(quizSession.name)}!</div>
          <p class="text-xs text-slate-500">Kamu menjawab benar <strong>${quizSession.correct} dari ${quizSession.list.length}</strong> soal pada paket <strong>${escapeHtml(quizSession.paket)}</strong>.</p>
          <div class="flex flex-wrap justify-center gap-2 pt-2">
            <button type="button" data-quiz-reset class="px-5 py-2.5 rounded-full bg-brand-600 text-white text-xs font-bold cursor-pointer">Main Kuis Lagi</button>
            <button type="button" data-quiz-open-nupedia class="px-5 py-2.5 rounded-full bg-[#181b2c] text-[#a3e635] text-xs font-bold cursor-pointer">Perdalam di NUPEDIA &rarr;</button>
          </div>
        </div>
      `;
    } else {
      const q = quizSession.list[quizSession.idx];
      const prog = Math.round(((quizSession.idx + (quizSession.answered ? 1 : 0)) / Math.max(1, quizSession.list.length)) * 100);
      quizCardHtml = `
        <div class="porcelain-card rounded-[28px] p-6 space-y-4 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 font-bold">Soal ${quizSession.idx + 1} / ${quizSession.list.length}</span>
            <span class="font-bold text-slate-500">${escapeHtml(q.paket || 'Aswaja')} • Benar: ${quizSession.correct}</span>
          </div>
          <div class="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r from-[#6338f6] to-[#a3e635] transition-all duration-300" style="width:${prog}%;"></div>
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
              <div class="font-extrabold">${quizSession.selectedOpt === Number(q.answer) ? 'Benar sekali!' : 'Kurang tepat — ini penjelasannya:'}</div>
              <div class="leading-relaxed">${escapeHtml(q.explanation || 'Tetap semangat belajar Aswaja & keorganisasian!')}</div>
            </div>
            <div class="flex justify-end">
              <button type="button" data-quiz-next class="px-5 py-2.5 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">
                ${quizSession.idx + 1 < quizSession.list.length ? 'Soal Berikutnya →' : 'Lihat Skor Akhir →'}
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
                    <div class="text-[10px] text-slate-400 truncate">${escapeHtml(s.pac || 'Tulungagung')} • ${escapeHtml(s.paket || '')}</div>
                  </div>
                </div>
                <span class="font-display text-base font-extrabold text-brand-700 shrink-0">${s.score}</span>
              </div>
            `).join('') || '<div class="text-slate-400 text-center py-6">Jadilah yang pertama mencetak skor!</div>'}
          </div>
        </div>
      </div>
    `;
  }

  /* ==================== TAB 4: PELAJAR MART & ETALASE KARYA ==================== */
  if (activeRpTab === 'karya') {
    const approved = (state.pelajar_works || []).filter((w) => (w.status || 'approved') === 'approved');
    const cats = ['all', 'UMKM & Produk', 'Kuliner Kader', 'Desain & Media', 'Karya Tulis & Esai', 'Jasa Kreatif'];
    const filtered = approved.filter((w) =>
      (karyaCat === 'all' || w.category === karyaCat) &&
      (!karyaSearch || `${w.title} ${w.creator_name} ${w.pac_name} ${w.description}`.toLowerCase().includes(karyaSearch.toLowerCase()))
    );

    bodyHtml = `
      <div class="space-y-5">
        <div class="porcelain-card rounded-[26px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex flex-wrap items-center gap-2 flex-1">
            <input type="text" data-karya-search value="${escapeHtml(karyaSearch)}" placeholder="Cari produk, jasa, atau karya kader..." class="px-4 py-2 rounded-full border border-slate-200 bg-slate-50 w-full sm:w-64" />
            <div class="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-0.5">
              ${cats.map((c) => `
                <button type="button" data-karya-cat="${escapeHtml(c)}" class="shrink-0 px-3 py-1.5 rounded-full font-bold cursor-pointer ${karyaCat === c ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-600'}">${c === 'all' ? 'Semua' : escapeHtml(c)}</button>
              `).join('')}
            </div>
          </div>
          <button type="button" data-toggle-karya-form class="px-4 py-2.5 rounded-full bg-[#181b2c] text-[#a3e635] font-bold shrink-0 cursor-pointer">+ Ajukan Karya / Produk</button>
        </div>

        <form data-karya-submit-form class="hidden porcelain-card rounded-[28px] p-5 sm:p-6 space-y-3 text-xs">
          <div class="font-display text-base font-extrabold text-[#181b2c]">Promosikan Produk UMKM atau Karya Pelajar NU</div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input name="title" type="text" required placeholder="Judul Produk / Karya *" class="sm:col-span-2 px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <select name="category" class="px-3 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 font-semibold">
              <option>UMKM &amp; Produk</option><option>Kuliner Kader</option><option>Desain &amp; Media</option><option>Karya Tulis &amp; Esai</option><option>Jasa Kreatif</option>
            </select>
            <input name="creator_name" type="text" required value="${escapeHtml(currentProfile?.full_name || '')}" placeholder="Nama Pemilik / Kreator *" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <input name="pac_name" type="text" required value="${escapeHtml(currentProfile?.wilayah?.nama || '')}" placeholder="Asal PAC / PR / PK *" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <select name="organisasi" class="px-3 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 font-bold">
              <option value="IPNU & IPPNU">IPNU &amp; IPPNU</option><option value="IPNU">IPNU</option><option value="IPPNU">IPPNU</option>
            </select>
            <input name="price_label" type="text" placeholder="Harga / Label (mis: Rp 25.000 / Gratis)" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <input name="phone_wa" type="text" required value="${escapeHtml(currentProfile?.phone_wa || '')}" placeholder="No. WhatsApp Pemesanan *" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
            <input name="link_url" type="url" placeholder="Link Katalog / IG / Drive (opsional)" class="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50" />
          </div>
          <textarea name="description" rows="2" required placeholder="Jelaskan singkat produk, jasa, atau karya kamu..." class="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50"></textarea>
          <div class="flex flex-wrap items-center gap-3">
            <label class="px-4 py-2 rounded-full bg-brand-50 text-brand-700 border border-brand-200 font-bold cursor-pointer">
              Upload Foto Produk / Cover
              <input type="file" accept="image/*" data-karya-img-file class="hidden" />
            </label>
            <input type="hidden" name="image_url" />
            <span data-karya-img-status class="text-[11px] text-slate-500">Opsional — foto otomatis dioptimalkan.</span>
          </div>
          <button type="submit" class="px-6 py-2.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">Kirim ke Etalase Pelajar</button>
        </form>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          ${filtered.map((w) => {
            const wa = normalizeWaPhone(w.phone_wa || '');
            const waMsg = encodeURIComponent(`Assalamualaikum ${w.creator_name}, saya melihat "${w.title}" di Pelajar Mart Portal PC IPNU IPPNU Tulungagung dan ingin bertanya lebih lanjut.`);
            return `
              <article class="porcelain-card porcelain-card-interactive spotlight-card rounded-[26px] overflow-hidden flex flex-col justify-between text-xs">
                <div>
                  <div class="relative h-44 bg-slate-900 overflow-hidden">
                    <img src="${escapeHtml(w.image_url || './assets/slide-pac.svg')}" alt="${escapeHtml(w.title)}" class="w-full h-full object-cover" />
                    <div class="absolute inset-0 bg-gradient-to-t from-[#181b2c]/80 via-transparent to-transparent"></div>
                    <div class="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                      <span class="px-2.5 py-0.5 rounded-full bg-white/95 text-[#181b2c] text-[10px] font-extrabold">${escapeHtml(w.category)}</span>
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
                    ${wa ? `<a href="https://wa.me/${wa}?text=${waMsg}" target="_blank" rel="noopener" class="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold">Chat WA</a>` : ''}
                  </div>
                </div>
              </article>
            `;
          }).join('') || '<div class="col-span-full porcelain-card rounded-3xl p-8 text-center text-xs text-slate-400">Belum ada karya/produk sesuai pencarian.</div>'}
        </div>
      </div>
    `;
  }

  mount.innerHTML = `
    <div class="space-y-6">
      ${renderHeroBanner(activeRpTab)}
      <div class="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar gap-2 pb-1 text-xs">
        ${tabDefs.map(([key, lbl]) => `
          <button type="button" data-rp-tab="${key}" class="shrink-0 px-4 py-2.5 rounded-full font-bold transition cursor-pointer ${activeRpTab === key ? 'bg-brand-600 text-white shadow-md' : 'bg-white border border-slate-200 text-[#181b2c] hover:border-brand-500'}">${lbl}</button>
        `).join('')}
      </div>
      ${bodyHtml}
    </div>
  `;

  // Bind sub-tabs
  mount.querySelectorAll('[data-rp-tab]').forEach((b) => b.addEventListener('click', () => {
    activeRpTab = b.dataset.rpTab;
    redraw();
  }));

  // Bind Tab 1: Kalender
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
  mount.querySelectorAll('[data-cal-jump]').forEach((b) => b.addEventListener('click', () => {
    const [y, m] = b.dataset.calJump.split('-').map(Number);
    if (y && m) { calYear = y; calMonth = m - 1; selectedCalDate = b.dataset.calJump; redraw(); }
  }));
  mount.querySelectorAll('[data-cal-detail]').forEach((b) => b.addEventListener('click', () => openEventDetailModal?.(Number(b.dataset.calDetail))));
  mount.querySelectorAll('[data-cal-reg]').forEach((b) => b.addEventListener('click', () => openRegModal?.(Number(b.dataset.calReg))));

  // Bind Tab 2: Generator Surat
  const lForm = mount.querySelector('[data-letter-form]');
  if (lForm) {
    const syncPreview = () => {
      ['org', 'jenis', 'tingkatan', 'wilayah', 'alamat', 'nomor', 'lampiran', 'hal', 'tujuan', 'acara', 'hari_tanggal', 'waktu', 'tempat', 'catatan', 'ketua', 'sekretaris'].forEach((k) => {
        if (lForm.elements[k]) letterDraft[k] = lForm.elements[k].value;
      });
      const prev = document.getElementById('letterLivePreview');
      if (prev) prev.innerHTML = renderLetterPreviewHtml(letterDraft);
    };
    lForm.addEventListener('input', syncPreview);
    lForm.addEventListener('change', syncPreview);
  }
  mount.querySelector('[data-letter-copy-wa]')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(buildLetterWaText(letterDraft)).catch(() => {});
    showToast('Teks ringkas surat untuk WhatsApp disalin!');
  });
  mount.querySelector('[data-letter-print]')?.addEventListener('click', () => {
    document.getElementById('infoModalTitle').textContent = 'Cetak Surat Resmi (A4)';
    document.getElementById('infoModalBody').innerHTML = `
      <div class="no-print flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-brand-50 text-brand-700 text-xs">
        <span>Pilih kertas <strong>A4</strong> saat mencetak atau menyimpan sebagai PDF.</span>
        <button type="button" onclick="printModalSheet()" class="px-4 py-2 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Cetak / Simpan PDF Sekarang</button>
      </div>
      ${renderLetterPreviewHtml(letterDraft)}
    `;
    document.getElementById('infoModal').classList.remove('hidden');
    if (printModalSheet) setTimeout(() => printModalSheet(), 180);
  });

  // Bind Tab 3: Kuis Aswaja
  mount.querySelector('[data-quiz-start]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const paket = f.elements.q_paket.value;
    const pool = paket === 'Semua Paket' ? (state.quiz_questions || []) : (state.quiz_questions || []).filter((q) => q.paket === paket);
    if (!pool.length) return showToast('Belum ada soal di paket ini.');
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    quizSession = {
      paket,
      name: f.elements.q_name.value.trim() || 'Pelajar NU',
      pac: f.elements.q_pac.value.trim() || 'Tulungagung',
      list: shuffled,
      idx: 0,
      correct: 0,
      answered: false,
      selectedOpt: -1,
      finished: false
    };
    redraw();
  });
  mount.querySelectorAll('[data-quiz-opt]').forEach((b) => b.addEventListener('click', () => {
    if (!quizSession || quizSession.answered) return;
    const choice = Number(b.dataset.quizOpt);
    const curQ = quizSession.list[quizSession.idx];
    quizSession.answered = true;
    quizSession.selectedOpt = choice;
    if (choice === Number(curQ.answer)) quizSession.correct++;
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
      if (onSave) onSave();
      showToast(`Skor ${score} tercatat di papan skor!`);
    }
    redraw();
  });
  mount.querySelector('[data-quiz-reset]')?.addEventListener('click', () => {
    quizSession = null;
    redraw();
  });
  mount.querySelector('[data-quiz-open-nupedia]')?.addEventListener('click', () => {
    window.openNupediaItem?.(null);
  });

  // Bind Tab 4: Pelajar Mart & Karya
  mount.querySelector('[data-karya-search]')?.addEventListener('input', (e) => {
    karyaSearch = e.target.value;
    redraw();
  });
  mount.querySelectorAll('[data-karya-cat]').forEach((b) => b.addEventListener('click', () => {
    karyaCat = b.dataset.karyaCat;
    redraw();
  }));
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
      if (st) st.textContent = 'Foto produk siap dikirim!';
    });
    kForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const isAdmin = currentProfile && currentProfile.role === 'admin_main';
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
      if (onSave) onSave();
      showToast(isAdmin ? 'Karya langsung tayang di Pelajar Mart!' : 'Pengajuan karya terkirim! Menunggu ACC Admin PC.');
      redraw();
    });
  }
  mount.querySelectorAll('[data-karya-like]').forEach((b) => b.addEventListener('click', () => {
    const item = (state.pelajar_works || []).find((x) => Number(x.id) === Number(b.dataset.karyaLike));
    if (!item) return;
    item.likes = Number(item.likes || 0) + 1;
    if (onSave) onSave();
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
      <!-- 1. Moderasi Pelajar Mart & Karya -->
      <div class="porcelain-card rounded-3xl p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-base font-extrabold text-[#181b2c]">1. Moderasi Pelajar Mart &amp; Etalase Karya (${works.length})</h3>
            <p class="text-[11px] text-slate-500">ACC pengajuan UMKM/karya pelajar agar tayang di halaman publik Ruang Pelajar.</p>
          </div>
        </div>
        <div class="space-y-2 max-h-64 overflow-y-auto pr-1">
          ${works.map((w) => `
            <div class="p-3 rounded-2xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <strong>${escapeHtml(w.title)}</strong>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${w.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}">${escapeHtml(w.status || 'approved')}</span>
                </div>
                <div class="text-[11px] text-slate-500">${escapeHtml(w.creator_name)} (${escapeHtml(w.pac_name)}) • ${escapeHtml(w.category)} • ${escapeHtml(w.price_label || '-')}</div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${w.status !== 'approved' ? `<button type="button" data-acc-work="${w.id}" class="px-3 py-1 rounded-full bg-emerald-600 text-white font-bold cursor-pointer">ACC Tayang</button>` : ''}
                <button type="button" data-del-work="${w.id}" class="px-3 py-1 rounded-full bg-rose-50 text-rose-700 font-bold cursor-pointer">Hapus</button>
              </div>
            </div>
          `).join('') || '<div class="text-slate-400">Belum ada karya terdaftar.</div>'}
        </div>
      </div>

      <!-- 2. Kelola Agenda Kalender Bersama -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="porcelain-card rounded-3xl p-5 space-y-3">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">2. Kalender Agenda Bersama (${agendas.length})</h3>
          <form data-add-cal-form class="space-y-2">
            <input name="title" type="text" required placeholder="Judul Agenda (mis: Rapat Kerja PC / Harlah)" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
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
            <button type="submit" class="px-4 py-2 rounded-full bg-brand-600 text-white font-bold cursor-pointer">+ Tambah ke Kalender</button>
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

        <!-- 3. Bank Soal Kuis Aswaja -->
        <div class="porcelain-card rounded-3xl p-5 space-y-3">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">3. Bank Soal Kuis Aswaja (${questions.length} Soal)</h3>
          <form data-add-quiz-form class="space-y-2">
            <div class="grid grid-cols-2 gap-2">
              <input name="paket" type="text" required value="Dasar Makesta" placeholder="Nama Paket" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
              <select name="answer" class="px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold">
                <option value="0">Jawaban Benar: A</option><option value="1">Jawaban Benar: B</option><option value="2">Jawaban Benar: C</option><option value="3">Jawaban Benar: D</option>
              </select>
            </div>
            <input name="question" type="text" required placeholder="Tulis pertanyaan kuis..." class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            <div class="grid grid-cols-2 gap-1.5">
              <input name="opt0" type="text" required placeholder="Pilihan A" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <input name="opt1" type="text" required placeholder="Pilihan B" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <input name="opt2" type="text" required placeholder="Pilihan C" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <input name="opt3" type="text" required placeholder="Pilihan D" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
            </div>
            <input name="explanation" type="text" placeholder="Pembahasan singkat jawaban..." class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
            <button type="submit" class="px-4 py-2 rounded-full bg-brand-600 text-white font-bold cursor-pointer">+ Tambah Soal Kuis</button>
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
    if (item) { item.status = 'approved'; onSave?.(); showToast('Karya disetujui & tayang!'); redraw(); }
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
    onSave?.(); showToast('Agenda ditambahkan ke kalender!'); redraw();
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
    onSave?.(); showToast('Soal kuis baru ditambahkan!'); redraw();
  });
  mount.querySelectorAll('[data-del-quiz]').forEach((b) => b.addEventListener('click', () => {
    state.quiz_questions = (state.quiz_questions || []).filter((x) => Number(x.id) !== Number(b.dataset.delQuiz));
    onSave?.(); showToast('Soal kuis dihapus.'); redraw();
  }));
}
