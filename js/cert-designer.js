import { DEFAULT_CERT_TEMPLATE } from './demo-data.js';
import { compressImageToDataUrl, renderCertificateHtml, escapeHtml } from './renderers.js';

export function renderCertDesigner({ mountId, state, targetEventId = null, isLiveMode, supabase, showToast, onSaved }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;

  const targetEvent = targetEventId ? state.events.find(e => e.id === targetEventId) : null;
  const tpl = structuredClone((targetEvent?.certificate_template) || state.settings.certificate_template || DEFAULT_CERT_TEMPLATE);
  let activeField = 'nama';

  const fieldLabels = {
    nomor: 'Nomor Sertifikat',
    nama: 'Nama Lengkap Peserta',
    wilayah: 'Asal PAC / PR / PK',
    event: 'Nama Kegiatan',
    tanggal: 'Tanggal & Tempat',
    qr: 'QR Code Validasi'
  };

  const sampleReg = {
    certificate_code: 'SERT-PC/LKM26/2026/0084',
    full_name: 'Ahmad Fauzi',
    pac_name: 'PAC Boyolangu',
    pr_pk_name: 'PR Beji',
    events: {
      title: targetEvent?.title || 'LAKMUD PC IPNU IPPNU Tulungagung 2026',
      start_date: targetEvent?.start_date || '22 Desember 2026'
    }
  };

  function draw() {
    const cfg = tpl.fields[activeField] || tpl.fields.nama;
    const isQr = activeField === 'qr';
    mount.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <div class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div class="font-bold text-sm">${targetEvent ? 'Desain Sertifikat Event Ini' : 'Desainer Template E-Sertifikat Global'}</div>
          <p class="text-slate-500">Upload desain kosongan (PNG/JPG hasil Canva/Corel), lalu atur posisi teks atau <strong>klik langsung di area gambar preview</strong> untuk memindahkan elemen terpilih.</p>

          <div class="space-y-1.5">
            <label class="block font-semibold text-slate-700">1. Desain Kosongan Sertifikat</label>
            <div class="flex gap-2">
              <label class="flex-1 text-center px-3 py-2 rounded-xl bg-brand-50 text-brand-700 border border-brand-200 font-semibold cursor-pointer">
                Upload Gambar Kosongan
                <input type="file" accept="image/*" data-cert-upload class="hidden" />
              </label>
              <button type="button" data-cert-clear-bg class="px-3 py-2 rounded-xl border border-slate-200 font-medium">Default</button>
            </div>
          </div>

          <div class="space-y-1.5 pt-2 border-t border-slate-200">
            <label class="block font-semibold text-slate-700">2. Pilih Elemen yang Diatur</label>
            <div class="grid grid-cols-2 gap-1.5">
              ${Object.entries(fieldLabels).map(([k, lbl]) => `
                <button type="button" data-cert-field="${k}" class="px-2.5 py-1.5 rounded-lg border text-left font-medium ${activeField === k ? 'bg-brand-600 text-white border-brand-600' : 'bg-slate-50 border-slate-200'}">${lbl}</button>
              `).join('')}
            </div>
          </div>

          <div class="space-y-2 pt-2 border-t border-slate-200">
            <div class="grid grid-cols-2 gap-2">
              <label class="block">Posisi Kiri-Kanan (X: <span data-x-val>${cfg.x}</span>%)
                <input type="range" min="5" max="95" value="${cfg.x}" data-cert-prop="x" class="w-full accent-emerald-600" />
              </label>
              <label class="block">Posisi Atas-Bawah (Y: <span data-y-val>${cfg.y}</span>%)
                <input type="range" min="5" max="95" value="${cfg.y}" data-cert-prop="y" class="w-full accent-emerald-600" />
              </label>
            </div>
            <div class="grid grid-cols-2 gap-2 items-center">
              <label class="block">${isQr ? 'Ukuran QR (px)' : 'Ukuran Font (px)'}
                <input type="number" min="10" max="110" value="${cfg.size}" data-cert-prop="size" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 mt-1" />
              </label>
              ${!isQr ? `
                <label class="block">Warna Teks
                  <input type="color" value="${cfg.color || '#0f172a'}" data-cert-prop="color" class="w-full h-8 rounded-lg border border-slate-200 mt-1 cursor-pointer" />
                </label>
              ` : '<div></div>'}
            </div>
            ${!isQr ? `
              <label class="flex items-center gap-2 pt-1">
                <input type="checkbox" ${cfg.bold ? 'checked' : ''} data-cert-prop="bold" />
                <span>Teks Tebal (Bold)</span>
              </label>
            ` : ''}
          </div>

          <button type="button" data-cert-save class="w-full py-2.5 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700">Simpan Layout Sertifikat</button>
        </div>

        <div class="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-bold text-sm">Preview Langsung (${escapeHtml(fieldLabels[activeField])})</span>
            <span class="text-slate-500">Klik area sertifikat untuk memindahkan posisi elemen terpilih</span>
          </div>
          <div data-cert-canvas class="cursor-crosshair">
            ${renderCertificateHtml(sampleReg, tpl, sampleReg.events.title)}
          </div>
        </div>
      </div>
    `;

    mount.querySelector('[data-cert-upload]').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      tpl.bg_url = await compressImageToDataUrl(file, 1800, 0.92);
      draw();
      showToast('Desain kosongan sertifikat dimuat!');
    });

    mount.querySelector('[data-cert-clear-bg]').addEventListener('click', () => {
      tpl.bg_url = '';
      draw();
    });

    mount.querySelectorAll('[data-cert-field]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeField = btn.dataset.certField;
        draw();
      });
    });

    mount.querySelectorAll('[data-cert-prop]').forEach(inp => {
      inp.addEventListener('input', () => {
        const prop = inp.dataset.certProp;
        if (prop === 'bold') tpl.fields[activeField].bold = inp.checked;
        else if (prop === 'color') tpl.fields[activeField].color = inp.value;
        else tpl.fields[activeField][prop] = Number(inp.value);
        const canvasHost = mount.querySelector('[data-cert-canvas]');
        canvasHost.innerHTML = renderCertificateHtml(sampleReg, tpl, sampleReg.events.title);
        const xv = mount.querySelector('[data-x-val]');
        const yv = mount.querySelector('[data-y-val]');
        if (xv) xv.textContent = tpl.fields[activeField].x;
        if (yv) yv.textContent = tpl.fields[activeField].y;
      });
    });

    mount.querySelector('[data-cert-canvas]').addEventListener('click', (e) => {
      const sheet = e.currentTarget.querySelector('.cert-sheet');
      if (!sheet) return;
      const rect = sheet.getBoundingClientRect();
      const x = Math.max(5, Math.min(95, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
      const y = Math.max(5, Math.min(95, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
      tpl.fields[activeField].x = x;
      tpl.fields[activeField].y = y;
      draw();
    });

    mount.querySelector('[data-cert-save]').addEventListener('click', async () => {
      if (targetEvent) {
        targetEvent.certificate_template = structuredClone(tpl);
        if (isLiveMode) {
          const { error } = await supabase.from('events').update({ certificate_template: tpl }).eq('id', targetEvent.id);
          if (error) return showToast(error.message);
        }
      } else {
        state.settings.certificate_template = structuredClone(tpl);
        if (isLiveMode) {
          const { error } = await supabase.from('site_settings').update({ certificate_template: tpl }).eq('id', 1);
          if (error) return showToast(error.message);
        }
      }
      showToast('Template & layout sertifikat berhasil disimpan!');
      if (onSaved) onSaved();
    });
  }

  draw();
}
