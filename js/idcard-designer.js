import { DEFAULT_IDCARD_TEMPLATE } from './demo-data.js';
import { compressImageToDataUrl, renderIdCardHtml, escapeHtml } from './renderers.js';

export function renderIdCardDesigner({ mountId, state, targetEventId = null, isLiveMode, supabase, showToast, onBulkPrint, onSaved }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;

  const targetEvent = targetEventId ? state.events.find(e => e.id === targetEventId) : null;
  const tpl = structuredClone((targetEvent?.idcard_template) || state.settings.idcard_template || DEFAULT_IDCARD_TEMPLATE);
  let activeField = 'qr';
  let previewOrg = 'IPNU';

  const fieldLabels = {
    qr: 'QR Code Presensi',
    nama: 'Nama Peserta',
    organisasi: 'Label IPNU / IPPNU',
    wilayah: 'Asal PAC / PR / PK',
    tiket: 'Kode Tiket Peserta',
    event: 'Judul Kegiatan'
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

  function draw() {
    const cfg = tpl.fields[activeField] || tpl.fields.nama;
    const isQr = activeField === 'qr';
    mount.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <div class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <div class="font-bold text-sm">${targetEvent ? 'Desainer &amp; Cetak ID Card Event' : 'Desainer Template ID Card Global'}</div>
          </div>
          <p class="text-slate-500">Upload desain kosongan ID Card panitia (PNG/JPG), lalu geser atau <strong>klik langsung di kartu preview</strong> untuk memosisikan QR Code, Nama, IPNU/IPPNU, dan Asal PAC.</p>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Orientasi Kartu</label>
              <select data-idc-orient class="w-full px-2.5 py-2 rounded-xl border border-slate-200">
                <option value="portrait" ${tpl.orientation !== 'landscape' ? 'selected' : ''}>Vertikal (Lanyard B3/B4)</option>
                <option value="landscape" ${tpl.orientation === 'landscape' ? 'selected' : ''}>Horizontal (Kartu)</option>
              </select>
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Simulasi Organisasi</label>
              <select data-idc-org class="w-full px-2.5 py-2 rounded-xl border border-slate-200">
                <option value="IPNU" ${previewOrg === 'IPNU' ? 'selected' : ''}>Contoh IPNU</option>
                <option value="IPPNU" ${previewOrg === 'IPPNU' ? 'selected' : ''}>Contoh IPPNU</option>
              </select>
            </div>
          </div>

          <div class="flex gap-2">
            <label class="flex-1 text-center px-3 py-2 rounded-xl bg-brand-50 text-brand-700 border border-brand-200 font-semibold cursor-pointer">
              Upload Desain ID Card Kosongan
              <input type="file" accept="image/*" data-idc-upload class="hidden" />
            </label>
            <button type="button" data-idc-clear class="px-3 py-2 rounded-xl border border-slate-200 font-medium">Default</button>
          </div>

          <div class="space-y-1.5 pt-2 border-t border-slate-200">
            <label class="block font-semibold text-slate-700">Pilih Elemen yang Diatur</label>
            <div class="grid grid-cols-2 gap-1.5">
              ${Object.entries(fieldLabels).map(([k, lbl]) => `
                <button type="button" data-idc-field="${k}" class="px-2.5 py-1.5 rounded-lg border text-left font-medium ${activeField === k ? 'bg-brand-600 text-white border-brand-600' : 'bg-slate-50 border-slate-200'}">${lbl}</button>
              `).join('')}
            </div>
          </div>

          <div class="space-y-2 pt-2 border-t border-slate-200">
            <div class="grid grid-cols-2 gap-2">
              <label class="block">Posisi X (<span data-idcx>${cfg.x}</span>%)
                <input type="range" min="5" max="95" value="${cfg.x}" data-idc-prop="x" class="w-full accent-emerald-600" />
              </label>
              <label class="block">Posisi Y (<span data-idcy>${cfg.y}</span>%)
                <input type="range" min="5" max="95" value="${cfg.y}" data-idc-prop="y" class="w-full accent-emerald-600" />
              </label>
            </div>
            <div class="grid grid-cols-2 gap-2 items-center">
              <label class="block">${isQr ? 'Ukuran QR (px)' : 'Ukuran Font (px)'}
                <input type="number" min="9" max="150" value="${cfg.size}" data-idc-prop="size" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 mt-1" />
              </label>
              ${!isQr ? `
                <label class="block">Warna Teks
                  <input type="color" value="${cfg.color || '#0f172a'}" data-idc-prop="color" class="w-full h-8 rounded-lg border border-slate-200 mt-1 cursor-pointer" />
                </label>
              ` : '<div></div>'}
            </div>
            ${!isQr ? `
              <label class="flex items-center gap-2">
                <input type="checkbox" ${cfg.bold ? 'checked' : ''} data-idc-prop="bold" />
                <span>Teks Tebal (Bold)</span>
              </label>
            ` : ''}
          </div>

          <div class="flex flex-col gap-2 pt-1">
            <button type="button" data-idc-save class="w-full py-2.5 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700">Simpan Desain ID Card</button>
            ${onBulkPrint ? `<button type="button" data-idc-bulk class="w-full py-2 rounded-xl bg-slate-900 text-white font-semibold">Cetak Semua ID Card Peserta Resmi</button>` : ''}
          </div>
        </div>

        <div class="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col items-center justify-center space-y-3">
          <div class="w-full flex items-center justify-between">
            <span class="font-bold text-sm">Preview ID Card (${escapeHtml(fieldLabels[activeField])})</span>
            <span class="text-slate-500">Klik pada kartu untuk memindah elemen terpilih</span>
          </div>
          <div data-idc-canvas class="w-full py-2 cursor-crosshair">
            ${renderIdCardHtml(getSampleReg(), tpl, targetEvent?.title)}
          </div>
        </div>
      </div>
    `;

    mount.querySelector('[data-idc-orient]').addEventListener('change', (e) => {
      tpl.orientation = e.target.value;
      draw();
    });
    mount.querySelector('[data-idc-org]').addEventListener('change', (e) => {
      previewOrg = e.target.value;
      draw();
    });
    mount.querySelector('[data-idc-upload]').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      tpl.bg_url = await compressImageToDataUrl(file, 1400, 0.92);
      draw();
      showToast('Desain kosongan ID Card berhasil dimuat!');
    });
    mount.querySelector('[data-idc-clear]').addEventListener('click', () => { tpl.bg_url = ''; draw(); });

    mount.querySelectorAll('[data-idc-field]').forEach(b => b.addEventListener('click', () => {
      activeField = b.dataset.idcField;
      draw();
    }));

    mount.querySelectorAll('[data-idc-prop]').forEach(inp => inp.addEventListener('input', () => {
      const prop = inp.dataset.idcProp;
      if (prop === 'bold') tpl.fields[activeField].bold = inp.checked;
      else if (prop === 'color') tpl.fields[activeField].color = inp.value;
      else tpl.fields[activeField][prop] = Number(inp.value);
      mount.querySelector('[data-idc-canvas]').innerHTML = renderIdCardHtml(getSampleReg(), tpl, targetEvent?.title);
      const xv = mount.querySelector('[data-idcx]');
      const yv = mount.querySelector('[data-idcy]');
      if (xv) xv.textContent = tpl.fields[activeField].x;
      if (yv) yv.textContent = tpl.fields[activeField].y;
    }));

    mount.querySelector('[data-idc-canvas]').addEventListener('click', (e) => {
      const sheet = e.currentTarget.querySelector('.idcard-sheet');
      if (!sheet) return;
      const rect = sheet.getBoundingClientRect();
      tpl.fields[activeField].x = Math.max(5, Math.min(95, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
      tpl.fields[activeField].y = Math.max(5, Math.min(95, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
      draw();
    });

    mount.querySelector('[data-idc-save]').addEventListener('click', async () => {
      if (targetEvent) {
        targetEvent.idcard_template = structuredClone(tpl);
        if (isLiveMode) {
          const { error } = await supabase.from('events').update({ idcard_template: tpl }).eq('id', targetEvent.id);
          if (error) return showToast(error.message);
        }
      } else {
        state.settings.idcard_template = structuredClone(tpl);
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
