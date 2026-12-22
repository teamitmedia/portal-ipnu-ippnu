import { NUPEDIA_CATEGORIES } from './demo-data.js';
import { escapeHtml, renderRichArticle, compressImageToDataUrl } from './renderers.js';

let activeNupediaCat = 'Semua';
let nupediaQuery = '';
let readingItemId = null;
let readerFontSize = 15; // px
let readerSerif = false;

const COVER_STYLES = {
  emerald: { bg: 'linear-gradient(135deg,#064e3b 0%,#059669 65%,#a3e635 140%)', badge: 'bg-emerald-950/60 text-emerald-100' },
  indigo:  { bg: 'linear-gradient(135deg,#1e1b4b 0%,#4f26d9 65%,#818cf8 140%)', badge: 'bg-indigo-950/60 text-indigo-100' },
  teal:    { bg: 'linear-gradient(135deg,#134e4a 0%,#0d9488 65%,#5eead4 140%)', badge: 'bg-teal-950/60 text-teal-100' },
  navy:    { bg: 'linear-gradient(135deg,#0f172a 0%,#181b2c 65%,#6338f6 140%)', badge: 'bg-slate-950/70 text-[#a3e635]' },
  amber:   { bg: 'linear-gradient(135deg,#78350f 0%,#d97706 65%,#fde68a 140%)', badge: 'bg-amber-950/60 text-amber-100' },
  rose:    { bg: 'linear-gradient(135deg,#881337 0%,#e11d48 65%,#fda4af 140%)', badge: 'bg-rose-950/60 text-rose-100' }
};

