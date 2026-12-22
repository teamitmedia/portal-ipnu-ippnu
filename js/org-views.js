import { escapeHtml, renderOrgBadge, compressImageToDataUrl } from './renderers.js?v=6.3.0';

function renderOrgAvatar(name, photoUrl, dark = false, sizeCls = 'w-14 h-14 text-sm') {
  if (photoUrl) {
    return `<img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(name || 'Pengurus')}" class="${sizeCls} rounded-full object-cover mx-auto ${dark ? 'ring-2 ring-[#a3e635]' : 'ring-2 ring-brand-100'} shadow-xs bg-white" />`;
  }
  const clean = String(name || 'NU').replace(/^(Rekanita|Rekan|KH\.|Dr\.|Prof\.|H\.|Hj\.)\s+/gi, '').trim();
  const parts = clean.split(/\s+/);
  const init = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'NU';
  return `<div class="${sizeCls} rounded-full mx-auto flex items-center justify-center font-display font-extrabold ${dark ? 'bg-white/15 text-[#a3e635] ring-2 ring-[#a3e635]/60' : 'bg-brand-50 text-brand-700 ring-2 ring-brand-100'}">${escapeHtml(init)}</div>`;
}

let activeTopoOrg = 'IPNU';

/** Halaman Tentang, Visi Misi & Topologi Struktur Organisasi Utuh (IPNU & IPPNU) */
export function renderAboutAndOrgPage({ state, onOpenDept }) {
  const mount = document.getElementById('aboutOrgMount');
  if (!mount) return;
  const prof = state.org_profile || {};
  const depts = state.org_departments || [];
  const topo = (state.org_topology || []).filter((n) => n.org === activeTopoOrg);

  const levelsOrder = ['Pelindung', 'Pembina', 'Ketua', 'Harian', 'Departemen', 'Lembaga'];
  const grouped = levelsOrder
    .map((lvl) => ({ lvl, nodes: topo.filter((n) => n.level === lvl) }))
    .filter((g) => g.nodes.length);

  mount.innerHTML = `
    <div class="space-y-8">
      <!-- Hero Profil & Visi Misi -->
      <div class="navy-surface rounded-[32px] p-7 sm:p-10 text-white relative overflow-hidden stagger-in">
        <div class="relative z-10 max-w-3xl space-y-3">
          <span class="inline-block px-3 py-1 rounded-full bg-white/10 text-[#a3e635] text-xs font-bold">${escapeHtml(prof.periode || 'Masa Khidmat 2026–2028')}</span>
          <h1 class="font-display text-3xl sm:text-4xl font-extrabold leading-tight">Tentang &amp; Struktur Organisasi PC IPNU IPPNU Tulungagung</h1>
          <p class="text-xs sm:text-sm text-white/80 leading-relaxed">${escapeHtml(prof.about || '')}</p>
          <div class="pt-1 text-xs font-bold text-[#a3e635]">"${escapeHtml(prof.tagline || '')}"</div>
        </div>
      </div>

      <!-- Visi & Misi Cards -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-5 holo-card rounded-[28px] p-6 sm:p-7 space-y-3 stagger-in" style="animation-delay:100ms">
          <span class="inline-block px-3 py-1 rounded-full bg-[#181b2c] text-[#a3e635] text-xs font-extrabold">VISI CABANG</span>
          <p class="font-display text-lg sm:text-xl font-extrabold text-[#181b2c] leading-snug">${escapeHtml(prof.visi || '')}</p>
        </div>
        <div class="lg:col-span-7 porcelain-card rounded-[28px] p-6 sm:p-7 space-y-4 stagger-in" style="animation-delay:180ms">
          <span class="inline-block px-3 py-1 rounded-full bg-brand-50 text-brand-700 text-xs font-extrabold">MISI CABANG</span>
          <ol class="space-y-2.5 text-xs sm:text-sm text-slate-600">
            ${(prof.misi || []).map((m, i) => `
              <li class="flex items-start gap-3">
                <span class="w-6 h-6 rounded-full bg-brand-600 text-white font-display font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">${i + 1}</span>
                <span class="leading-relaxed">${escapeHtml(m)}</span>
              </li>
            `).join('')}
          </ol>
        </div>
      </div>

      <!-- Topologi Struktur Organisasi Utuh (IPNU / IPPNU) -->
      <div class="org-tree-stage rounded-[32px] border border-slate-200/80 p-5 sm:p-8 space-y-6 stagger-in shadow-sm" style="animation-delay:240ms">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-brand-600">Topologi Struktur Interaktif • Klik Kartu untuk Profil</span>
            <h2 class="font-display text-xl sm:text-2xl font-extrabold text-[#181b2c]">Bagan Kepengurusan PC ${escapeHtml(activeTopoOrg)} Tulungagung</h2>
          </div>
          <div class="flex gap-2 bg-white border border-slate-200 p-1 rounded-full shadow-xs">
            <button type="button" data-topo-tab="IPNU" class="px-5 py-2 rounded-full text-xs font-bold cursor-pointer transition ${activeTopoOrg === 'IPNU' ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-600 hover:text-[#181b2c]'}">Struktur IPNU</button>
            <button type="button" data-topo-tab="IPPNU" class="px-5 py-2 rounded-full text-xs font-bold cursor-pointer transition ${activeTopoOrg === 'IPPNU' ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-600 hover:text-[#181b2c]'}">Struktur IPPNU</button>
          </div>
        </div>

        <div class="space-y-1">
          ${grouped.map((g, gi) => `
            ${gi > 0 ? '<div class="org-connector-glow" aria-hidden="true"></div>' : ''}
            <div class="flex flex-wrap justify-center gap-3.5">
              ${g.nodes.map((n, ni) => {
                const isKetua = g.lvl === 'Ketua';
                const isPelindung = g.lvl === 'Pelindung';
                const accentBar = isKetua ? 'bg-[#a3e635]' : (isPelindung ? 'bg-amber-400' : (g.lvl === 'Harian' ? 'bg-brand-600' : 'bg-emerald-500'));
                return `
                  <button type="button" data-inspect-node="${n.id}" style="animation-delay:${(gi * 90) + (ni * 55)}ms" class="org-node-card stagger-in group min-w-[175px] max-w-[245px] flex-1 p-4 pt-5 rounded-2xl border overflow-hidden cursor-pointer ${isKetua ? 'navy-surface text-white border-transparent shadow-lg' : (isPelindung ? 'bg-gradient-to-b from-lime-50 to-white border-lime-300 text-[#181b2c]' : 'bg-white border-slate-200/90 text-[#181b2c]')} text-center shadow-xs space-y-1.5">
                    <span class="absolute inset-x-0 top-0 h-1 ${accentBar}" aria-hidden="true"></span>
                    ${renderOrgAvatar(n.holder || n.title, n.photo_url, isKetua, isKetua ? 'w-16 h-16 text-base' : 'w-14 h-14 text-sm')}
                    <div class="text-[9px] font-extrabold uppercase tracking-widest ${isKetua ? 'text-[#a3e635]' : 'text-brand-600'}">${escapeHtml(n.level)}</div>
                    <div class="font-display text-sm font-extrabold leading-snug">${escapeHtml(n.title)}</div>
                    <div class="text-[11px] ${isKetua ? 'text-white/80' : 'text-slate-500'}">${escapeHtml(n.holder)}</div>
                    <div class="pt-1 opacity-75 group-hover:opacity-100 transition">
                      <span class="inline-block px-2.5 py-0.5 rounded-full text-[9px] font-extrabold ${isKetua ? 'bg-white/15 text-[#a3e635]' : 'bg-brand-50 text-brand-700'}">Lihat Profil &nearr;</span>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          `).join('') || '<div class="text-center text-xs text-slate-400 py-8">Belum ada node topologi struktur.</div>'}
        </div>
      </div>

      <!-- Departemen & Lembaga (Klik untuk Detail Anggota) -->
      <div class="space-y-4">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-brand-600">Klik untuk Lihat Susunan</span>
          <h2 class="font-display text-xl sm:text-2xl font-extrabold text-[#181b2c]">Departemen &amp; Lembaga Cabang</h2>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          ${depts.map((d) => `
            <button type="button" data-open-dept="${d.id}" class="porcelain-card porcelain-card-interactive rounded-3xl p-5 text-left space-y-2 cursor-pointer">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  ${d.head_photo_url ? `<img src="${escapeHtml(d.head_photo_url)}" alt="${escapeHtml(d.short)}" class="w-8 h-8 rounded-full object-cover border border-brand-100 shrink-0" />` : ''}
                  ${renderOrgBadge(d.org)}
                </div>
                <span class="text-brand-600 font-bold text-xs">&rarr;</span>
              </div>
              <div class="font-display text-sm font-extrabold text-[#181b2c]">${escapeHtml(d.name)}</div>
              <p class="text-[11px] text-slate-500 line-clamp-2">${escapeHtml(d.desc)}</p>
              <div class="text-[10px] font-bold text-brand-700">${(d.members || []).length} personel / jabatan</div>
            </button>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  mount.querySelectorAll('[data-topo-tab]').forEach((b) => b.addEventListener('click', () => {
    activeTopoOrg = b.dataset.topoTab;
    renderAboutAndOrgPage({ state, onOpenDept });
  }));
  mount.querySelectorAll('[data-open-dept]').forEach((b) => b.addEventListener('click', () => {
    if (onOpenDept) onOpenDept(Number(b.dataset.openDept));
  }));

  // Game-style character-select popup untuk melihat detail pengurus & ganti prev/next
  const showPlayerModal = (nodeId) => {
    const idx = topo.findIndex((x) => Number(x.id) === Number(nodeId));
    if (idx === -1) return;
    const n = topo[idx];
    const prev = topo[(idx - 1 + topo.length) % topo.length];
    const next = topo[(idx + 1) % topo.length];
    const modal = document.getElementById('infoModal');
    const titleEl = document.getElementById('infoModalTitle');
    const bodyEl = document.getElementById('infoModalBody');
    if (!modal || !titleEl || !bodyEl) return;
    titleEl.textContent = `Profil Pengurus PC ${n.org}`;
    bodyEl.innerHTML = `
      <div class="player-card-pop relative rounded-[28px] overflow-hidden navy-surface text-white p-6 sm:p-8 text-center space-y-5">
        <div class="absolute -top-16 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-brand-600/35 blur-3xl pointer-events-none"></div>
        <div class="relative z-10 flex items-center justify-center gap-2">
          <span class="px-3 py-1 rounded-full bg-[#a3e635] text-[#181b2c] text-[10px] font-extrabold uppercase tracking-widest">TIER • ${escapeHtml(n.level)}</span>
          <span class="px-3 py-1 rounded-full bg-white/15 text-white text-[10px] font-extrabold uppercase tracking-widest">PC ${escapeHtml(n.org)}</span>
        </div>
        <div class="relative w-32 h-32 mx-auto flex items-center justify-center">
          <div class="player-halo-ring absolute inset-0 rounded-full border-2 border-dashed border-[#a3e635]/80"></div>
          <div class="absolute inset-2 rounded-full bg-brand-600/30 blur-md"></div>
          <div class="relative z-10">${renderOrgAvatar(n.holder || n.title, n.photo_url, true, 'w-24 h-24 text-2xl')}</div>
        </div>
        <div class="relative z-10 space-y-1.5 max-w-md mx-auto">
          <div class="text-[11px] font-bold uppercase tracking-widest text-[#a3e635]">${escapeHtml(n.title)}</div>
          <h3 class="font-display text-2xl sm:text-3xl font-extrabold leading-tight">${escapeHtml(n.holder)}</h3>
          <p class="text-xs text-white/75 pt-1">${escapeHtml(prof.periode || 'Masa Khidmat 2026–2028')} • PC IPNU IPPNU Kabupaten Tulungagung</p>
        </div>
        <div class="relative z-10 grid grid-cols-3 gap-2 max-w-sm mx-auto text-[10px] pt-1">
          <div class="p-2.5 rounded-2xl bg-white/10"><div class="text-white/60 uppercase">Organisasi</div><div class="font-extrabold text-sm mt-0.5">${escapeHtml(n.org)}</div></div>
          <div class="p-2.5 rounded-2xl bg-white/10"><div class="text-white/60 uppercase">Tingkat</div><div class="font-extrabold text-sm mt-0.5">${escapeHtml(n.level)}</div></div>
          <div class="p-2.5 rounded-2xl bg-white/10"><div class="text-white/60 uppercase">Urutan</div><div class="font-extrabold text-sm mt-0.5">#${idx + 1}/${topo.length}</div></div>
        </div>
        <div class="relative z-10 flex items-center justify-between gap-2 pt-2">
          <button type="button" data-player-nav="${prev.id}" class="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer">&larr; Sebelumnya</button>
          <button type="button" data-player-nav="${next.id}" class="px-4 py-2 rounded-full bg-[#a3e635] hover:bg-lime-300 text-[#181b2c] text-xs font-extrabold cursor-pointer">Berikutnya &rarr;</button>
        </div>
      </div>
    `;
    bodyEl.querySelectorAll('[data-player-nav]').forEach((btn) => btn.addEventListener('click', () => showPlayerModal(btn.dataset.playerNav)));
    modal.classList.remove('hidden');
  };
  mount.querySelectorAll('[data-inspect-node]').forEach((b) => b.addEventListener('click', () => showPlayerModal(b.dataset.inspectNode)));
}

/** Editor Admin PC untuk Visi Misi, Departemen Ekosistem Resmi, & Topologi Struktur */
export function renderOrgAdminEditor({ mountId, state, onSave, showToast }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  const prof = state.org_profile || {};
  const depts = state.org_departments || [];
  const topo = state.org_topology || [];

  mount.innerHTML = `
    <div class="space-y-4 text-xs">
      <!-- Editor Visi Misi -->
      <form data-form="org-profile" class="porcelain-card rounded-3xl p-5 space-y-3">
        <h3 class="font-display text-base font-extrabold">Edit Profil, Visi &amp; Misi PC IPNU IPPNU Tulungagung</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div><label class="block text-slate-600 mb-1">Periode Masa Khidmat</label><input name="periode" type="text" value="${escapeHtml(prof.periode || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" /></div>
          <div><label class="block text-slate-600 mb-1">Tagline</label><input name="tagline" type="text" value="${escapeHtml(prof.tagline || '')}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" /></div>
        </div>
        <div><label class="block text-slate-600 mb-1">Tentang Organisasi</label><textarea name="about" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white">${escapeHtml(prof.about || '')}</textarea></div>
        <div><label class="block text-slate-600 mb-1">Visi</label><textarea name="visi" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white">${escapeHtml(prof.visi || '')}</textarea></div>
        <div><label class="block text-slate-600 mb-1">Misi (1 baris = 1 poin misi)</label><textarea name="misi" rows="4" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white">${escapeHtml((prof.misi || []).join('\n'))}</textarea></div>
        <button type="submit" class="px-5 py-2 rounded-full bg-brand-600 text-white font-bold cursor-pointer">Simpan Visi &amp; Misi</button>
      </form>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <!-- Editor Departemen / Lembaga (Ekosistem Resmi) -->
        <div class="porcelain-card rounded-3xl p-5 space-y-3">
          <h3 class="font-display text-base font-extrabold">Kelola Struktur per Departemen / Lembaga</h3>
          <form data-form="org-dept" class="space-y-2 p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <input type="hidden" name="id" value="" />
            <div class="grid grid-cols-2 gap-2">
              <input name="short" type="text" required placeholder="Label singkat (mis: Dept. Media)" class="px-3 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <select name="org" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"><option>IPNU &amp; IPPNU</option><option>IPNU</option><option>IPPNU</option></select>
            </div>
            <input name="name" type="text" required placeholder="Nama lengkap departemen/lembaga" class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white" />
            <input name="desc" type="text" placeholder="Tugas / deskripsi singkat" class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white" />
            <div class="flex gap-2 items-center">
              <input name="head_photo_url" type="text" placeholder="URL Foto Koordinator (opsional)" class="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <label class="px-3 py-1.5 rounded-xl bg-white border border-slate-300 font-bold cursor-pointer shrink-0">
                Upload Foto
                <input type="file" accept="image/*" data-dept-photo-file class="hidden" />
              </label>
            </div>
            <textarea name="members" rows="3" placeholder="Daftar pengurus (1 baris = 1 nama/jabatan)" class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white"></textarea>
            <button type="submit" class="px-4 py-1.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer">Simpan Departemen</button>
          </form>
          <div class="space-y-1.5 max-h-60 overflow-y-auto">
            ${depts.map((d) => `
              <div class="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2">
                <div class="min-w-0"><strong>${escapeHtml(d.short)}</strong> <span class="text-slate-400">(${(d.members || []).length})</span></div>
                <div class="flex gap-1 shrink-0">
                  <button type="button" data-edit-dept="${d.id}" class="px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-bold cursor-pointer">Edit</button>
                  <button type="button" data-del-dept="${d.id}" class="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold cursor-pointer">Hapus</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Editor Topologi Bagan Struktur Utuh -->
        <div class="porcelain-card rounded-3xl p-5 space-y-3">
          <h3 class="font-display text-base font-extrabold">Kelola Topologi Bagan Utuh (IPNU &amp; IPPNU)</h3>
          <form data-form="org-topo" class="space-y-2 p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <input type="hidden" name="id" value="" />
            <div class="grid grid-cols-2 gap-2">
              <select name="org" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-bold"><option value="IPNU">IPNU</option><option value="IPPNU">IPPNU</option></select>
              <select name="level" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"><option>Pelindung</option><option>Pembina</option><option>Ketua</option><option>Harian</option><option>Departemen</option><option>Lembaga</option></select>
            </div>
            <input name="title" type="text" required placeholder="Jabatan / Kotak Bagan" class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white" />
            <input name="holder" type="text" required placeholder="Nama Pejabat / Pengurus" class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white" />
            <div class="flex gap-2 items-center">
              <input name="photo_url" type="text" placeholder="URL Foto Pengurus (opsional)" class="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <label class="px-3 py-1.5 rounded-xl bg-white border border-slate-300 font-bold cursor-pointer shrink-0">
                Upload Foto
                <input type="file" accept="image/*" data-topo-photo-file class="hidden" />
              </label>
            </div>
            <div class="flex gap-2">
              <button type="submit" class="px-4 py-1.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer">Simpan ke Topologi</button>
              <button type="button" data-reset-topo class="px-3 py-1.5 rounded-full bg-slate-200 text-slate-700 font-bold cursor-pointer">Reset</button>
            </div>
          </form>
          <div class="space-y-1.5 max-h-60 overflow-y-auto">
            ${topo.map((t) => `
              <div class="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  ${t.photo_url ? `<img src="${escapeHtml(t.photo_url)}" alt="${escapeHtml(t.holder)}" class="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0" />` : ''}
                  <div class="min-w-0 truncate">${renderOrgBadge(t.org)} <span class="font-bold ml-1">${escapeHtml(t.title)}</span> <span class="text-slate-400">(${escapeHtml(t.level)}) — ${escapeHtml(t.holder)}</span></div>
                </div>
                <div class="flex gap-1 shrink-0">
                  <button type="button" data-edit-topo="${t.id}" class="px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-bold cursor-pointer">Edit</button>
                  <button type="button" data-del-topo="${t.id}" class="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold cursor-pointer">Hapus</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  mount.querySelector('[data-form="org-profile"]').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    state.org_profile = {
      periode: f.elements.periode.value.trim(),
      tagline: f.elements.tagline.value.trim(),
      about: f.elements.about.value.trim(),
      visi: f.elements.visi.value.trim(),
      misi: f.elements.misi.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
    };
    onSave();
    showToast('Profil & Visi Misi cabang disimpan!');
  });

  const deptForm = mount.querySelector('[data-form="org-dept"]');
  mount.querySelector('[data-dept-photo-file]')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      deptForm.elements.head_photo_url.value = await compressImageToDataUrl(f, 720, 0.90);
      showToast('Foto koordinator dikompres & siap disimpan!');
    } catch { showToast('Gagal memproses foto.'); }
    e.target.value = '';
  });
  deptForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = deptForm.elements.id.value ? Number(deptForm.elements.id.value) : null;
    const item = {
      id: id || Date.now(),
      short: deptForm.elements.short.value.trim(),
      org: deptForm.elements.org.value,
      name: deptForm.elements.name.value.trim(),
      desc: deptForm.elements.desc.value.trim(),
      head_photo_url: deptForm.elements.head_photo_url.value.trim(),
      members: deptForm.elements.members.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
    };
    if (id) {
      const idx = state.org_departments.findIndex((x) => x.id === id);
      if (idx !== -1) state.org_departments[idx] = item;
    } else {
      state.org_departments.push(item);
    }
    onSave();
    renderOrgAdminEditor({ mountId, state, onSave, showToast });
    showToast('Struktur departemen disimpan!');
  });

  mount.querySelectorAll('[data-edit-dept]').forEach((b) => b.addEventListener('click', () => {
    const d = state.org_departments.find((x) => x.id === Number(b.dataset.editDept));
    if (!d) return;
    deptForm.elements.id.value = d.id;
    deptForm.elements.short.value = d.short;
    deptForm.elements.org.value = d.org;
    deptForm.elements.name.value = d.name;
    deptForm.elements.desc.value = d.desc;
    deptForm.elements.head_photo_url.value = d.head_photo_url || '';
    deptForm.elements.members.value = (d.members || []).join('\n');
  }));
  mount.querySelectorAll('[data-del-dept]').forEach((b) => b.addEventListener('click', () => {
    state.org_departments = state.org_departments.filter((x) => x.id !== Number(b.dataset.delDept));
    onSave();
    renderOrgAdminEditor({ mountId, state, onSave, showToast });
  }));

  const topoForm = mount.querySelector('[data-form="org-topo"]');
  mount.querySelector('[data-topo-photo-file]')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      topoForm.elements.photo_url.value = await compressImageToDataUrl(f, 720, 0.90);
      showToast('Foto pengurus dikompres & siap disimpan!');
    } catch { showToast('Gagal memproses foto.'); }
    e.target.value = '';
  });
  mount.querySelector('[data-reset-topo]')?.addEventListener('click', () => {
    topoForm.reset();
    topoForm.elements.id.value = '';
  });
  topoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const id = f.elements.id.value ? Number(f.elements.id.value) : null;
    const item = {
      id: id || Date.now(),
      org: f.elements.org.value,
      level: f.elements.level.value,
      title: f.elements.title.value.trim(),
      holder: f.elements.holder.value.trim(),
      photo_url: f.elements.photo_url.value.trim()
    };
    if (id) {
      const idx = state.org_topology.findIndex((x) => x.id === id);
      if (idx !== -1) state.org_topology[idx] = { ...state.org_topology[idx], ...item };
    } else {
      state.org_topology.push(item);
    }
    f.reset();
    f.elements.id.value = '';
    onSave();
    renderOrgAdminEditor({ mountId, state, onSave, showToast });
    showToast('Node topologi struktur disimpan!');
  });
  mount.querySelectorAll('[data-edit-topo]').forEach((b) => b.addEventListener('click', () => {
    const t = state.org_topology.find((x) => x.id === Number(b.dataset.editTopo));
    if (!t) return;
    topoForm.elements.id.value = t.id;
    topoForm.elements.org.value = t.org || 'IPNU';
    topoForm.elements.level.value = t.level || 'Harian';
    topoForm.elements.title.value = t.title || '';
    topoForm.elements.holder.value = t.holder || '';
    topoForm.elements.photo_url.value = t.photo_url || '';
  }));
  mount.querySelectorAll('[data-del-topo]').forEach((b) => b.addEventListener('click', () => {
    state.org_topology = state.org_topology.filter((x) => x.id !== Number(b.dataset.delTopo));
    onSave();
    renderOrgAdminEditor({ mountId, state, onSave, showToast });
  }));
}
