import { DEFAULT_CERT_TEMPLATE, CERT_PAPER_PRESETS } from './demo-data.js?v=6.3.0';
import { compressImageToDataUrl, renderCertificateHtml, getTemplateDimensions, escapeHtml } from './renderers.js?v=6.3.0';

const cloneObj = (o) => JSON.parse(JSON.stringify(o));

const COLOR_SWATCHES = ['#0f172a', '#ffffff', '#065f46', '#6338f6', '#b45309', '#a3e635'];

export function renderCertDesigner({ mountId, state, targetEventId = null, isLiveMode, supabase, showToast, onSaved }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;

  const targetEvent = targetEventId ? state.events.find(e => e.id === targetEventId) : null;
  const tpl = cloneObj((targetEvent?.certificate_template) || state.settings.certificate_template || DEFAULT_CERT_TEMPLATE);
  if (!tpl.width_mm) tpl.width_mm = DEFAULT_CERT_TEMPLATE.width_mm;
  if (!tpl.height_mm) tpl.height_mm = DEFAULT_CERT_TEMPLATE.height_mm;
  if (!tpl.paper_preset) tpl.paper_preset = DEFAULT_CERT_TEMPLATE.paper_preset;
  let activeField = 'nama';

  const fieldLabels = {
    nomor: 'Nomor Sertifikat',
    nama: 'Nama Peserta',
    wilayah: 'Asal PAC / PR',
    event: 'Nama Kegiatan',
    tanggal: 'Tanggal',
    qr: 'QR Validasi'
  };

  const sampleReg = {
    organisasi: 'IPNU',
    certificate_code: 'SERT-PC/LKM26/2026/0084',
    full_name: 'Ahmad Fauzi',
    pac_name: 'PAC Boyolangu',
    pr_pk_name: 'PR Beji',
    events: {
      title: targetEvent?.title || 'LAKMUD PC IPNU IPPNU Tulungagung 2026',
      start_date: targetEvent?.start_date || '22 Desember 2026'
    }
  };

  function renderStage() {
    const host = mount.querySelector('[data-cert-canvas]');
    if (!host) return;
    host.innerHTML = renderCertificateHtml(sampleReg, tpl, sampleReg.events.title, {
      interactive: true,
      selectedField: activeField
    });
    bindCanvasDrag(host);
  }

  function bindCanvasDrag(host) {
    const sheet = host.querySelector('.cert-sheet');
    if (!sheet) return;
    const guideX = sheet.querySelector('[data-guide-x]');
    const guideY = sheet.querySelector('[data-guide-y]');

    sheet.querySelectorAll('[data-drag-field]').forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const field = el.dataset.dragField;
        activeField = field;
        // Sorot langsung elemen yang disentuh tanpa menghancurkan DOM di tengah drag
        sheet.querySelectorAll('[data-drag-field]').forEach((n) => {
          n.classList.remove('z-20', 'ring-2', 'ring-brand-600', 'ring-offset-1', 'bg-brand-50/40');
          n.classList.add('z-10');
        });
        el.classList.remove('z-10');
        el.classList.add('z-20', 'ring-2', 'ring-brand-600', 'ring-offset-1', 'bg-brand-50/40');

        const rect = sheet.getBoundingClientRect();
        const startX = tpl.fields[field].x;
        const startY = tpl.fields[field].y;
        const downPctX = ((e.clientX - rect.left) / rect.width) * 100;
        const downPctY = ((e.clientY - rect.top) / rect.height) * 100;
        const offsetX = startX - downPctX;
        const offsetY = startY - downPctY;

        el.setPointerCapture?.(e.pointerId);

        const move = (ev) => {
          let x = Math.max(4, Math.min(96, Math.round((((ev.clientX - rect.left) / rect.width) * 100) + offsetX)));
          let y = Math.max(4, Math.min(96, Math.round((((ev.clientY - rect.top) / rect.height) * 100) + offsetY)));
          const snapX = Math.abs(x - 50) <= 2;
          const snapY = Math.abs(y - 50) <= 2;
          if (snapX) x = 50;
          if (snapY) y = 50;
          guideX?.classList.toggle('hidden', !snapX);
          guideY?.classList.toggle('hidden', !snapY);
          tpl.fields[field].x = x;
          tpl.fields[field].y = y;
          el.style.left = `${x}%`;
          el.style.top = `${y}%`;
          const coordEl = mount.querySelector('[data-cert-coords]');
          if (coordEl) coordEl.textContent = `X:${x}% • Y:${y}%`;
        };
        const up = () => {
          guideX?.classList.add('hidden');
          guideY?.classList.add('hidden');
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up);
          draw();
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
      });
    });
  }

  function draw() {
    const cfg = tpl.fields[activeField] || tpl.fields.nama;
    const isQr = activeField === 'qr';
    const curTheme = tpl.preset_theme || 'classic_nu';
    const dim = getTemplateDimensions(tpl, 'cert');
    const curPreset = tpl.paper_preset || 'a4_landscape';

    mount.innerHTML = `
      <div class="porcelain-card rounded-[28px] overflow-hidden border border-slate-200/90 text-xs">
        <!-- TOP CANVA-STYLE FLOATING PROPERTY TOOLBAR -->
        <div class="px-4 py-3 bg-[#181b2c] text-white flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-2.5 py-0.5 rounded-full bg-[#a3e635] text-[#181b2c] text-[10px] font-extrabold uppercase">Studio Sertifikat</span>
            <strong class="truncate text-xs sm:text-sm">${escapeHtml(fieldLabels[activeField])}</strong>
            <span data-cert-coords class="hidden sm:inline font-mono text-[10px] text-white/60">X:${cfg.x}% • Y:${cfg.y}%</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-cert-size="-2" class="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer" title="Perkecil">A-</button>
            <input type="number" min="8" max="120" value="${cfg.size}" data-cert-prop="size" class="w-14 px-2 py-1 rounded-lg bg-white/10 text-white text-center font-mono border border-white/15" />
            <button type="button" data-cert-size="2" class="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer" title="Perbesar">A+</button>
            ${!isQr ? `
              <button type="button" data-cert-bold class="w-7 h-7 rounded-lg ${cfg.bold ? 'bg-[#a3e635] text-[#181b2c]' : 'bg-white/10 text-white'} font-extrabold cursor-pointer" title="Tebal">B</button>
              <div class="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white/10">
                ${COLOR_SWATCHES.map((c) => `<button type="button" data-cert-swatch="${c}" class="w-4 h-4 rounded-full border ${cfg.color === c ? 'border-[#a3e635] scale-110' : 'border-white/40'} cursor-pointer" style="background:${c};" title="${c}"></button>`).join('')}
                <input type="color" value="${cfg.color || '#0f172a'}" data-cert-prop="color" class="w-5 h-5 rounded cursor-pointer bg-transparent border-0" title="Pilih warna lain" />
              </div>
            ` : ''}
            <div class="flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-white/10" title="Geser presisi">
              <button type="button" data-cert-nudge="-1,0" class="w-6 h-6 rounded hover:bg-white/20 font-bold cursor-pointer">&larr;</button>
              <button type="button" data-cert-nudge="0,-1" class="w-6 h-6 rounded hover:bg-white/20 font-bold cursor-pointer">&uarr;</button>
              <button type="button" data-cert-nudge="0,1" class="w-6 h-6 rounded hover:bg-white/20 font-bold cursor-pointer">&darr;</button>
              <button type="button" data-cert-nudge="1,0" class="w-6 h-6 rounded hover:bg-white/20 font-bold cursor-pointer">&rarr;</button>
            </div>
            <button type="button" data-cert-center class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer" title="Rata Tengah Horizontal">Tengah X</button>
            <button type="button" data-cert-toggle-vis class="px-2.5 py-1.5 rounded-lg ${cfg.hidden ? 'bg-rose-500 text-white' : 'bg-white/10 hover:bg-white/20'} font-bold cursor-pointer">${cfg.hidden ? 'Tampilkan' : 'Sembunyikan'}</button>
            <button type="button" data-cert-save class="px-4 py-1.5 rounded-full bg-[#a3e635] hover:bg-lime-300 text-[#181b2c] font-extrabold cursor-pointer">Simpan Desain</button>
          </div>
        </div>

        <!-- WORKSPACE: LEFT SIDEBAR + CENTER DRAG CANVAS -->
        <div class="grid grid-cols-1 lg:grid-cols-12">
          <!-- Left Sidebar: Template & Layers -->
          <div class="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 p-4 space-y-4">
            <!-- 0. Ukuran Kertas Sertifikat (Preset + Manual mm) -->
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-bold text-[#181b2c]">1. Ukuran Kertas &amp; Orientasi</span>
                <span data-cert-dim-pill class="font-mono text-[10px] font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full">${dim.label}</span>
              </div>
              <select data-cert-paper class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold">
                ${CERT_PAPER_PRESETS.map((p) => `<option value="${p.id}" ${curPreset === p.id ? 'selected' : ''}>${escapeHtml(p.label)}</option>`).join('')}
              </select>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-[10px] font-bold text-slate-500 mb-0.5">Lebar (mm)</label>
                  <input type="number" min="40" max="1000" step="1" value="${dim.widthMm}" data-cert-mm="w" class="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-mono font-bold text-[#181b2c]" />
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-slate-500 mb-0.5">Tinggi (mm)</label>
                  <input type="number" min="40" max="1000" step="1" value="${dim.heightMm}" data-cert-mm="h" class="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-mono font-bold text-[#181b2c]" />
                </div>
              </div>
            </div>

            <div class="space-y-2 pt-2 border-t border-slate-200">
              <div class="font-bold text-[#181b2c]">2. Latar &amp; Template Instan</div>
              <div class="grid grid-cols-3 gap-1.5">
                ${[
                  ['classic_nu', 'Hijau NU', 'linear-gradient(135deg,#ecfdf5,#fef3c7)'],
                  ['holographic', 'Modern', 'linear-gradient(135deg,#ede9fe,#ecfccb)'],
                  ['navy_gold', 'Navy Emas', 'linear-gradient(135deg,#181b2c,#312e81)']
                ].map(([k, lbl, grad]) => `
                  <button type="button" data-cert-theme="${k}" class="p-2 rounded-xl border text-center cursor-pointer transition ${!tpl.bg_url && curTheme === k ? 'border-brand-600 ring-2 ring-brand-200 bg-white' : 'border-slate-200 bg-white hover:border-brand-500'}">
                    <div class="h-8 rounded-lg mb-1 border border-slate-200/70" style="background:${grad};"></div>
                    <div class="text-[10px] font-bold text-[#181b2c]">${lbl}</div>
                  </button>
                `).join('')}
              </div>
              <div class="flex gap-2 pt-1">
                <label class="flex-1 text-center px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">
                  + Upload Blangko Sendiri
                  <input type="file" accept="image/*" data-cert-upload class="hidden" />
                </label>
                ${tpl.bg_url ? `<button type="button" data-cert-clear-bg class="px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold cursor-pointer">Hapus</button>` : ''}
              </div>
            </div>

            <div class="space-y-1.5 pt-2 border-t border-slate-200">
              <div class="flex items-center justify-between">
                <span class="font-bold text-[#181b2c]">3. Lapisan Elemen (Klik / Seret)</span>
                <button type="button" data-cert-reset class="text-[10px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer">Reset Posisi</button>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                ${Object.entries(fieldLabels).map(([k, lbl]) => {
                  const hidden = tpl.fields[k]?.hidden;
                  return `
                    <button type="button" data-cert-field="${k}" class="px-2.5 py-2 rounded-xl border text-left font-bold flex items-center justify-between gap-1 cursor-pointer transition ${activeField === k ? 'bg-brand-600 text-white border-brand-600 shadow-xs' : 'bg-white border-slate-200 text-[#181b2c] hover:border-brand-500'} ${hidden ? 'opacity-50 line-through' : ''}">
                      <span class="truncate">${lbl}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <div class="p-3 rounded-2xl bg-brand-50/70 border border-brand-200 text-[11px] text-slate-600 leading-relaxed">
              <strong>Cara Pakai Semudah Canva:</strong> Klik langsung teks/QR di kanvas lalu <strong>seret (drag)</strong> ke posisi yang diinginkan. Garis ungu tengah muncul otomatis saat posisi pas di tengah!
            </div>
          </div>

          <!-- Center Stage -->
          <div class="lg:col-span-8 p-4 sm:p-6 bg-[#eef1f8] flex flex-col items-center justify-center space-y-2.5" style="background-image:radial-gradient(rgba(24,27,44,0.08) 1px,transparent 1px);background-size:16px 16px;">
            <div class="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
              <span data-cert-stage-dim class="px-3 py-1 rounded-full bg-white border border-slate-200 font-mono font-bold text-[#181b2c] shadow-2xs">${dim.label} (${dim.isLandscape ? 'Landscape' : 'Portrait'})</span>
            </div>
            <div data-cert-canvas class="w-full max-w-2xl"></div>
          </div>
        </div>
      </div>
    `;

    renderStage();

    mount.querySelector('[data-cert-paper]')?.addEventListener('change', (e) => {
      const pid = e.target.value;
      tpl.paper_preset = pid;
      const found = CERT_PAPER_PRESETS.find((p) => p.id === pid);
      if (found && pid !== 'custom') {
        tpl.width_mm = found.width_mm;
        tpl.height_mm = found.height_mm;
      }
      draw();
    });
    mount.querySelectorAll('[data-cert-mm]').forEach((inp) => inp.addEventListener('input', () => {
      const val = Math.max(40, Math.min(1000, Number(inp.value) || 210));
      if (inp.dataset.certMm === 'w') tpl.width_mm = val;
      else tpl.height_mm = val;
      tpl.paper_preset = 'custom';
      const selEl = mount.querySelector('[data-cert-paper]');
      if (selEl) selEl.value = 'custom';
      const d = getTemplateDimensions(tpl, 'cert');
      const pill = mount.querySelector('[data-cert-dim-pill]');
      const stageDim = mount.querySelector('[data-cert-stage-dim]');
      if (pill) pill.textContent = d.label;
      if (stageDim) stageDim.textContent = `${d.label} (${d.isLandscape ? 'Landscape' : 'Portrait'})`;
      renderStage();
    }));

    mount.querySelector('[data-cert-upload]').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      tpl.bg_url = await compressImageToDataUrl(file, 2000, 0.94, 1800000);
      draw();
      showToast('Desain blangko sertifikat dimuat!');
    });
    mount.querySelector('[data-cert-clear-bg]')?.addEventListener('click', () => { tpl.bg_url = ''; draw(); });

    mount.querySelectorAll('[data-cert-theme]').forEach((b) => b.addEventListener('click', () => {
      tpl.bg_url = '';
      tpl.preset_theme = b.dataset.certTheme;
      const dark = tpl.preset_theme === 'navy_gold';
      if (dark) {
        tpl.fields.nomor.color = '#a3e635';
        tpl.fields.nama.color = '#ffffff';
        tpl.fields.wilayah.color = '#e2e8f0';
        tpl.fields.event.color = '#a3e635';
        tpl.fields.tanggal.color = '#cbd5e1';
      } else {
        tpl.fields.nomor.color = '#065f46';
        tpl.fields.nama.color = '#0f172a';
        tpl.fields.wilayah.color = '#334155';
        tpl.fields.event.color = tpl.preset_theme === 'holographic' ? '#4f26d9' : '#047857';
        tpl.fields.tanggal.color = '#475569';
      }
      draw();
    }));

    mount.querySelectorAll('[data-cert-field]').forEach((b) => b.addEventListener('click', () => {
      activeField = b.dataset.certField;
      draw();
    }));

    mount.querySelectorAll('[data-cert-size]').forEach((b) => b.addEventListener('click', () => {
      tpl.fields[activeField].size = Math.max(8, Math.min(120, Number(tpl.fields[activeField].size || 16) + Number(b.dataset.certSize)));
      draw();
    }));
    mount.querySelector('[data-cert-bold]')?.addEventListener('click', () => {
      tpl.fields[activeField].bold = !tpl.fields[activeField].bold;
      draw();
    });
    mount.querySelectorAll('[data-cert-swatch]').forEach((b) => b.addEventListener('click', () => {
      tpl.fields[activeField].color = b.dataset.certSwatch;
      draw();
    }));
    mount.querySelectorAll('[data-cert-prop]').forEach((inp) => inp.addEventListener('input', () => {
      const p = inp.dataset.certProp;
      tpl.fields[activeField][p] = p === 'color' ? inp.value : Number(inp.value);
      renderStage();
    }));
    mount.querySelectorAll('[data-cert-nudge]').forEach((b) => b.addEventListener('click', () => {
      const [dx, dy] = b.dataset.certNudge.split(',').map(Number);
      tpl.fields[activeField].x = Math.max(4, Math.min(96, Number(tpl.fields[activeField].x || 50) + dx));
      tpl.fields[activeField].y = Math.max(4, Math.min(96, Number(tpl.fields[activeField].y || 50) + dy));
      draw();
    }));
    mount.querySelector('[data-cert-center]').addEventListener('click', () => {
      tpl.fields[activeField].x = 50;
      draw();
    });
    mount.querySelector('[data-cert-toggle-vis]').addEventListener('click', () => {
      tpl.fields[activeField].hidden = !tpl.fields[activeField].hidden;
      draw();
    });
    mount.querySelector('[data-cert-reset]').addEventListener('click', () => {
      tpl.fields = cloneObj(DEFAULT_CERT_TEMPLATE.fields);
      draw();
      showToast('Posisi elemen dikembalikan ke standar.');
    });

    mount.querySelector('[data-cert-save]').addEventListener('click', async () => {
      if (targetEvent) {
        targetEvent.certificate_template = cloneObj(tpl);
        if (isLiveMode) {
          const { error } = await supabase.from('events').update({ certificate_template: tpl }).eq('id', targetEvent.id);
          if (error) return showToast(error.message);
        }
      } else {
        state.settings.certificate_template = cloneObj(tpl);
        if (isLiveMode) {
          const { error } = await supabase.from('site_settings').update({ certificate_template: tpl }).eq('id', 1);
          if (error) return showToast(error.message);
        }
      }
      if (onSaved) onSaved();
      showToast('Desain & tata letak sertifikat disimpan!');
    });
  }

  draw();
}
