import { DEFAULT_IDCARD_TEMPLATE, IDCARD_PAPER_PRESETS } from './demo-data.js?v=6.3.0';
import { compressImageToDataUrl, renderIdCardHtml, getTemplateDimensions, escapeHtml } from './renderers.js?v=6.3.0';

const cloneObj = (o) => JSON.parse(JSON.stringify(o));

const COLOR_SWATCHES = ['#0f172a', '#ffffff', '#065f46', '#6338f6', '#b45309', '#a3e635'];

export function renderIdCardDesigner({ mountId, state, targetEventId = null, isLiveMode, supabase, showToast, onBulkPrint, onSaved }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;

  const targetEvent = targetEventId ? state.events.find(e => e.id === targetEventId) : null;
  const tpl = cloneObj((targetEvent?.idcard_template) || state.settings.idcard_template || DEFAULT_IDCARD_TEMPLATE);
  if (!tpl.width_mm) tpl.width_mm = tpl.orientation === 'landscape' ? 124 : 86;
  if (!tpl.height_mm) tpl.height_mm = tpl.orientation === 'landscape' ? 86 : 124;
  if (!tpl.paper_preset) tpl.paper_preset = tpl.orientation === 'landscape' ? 'b2_landscape' : 'b2_portrait';
  let activeField = 'qr';
  let previewOrg = 'IPNU';

  const fieldLabels = {
    qr: 'QR Presensi',
    nama: 'Nama Peserta',
    organisasi: 'Label IPNU/IPPNU',
    wilayah: 'Asal PAC / PR',
    tiket: 'Kode Tiket',
    event: 'Judul Event'
  };

  function getSampleReg() {
    return {
      organisasi: previewOrg,
      ticket_qr_code: 'TKT-9018A',
      full_name: previewOrg === 'IPPNU' ? 'Nabila Azzahra' : 'Ahmad Fauzi',
      pac_name: previewOrg === 'IPPNU' ? 'PAC Ngunut' : 'PAC Boyolangu',
      pr_pk_name: previewOrg === 'IPPNU' ? 'PR Sumberingin' : 'PR Beji',
      events: { title: targetEvent?.title || 'LAKMUD PC IPNU IPPNU 2026' }
    };
  }

  function renderStage() {
    const host = mount.querySelector('[data-idc-canvas]');
    if (!host) return;
    host.innerHTML = renderIdCardHtml(getSampleReg(), tpl, targetEvent?.title, {
      interactive: true,
      selectedField: activeField
    });
    bindCanvasDrag(host);
  }

  function bindCanvasDrag(host) {
    const sheet = host.querySelector('.idcard-sheet');
    if (!sheet) return;
    const guideX = sheet.querySelector('[data-guide-x]');
    const guideY = sheet.querySelector('[data-guide-y]');

    sheet.querySelectorAll('[data-drag-field]').forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const field = el.dataset.dragField;
        activeField = field;
        sheet.querySelectorAll('[data-drag-field]').forEach((n) => {
          n.classList.remove('z-20', 'ring-2', 'ring-brand-600', 'ring-offset-1');
          n.classList.add('z-10');
        });
        el.classList.remove('z-10');
        el.classList.add('z-20', 'ring-2', 'ring-brand-600', 'ring-offset-1');

        const rect = sheet.getBoundingClientRect();
        const startX = tpl.fields[field].x;
        const startY = tpl.fields[field].y;
        const downPctX = ((e.clientX - rect.left) / rect.width) * 100;
        const downPctY = ((e.clientY - rect.top) / rect.height) * 100;
        const offsetX = startX - downPctX;
        const offsetY = startY - downPctY;

        el.setPointerCapture?.(e.pointerId);

        const move = (ev) => {
          let x = Math.max(5, Math.min(95, Math.round((((ev.clientX - rect.left) / rect.width) * 100) + offsetX)));
          let y = Math.max(5, Math.min(95, Math.round((((ev.clientY - rect.top) / rect.height) * 100) + offsetY)));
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
          const coordEl = mount.querySelector('[data-idc-coords]');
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
    const dim = getTemplateDimensions(tpl, 'idcard');
    const curPreset = tpl.paper_preset || 'b2_portrait';

    mount.innerHTML = `
      <div class="porcelain-card rounded-[28px] overflow-hidden border border-slate-200/90 text-xs">
        <!-- TOP CANVA-STYLE PROPERTY BAR -->
        <div class="px-4 py-3 bg-[#181b2c] text-white flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-2.5 py-0.5 rounded-full bg-[#a3e635] text-[#181b2c] text-[10px] font-extrabold uppercase">Studio ID Card</span>
            <strong class="truncate text-xs sm:text-sm">${escapeHtml(fieldLabels[activeField])}</strong>
            <span data-idc-coords class="hidden sm:inline font-mono text-[10px] text-white/60">X:${cfg.x}% • Y:${cfg.y}%</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-idc-size="-2" class="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer">A-</button>
            <input type="number" min="8" max="150" value="${cfg.size}" data-idc-prop="size" class="w-14 px-2 py-1 rounded-lg bg-white/10 text-white text-center font-mono border border-white/15" />
            <button type="button" data-idc-size="2" class="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer">A+</button>
            ${!isQr ? `
              <button type="button" data-idc-bold class="w-7 h-7 rounded-lg ${cfg.bold ? 'bg-[#a3e635] text-[#181b2c]' : 'bg-white/10 text-white'} font-extrabold cursor-pointer">B</button>
              <div class="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white/10">
                ${COLOR_SWATCHES.map((c) => `<button type="button" data-idc-swatch="${c}" class="w-4 h-4 rounded-full border ${cfg.color === c ? 'border-[#a3e635] scale-110' : 'border-white/40'} cursor-pointer" style="background:${c};"></button>`).join('')}
                <input type="color" value="${cfg.color || '#0f172a'}" data-idc-prop="color" class="w-5 h-5 rounded cursor-pointer bg-transparent border-0" />
              </div>
            ` : ''}
            <div class="flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-white/10" title="Geser presisi">
              <button type="button" data-idc-nudge="-1,0" class="w-6 h-6 rounded hover:bg-white/20 font-bold cursor-pointer">&larr;</button>
              <button type="button" data-idc-nudge="0,-1" class="w-6 h-6 rounded hover:bg-white/20 font-bold cursor-pointer">&uarr;</button>
              <button type="button" data-idc-nudge="0,1" class="w-6 h-6 rounded hover:bg-white/20 font-bold cursor-pointer">&darr;</button>
              <button type="button" data-idc-nudge="1,0" class="w-6 h-6 rounded hover:bg-white/20 font-bold cursor-pointer">&rarr;</button>
            </div>
            <button type="button" data-idc-center class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-bold cursor-pointer">Tengah X</button>
            <button type="button" data-idc-toggle-vis class="px-2.5 py-1.5 rounded-lg ${cfg.hidden ? 'bg-rose-500 text-white' : 'bg-white/10 hover:bg-white/20'} font-bold cursor-pointer">${cfg.hidden ? 'Tampilkan' : 'Sembunyikan'}</button>
            <button type="button" data-idc-save class="px-4 py-1.5 rounded-full bg-[#a3e635] hover:bg-lime-300 text-[#181b2c] font-extrabold cursor-pointer">Simpan Desain</button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12">
          <!-- Left Sidebar -->
          <div class="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 p-4 space-y-4">
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-bold text-[#181b2c]">1. Ukuran Kertas ID Card</span>
                <span data-idc-dim-pill class="font-mono text-[10px] font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full">${dim.label}</span>
              </div>
              <select data-idc-paper class="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold">
                ${IDCARD_PAPER_PRESETS.map((p) => `<option value="${p.id}" ${curPreset === p.id ? 'selected' : ''}>${escapeHtml(p.label)}</option>`).join('')}
              </select>
              <div class="grid grid-cols-3 gap-2">
                <div>
                  <label class="block text-[10px] font-bold text-slate-500 mb-0.5">Lebar (mm)</label>
                  <input type="number" min="35" max="400" step="1" value="${dim.widthMm}" data-idc-mm="w" class="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white font-mono font-bold text-[#181b2c]" />
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-slate-500 mb-0.5">Tinggi (mm)</label>
                  <input type="number" min="35" max="400" step="1" value="${dim.heightMm}" data-idc-mm="h" class="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white font-mono font-bold text-[#181b2c]" />
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-slate-500 mb-0.5">Contoh</label>
                  <select data-idc-org class="w-full px-2 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold">
                    <option value="IPNU" ${previewOrg === 'IPNU' ? 'selected' : ''}>IPNU</option>
                    <option value="IPPNU" ${previewOrg === 'IPPNU' ? 'selected' : ''}>IPPNU</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="space-y-2 pt-2 border-t border-slate-200">
              <div class="font-bold text-[#181b2c]">2. Latar &amp; Tema Instan</div>
              <div class="grid grid-cols-3 gap-1.5">
                ${[
                  ['classic_nu', 'Hijau NU', 'linear-gradient(135deg,#065f46,#10b981)'],
                  ['holographic', 'Ungu Modern', 'linear-gradient(135deg,#6338f6,#4f26d9)'],
                  ['navy_gold', 'Navy Elegan', 'linear-gradient(135deg,#181b2c,#312e81)']
                ].map(([k, lbl, grad]) => `
                  <button type="button" data-idc-theme="${k}" class="p-2 rounded-xl border text-center cursor-pointer transition ${!tpl.bg_url && curTheme === k ? 'border-brand-600 ring-2 ring-brand-200 bg-white' : 'border-slate-200 bg-white hover:border-brand-500'}">
                    <div class="h-6 rounded-lg mb-1" style="background:${grad};"></div>
                    <div class="text-[10px] font-bold text-[#181b2c]">${lbl}</div>
                  </button>
                `).join('')}
              </div>
              <div class="flex gap-2">
                <label class="flex-1 text-center px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">
                  + Upload Desain ID Card
                  <input type="file" accept="image/*" data-idc-upload class="hidden" />
                </label>
                ${tpl.bg_url ? `<button type="button" data-idc-clear class="px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold cursor-pointer">Hapus</button>` : ''}
              </div>
            </div>

            <div class="space-y-1.5 pt-2 border-t border-slate-200">
              <div class="flex items-center justify-between">
                <span class="font-bold text-[#181b2c]">3. Lapisan Elemen</span>
                <button type="button" data-idc-reset class="text-[10px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer">Reset Posisi</button>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                ${Object.entries(fieldLabels).map(([k, lbl]) => {
                  const hidden = tpl.fields[k]?.hidden;
                  return `
                    <button type="button" data-idc-field="${k}" class="px-2.5 py-2 rounded-xl border text-left font-bold truncate cursor-pointer transition ${activeField === k ? 'bg-brand-600 text-white border-brand-600 shadow-xs' : 'bg-white border-slate-200 text-[#181b2c] hover:border-brand-500'} ${hidden ? 'opacity-50 line-through' : ''}">${lbl}</button>
                  `;
                }).join('')}
              </div>
            </div>

            ${onBulkPrint ? `<button type="button" data-idc-bulk class="w-full py-2.5 rounded-full bg-[#181b2c] text-[#a3e635] font-extrabold cursor-pointer">Cetak Semua ID Card Peserta</button>` : ''}
          </div>

          <!-- Center Interactive Stage -->
          <div class="lg:col-span-8 p-5 sm:p-8 bg-[#eef1f8] flex flex-col items-center justify-center space-y-2.5" style="background-image:radial-gradient(rgba(24,27,44,0.08) 1px,transparent 1px);background-size:16px 16px;">
            <span data-idc-stage-dim class="px-3 py-1 rounded-full bg-white border border-slate-200 font-mono text-[11px] font-bold text-[#181b2c] shadow-2xs">${dim.label} (${dim.isLandscape ? 'Horizontal' : 'Vertikal'})</span>
            <div data-idc-canvas class="w-full"></div>
            <div class="text-[11px] text-slate-500 text-center">Klik &amp; <strong>seret (drag)</strong> elemen langsung pada kartu untuk mengatur posisi secara bebas.</div>
          </div>
        </div>
      </div>
    `;

    renderStage();

    mount.querySelector('[data-idc-paper]')?.addEventListener('change', (e) => {
      const pid = e.target.value;
      tpl.paper_preset = pid;
      const found = IDCARD_PAPER_PRESETS.find((p) => p.id === pid);
      if (found && pid !== 'custom') {
        tpl.width_mm = found.width_mm;
        tpl.height_mm = found.height_mm;
        tpl.orientation = found.width_mm >= found.height_mm ? 'landscape' : 'portrait';
      }
      draw();
    });
    mount.querySelectorAll('[data-idc-mm]').forEach((inp) => inp.addEventListener('input', () => {
      const val = Math.max(35, Math.min(400, Number(inp.value) || 86));
      if (inp.dataset.idcMm === 'w') tpl.width_mm = val;
      else tpl.height_mm = val;
      tpl.orientation = tpl.width_mm >= tpl.height_mm ? 'landscape' : 'portrait';
      tpl.paper_preset = 'custom';
      const selEl = mount.querySelector('[data-idc-paper]');
      if (selEl) selEl.value = 'custom';
      const d = getTemplateDimensions(tpl, 'idcard');
      const pill = mount.querySelector('[data-idc-dim-pill]');
      const stageDim = mount.querySelector('[data-idc-stage-dim]');
      if (pill) pill.textContent = d.label;
      if (stageDim) stageDim.textContent = `${d.label} (${d.isLandscape ? 'Horizontal' : 'Vertikal'})`;
      renderStage();
    }));
    mount.querySelector('[data-idc-org]').addEventListener('change', (e) => { previewOrg = e.target.value; draw(); });
    mount.querySelector('[data-idc-upload]').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      tpl.bg_url = await compressImageToDataUrl(file, 1600, 0.94, 1500000);
      draw();
      showToast('Desain ID Card dimuat!');
    });
    mount.querySelector('[data-idc-clear]')?.addEventListener('click', () => { tpl.bg_url = ''; draw(); });
    mount.querySelectorAll('[data-idc-theme]').forEach((b) => b.addEventListener('click', () => {
      tpl.bg_url = '';
      tpl.preset_theme = b.dataset.idcTheme;
      draw();
    }));
    mount.querySelectorAll('[data-idc-field]').forEach((b) => b.addEventListener('click', () => {
      activeField = b.dataset.idcField;
      draw();
    }));
    mount.querySelectorAll('[data-idc-size]').forEach((b) => b.addEventListener('click', () => {
      tpl.fields[activeField].size = Math.max(8, Math.min(150, Number(tpl.fields[activeField].size || 14) + Number(b.dataset.idcSize)));
      draw();
    }));
    mount.querySelector('[data-idc-bold]')?.addEventListener('click', () => {
      tpl.fields[activeField].bold = !tpl.fields[activeField].bold;
      draw();
    });
    mount.querySelectorAll('[data-idc-swatch]').forEach((b) => b.addEventListener('click', () => {
      tpl.fields[activeField].color = b.dataset.idcSwatch;
      draw();
    }));
    mount.querySelectorAll('[data-idc-prop]').forEach((inp) => inp.addEventListener('input', () => {
      const p = inp.dataset.idcProp;
      tpl.fields[activeField][p] = p === 'color' ? inp.value : Number(inp.value);
      renderStage();
    }));
    mount.querySelectorAll('[data-idc-nudge]').forEach((b) => b.addEventListener('click', () => {
      const [dx, dy] = b.dataset.idcNudge.split(',').map(Number);
      tpl.fields[activeField].x = Math.max(5, Math.min(95, Number(tpl.fields[activeField].x || 50) + dx));
      tpl.fields[activeField].y = Math.max(5, Math.min(95, Number(tpl.fields[activeField].y || 50) + dy));
      draw();
    }));
    mount.querySelector('[data-idc-center]').addEventListener('click', () => {
      tpl.fields[activeField].x = 50;
      draw();
    });
    mount.querySelector('[data-idc-toggle-vis]').addEventListener('click', () => {
      tpl.fields[activeField].hidden = !tpl.fields[activeField].hidden;
      draw();
    });
    mount.querySelector('[data-idc-reset]').addEventListener('click', () => {
      tpl.fields = cloneObj(DEFAULT_IDCARD_TEMPLATE.fields);
      draw();
      showToast('Posisi elemen ID Card direset.');
    });

    mount.querySelector('[data-idc-save]').addEventListener('click', async () => {
      if (targetEvent) {
        targetEvent.idcard_template = cloneObj(tpl);
        if (isLiveMode) {
          const { error } = await supabase.from('events').update({ idcard_template: tpl }).eq('id', targetEvent.id);
          if (error) return showToast(error.message);
        }
      } else {
        state.settings.idcard_template = cloneObj(tpl);
        if (isLiveMode) {
          const { error } = await supabase.from('site_settings').update({ idcard_template: tpl }).eq('id', 1);
          if (error) return showToast(error.message);
        }
      }
      if (onSaved) onSaved();
      showToast('Template & tata letak ID Card disimpan!');
    });

    const bulkBtn = mount.querySelector('[data-idc-bulk]');
    if (bulkBtn && onBulkPrint) bulkBtn.addEventListener('click', onBulkPrint);
  }

  draw();
}