function estimateReadMinutes(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

function renderBookCover(item, tall = false) {
  const st = COVER_STYLES[item.cover_color] || COVER_STYLES.navy;
  const hCls = tall ? 'h-56 sm:h-64' : 'h-44';
  if (item.cover_url) {
    return `
      <div class="relative ${hCls} w-full overflow-hidden bg-slate-900">
        <img src="${escapeHtml(item.cover_url)}" alt="${escapeHtml(item.title)}" class="w-full h-full object-cover" />
        <div class="absolute inset-0 bg-gradient-to-t from-[#181b2c]/85 via-[#181b2c]/20 to-transparent"></div>
        <div class="absolute left-0 inset-y-0 w-2 bg-black/30"></div>
        <span class="absolute top-3 left-4 px-2.5 py-0.5 rounded-full bg-white/90 text-[#181b2c] text-[10px] font-extrabold">${escapeHtml(item.doc_type || 'Artikel')}</span>
      </div>
    `;
  }
  return `
    <div class="relative ${hCls} w-full p-5 flex flex-col justify-between text-white overflow-hidden" style="background:${st.bg};">
      <div class="absolute left-0 inset-y-0 w-3 bg-black/25 border-r border-white/15"></div>
      <div class="absolute -right-8 -bottom-8 w-32 h-32 rounded-full bg-white/10"></div>
      <div class="flex items-center justify-between gap-2 pl-2 relative z-10">
        <span class="px-2.5 py-0.5 rounded-full ${st.badge} text-[9px] font-extrabold uppercase tracking-wider">${escapeHtml(item.doc_type || 'Artikel')}</span>
        <span class="text-[10px] font-bold text-white/75">${escapeHtml(item.year || '2026')}</span>
      </div>
      <div class="pl-2 relative z-10 space-y-1">
        <div class="text-[10px] font-bold uppercase tracking-widest text-[#a3e635]">${escapeHtml(item.category || 'NUPEDIA')}</div>
        <div class="font-display text-base sm:text-lg font-extrabold leading-snug line-clamp-3">${escapeHtml(item.title)}</div>
      </div>
    </div>
  `;
}

/** Teaser ringkas NUPEDIA di halaman utama (Landing Page) */
export function renderNupediaTeaser({ mountId, state, onOpenItem, onOpenAll }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  const published = (state.nupedia || []).filter((x) => (x.status || 'published') === 'published');
  const picks = published.slice(0, 4);

  mount.innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
      ${picks.map((item, idx) => `
        <button type="button" data-nup-teaser="${item.id}" style="transition-delay:${idx * 60}ms" class="porcelain-card porcelain-card-interactive spotlight-card rounded-[26px] overflow-hidden text-left flex flex-col cursor-pointer">
          ${renderBookCover(item, false)}
          <div class="p-4 flex-1 flex flex-col justify-between space-y-2.5">
            <div class="space-y-1">
              <div class="font-display text-sm font-extrabold text-[#181b2c] leading-snug line-clamp-2">${escapeHtml(item.title)}</div>
              <p class="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">${escapeHtml(item.summary || '')}</p>
            </div>
            <div class="flex items-center justify-between text-[10px] font-bold text-brand-700 pt-1 border-t border-slate-100">
              <span>${estimateReadMinutes(item.content)} mnt baca</span>
              <span>Baca &rarr;</span>
            </div>
          </div>
        </button>
      `).join('') || '<div class="sm:col-span-2 lg:col-span-4 text-center text-xs text-slate-400 py-8">Belum ada koleksi bacaan NUPEDIA.</div>'}
    </div>
  `;

  mount.querySelectorAll('[data-nup-teaser]').forEach((b) => b.addEventListener('click', () => {
    if (onOpenItem) onOpenItem(Number(b.dataset.nupTeaser));
  }));
}

/** Halaman Perpustakaan & Reader NUPEDIA */
export function renderNupediaPage({ mountId, state, openItemId, onSave, showToast }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  if (typeof openItemId === 'number' && openItemId > 0) {
    readingItemId = openItemId;
  } else if (openItemId === null) {
    readingItemId = null;
  }

  const published = (state.nupedia || []).filter((x) => (x.status || 'published') === 'published');

  // ---- MODE BACA ARTIKEL / BUKU ----
  if (readingItemId) {
    const item = published.find((x) => Number(x.id) === Number(readingItemId));
    if (!item) {
      readingItemId = null;
    } else {
      const related = published.filter((x) => x.id !== item.id && x.category === item.category).slice(0, 3);
      const mins = estimateReadMinutes(item.content);
      const fontCls = readerSerif ? 'font-serif' : 'font-sans';

      mount.innerHTML = `
        <div class="max-w-3xl mx-auto space-y-6 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <button type="button" data-nup-back class="px-4 py-2 rounded-full bg-white border border-slate-200 hover:border-brand-500 font-bold text-[#181b2c] cursor-pointer">&larr; Kembali ke Rak NUPEDIA</button>
            <div class="flex items-center gap-1.5 bg-white border border-slate-200 rounded-full p-1">
              <button type="button" data-nup-font="dec" class="px-2.5 py-1 rounded-full hover:bg-slate-100 font-bold cursor-pointer" title="Perkecil huruf">A-</button>
              <button type="button" data-nup-font="inc" class="px-2.5 py-1 rounded-full hover:bg-slate-100 font-bold cursor-pointer" title="Perbesar huruf">A+</button>
              <button type="button" data-nup-serif class="px-2.5 py-1 rounded-full ${readerSerif ? 'bg-[#181b2c] text-[#a3e635]' : 'hover:bg-slate-100 text-slate-600'} font-bold cursor-pointer">${readerSerif ? 'Serif' : 'Sans'}</button>
              <button type="button" data-nup-copy class="px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 font-bold cursor-pointer">Salin Link</button>
            </div>
          </div>

          <article class="porcelain-card rounded-[32px] overflow-hidden">
            ${renderBookCover(item, true)}
            <div class="p-6 sm:p-10 space-y-6 bg-[#fffefb]">
              <header class="space-y-3 border-b border-slate-200/80 pb-5">
                <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span class="px-3 py-0.5 rounded-full bg-brand-50 text-brand-700">${escapeHtml(item.category)}</span>
                  <span class="px-3 py-0.5 rounded-full bg-slate-100 text-slate-600">${escapeHtml(item.doc_type || 'Artikel')}</span>
                  <span class="text-slate-400">• ${mins} menit baca</span>
                  <span class="text-slate-400">• ${escapeHtml(item.year || '2026')}</span>
                </div>
                <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-[#181b2c] leading-tight">${escapeHtml(item.title)}</h1>
                ${item.subtitle ? `<p class="text-sm text-slate-500 leading-relaxed">${escapeHtml(item.subtitle)}</p>` : ''}
                <div class="text-[11px] text-slate-500">Penulis / Penyusun: <strong class="text-[#181b2c]">${escapeHtml(item.author || 'PC IPNU IPPNU Tulungagung')}</strong></div>
              </header>

              <div class="${fontCls} space-y-4 text-slate-700" style="font-size:${readerFontSize}px; line-height:1.85;">
                ${renderRichArticle(item.content || '')}
              </div>

              ${item.reference_url ? `
                <div class="p-4 rounded-2xl bg-brand-50 border border-brand-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div class="font-bold text-brand-700">Dokumen / Referensi Lengkap Tersedia</div>
                    <div class="text-[11px] text-slate-600">Buka tautan e-book PDF atau Google Drive sumber bacaan ini.</div>
                  </div>
                  <a href="${escapeHtml(item.reference_url)}" target="_blank" rel="noopener" class="px-4 py-2 rounded-full bg-brand-600 text-white font-bold">Buka Referensi &nearr;</a>
                </div>
              ` : ''}
            </div>
          </article>

          ${related.length ? `
            <div class="space-y-3">
              <h2 class="font-display text-base font-extrabold text-[#181b2c]">Bacaan Terkait</h2>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                ${related.map((r) => `
                  <button type="button" data-nup-open="${r.id}" class="porcelain-card rounded-2xl p-4 text-left space-y-1 hover:border-brand-500 cursor-pointer">
                    <div class="text-[10px] font-bold text-brand-600">${escapeHtml(r.category)}</div>
                    <div class="font-display font-extrabold text-xs text-[#181b2c] line-clamp-2">${escapeHtml(r.title)}</div>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;

      mount.querySelector('[data-nup-back]').addEventListener('click', () => {
        readingItemId = null;
        renderNupediaPage({ mountId, state, onSave, showToast });
      });
      mount.querySelector('[data-nup-font="dec"]').addEventListener('click', () => {
        readerFontSize = Math.max(13, readerFontSize - 1);
        renderNupediaPage({ mountId, state, onSave, showToast });
      });
      mount.querySelector('[data-nup-font="inc"]').addEventListener('click', () => {
        readerFontSize = Math.min(22, readerFontSize + 1);
        renderNupediaPage({ mountId, state, onSave, showToast });
      });
      mount.querySelector('[data-nup-serif]').addEventListener('click', () => {
        readerSerif = !readerSerif;
        renderNupediaPage({ mountId, state, onSave, showToast });
      });
      mount.querySelector('[data-nup-copy]').addEventListener('click', () => {
        const gasBase = typeof window !== 'undefined' && window.__GAS_WEBAPP_URL__;
        const base = window.location.href.split('?')[0].split('#')[0];
        const url = `${gasBase || base}?page=nupedia&id=${item.id}`;
        navigator.clipboard?.writeText(url).catch(() => {});
        showToast?.('Link bacaan NUPEDIA disalin!');
      });
      mount.querySelectorAll('[data-nup-open]').forEach((b) => b.addEventListener('click', () => {
        readingItemId = Number(b.dataset.nupOpen);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        renderNupediaPage({ mountId, state, onSave, showToast });
      }));
      return;
    }
  }

  // ---- MODE RAK PERPUSTAKAAN ----
  const allCats = ['Semua', ...Array.from(new Set([...NUPEDIA_CATEGORIES, ...published.map((x) => x.category).filter(Boolean)]))];
  const q = nupediaQuery.trim().toLowerCase();
  const filtered = published.filter((x) => {
    if (activeNupediaCat !== 'Semua' && x.category !== activeNupediaCat) return false;
    if (!q) return true;
    return [x.title, x.subtitle, x.summary, x.category, x.author].some((v) => String(v || '').toLowerCase().includes(q));
  });
  const featured = published.find((x) => x.is_featured) || published[0];

  mount.innerHTML = `
    <div class="space-y-7 text-xs">
      <!-- Hero NUPEDIA -->
      <div class="navy-surface rounded-[32px] p-6 sm:p-10 text-white relative overflow-hidden">
        <div class="floating-orb-deco absolute -right-12 -top-12 w-60 h-60 rounded-full bg-[#a3e635]/15 blur-3xl pointer-events-none"></div>
        <div class="floating-orb-deco-alt absolute left-12 -bottom-16 w-48 h-48 rounded-full bg-brand-600/25 blur-3xl pointer-events-none"></div>
        <div class="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div class="max-w-2xl space-y-2.5">
            <div class="flex items-center gap-3">
              <span class="inline-block px-3 py-1 rounded-full bg-white/10 text-[#a3e635] text-[11px] font-extrabold uppercase tracking-wider">Perpustakaan Digital Pelajar NU</span>
              <span class="interactive-float-obj hidden sm:inline-flex w-10 h-10 rounded-2xl bg-white/10 border border-white/15 items-center justify-center" title="Pustaka Pelajar NU">
                <svg class="w-5 h-5 rp-float-icon text-[#a3e635]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
              </span>
            </div>
            <h1 class="font-display text-3xl sm:text-4xl font-extrabold leading-tight">NUPEDIA Tulungagung</h1>
            <p class="text-xs sm:text-sm text-white/80 leading-relaxed">Ensiklopedia &amp; rak bacaan ringkas seputar sejarah Nahdlatul Ulama, IPNU, IPPNU, Aswaja An-Nahdliyah, amaliyah, biografi tokoh, dan panduan keorganisasian.</p>
          </div>
          <div class="w-full lg:w-80">
            <input type="text" data-nup-search value="${escapeHtml(nupediaQuery)}" placeholder="Cari judul, sejarah, atau penulis..." class="w-full px-4 py-3 rounded-full bg-white text-[#181b2c] text-xs font-medium shadow-md focus:outline-none" />
          </div>
        </div>
      </div>

      ${featured && !q && activeNupediaCat === 'Semua' ? `
        <div class="porcelain-card rounded-[28px] overflow-hidden grid grid-cols-1 md:grid-cols-12">
          <div class="md:col-span-5">${renderBookCover(featured, true)}</div>
          <div class="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-3">
            <span class="inline-flex w-fit px-3 py-0.5 rounded-full bg-[#a3e635] text-[#181b2c] text-[10px] font-extrabold uppercase">Bacaan Pilihan</span>
            <h2 class="font-display text-xl sm:text-2xl font-extrabold text-[#181b2c] leading-snug">${escapeHtml(featured.title)}</h2>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">${escapeHtml(featured.summary || '')}</p>
            <div class="flex flex-wrap items-center gap-3 pt-1">
              <button type="button" data-nup-open="${featured.id}" class="px-5 py-2.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">Mulai Membaca &rarr;</button>
              <span class="text-[11px] text-slate-400">${estimateReadMinutes(featured.content)} menit baca • ${escapeHtml(featured.category)}</span>
            </div>
          </div>
        </div>
      ` : ''}

      <!-- Filter Kategori -->
      <div class="flex flex-wrap gap-1.5">
        ${allCats.map((cat) => `
          <button type="button" data-nup-cat="${escapeHtml(cat)}" class="px-3.5 py-1.5 rounded-full font-bold cursor-pointer transition ${activeNupediaCat === cat ? 'bg-[#181b2c] text-[#a3e635]' : 'bg-white border border-slate-200 text-slate-600 hover:border-brand-500'}">${escapeHtml(cat)}</button>
        `).join('')}
      </div>

      <!-- Grid Koleksi Buku & Artikel -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        ${filtered.map((item) => `
          <button type="button" data-nup-open="${item.id}" class="porcelain-card porcelain-card-interactive spotlight-card rounded-[26px] overflow-hidden text-left flex flex-col cursor-pointer">
            ${renderBookCover(item, false)}
            <div class="p-5 flex-1 flex flex-col justify-between space-y-3">
              <div class="space-y-1.5">
                <div class="font-display text-base font-extrabold text-[#181b2c] leading-snug line-clamp-2">${escapeHtml(item.title)}</div>
                <p class="text-[11px] text-slate-500 line-clamp-3 leading-relaxed">${escapeHtml(item.summary || '')}</p>
              </div>
              <div class="flex items-center justify-between text-[10px] font-bold text-slate-500 pt-2 border-t border-slate-100">
                <span class="truncate max-w-[60%]">${escapeHtml(item.author || 'Tim Redaksi')}</span>
                <span class="text-brand-700">${estimateReadMinutes(item.content)} mnt &rarr;</span>
              </div>
            </div>
          </button>
        `).join('') || '<div class="sm:col-span-2 lg:col-span-3 text-center text-slate-400 py-12 porcelain-card rounded-3xl">Belum ada bacaan yang cocok dengan pencarian.</div>'}
      </div>
    </div>
  `;

  const searchInp = mount.querySelector('[data-nup-search]');
  if (searchInp) {
    searchInp.addEventListener('input', (e) => {
      nupediaQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderNupediaPage({ mountId, state, onSave, showToast });
      const next = mount.querySelector('[data-nup-search]');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });
  }
  mount.querySelectorAll('[data-nup-cat]').forEach((b) => b.addEventListener('click', () => {
    activeNupediaCat = b.dataset.nupCat;
    renderNupediaPage({ mountId, state, onSave, showToast });
  }));
  mount.querySelectorAll('[data-nup-open]').forEach((b) => b.addEventListener('click', () => {
    readingItemId = Number(b.dataset.nupOpen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    renderNupediaPage({ mountId, state, onSave, showToast });
  }));
}

/** Editor Admin PC Utama untuk NUPEDIA */
export function renderNupediaAdminEditor({ mountId, state, onSave, showToast }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  const list = state.nupedia || [];

  mount.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      <form data-form="nupedia" class="lg:col-span-7 porcelain-card rounded-3xl p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">Tambah / Edit Koleksi NUPEDIA</h3>
          <button type="button" data-nup-reset class="px-3 py-1 rounded-full bg-slate-100 text-slate-600 font-bold cursor-pointer">Form Baru</button>
        </div>
        <input type="hidden" name="id" value="" />
        <input name="title" type="text" required placeholder="Judul Buku / Artikel NUPEDIA" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold" />
        <input name="subtitle" type="text" placeholder="Subjudul singkat (opsional)" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select name="category" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold">
            ${NUPEDIA_CATEGORIES.map((c) => `<option>${escapeHtml(c)}</option>`).join('')}
          </select>
          <select name="doc_type" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-white">
            <option>Buku Ringkas</option><option>Artikel</option><option>Modul</option><option>Biografi</option><option>Panduan</option>
          </select>
          <select name="cover_color" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-white">
            <option value="emerald">Sampul Hijau NU</option><option value="indigo">Sampul Ungu</option><option value="teal">Sampul Teal</option><option value="navy">Sampul Navy</option><option value="amber">Sampul Emas</option><option value="rose">Sampul Merah</option>
          </select>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input name="author" type="text" placeholder="Penulis / Penyusun" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          <input name="year" type="text" value="2026" placeholder="Tahun" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
        </div>
        <div class="flex flex-wrap gap-2 items-center">
          <input name="cover_url" type="text" placeholder="URL Gambar Sampul (opsional — biarkan kosong untuk sampul tipografi)" class="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          <label class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer">
            Upload Sampul
            <input type="file" accept="image/*" data-nup-cover-file class="hidden" />
          </label>
        </div>
        <input name="reference_url" type="url" placeholder="Link PDF / Google Drive referensi tambahan (opsional)" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
        <textarea name="summary" rows="2" required placeholder="Ringkasan singkat (tampil di rak perpustakaan)" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"></textarea>
        <div class="flex flex-wrap items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-1.5">
          <span class="text-slate-500 px-1">Format:</span>
          <button type="button" data-nup-fmt="h2" class="px-2 py-1 rounded bg-white border border-slate-200 font-bold cursor-pointer">Subjudul</button>
          <button type="button" data-nup-fmt="h3" class="px-2 py-1 rounded bg-white border border-slate-200 font-semibold cursor-pointer">Sub-bagian</button>
          <button type="button" data-nup-fmt="bold" class="px-2 py-1 rounded bg-white border border-slate-200 font-bold cursor-pointer">B</button>
          <button type="button" data-nup-fmt="italic" class="px-2 py-1 rounded bg-white border border-slate-200 italic cursor-pointer">I</button>
          <button type="button" data-nup-fmt="list" class="px-2 py-1 rounded bg-white border border-slate-200 cursor-pointer">&bull; Poin</button>
          <button type="button" data-nup-fmt="quote" class="px-2 py-1 rounded bg-white border border-slate-200 cursor-pointer">&ldquo; Kutipan</button>
        </div>
        <textarea name="content" rows="7" required placeholder="Isi lengkap bacaan... (Gunakan tombol format di atas atau ketik ## Subjudul, **tebal**, *miring*, - poin, > kutipan)" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-[11px]"></textarea>
        <details class="rounded-xl bg-brand-50/50 border border-brand-200 px-3 py-2 text-[11px] text-slate-600">
          <summary class="font-bold text-brand-700 cursor-pointer select-none">Panduan Format Penulisan NUPEDIA (Klik untuk lihat contoh)</summary>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2">
            <div><code class="px-1 rounded bg-white border font-mono">**teks**</code> &rarr; <strong>tebal</strong></div>
            <div><code class="px-1 rounded bg-white border font-mono">*teks*</code> &rarr; <em>miring</em></div>
            <div><code class="px-1 rounded bg-white border font-mono">## Judul Bab</code> &rarr; <strong>Subjudul besar</strong></div>
            <div><code class="px-1 rounded bg-white border font-mono">### Sub-bab</code> &rarr; <strong>Subjudul kecil</strong></div>
            <div><code class="px-1 rounded bg-white border font-mono">- isi poin</code> &rarr; Daftar bullet / poin</div>
            <div><code class="px-1 rounded bg-white border font-mono">&gt; kutipan</code> &rarr; Kotak kutipan / dalil</div>
          </div>
          <div class="text-[10px] text-slate-500 pt-1.5">Tips: Tekan <strong>Enter 2 kali</strong> untuk pindah paragraf. Blok teks lalu klik <strong>B</strong> / <strong>I</strong> untuk memformat cepat.</div>
        </details>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-4">
            <label class="flex items-center gap-1.5 font-semibold cursor-pointer"><input type="checkbox" name="is_featured" /> Jadikan Bacaan Pilihan</label>
            <select name="status" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-bold">
              <option value="published">Tayang (Published)</option>
              <option value="draft">Simpan Draft</option>
            </select>
          </div>
          <button type="submit" class="px-5 py-2.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">Simpan ke NUPEDIA</button>
        </div>
      </form>

      <div class="lg:col-span-5 porcelain-card rounded-3xl p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="font-display text-base font-extrabold text-[#181b2c]">Daftar Koleksi (${list.length})</h3>
        </div>
        <div class="space-y-2 max-h-[540px] overflow-y-auto">
          ${list.map((item) => `
            <div class="p-3 rounded-2xl border border-slate-200 bg-white flex items-start justify-between gap-2">
              <div class="min-w-0 space-y-0.5">
                <div class="flex flex-wrap items-center gap-1 text-[9px] font-bold">
                  <span class="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700">${escapeHtml(item.category)}</span>
                  <span class="px-2 py-0.5 rounded-full ${(item.status || 'published') === 'published' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">${escapeHtml(item.status || 'published')}</span>
                  ${item.is_featured ? '<span class="px-2 py-0.5 rounded-full bg-[#a3e635] text-[#181b2c]">Pilihan</span>' : ''}
                </div>
                <div class="font-bold text-[#181b2c] truncate">${escapeHtml(item.title)}</div>
                <div class="text-[10px] text-slate-400">${escapeHtml(item.doc_type || 'Artikel')} • ${estimateReadMinutes(item.content)} mnt baca</div>
              </div>
              <div class="flex gap-1 shrink-0">
                <button type="button" data-nup-edit="${item.id}" class="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 font-bold cursor-pointer">Edit</button>
                <button type="button" data-nup-del="${item.id}" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold cursor-pointer">Hapus</button>
              </div>
            </div>
          `).join('') || '<div class="text-center text-slate-400 py-8">Belum ada koleksi.</div>'}
        </div>
      </div>
    </div>
  `;

  const form = mount.querySelector('[data-form="nupedia"]');
  mount.querySelectorAll('[data-nup-fmt]').forEach((b) => b.addEventListener('click', () => {
    const ta = form.elements.content;
    const s = ta.selectionStart || 0;
    const end = ta.selectionEnd || 0;
    const sel = ta.value.slice(s, end);
    const k = b.dataset.nupFmt;
    const wrap = k === 'bold' ? `**${sel || 'teks tebal'}**`
      : k === 'italic' ? `*${sel || 'teks miring'}*`
      : k === 'h2' ? `\n## ${sel || 'Judul Bab'}\n`
      : k === 'h3' ? `\n### ${sel || 'Sub-bagian'}\n`
      : k === 'list' ? `\n- ${sel || 'Poin pertama'}\n- Poin kedua\n`
      : `\n> ${sel || 'Tulis kutipan di sini'}\n`;
    ta.value = ta.value.slice(0, s) + wrap + ta.value.slice(end);
    ta.focus();
  }));
  mount.querySelector('[data-nup-reset]').addEventListener('click', () => {
    form.reset();
    form.elements.id.value = '';
    form.elements.year.value = '2026';
  });

  mount.querySelector('[data-nup-cover-file]').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 2400, 0.96, 2000000);
      form.elements.cover_url.value = dataUrl;
      showToast?.('Sampul kualitas tajam siap disimpan!');
    } catch {
      showToast?.('Gagal memproses gambar sampul.');
    }
    e.target.value = '';
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!Array.isArray(state.nupedia)) state.nupedia = [];
    const id = form.elements.id.value ? Number(form.elements.id.value) : null;
    const isFeatured = form.elements.is_featured.checked;
    if (isFeatured) state.nupedia.forEach((x) => { x.is_featured = false; });

    const payload = {
      id: id || Date.now(),
      title: form.elements.title.value.trim(),
      subtitle: form.elements.subtitle.value.trim(),
      category: form.elements.category.value,
      doc_type: form.elements.doc_type.value,
      cover_color: form.elements.cover_color.value,
      author: form.elements.author.value.trim() || 'Tim Redaksi PC Tulungagung',
      year: form.elements.year.value.trim() || '2026',
      cover_url: form.elements.cover_url.value.trim(),
      reference_url: form.elements.reference_url.value.trim(),
      summary: form.elements.summary.value.trim(),
      content: form.elements.content.value.trim(),
      is_featured: isFeatured,
      status: form.elements.status.value,
      updated_at: new Date().toISOString().slice(0, 10)
    };

    if (id) {
      const idx = state.nupedia.findIndex((x) => x.id === id);
      if (idx !== -1) state.nupedia[idx] = { ...state.nupedia[idx], ...payload };
    } else {
      state.nupedia.unshift(payload);
    }
    if (onSave) onSave();
    showToast?.('Koleksi NUPEDIA disimpan!');
    renderNupediaAdminEditor({ mountId, state, onSave, showToast });
  });

  mount.querySelectorAll('[data-nup-edit]').forEach((b) => b.addEventListener('click', () => {
    const it = (state.nupedia || []).find((x) => x.id === Number(b.dataset.nupEdit));
    if (!it) return;
    form.elements.id.value = it.id;
    form.elements.title.value = it.title || '';
    form.elements.subtitle.value = it.subtitle || '';
    form.elements.category.value = it.category || NUPEDIA_CATEGORIES[0];
    form.elements.doc_type.value = it.doc_type || 'Artikel';
    form.elements.cover_color.value = it.cover_color || 'navy';
    form.elements.author.value = it.author || '';
    form.elements.year.value = it.year || '2026';
    form.elements.cover_url.value = it.cover_url || '';
    form.elements.reference_url.value = it.reference_url || '';
    form.elements.summary.value = it.summary || '';
    form.elements.content.value = it.content || '';
    form.elements.is_featured.checked = Boolean(it.is_featured);
    form.elements.status.value = it.status || 'published';
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));

  mount.querySelectorAll('[data-nup-del]').forEach((b) => b.addEventListener('click', () => {
    if (!confirm('Hapus koleksi NUPEDIA ini?')) return;
    state.nupedia = (state.nupedia || []).filter((x) => x.id !== Number(b.dataset.nupDel));
    if (onSave) onSave();
    showToast?.('Koleksi NUPEDIA dihapus.');
    renderNupediaAdminEditor({ mountId, state, onSave, showToast });
  }));
}
