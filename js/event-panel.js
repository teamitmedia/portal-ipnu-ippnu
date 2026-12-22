import { DEFAULT_ATTENDANCE_SESSIONS, EVENT_CATEGORIES } from './demo-data.js?v=6.3.0';
import {
  escapeHtml, formatRp, renderOrgBadge, generateRealQrSvg, generateNextCertCode, compressImageToDataUrl, normalizeWaPhone
} from './renderers.js?v=6.3.0';
import { renderCertDesigner } from './cert-designer.js?v=6.3.0';
import { renderIdCardDesigner } from './idcard-designer.js?v=6.3.0';

let activeEvSubTab = 'official_participants';
let selectedEventIdForPanel = null;
let scannerStream = null;
let scannerRaf = null;

const JENJANG_RANK = { Calon: 0, Makesta: 1, Lakmud: 2, Lakut: 3, Diklatama: 4, 'Latin/Latpel': 5 };

function detectEventJenjang(ev) {
  const hay = `${ev?.event_type || ''} ${ev?.title || ''}`.toUpperCase();
  if (hay.includes('LATIN') || hay.includes('LATPEL')) return 'Latin/Latpel';
  if (hay.includes('DIKLATAMA')) return 'Diklatama';
  if (hay.includes('LAKUT')) return 'Lakut';
  if (hay.includes('LAKMUD')) return 'Lakmud';
  if (hay.includes('MAKESTA')) return 'Makesta';
  return '';
}

async function maybePromoteKaderJenjang(state, reg, ev, pushNotification, isLiveMode, supabase) {
  const targetJenjang = detectEventJenjang(ev);
  if (!targetJenjang) return false;
  const k = (state.kaders || []).find(
    (x) => (reg.nia && x.nia && String(x.nia).toLowerCase() === String(reg.nia).toLowerCase())
      || (reg.full_name && x.full_name && String(x.full_name).toLowerCase() === String(reg.full_name).toLowerCase())
  );
  if (!k) return false;
  const curRank = JENJANG_RANK[k.jenjang_terakhir || 'Calon'] ?? 0;
  const nextRank = JENJANG_RANK[targetJenjang] ?? 0;
  if (nextRank <= curRank) return false;
  k.jenjang_terakhir = targetJenjang;
  if (isLiveMode && supabase) {
    await supabase.from('kaders').update({ jenjang_terakhir: targetJenjang }).eq('id', k.id);
  }
  if (pushNotification) {
    pushNotification({
      target_role: 'kader',
      target_key: k.nia || k.full_name,
      title: `Selamat! Jenjang Naik ke Alumni ${targetJenjang}`,
      message: `Status kelulusan Anda pada ${ev?.title || 'pengkaderan'} telah dikonfirmasi. Profil & KTA otomatis diperbarui menjadi Alumni ${targetJenjang}.`,
      status: 'success'
    });
  }
  return true;
}

let matrixPollTimer = null;

export function stopMatrixPolling() {
  if (matrixPollTimer) { clearInterval(matrixPollTimer); matrixPollTimer = null; }
}

export function stopCameraScanner() {
  if (scannerRaf) { cancelAnimationFrame(scannerRaf); scannerRaf = null; }
  if (scannerStream) {
    scannerStream.getTracks().forEach(t => t.stop());
    scannerStream = null;
  }
}

export function renderEventPanel({
  state, currentProfile, isLiveMode, supabase, showToast, onDataChange,
  previewCertificateModal, bulkPrintGraduatedCerts, previewIdCardModal, bulkPrintIdCards,
  downloadExport, openAttendanceScanner, pushNotification, persistLocalState,
  onSaveNow, onRequestRefresh
}) {
  stopMatrixPolling();
  const mount = document.getElementById('eventPanelMount');
  if (!mount) return;

  // Scoping ketat: Admin Event HANYA dapat mengakses event yang ditugaskan / dibuat oleh akun login-nya sendiri
  const isStrictEventAdmin = currentProfile?.role === 'admin_event';
  const scopedEvents = isStrictEventAdmin
    ? state.events.filter(e =>
        (currentProfile.assigned_event_id && Number(e.id) === Number(currentProfile.assigned_event_id)) ||
        (currentProfile.id && e.created_by === currentProfile.id)
      )
    : state.events;

  const targetEventId = selectedEventIdForPanel || currentProfile?.assigned_event_id || scopedEvents[0]?.id;
  const ev = scopedEvents.find(e => e.id === targetEventId) || scopedEvents[0];
  if (!ev) {
    mount.innerHTML = `
      <div class="porcelain-card rounded-3xl p-6 space-y-4 text-xs">
        <h2 class="font-display text-lg font-extrabold text-[#181b2c]">Dashboard Admin Event — Belum Ada Event</h2>
        <p class="text-slate-500">Akun Anda hanya dapat mengelola event milik Anda sendiri. Buat event pertama Anda di bawah ini untuk diajukan ACC ke Admin PC.</p>
        <form data-new-ev-form class="space-y-2.5 max-w-xl">
          <input type="text" name="title" required placeholder="Nama Event..." class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          <div class="grid grid-cols-2 gap-2">
            <select name="organisasi" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold"><option value="IPNU & IPPNU">IPNU &amp; IPPNU</option><option value="IPNU">IPNU</option><option value="IPPNU">IPPNU</option></select>
            <select name="event_type" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-white">${EVENT_CATEGORIES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}</select>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <input type="text" name="kode_event" placeholder="Kode (EV26)" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-white" />
            <input type="date" name="start_date" required class="px-2.5 py-2 rounded-xl border border-slate-200 bg-white" />
            <input type="number" name="fee" min="0" value="25000" placeholder="Biaya (Rp)" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-white" />
          </div>
          <input type="text" name="location" required placeholder="Lokasi Pelaksanaan" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          <input type="text" name="admin_wa" placeholder="No WA Admin Event (628xxx)" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          <button type="submit" class="px-5 py-2.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer">Buat &amp; Ajukan ACC ke Admin PC</button>
        </form>
      </div>
    `;
    mount.querySelector('[data-new-ev-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const created = {
        id: Date.now(), slug: 'ev-' + Date.now(), kode_event: (f.elements.kode_event.value.trim() || 'EV').toUpperCase(),
        organisasi: f.elements.organisasi.value, title: f.elements.title.value.trim(), event_type: f.elements.event_type.value,
        organizer_name: currentProfile?.full_name || 'Panitia Event', start_date: f.elements.start_date.value,
        location: f.elements.location.value.trim(), fee: Number(f.elements.fee.value || 0), quota: 80,
        payment_override: Number(f.elements.fee.value || 0) === 0 ? 'free' : 'manual', payment_note: state.settings.bank_account_info || '',
        admin_wa: f.elements.admin_wa.value.trim() || state.settings.contact_wa || '', qris_image_url: '', logo_url: '', letter_url: '',
        event_custom_fields: [], attendance_session_list: [...DEFAULT_ATTENDANCE_SESSIONS], active_attendance_session: DEFAULT_ATTENDANCE_SESSIONS[0],
        attendance_token: 'EV' + Math.random().toString(36).slice(2, 6).toUpperCase(), approval_status: 'pending',
        pc_note: 'Menunggu ACC tampil di dashboard utama oleh Admin Utama PC.', created_by: currentProfile?.id || 'demo-ev', is_open: true
      };
      state.events.unshift(created);
      selectedEventIdForPanel = created.id;
      if (persistLocalState) persistLocalState();
      onDataChange();
      showToast('Event dibuat & diajukan ACC ke Admin PC!');
    });
    return;
  }

  if (!Array.isArray(ev.attendance_session_list) || !ev.attendance_session_list.length) {
    ev.attendance_session_list = [...DEFAULT_ATTENDANCE_SESSIONS];
  }
  if (!ev.active_attendance_session) {
    ev.active_attendance_session = ev.attendance_session_list[0];
  }

  const allRegs = state.registrations.filter(r => r.event_id === ev.id);
  const queueRegs = allRegs.filter(r => r.verification_status !== 'verified');
  const officialRegs = allRegs.filter(r => r.verification_status === 'verified');
  const ipnuOfficial = officialRegs.filter(r => (r.organisasi || 'IPNU') === 'IPNU').length;
  const ippnuOfficial = officialRegs.filter(r => r.organisasi === 'IPPNU').length;
  const graduatedCount = officialRegs.filter(r => r.graduation_status === 'lulus' || r.is_graduated).length;
  const totalIncome = allRegs.filter(r => r.payment_status === 'paid').reduce((sum, r) => sum + Number(r.gross_amount || 0), 0);

  const publishBadge = ev.approval_status === 'approved'
    ? '<span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">Tayang di Portal (ACC Admin PC)</span>'
    : (ev.approval_status === 'revision'
        ? '<span class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold">Perlu Revisi (Catatan PC)</span>'
        : (ev.approval_status === 'rejected'
            ? '<span class="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 font-semibold">Ditolak Admin PC</span>'
            : '<span class="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-semibold">Menunggu ACC Admin PC</span>'));

  const token = ev.attendance_token || 'PRESENSI26';
  const activeSess = ev.active_attendance_session || ev.attendance_session_list[0] || 'Registrasi Awal';
  const gasBase = typeof window !== 'undefined' && window.__GAS_WEBAPP_URL__;
  const base = window.location.href.split('?')[0].split('#')[0];
  const shareBase = gasBase || base;
  const shareUrl = `${shareBase}?page=absensi&event=${encodeURIComponent(String(ev.id))}&token=${encodeURIComponent(token)}&sess=${encodeURIComponent(activeSess)}`;
  const evNotifs = (state.notifications || []).filter(n => n.target_role === 'admin_event');

  const redraw = () => renderEventPanel({
    state, currentProfile, isLiveMode, supabase, showToast, onDataChange,
    previewCertificateModal, bulkPrintGraduatedCerts, previewIdCardModal, bulkPrintIdCards,
    downloadExport, openAttendanceScanner, pushNotification, persistLocalState,
    onSaveNow, onRequestRefresh
  });

  mount.innerHTML = `
    <div class="space-y-5 text-xs">
      <!-- Header Panel Panitia -->
      <div class="navy-surface rounded-[28px] p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="flex flex-wrap items-center gap-2 mb-1.5">
            ${renderOrgBadge(ev.organisasi)}
            <span class="px-2.5 py-0.5 rounded-full bg-white/10 text-white font-bold">${escapeHtml(ev.event_type)}</span>
            ${publishBadge}
          </div>
          <h1 class="font-display text-xl font-extrabold text-white">Dashboard Event: ${escapeHtml(ev.title)}</h1>
          <p class="text-white/70">Pemisahan antrean pembayaran vs daftar peserta resmi (QR otomatis), cetak ID Card &amp; Sertifikat, serta matriks absensi per sesi</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" data-ev-action="print-idcards" class="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold transition cursor-pointer">Cetak Semua ID Card</button>
          <button type="button" data-ev-action="print-certs" class="px-4 py-2.5 rounded-full bg-white text-[#181b2c] font-bold transition cursor-pointer">Cetak Semua Sertifikat</button>
          <button type="button" data-ev-action="export-regs" class="px-4 py-2.5 rounded-full bg-[#a3e635] text-[#181b2c] font-extrabold transition cursor-pointer">Export Peserta (CSV)</button>
        </div>
      </div>

      <!-- Baris Pilih Event & Notifikasi Status ACC ke Admin PC -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        <div class="lg:col-span-7 porcelain-card rounded-3xl p-4 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 flex-1 min-w-[200px]">
              <label class="font-bold text-slate-600 shrink-0">${isStrictEventAdmin ? 'Event Anda:' : 'Kelola Event:'}</label>
              <select data-ev-switcher class="flex-1 px-3 py-1.5 rounded-full border border-slate-200 bg-white font-bold text-[#181b2c]">
                ${scopedEvents.map(item => `<option value="${item.id}" ${item.id === ev.id ? 'selected' : ''}>${escapeHtml(item.title)} [${escapeHtml(item.approval_status)}]</option>`).join('')}
              </select>
            </div>
            <button type="button" data-toggle-new-ev class="px-3.5 py-1.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer">+ Buat Event Baru</button>
          </div>
          <form data-new-ev-form class="hidden p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div class="font-bold text-[#181b2c]">Buat Event &amp; Form Pendaftaran Baru (Akan diajukan ACC ke Admin PC)</div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="text" name="title" required placeholder="Nama Event..." class="px-3 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <select name="event_type" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold">
                ${EVENT_CATEGORIES.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
              </select>
              <select name="organisasi" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold">
                <option value="IPNU & IPPNU">IPNU &amp; IPPNU</option>
                <option value="IPNU">IPNU</option>
                <option value="IPPNU">IPPNU</option>
              </select>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input type="text" name="kode_event" placeholder="Kode (EV26)" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <input type="date" name="start_date" required class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <input type="number" name="fee" min="0" value="25000" placeholder="Biaya (Rp)" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
              <input type="text" name="admin_wa" placeholder="No WA Admin Event" class="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white" />
            </div>
            <input type="text" name="location" required placeholder="Lokasi Pelaksanaan" class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white" />
            <button type="submit" class="px-4 py-1.5 rounded-full bg-[#181b2c] text-[#a3e635] font-bold cursor-pointer">Simpan &amp; Ajukan ACC ke Admin PC</button>
          </form>
        </div>
        <div class="lg:col-span-5 porcelain-card rounded-3xl p-4 space-y-1.5">
          <div class="font-bold text-[#181b2c] flex items-center justify-between">
            <span>Status ACC &amp; Notifikasi dari Admin PC</span>
            <span class="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[10px] font-extrabold uppercase">${escapeHtml(ev.approval_status)}</span>
          </div>
          <div class="text-[11px] text-slate-600">${ev.pc_note ? `Catatan PC: "<strong>${escapeHtml(ev.pc_note)}</strong>"` : (evNotifs[0] ? escapeHtml(evNotifs[0].message) : 'Belum ada catatan tambahan dari Admin PC.')}</div>
        </div>
      </div>

      <!-- KPI Event -->
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div class="porcelain-card p-3.5 rounded-2xl"><div class="font-display text-lg font-extrabold text-amber-600">${queueRegs.length}</div><div class="text-slate-500">Antrean Validasi/Bayar</div></div>
        <div class="porcelain-card p-3.5 rounded-2xl"><div class="font-display text-lg font-extrabold text-brand-600">${officialRegs.length} / ${ev.quota || 80}</div><div class="text-slate-500">Peserta Resmi (QR Aktif)</div></div>
        <div class="porcelain-card p-3.5 rounded-2xl"><div class="font-display text-lg font-extrabold text-emerald-700">${ipnuOfficial} IPNU</div><div class="text-slate-500">Peserta Putra</div></div>
        <div class="porcelain-card p-3.5 rounded-2xl"><div class="font-display text-lg font-extrabold text-teal-700">${ippnuOfficial} IPPNU</div><div class="text-slate-500">Peserta Putri</div></div>
        <div class="porcelain-card p-3.5 rounded-2xl"><div class="font-display text-lg font-extrabold text-[#181b2c]">${graduatedCount}</div><div class="text-slate-500">Dinyatakan Lulus</div></div>
        <div class="porcelain-card p-3.5 rounded-2xl"><div class="font-display text-lg font-extrabold text-[#181b2c]">${formatRp(totalIncome)}</div><div class="text-slate-500">Total Kas Lunas</div></div>
      </div>

      <!-- 6 Sub-Tabs Event -->
      <div class="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar gap-1.5 pb-1">
        <button type="button" data-evtab="payment_queue" class="shrink-0 px-4 py-2 rounded-full font-bold cursor-pointer ${activeEvSubTab === 'payment_queue' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200'}">1. Validasi Transaksi &amp; Pendaftar (${queueRegs.length})</button>
        <button type="button" data-evtab="official_participants" class="shrink-0 px-4 py-2 rounded-full font-bold cursor-pointer ${activeEvSubTab === 'official_participants' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200'}">2. Daftar Peserta Resmi &amp; QR (${officialRegs.length})</button>
        <button type="button" data-evtab="attendance" class="shrink-0 px-4 py-2 rounded-full font-bold cursor-pointer ${activeEvSubTab === 'attendance' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200'}">3. Sesi &amp; Tracking Absensi QR (${ev.attendance_session_list.length} Sesi)</button>
        <button type="button" data-evtab="idcard" class="shrink-0 px-4 py-2 rounded-full font-bold cursor-pointer ${activeEvSubTab === 'idcard' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200'}">4. Desain &amp; Cetak ID Card</button>
        <button type="button" data-evtab="cert" class="shrink-0 px-4 py-2 rounded-full font-bold cursor-pointer ${activeEvSubTab === 'cert' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200'}">5. Desain &amp; Cetak Sertifikat</button>
        <button type="button" data-evtab="config" class="shrink-0 px-4 py-2 rounded-full font-bold cursor-pointer ${activeEvSubTab === 'config' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200'}">6. Pengaturan Event &amp; Biaya</button>
      </div>

      <!-- ==================== TAB 1: HALAMAN KHUSUS VALIDASI TRANSAKSI & PENDAFTAR ==================== -->
      <div data-evpanel="payment_queue" class="${activeEvSubTab === 'payment_queue' ? '' : 'hidden'} bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold">Halaman Validasi Pembayaran &amp; Pendaftar Baru</h3>
            <p class="text-slate-500">Pendaftar yang sudah menyelesaikan transaksi / divalidasi di sini akan <strong>otomatis masuk ke Daftar Peserta Resmi</strong> dan ter-generate QR Peserta.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <select data-q-org class="px-3 py-1.5 rounded-xl border border-slate-200">
              <option value="all">IPNU &amp; IPPNU</option>
              <option value="IPNU">IPNU</option>
              <option value="IPPNU">IPPNU</option>
            </select>
            <select data-q-mode class="px-3 py-1.5 rounded-xl border border-slate-200">
              <option value="pending_only">Menunggu Validasi / Bayar (${queueRegs.length})</option>
              <option value="all">Semua Riwayat Transaksi (${allRegs.length})</option>
            </select>
            <button type="button" data-bulk="verify_paid" class="px-3 py-1.5 rounded-xl bg-brand-600 text-white font-semibold">Validasi Semua yang Sudah Lunas</button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-slate-200 text-slate-500">
                <th class="py-2 pr-3">Nama Calon Peserta</th>
                <th class="py-2 pr-3">Organisasi &amp; Asal</th>
                <th class="py-2 pr-3">Metode &amp; Nominal</th>
                <th class="py-2 pr-3">Status Transaksi</th>
                <th class="py-2 pr-3">Status Peserta</th>
                <th class="py-2 text-right">Aksi Validasi</th>
              </tr>
            </thead>
            <tbody data-queue-tbody></tbody>
          </table>
        </div>
      </div>

      <!-- ==================== TAB 2: DAFTAR PESERTA RESMI & AUTO QR ==================== -->
      <div data-evpanel="official_participants" class="${activeEvSubTab === 'official_participants' ? '' : 'hidden'} bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-2">
            <input type="text" data-off-search placeholder="Cari nama / PAC / kode QR..." class="px-3 py-1.5 rounded-xl border border-slate-200 w-48" />
            <select data-off-org class="px-3 py-1.5 rounded-xl border border-slate-200">
              <option value="all">Semua (IPNU &amp; IPPNU)</option>
              <option value="IPNU">IPNU</option>
              <option value="IPPNU">IPPNU</option>
            </select>
            <select data-off-grad class="px-3 py-1.5 rounded-xl border border-slate-200">
              <option value="all">Semua Status Kelulusan</option>
              <option value="belum">Belum Dinilai</option>
              <option value="lulus">Lulus</option>
              <option value="tidak_lulus">Tidak Lulus</option>
            </select>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-bulk="graduate_attended" class="px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700 font-semibold">Luluskan Semua yang Hadir</button>
            <button type="button" data-bulk="issue_certs" class="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-semibold">Terbit Sertifikat Semua Lulus</button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-slate-200 text-slate-500">
                <th class="py-2 pr-3">QR Otomatis</th>
                <th class="py-2 pr-3">Peserta Resmi</th>
                <th class="py-2 pr-3">Organisasi &amp; Asal</th>
                <th class="py-2 pr-3">Kartu ID Card</th>
                <th class="py-2 pr-3">Evaluasi Pasca-Acara</th>
                <th class="py-2 text-right">E-Sertifikat</th>
              </tr>
            </thead>
            <tbody data-off-tbody></tbody>
          </table>
        </div>
      </div>

      <!-- ==================== TAB 3: KELOLA SESI & MATRIKS TRACKING ABSENSI QR ==================== -->
      <div data-evpanel="attendance" class="${activeEvSubTab === 'attendance' ? '' : 'hidden'} space-y-4">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <!-- Kelola Daftar Kolom Sesi Absensi -->
          <div class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div>
              <h3 class="text-sm font-bold">1. Kelola Daftar Sesi Absensi (Registrasi, Materi 1, Materi 2, dst.)</h3>
              <p class="text-slate-500">Tentukan sesi apa saja yang perlu di-absen selama acara. Sesi yang dipilih sebagai <strong>Sesi Aktif</strong> akan otomatis muncul di Scanner QR petugas.</p>
            </div>
            <div class="space-y-1.5">
              ${ev.attendance_session_list.map((sess, idx) => {
                const isAct = ev.active_attendance_session === sess;
                const countInSess = officialRegs.filter(r => (r.attendance_sessions || []).some(s => s.session === sess)).length;
                return `
                  <div class="p-2.5 rounded-xl border ${isAct ? 'border-brand-600 bg-brand-50/50' : 'border-slate-200'} flex items-center justify-between gap-2">
                    <div>
                      <span class="font-bold">${idx + 1}. ${escapeHtml(sess)}</span>
                      <span class="text-slate-500 ml-1">(${countInSess}/${officialRegs.length} hadir)</span>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <button type="button" data-set-active-sess="${escapeHtml(sess)}" class="px-2.5 py-1 rounded-lg font-semibold ${isAct ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'}">${isAct ? 'Sesi Aktif Scanner' : 'Jadikan Aktif'}</button>
                      ${ev.attendance_session_list.length > 1 ? `<button type="button" data-del-sess="${idx}" class="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold">Hapus</button>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <form data-add-session-form class="flex gap-2 pt-2 border-t border-slate-200">
              <input type="text" name="session_title" required placeholder="Tambah sesi baru (mis: Materi 4 / FGD Malam / Pembaiatan)..." class="flex-1 px-3 py-2 rounded-xl border border-slate-200" />
              <button type="submit" class="px-3.5 py-2 rounded-xl bg-brand-600 text-white font-semibold">+ Tambah Sesi</button>
            </form>
          </div>

          <!-- Share Link Web Absensi ke Petugas -->
          <div class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 h-fit">
            <h3 class="text-sm font-bold">2. Link Web Scanner QR untuk Petugas Lapangan</h3>
            <p class="text-slate-600">Bagikan link ini ke petugas absensi di pintu ruangan materi. Petugas dapat memilih sesi yang sedang berlangsung dan langsung scan QR ID Card / HP peserta.</p>
            <div class="p-3 rounded-xl bg-brand-50 border border-brand-200 space-y-2">
              <div class="flex justify-between">
                <span>Kode Akses Petugas: <strong class="font-mono text-brand-700">${escapeHtml(token)}</strong></span>
                <span>Sesi Aktif: <strong class="text-brand-700">${escapeHtml(ev.active_attendance_session)}</strong></span>
              </div>
              <input type="text" readonly value="${escapeHtml(shareUrl)}" class="w-full px-3 py-2 rounded-lg bg-white border border-brand-200 font-mono text-slate-700" />
              <div class="flex flex-wrap gap-2 pt-1">
                <button type="button" data-copy-attlink class="px-3.5 py-2 rounded-xl bg-brand-600 text-white font-semibold">Salin Link Absensi</button>
                <button type="button" data-open-scanner class="px-3.5 py-2 rounded-xl bg-slate-900 text-white font-semibold">Buka Scanner QR Sekarang</button>
                <button type="button" data-regen-token class="px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold">Acak Kode</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Matriks Tracking Kehadiran Per Sesi -->
        <div class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-bold">3. Matriks Tracking Absensi Peserta di Setiap Sesi</h3>
                <span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">Live • Auto-update</span>
              </div>
              <p class="text-slate-500">Klik tombol pada kolom sesi untuk mencatat/membatalkan kehadiran manual, atau pantau hasil scan petugas secara otomatis.</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" data-sync-matrix class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#181b2c] font-semibold cursor-pointer">Perbarui Matriks</button>
              <select data-mat-org class="px-3 py-1.5 rounded-xl border border-slate-200">
                <option value="all">IPNU &amp; IPPNU</option>
                <option value="IPNU">IPNU</option>
                <option value="IPPNU">IPPNU</option>
              </select>
              <select data-mat-sess-filter class="px-3 py-1.5 rounded-xl border border-slate-200">
                <option value="all">Tampilkan Semua Peserta</option>
                ${ev.attendance_session_list.map(s => `<option value="missing::${escapeHtml(s)}">Belum Hadir: ${escapeHtml(s)}</option>`).join('')}
                ${ev.attendance_session_list.map(s => `<option value="present::${escapeHtml(s)}">Sudah Hadir: ${escapeHtml(s)}</option>`).join('')}
              </select>
              <button type="button" data-export-matrix class="px-3 py-1.5 rounded-xl bg-brand-600 text-white font-semibold">Export Rekap Semua Sesi (CSV)</button>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-slate-200 text-slate-500">
                  <th class="py-2 pr-3">Nama Peserta</th>
                  <th class="py-2 pr-3">Org</th>
                  ${ev.attendance_session_list.map(s => `<th class="py-2 px-2 text-center">${escapeHtml(s)}</th>`).join('')}
                  <th class="py-2 pl-2 text-right">Total Sesi</th>
                </tr>
              </thead>
              <tbody data-matrix-tbody></tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- ==================== TAB 4: DESAIN & CETAK ID CARD ==================== -->
      <div data-evpanel="idcard" class="${activeEvSubTab === 'idcard' ? '' : 'hidden'}">
        <div id="evIdCardDesignerInner"></div>
      </div>

      <!-- ==================== TAB 5: DESAIN & CETAK SERTIFIKAT ==================== -->
      <div data-evpanel="cert" class="${activeEvSubTab === 'cert' ? '' : 'hidden'}">
        <div id="evCertDesignerInner"></div>
      </div>

      <!-- ==================== TAB 6: PENGATURAN EVENT & BIAYA ==================== -->
      <div data-evpanel="config" class="${activeEvSubTab === 'config' ? '' : 'hidden'} grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form data-ev-config-form class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold">Pengaturan Event, Organisasi, Biaya &amp; Pembayaran</h3>
            <span class="text-slate-500">Publish wajib lewat Admin PC</span>
          </div>
          <input type="text" name="title" required value="${escapeHtml(ev.title)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold" />
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-slate-600 mb-1">Sasaran Organisasi</label>
              <select name="organisasi" class="w-full px-2.5 py-2 rounded-xl border border-slate-200 font-semibold">
                <option value="IPNU & IPPNU" ${(ev.organisasi || 'IPNU & IPPNU') === 'IPNU & IPPNU' ? 'selected' : ''}>IPNU &amp; IPPNU</option>
                <option value="IPNU" ${ev.organisasi === 'IPNU' ? 'selected' : ''}>Khusus IPNU</option>
                <option value="IPPNU" ${ev.organisasi === 'IPPNU' ? 'selected' : ''}>Khusus IPPNU</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-600 mb-1">Kategori / Jenis Event</label>
              <select name="event_type_select" class="w-full px-2.5 py-2 rounded-xl border border-slate-200">
                ${EVENT_CATEGORIES.map(t => `<option value="${escapeHtml(t)}" ${ev.event_type === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
                <option value="__manual__" ${!EVENT_CATEGORIES.includes(ev.event_type) ? 'selected' : ''}>Ketik Manual...</option>
              </select>
              <input type="text" name="event_type_manual" value="${!EVENT_CATEGORIES.includes(ev.event_type) ? escapeHtml(ev.event_type) : ''}" placeholder="Ketik jenis..." class="${!EVENT_CATEGORIES.includes(ev.event_type) ? '' : 'hidden'} w-full px-2.5 py-1.5 rounded-xl border border-slate-200 mt-1" />
            </div>
            <div>
              <label class="block text-slate-600 mb-1">Kode Event</label>
              <input type="text" name="kode_event" value="${escapeHtml(ev.kode_event || 'EV')}" class="w-full px-2.5 py-2 rounded-xl border border-slate-200 uppercase" />
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div><label class="block text-slate-600 mb-1">Tgl Mulai</label><input type="date" name="start_date" value="${escapeHtml(ev.start_date)}" class="w-full px-2.5 py-2 rounded-xl border border-slate-200" /></div>
            <div><label class="block text-slate-600 mb-1">Tgl Selesai</label><input type="date" name="end_date" value="${escapeHtml(ev.end_date || '')}" class="w-full px-2.5 py-2 rounded-xl border border-slate-200" /></div>
            <div><label class="block text-slate-600 mb-1">Kuota</label><input type="number" name="quota" value="${Number(ev.quota || 80)}" class="w-full px-2.5 py-2 rounded-xl border border-slate-200" /></div>
          </div>
          <input type="text" name="location" value="${escapeHtml(ev.location || '')}" placeholder="Lokasi Kegiatan" class="w-full px-3 py-2 rounded-xl border border-slate-200" />
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div class="font-bold text-slate-800">Biaya &amp; Metode Pembayaran Event</div>
            <div class="grid grid-cols-2 gap-2">
              <div><label class="block text-slate-600 mb-1">Biaya (Rp)</label><input type="number" min="0" name="fee" value="${Number(ev.fee || 0)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" /></div>
              <div>
                <label class="block text-slate-600 mb-1">Metode Pembayaran</label>
                <select name="payment_override" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold">
                  <option value="manual" ${ev.payment_override !== 'free' ? 'selected' : ''}>Transfer Rekening &amp; QR Manual</option>
                  <option value="free" ${ev.payment_override === 'free' ? 'selected' : ''}>Gratis (Langsung Masuk Peserta)</option>
                </select>
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input type="text" name="payment_note" value="${escapeHtml(ev.payment_note || '')}" placeholder="Rekening panitia (mis: BRI 0110-xx a.n. Panitia)" class="px-3 py-2 rounded-xl border border-slate-200 bg-white" />
              <input type="text" name="admin_wa" value="${escapeHtml(ev.admin_wa || '')}" placeholder="No. WA Admin Event untuk Konfirmasi (628xxx)" class="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono" />
            </div>
            <div class="flex gap-2">
              <input type="text" name="qris_image_url" value="${escapeHtml(ev.qris_image_url || '')}" placeholder="URL Gambar Kode QR Manual atau Upload →" class="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white" />
              <label class="px-3 py-2 rounded-xl bg-brand-50 text-brand-700 border border-brand-200 font-bold cursor-pointer shrink-0">
                Upload QR Manual
                <input type="file" data-ev-qris-file accept="image/*" class="hidden" />
              </label>
            </div>
          </div>
          <div class="p-3 rounded-xl bg-brand-50/50 border border-brand-200 space-y-2">
            <div class="font-bold text-brand-700">Logo Event &amp; Form Surat / Mandat (Tampil di Dashboard &amp; Portal Anggota)</div>
            <div class="flex gap-2">
              <input type="text" name="logo_url" value="${escapeHtml(ev.logo_url || '')}" placeholder="URL Logo Event atau Upload →" class="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white" />
              <label class="px-3 py-2 rounded-xl bg-brand-600 text-white font-bold cursor-pointer shrink-0">
                Upload Logo
                <input type="file" data-ev-logo-file accept="image/*" class="hidden" />
              </label>
            </div>
            <input type="url" name="letter_url" value="${escapeHtml(ev.letter_url || '')}" placeholder="Link Google Drive Form Surat / Mandat / Juklak (https://...)" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white" />
          </div>
          <div class="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
            <div class="font-bold text-emerald-800">Akses Peserta &amp; Lampiran Berkas</div>
            <label class="flex items-center gap-2 font-semibold text-[#181b2c] cursor-pointer">
              <input type="checkbox" name="allow_public" ${ev.allow_public ? 'checked' : ''} />
              <span>Buka untuk Umum / Luar Anggota IPNU IPPNU Tulungagung</span>
            </label>
            <label class="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input type="checkbox" name="require_ext_photo" ${ev.require_ext_photo ? 'checked' : ''} />
              <span>Wajibkan Upload Foto Peserta bagi pendaftar Umum (jika tidak dicentang tetap opsional)</span>
            </label>
            <label class="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input type="checkbox" name="require_rekom" ${ev.require_rekom ? 'checked' : ''} />
              <span>Wajibkan lampiran Surat Rekomendasi / Mandat (Link atau Foto)</span>
            </label>
            <label class="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input type="checkbox" name="require_prev_cert" ${ev.require_prev_cert ? 'checked' : ''} />
              <span>Wajibkan lampiran Sertifikat Pengkaderan Sebelumnya (Link atau Foto)</span>
            </label>
          </div>
          <textarea name="requirements" rows="2" placeholder="Persyaratan pendaftaran..." class="w-full px-3 py-2 rounded-xl border border-slate-200">${escapeHtml(ev.requirements || '')}</textarea>
          <input type="url" name="wa_group_url" value="${escapeHtml(ev.wa_group_url || '')}" placeholder="Link Grup WA Peserta" class="w-full px-3 py-2 rounded-xl border border-slate-200" />
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label class="flex items-center gap-2 font-medium"><input type="checkbox" name="is_open" ${ev.is_open !== false ? 'checked' : ''} /><span>Pendaftaran Dibuka</span></label>
            <div class="flex gap-2">
              <button type="submit" class="px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold">Simpan Pengaturan</button>
              ${ev.approval_status !== 'approved' ? `<button type="button" data-request-publish class="px-3 py-2 rounded-xl bg-amber-500 text-white font-semibold">Minta Publish Admin PC</button>` : ''}
            </div>
          </div>
        </form>

        <div class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 h-fit">
          <div>
            <h3 class="text-sm font-bold text-[#181b2c]">Syarat Lampiran Berkas &amp; Form Tambahan Event Ini</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">Tambahkan kolom upload berkas (mis: KTP/Kartu Pelajar, Surat Izin Orang Tua, Bukti Follow IG) atau pertanyaan khusus lainnya untuk form pendaftaran.</p>
          </div>
          <div class="space-y-2">
            ${(ev.event_custom_fields || []).map((f, idx) => {
              const typeBadge = f.type === 'file'
                ? '<span class="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[10px] font-bold">Berkas / Foto</span>'
                : (f.type === 'select'
                  ? '<span class="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[10px] font-bold">Pilihan</span>'
                  : '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">Teks / Link</span>');
              return `
                <div class="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <div class="min-w-0 flex flex-wrap items-center gap-1.5">
                    <strong class="text-[#181b2c]">${escapeHtml(f.label)}</strong>
                    ${typeBadge}
                    ${f.required ? '<span class="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[9px] font-extrabold">WAJIB</span>' : '<span class="text-[10px] text-slate-400">Opsional</span>'}
                  </div>
                  <button type="button" data-del-evfield="${idx}" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold shrink-0 cursor-pointer">Hapus</button>
                </div>
              `;
            }).join('') || '<div class="text-slate-400 py-2">Belum ada syarat berkas / pertanyaan tambahan.</div>'}
          </div>
          <form data-add-evfield-form class="space-y-2 pt-2.5 border-t border-slate-200">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input type="text" name="label" required placeholder="Nama Berkas / Pertanyaan (mis: Foto Kartu Pelajar)" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              <select name="type" class="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold">
                <option value="file">Upload Berkas / Foto (+ Link Drive)</option>
                <option value="text">Isian Teks / Link</option>
                <option value="select">Pilihan Dropdown (pisah koma)</option>
              </select>
            </div>
            <input type="text" name="options" placeholder="Khusus Pilihan: isi opsi dipisah koma (mis: S, M, L, XL)" class="hidden w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="inline-flex items-center gap-1.5 text-slate-700 font-semibold cursor-pointer">
                <input type="checkbox" name="required" checked class="accent-brand-600" />
                <span>Wajib diisi / dilampirkan peserta</span>
              </label>
              <button type="submit" class="px-4 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white font-bold cursor-pointer">+ Tambah ke Form</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;

  // Event switcher & create new event (Admin Event is sole creator)
  mount.querySelector('[data-ev-switcher]')?.addEventListener('change', (e) => {
    selectedEventIdForPanel = Number(e.target.value);
    redraw();
  });
  mount.querySelector('[data-toggle-new-ev]')?.addEventListener('click', () => {
    mount.querySelector('[data-new-ev-form]')?.classList.toggle('hidden');
  });
  mount.querySelector('[data-new-ev-form]')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const payload = {
      slug: 'ev-' + Date.now(),
      kode_event: (f.elements.kode_event.value.trim() || 'EV').toUpperCase(),
      organisasi: f.elements.organisasi.value || 'IPNU & IPPNU',
      title: f.elements.title.value.trim(),
      event_type: f.elements.event_type?.value || 'Event',
      organizer_name: currentProfile?.full_name || 'Panitia Event',
      start_date: f.elements.start_date.value,
      location: f.elements.location.value.trim(),
      fee: Number(f.elements.fee.value || 0),
      quota: 80,
      payment_override: Number(f.elements.fee.value || 0) === 0 ? 'free' : 'manual',
      payment_note: state.settings.bank_account_info || '',
      admin_wa: f.elements.admin_wa.value.trim() || state.settings.contact_wa || '',
      qris_image_url: '',
      event_custom_fields: [],
      attendance_session_list: [...DEFAULT_ATTENDANCE_SESSIONS],
      active_attendance_session: DEFAULT_ATTENDANCE_SESSIONS[0],
      attendance_token: 'EV' + Math.random().toString(36).slice(2, 6).toUpperCase(),
      approval_status: 'pending',
      pc_note: 'Menunggu ACC tampil di dashboard utama oleh Admin Utama PC.',
      created_by: currentProfile?.id || 'demo-ev',
      is_open: true
    };
    if (isLiveMode && supabase) {
      const { data, error } = await supabase.from('events').insert(payload).select('*').single();
      if (error) return showToast(error.message);
      state.events.unshift(data);
      selectedEventIdForPanel = data.id;
    } else {
      const created = { id: Date.now(), ...payload };
      state.events.unshift(created);
      selectedEventIdForPanel = created.id;
    }
    if (persistLocalState) persistLocalState();
    onDataChange();
    showToast('Event baru dibuat & diajukan ke Admin PC untuk ACC tayang!');
    redraw();
  });

  // Sub-tab switch
  mount.querySelectorAll('[data-evtab]').forEach(btn => btn.addEventListener('click', () => {
    activeEvSubTab = btn.dataset.evtab;
    redraw();
  }));

  mount.querySelector('[data-ev-action="print-idcards"]').addEventListener('click', () => bulkPrintIdCards(ev.id));
  mount.querySelector('[data-ev-action="print-certs"]').addEventListener('click', bulkPrintGraduatedCerts);
  mount.querySelector('[data-ev-action="export-regs"]').addEventListener('click', () => downloadExport('registrations'));

  if (activeEvSubTab === 'idcard') {
    renderIdCardDesigner({
      mountId: 'evIdCardDesignerInner', state, targetEventId: ev.id,
      isLiveMode, supabase, showToast, onBulkPrint: () => bulkPrintIdCards(ev.id),
      onSaved: persistLocalState
    });
  }
  if (activeEvSubTab === 'cert') {
    renderCertDesigner({
      mountId: 'evCertDesignerInner', state, targetEventId: ev.id,
      isLiveMode, supabase, showToast,
      onSaved: persistLocalState
    });
  }

  // ---- TAB 1: ANTREAN TRANSAKSI & VALIDASI ----
  const qOrgSel = mount.querySelector('[data-q-org]');
  const qModeSel = mount.querySelector('[data-q-mode]');
  const qTbody = mount.querySelector('[data-queue-tbody]');
  const drawQueue = () => {
    if (!qTbody) return;
    const base = qModeSel.value === 'all' ? allRegs : queueRegs;
    const rows = base.filter(r => qOrgSel.value === 'all' || (r.organisasi || 'IPNU') === qOrgSel.value);
    qTbody.innerHTML = rows.map(r => {
      const extraCount = Object.keys(r.custom_files || {}).length + (r.rekom_url ? 1 : 0) + (r.prev_cert_url ? 1 : 0) + (r.photo_url ? 1 : 0);
      return `
      <tr class="border-b border-slate-100">
        <td class="py-2.5 pr-3 font-bold">
          <div class="flex items-center gap-2">
            ${r.photo_url ? `<img src="${escapeHtml(r.photo_url)}" alt="Foto" class="w-8 h-10 rounded-lg object-cover border border-slate-200 shrink-0" />` : ''}
            <div class="min-w-0">
              <div>${escapeHtml(r.full_name)} ${r.is_external ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">UMUM</span>' : ''}</div>
              <div class="text-slate-400 font-normal">${escapeHtml(r.phone_wa)}</div>
              ${extraCount > 0 ? `<button type="button" onclick="viewParticipantDetailModal(${r.id})" class="mt-0.5 px-2 py-0.5 rounded bg-brand-50 text-brand-700 text-[10px] font-bold underline cursor-pointer">Lihat Foto &amp; Berkas (${extraCount})</button>` : ''}
            </div>
          </div>
        </td>
        <td class="py-2.5 pr-3">${renderOrgBadge(r.organisasi)} <span class="ml-1">${escapeHtml(r.pac_name)}</span></td>
        <td class="py-2.5 pr-3">${escapeHtml(r.payment_method)} • <strong>${formatRp(r.gross_amount)}</strong></td>
        <td class="py-2.5 pr-3"><span class="px-2 py-0.5 rounded font-semibold ${r.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">${escapeHtml(r.payment_status)}</span>${r.payment_proof_url ? ` <button type="button" onclick="viewPaymentProofModal(${r.id})" class="ml-1 px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-bold underline cursor-pointer">Lihat Bukti</button>` : ''}</td>
        <td class="py-2.5 pr-3"><span class="px-2 py-0.5 rounded-full font-semibold ${r.verification_status === 'verified' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}">${r.verification_status === 'verified' ? 'Sudah Masuk Peserta Resmi' : 'Belum Masuk Peserta'}</span></td>
        <td class="py-2.5 text-right space-x-1">
          <button type="button" onclick="downloadRegNota(${r.id})" class="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer">Nota</button>
          ${normalizeWaPhone(r.phone_wa) ? `<a href="https://wa.me/${normalizeWaPhone(r.phone_wa)}?text=${encodeURIComponent(`Assalamualaikum ${r.full_name}, ini Panitia ${ev.title}. Status pendaftaran Anda (Order ${r.order_id}): ${r.verification_status === 'verified' ? 'TERVALIDASI / RESMI' : 'menunggu verifikasi'}.`)}" target="_blank" rel="noopener" class="inline-block px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">WA</a>` : ''}
          ${r.verification_status !== 'verified' ? `<button type="button" data-confirm-tx="${r.id}" class="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-semibold cursor-pointer">Konfirmasi Lunas &amp; Masuk Peserta</button>` : `<button type="button" data-revoke-tx="${r.id}" class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold cursor-pointer">Kembalikan</button>`}
          <button type="button" data-del-reg="${r.id}" class="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold cursor-pointer">Hapus</button>
        </td>
      </tr>
    `;
    }).join('') || '<tr><td colspan="6" class="py-6 text-center text-slate-400">Tidak ada pendaftar dalam antrean validasi pembayaran.</td></tr>';

    qTbody.querySelectorAll('[data-confirm-tx]').forEach(b => b.addEventListener('click', async () => {
      const id = Number(b.dataset.confirmTx);
      const r = state.registrations.find(x => x.id === id);
      if (isLiveMode) await supabase.from('registrations').update({ payment_status: 'paid', verification_status: 'verified' }).eq('id', id);
      if (r) {
        r.payment_status = 'paid';
        r.verification_status = 'verified';
        r.status_note = 'Pembayaran dikonfirmasi lunas oleh Admin Event. Tiket QR aktif!';
        if (pushNotification) {
          pushNotification({
            target_role: 'kader',
            target_key: r.nia || r.phone_wa,
            title: `Lunas & Resmi: ${ev.title}`,
            message: `Selamat! Pembayaran ${formatRp(r.gross_amount)} telah dikonfirmasi Admin Event. Tiket QR (${r.ticket_qr_code}) & ID Card sudah aktif.`,
            status: 'success'
          });
        }
      }
      if (persistLocalState) persistLocalState();
      showToast(`${r?.full_name || 'Peserta'} tervalidasi! Otomatis masuk Daftar Peserta Resmi & QR Aktif.`);
      redraw();
    }));

    qTbody.querySelectorAll('[data-del-reg]').forEach(b => b.addEventListener('click', async () => {
      const id = Number(b.dataset.delReg);
      if (!confirm('Hapus data pendaftar ini?')) return;
      if (isLiveMode) await supabase.from('registrations').delete().eq('id', id);
      state.registrations = state.registrations.filter(x => x.id !== id);
      if (persistLocalState) persistLocalState();
      showToast('Data pendaftar dihapus.');
      redraw();
    }));

    qTbody.querySelectorAll('[data-revoke-tx]').forEach(b => b.addEventListener('click', async () => {
      const id = Number(b.dataset.revokeTx);
      if (isLiveMode) await supabase.from('registrations').update({ verification_status: 'pending' }).eq('id', id);
      const r = state.registrations.find(x => x.id === id);
      if (r) r.verification_status = 'pending';
      if (persistLocalState) persistLocalState();
      redraw();
    }));
  };
  qOrgSel?.addEventListener('change', drawQueue);
  qModeSel?.addEventListener('change', drawQueue);
  drawQueue();

  // ---- TAB 2: DAFTAR PESERTA RESMI & AUTO QR ----
  const offSearch = mount.querySelector('[data-off-search]');
  const offOrg = mount.querySelector('[data-off-org]');
  const offGrad = mount.querySelector('[data-off-grad]');
  const offTbody = mount.querySelector('[data-off-tbody]');
  const drawOfficial = () => {
    if (!offTbody) return;
    const q = offSearch.value.toLowerCase();
    const rows = officialRegs.filter(r => {
      const matchQ = (r.full_name || '').toLowerCase().includes(q) || (r.pac_name || '').toLowerCase().includes(q) || (r.ticket_qr_code || '').toLowerCase().includes(q);
      if (!matchQ) return false;
      if (offOrg.value !== 'all' && (r.organisasi || 'IPNU') !== offOrg.value) return false;
      const g = r.graduation_status || (r.is_graduated ? 'lulus' : 'belum');
      if (offGrad.value !== 'all' && g !== offGrad.value) return false;
      return true;
    });

    offTbody.innerHTML = rows.map(r => {
      const grad = r.graduation_status || (r.is_graduated ? 'lulus' : 'belum');
      const sessCount = Array.isArray(r.attendance_sessions) ? r.attendance_sessions.length : 0;
      return `
        <tr class="border-b border-slate-100 align-middle">
          <td class="py-2 pr-3">
            <div class="w-12 h-12 p-1 rounded-lg border border-slate-200 bg-white">${generateRealQrSvg(r.ticket_qr_code)}</div>
          </td>
          <td class="py-2 pr-3">
            <div class="flex items-center gap-2">
              ${r.photo_url ? `<img src="${escapeHtml(r.photo_url)}" alt="Foto" class="w-9 h-11 rounded-lg object-cover border border-slate-200 shrink-0" />` : ''}
              <div class="min-w-0">
                <div class="font-bold text-slate-900">${escapeHtml(r.full_name)} ${r.is_external ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">UMUM</span>' : ''}</div>
                <div class="font-mono text-brand-700 font-semibold">${escapeHtml(r.ticket_qr_code)} <span class="text-slate-400 font-sans">• Hadir ${sessCount}/${ev.attendance_session_list.length} sesi</span></div>
                ${(r.photo_url || r.rekom_url || r.prev_cert_url || Object.keys(r.custom_files || {}).length || Object.keys(r.extra_answers || {}).length) ? `<button type="button" onclick="viewParticipantDetailModal(${r.id})" class="mt-0.5 px-2 py-0.5 rounded bg-brand-50 text-brand-700 text-[10px] font-bold underline cursor-pointer">Detail &amp; Berkas</button>` : ''}
              </div>
            </div>
          </td>
          <td class="py-2 pr-3">
            <div>${renderOrgBadge(r.organisasi)}</div>
            <div class="text-slate-600 mt-0.5">${escapeHtml(r.pac_name)} ${r.pr_pk_name ? '• ' + escapeHtml(r.pr_pk_name) : ''}</div>
          </td>
          <td class="py-2 pr-3">
            <button type="button" data-print-idcard="${r.id}" class="px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 font-semibold">Lihat QR / ID Card</button>
          </td>
          <td class="py-2 pr-3 space-y-1">
            <select data-grad="${r.id}" class="px-2 py-1 rounded-lg border border-slate-200 font-semibold">
              <option value="belum" ${grad === 'belum' ? 'selected' : ''}>Belum Dinilai</option>
              <option value="lulus" ${grad === 'lulus' ? 'selected' : ''}>Lulus</option>
              <option value="tidak_lulus" ${grad === 'tidak_lulus' ? 'selected' : ''}>Tidak Lulus</option>
              <option value="mengulang" ${grad === 'mengulang' ? 'selected' : ''}>Mengulang</option>
            </select>
            <input type="text" data-eval-note="${r.id}" value="${escapeHtml(r.eval_note || '')}" placeholder="Catatan evaluasi..." class="block w-40 px-2 py-1 rounded-lg border border-slate-200" />
          </td>
          <td class="py-2 text-right space-y-1">
            ${grad === 'lulus' && !r.certificate_code ? `<button type="button" data-issue-cert="${r.id}" class="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer">Terbit Sertifikat</button>` : ''}
            ${r.certificate_code ? `<div class="flex flex-wrap justify-end gap-1"><button type="button" data-print-cert="${r.id}" class="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-semibold cursor-pointer">Cetak</button>${normalizeWaPhone(r.phone_wa) ? `<a href="https://wa.me/${normalizeWaPhone(r.phone_wa)}?text=${encodeURIComponent(`Assalamualaikum ${r.full_name}, selamat! Anda dinyatakan LULUS pada *${ev.title}*.\n\nNo. E-Sertifikat: *${r.certificate_code}*\nValidasi & unduh melalui: ${shareBase}?page=verify`)}" target="_blank" rel="noopener" title="Kirim info sertifikat ke WA peserta (lampirkan PNG hasil download jika perlu)" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Kirim WA</a>` : ''}</div>` : ''}
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="6" class="py-6 text-center text-slate-400">Belum ada peserta resmi tervalidasi sesuai filter.</td></tr>';

    offTbody.querySelectorAll('[data-print-idcard]').forEach(b => b.addEventListener('click', () => previewIdCardModal(Number(b.dataset.printIdcard))));
    offTbody.querySelectorAll('[data-print-cert]').forEach(b => b.addEventListener('click', () => previewCertificateModal(Number(b.dataset.printCert))));
    offTbody.querySelectorAll('[data-grad]').forEach(sel => sel.addEventListener('change', async () => {
      const id = Number(sel.dataset.grad);
      const val = sel.value;
      if (isLiveMode) await supabase.from('registrations').update({ graduation_status: val, is_graduated: val === 'lulus' }).eq('id', id);
      const r = state.registrations.find(x => x.id === id);
      if (r) { r.graduation_status = val; r.is_graduated = val === 'lulus'; }
      let promoted = false;
      if (r && val === 'lulus') {
        promoted = await maybePromoteKaderJenjang(state, r, ev, pushNotification, isLiveMode, supabase);
      }
      if (persistLocalState) persistLocalState();
      drawOfficial();
      showToast(promoted ? 'Lulus! Jenjang anggota otomatis naik sesuai pengkaderan.' : 'Status kelulusan disimpan.');
    }));
    offTbody.querySelectorAll('[data-eval-note]').forEach(inp => inp.addEventListener('change', async () => {
      const id = Number(inp.dataset.evalNote);
      if (isLiveMode) await supabase.from('registrations').update({ eval_note: inp.value.trim() }).eq('id', id);
      const r = state.registrations.find(x => x.id === id);
      if (r) r.eval_note = inp.value.trim();
      if (persistLocalState) persistLocalState();
    }));
    offTbody.querySelectorAll('[data-issue-cert]').forEach(b => b.addEventListener('click', async () => {
      const id = Number(b.dataset.issueCert);
      const r = state.registrations.find(x => x.id === id);
      if (!r) return;
      const { code, nextCounter } = generateNextCertCode(state.settings.numbering_settings, ev.kode_event || 'EV', r.organisasi || 'IPNU');
      state.settings.numbering_settings.cert_counter = nextCounter;
      if (isLiveMode) {
        await supabase.from('registrations').update({ is_graduated: true, certificate_code: code }).eq('id', id);
        await supabase.from('site_settings').update({ numbering_settings: state.settings.numbering_settings }).eq('id', 1);
      }
      r.is_graduated = true;
      r.certificate_code = code;
      if (pushNotification) {
        pushNotification({
          target_role: 'kader',
          target_key: r.nia || r.phone_wa || r.full_name,
          title: `E-Sertifikat Terbit: ${ev.title}`,
          message: `E-Sertifikat resmi Anda (${code}) sudah diterbitkan panitia. Silakan unduh di Portal Anggota → Riwayat Event.`,
          status: 'success'
        });
      }
      if (persistLocalState) persistLocalState();
      drawOfficial();
      showToast('Menyimpan E-Sertifikat ke server...');
      if (onSaveNow) await onSaveNow();
      showToast('E-Sertifikat terbit & tersimpan: ' + code);
    }));
  };
  offSearch?.addEventListener('input', drawOfficial);
  offOrg?.addEventListener('change', drawOfficial);
  offGrad?.addEventListener('change', drawOfficial);
  drawOfficial();

  // ---- TAB 3: KELOLA SESI & MATRIKS ABSENSI ----
  const addSessForm = mount.querySelector('[data-add-session-form]');
  addSessForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = addSessForm.elements.session_title.value.trim();
    if (!title || ev.attendance_session_list.includes(title)) return;
    ev.attendance_session_list = [...ev.attendance_session_list, title];
    if (isLiveMode) await supabase.from('events').update({ attendance_session_list: ev.attendance_session_list }).eq('id', ev.id);
    if (persistLocalState) persistLocalState();
    showToast(`Sesi absensi "${title}" ditambahkan!`);
    redraw();
    if (onSaveNow) await onSaveNow();
  });

  mount.querySelectorAll('[data-set-active-sess]').forEach(b => b.addEventListener('click', async () => {
    ev.active_attendance_session = b.dataset.setActiveSess;
    if (isLiveMode) await supabase.from('events').update({ active_attendance_session: ev.active_attendance_session }).eq('id', ev.id);
    if (persistLocalState) persistLocalState();
    showToast(`Sesi aktif diatur ke: ${ev.active_attendance_session} (menyimpan...)`);
    redraw();
    if (onSaveNow) await onSaveNow();
  }));

  mount.querySelectorAll('[data-del-sess]').forEach(b => b.addEventListener('click', async () => {
    const idx = Number(b.dataset.delSess);
    ev.attendance_session_list = ev.attendance_session_list.filter((_, i) => i !== idx);
    if (!ev.attendance_session_list.includes(ev.active_attendance_session)) {
      ev.active_attendance_session = ev.attendance_session_list[0] || 'Registrasi Awal';
    }
    if (isLiveMode) await supabase.from('events').update({ attendance_session_list: ev.attendance_session_list, active_attendance_session: ev.active_attendance_session }).eq('id', ev.id);
    if (persistLocalState) persistLocalState();
    redraw();
    if (onSaveNow) await onSaveNow();
  }));

  const matOrg = mount.querySelector('[data-mat-org]');
  const matFilter = mount.querySelector('[data-mat-sess-filter]');
  const matTbody = mount.querySelector('[data-matrix-tbody]');
  const drawMatrix = () => {
    if (!matTbody) return;
    const fVal = matFilter.value;
    const rows = officialRegs.filter(r => {
      if (matOrg.value !== 'all' && (r.organisasi || 'IPNU') !== matOrg.value) return false;
      const list = Array.isArray(r.attendance_sessions) ? r.attendance_sessions : [];
      if (fVal.startsWith('missing::')) {
        const targetS = fVal.slice(9);
        return !list.some(x => x.session === targetS);
      }
      if (fVal.startsWith('present::')) {
        const targetS = fVal.slice(9);
        return list.some(x => x.session === targetS);
      }
      return true;
    });

    matTbody.innerHTML = rows.map(r => {
      const list = Array.isArray(r.attendance_sessions) ? r.attendance_sessions : [];
      return `
        <tr class="border-b border-slate-100">
          <td class="py-2 pr-3 font-semibold">${escapeHtml(r.full_name)}<div class="text-slate-400 font-mono font-normal">${escapeHtml(r.ticket_qr_code)}</div></td>
          <td class="py-2 pr-3">${renderOrgBadge(r.organisasi)}</td>
          ${ev.attendance_session_list.map(sess => {
            const hit = list.find(x => x.session === sess);
            const timeTxt = hit?.time ? new Date(hit.time).toTimeString().slice(0, 5) : '';
            return `
              <td class="py-2 px-2 text-center">
                <button type="button" data-toggle-att="${r.id}" data-sess="${escapeHtml(sess)}" class="px-2 py-1 rounded-lg font-semibold ${hit ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-50 text-slate-400 border border-slate-200 hover:text-slate-700'}">
                  ${hit ? `✓ ${timeTxt || 'Hadir'}` : '— Belum'}
                </button>
              </td>
            `;
          }).join('')}
          <td class="py-2 pl-2 text-right font-bold">${list.length} / ${ev.attendance_session_list.length}</td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="10" class="py-6 text-center text-slate-400">Tidak ada data peserta sesuai filter sesi.</td></tr>';

    matTbody.querySelectorAll('[data-toggle-att]').forEach(btn => btn.addEventListener('click', async () => {
      const regId = Number(btn.dataset.toggleAtt);
      const sessName = btn.dataset.sess;
      const r = state.registrations.find(x => x.id === regId);
      if (!r) return;
      const cur = Array.isArray(r.attendance_sessions) ? r.attendance_sessions : [];
      const exists = cur.some(x => x.session === sessName);
      const next = exists ? cur.filter(x => x.session !== sessName) : [...cur, { session: sessName, time: new Date().toISOString() }];
      r.attendance_sessions = next;
      r.attended_at = next.length ? next[next.length - 1].time : null;
      if (isLiveMode) await supabase.from('registrations').update({ attendance_sessions: next, attended_at: r.attended_at }).eq('id', r.id);
      if (persistLocalState) persistLocalState();
      drawMatrix();
    }));
  };
  matOrg?.addEventListener('change', drawMatrix);
  matFilter?.addEventListener('change', drawMatrix);
  drawMatrix();

  // Polling otomatis setiap 8 detik khusus saat Tab 3 Matriks Absensi dibuka
  mount.querySelector('[data-sync-matrix]')?.addEventListener('click', async () => {
    if (onRequestRefresh) {
      const updated = await onRequestRefresh(false);
      if (!updated) showToast('Data matriks sudah paling baru.');
    }
  });
  if (activeEvSubTab === 'attendance' && onRequestRefresh) {
    matrixPollTimer = setInterval(() => {
      if (!document.hidden && activeEvSubTab === 'attendance') onRequestRefresh(true);
    }, 8000);
  }

  mount.querySelector('[data-export-matrix]')?.addEventListener('click', () => {
    const header = ['Tiket QR', 'Organisasi', 'Nama Peserta', 'PAC', ...ev.attendance_session_list, 'Total Sesi Hadir'];
    const csvRows = [header];
    for (const r of officialRegs) {
      const list = Array.isArray(r.attendance_sessions) ? r.attendance_sessions : [];
      const cols = ev.attendance_session_list.map(s => {
        const hit = list.find(x => x.session === s);
        return hit ? `Hadir (${String(hit.time || '').slice(11, 16) || 'OK'})` : 'Tidak Hadir';
      });
      csvRows.push([r.ticket_qr_code, r.organisasi || 'IPNU', r.full_name, r.pac_name, ...cols, `${list.length}/${ev.attendance_session_list.length}`]);
    }
    const csv = '\uFEFF' + csvRows.map(row => row.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `matriks-absensi-sesi-${ev.kode_event || 'event'}.csv`;
    a.click();
    showToast('Rekap matriks absensi seluruh sesi berhasil diunduh!');
  });

  // Bulk Actions
  mount.querySelectorAll('[data-bulk]').forEach(btn => btn.addEventListener('click', async () => {
    const act = btn.dataset.bulk;
    let count = 0;
    for (const r of allRegs) {
      if (act === 'verify_paid' && r.payment_status === 'paid' && r.verification_status !== 'verified') {
        r.verification_status = 'verified';
        if (isLiveMode) await supabase.from('registrations').update({ verification_status: 'verified' }).eq('id', r.id);
        count++;
      } else if (act === 'graduate_attended' && r.verification_status === 'verified' && r.attended_at && r.graduation_status !== 'lulus') {
        r.graduation_status = 'lulus'; r.is_graduated = true;
        if (isLiveMode) await supabase.from('registrations').update({ graduation_status: 'lulus', is_graduated: true }).eq('id', r.id);
        await maybePromoteKaderJenjang(state, r, ev, pushNotification, isLiveMode, supabase);
        count++;
      } else if (act === 'issue_certs' && r.verification_status === 'verified' && (r.graduation_status === 'lulus' || r.is_graduated) && !r.certificate_code) {
        const { code, nextCounter } = generateNextCertCode(state.settings.numbering_settings, ev.kode_event || 'EV', r.organisasi || 'IPNU');
        state.settings.numbering_settings.cert_counter = nextCounter;
        r.certificate_code = code;
        if (isLiveMode) await supabase.from('registrations').update({ certificate_code: code }).eq('id', r.id);
        if (pushNotification) {
          pushNotification({
            target_role: 'kader',
            target_key: r.nia || r.phone_wa || r.full_name,
            title: `E-Sertifikat Terbit: ${ev.title}`,
            message: `E-Sertifikat resmi Anda (${code}) sudah diterbitkan panitia. Silakan unduh di Portal Anggota → Riwayat Event.`,
            status: 'success'
          });
        }
        count++;
      }
    }
    if (count > 0) {
      if (isLiveMode && act === 'issue_certs') {
        await supabase.from('site_settings').update({ numbering_settings: state.settings.numbering_settings }).eq('id', 1);
      }
      if (persistLocalState) persistLocalState();
      showToast(`Menyimpan ${count} perubahan ke server...`);
      redraw();
      if (onSaveNow) await onSaveNow();
      showToast(`Selesai: ${count} data peserta diperbarui & tersimpan!`);
    } else {
      showToast('Tidak ada data peserta yang memenuhi syarat aksi massal.');
    }
  }));

  // Share link handlers
  mount.querySelector('[data-copy-attlink]')?.addEventListener('click', async () => {
    if (onSaveNow) await onSaveNow();
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    showToast(`Link absensi sesi "${activeSess}" disalin & siap dipakai!`);
  });
  mount.querySelector('[data-open-scanner]')?.addEventListener('click', async () => {
    if (onSaveNow) await onSaveNow();
    openAttendanceScanner(ev.id, token, activeSess);
  });
  mount.querySelector('[data-regen-token]')?.addEventListener('click', async () => {
    const newTok = Math.random().toString(36).slice(2, 8).toUpperCase();
    ev.attendance_token = newTok;
    if (isLiveMode) await supabase.from('events').update({ attendance_token: newTok }).eq('id', ev.id);
    if (persistLocalState) persistLocalState();
    redraw();
    showToast('Menyimpan kode akses baru...');
    if (onSaveNow) {
      const res = await onSaveNow();
      if (res && res.ok !== false) showToast(`Kode akses baru (${newTok}) tersimpan! Siap dibagikan.`);
    } else {
      showToast(`Kode akses petugas diperbarui (${newTok}).`);
    }
  });

  // Tab 6 Config form
  const cfgForm = mount.querySelector('[data-ev-config-form]');
  if (cfgForm) {
    const qrisFileInp = cfgForm.querySelector('[data-ev-qris-file]');
    qrisFileInp?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      cfgForm.elements.qris_image_url.value = await compressImageToDataUrl(f, 1200, 0.90);
      showToast('Gambar QR Manual Panitia siap disimpan!');
    });
    const logoFileInp = cfgForm.querySelector('[data-ev-logo-file]');
    logoFileInp?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      cfgForm.elements.logo_url.value = await compressImageToDataUrl(f, 720, 0.90);
      showToast('Logo event dikompres & siap disimpan!');
    });
    const typeSel = cfgForm.elements.event_type_select;
    const typeMan = cfgForm.elements.event_type_manual;
    typeSel.addEventListener('change', () => typeMan.classList.toggle('hidden', typeSel.value !== '__manual__'));
    cfgForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const chosenType = typeSel.value === '__manual__' ? (typeMan.value.trim() || 'Kegiatan') : typeSel.value;
      const updates = {
        title: cfgForm.elements.title.value.trim(),
        organisasi: cfgForm.elements.organisasi.value,
        event_type: chosenType,
        kode_event: (cfgForm.elements.kode_event.value.trim() || 'EV').toUpperCase(),
        start_date: cfgForm.elements.start_date.value,
        end_date: cfgForm.elements.end_date.value || null,
        quota: Number(cfgForm.elements.quota.value || 80),
        location: cfgForm.elements.location.value.trim(),
        fee: Number(cfgForm.elements.fee.value || 0),
        payment_override: cfgForm.elements.payment_override.value,
        payment_note: cfgForm.elements.payment_note.value.trim(),
        admin_wa: cfgForm.elements.admin_wa.value.trim(),
        qris_image_url: cfgForm.elements.qris_image_url.value.trim(),
        logo_url: cfgForm.elements.logo_url.value.trim(),
        letter_url: cfgForm.elements.letter_url.value.trim(),
        requirements: cfgForm.elements.requirements.value.trim(),
        wa_group_url: cfgForm.elements.wa_group_url.value.trim(),
        is_open: cfgForm.elements.is_open.checked,
        allow_public: Boolean(cfgForm.elements.allow_public?.checked),
        require_ext_photo: Boolean(cfgForm.elements.require_ext_photo?.checked),
        require_rekom: Boolean(cfgForm.elements.require_rekom?.checked),
        require_prev_cert: Boolean(cfgForm.elements.require_prev_cert?.checked)
      };
      if (isLiveMode) await supabase.from('events').update(updates).eq('id', ev.id);
      Object.assign(ev, updates);
      onDataChange();
      showToast('Pengaturan event disimpan!');
    });
    cfgForm.querySelector('[data-request-publish]')?.addEventListener('click', async () => {
      if (isLiveMode) await supabase.from('events').update({ approval_status: 'pending' }).eq('id', ev.id);
      ev.approval_status = 'pending';
      onDataChange();
      showToast('Permintaan publish dikirim ke Admin PC!');
    });
  }

  const addEvFieldForm = mount.querySelector('[data-add-evfield-form]');
  if (addEvFieldForm) {
    const fTypeSel = addEvFieldForm.elements.type;
    const fOptInp = addEvFieldForm.elements.options;
    fTypeSel?.addEventListener('change', () => {
      fOptInp?.classList.toggle('hidden', fTypeSel.value !== 'select');
    });
    addEvFieldForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const label = addEvFieldForm.elements.label.value.trim();
      const type = addEvFieldForm.elements.type.value;
      const opts = (addEvFieldForm.elements.options?.value || '').trim();
      const required = Boolean(addEvFieldForm.elements.required?.checked);
      const next = [...(ev.event_custom_fields || []), {
        key: label.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + String(Date.now()).slice(-3),
        label,
        type,
        required,
        options: type === 'select' ? opts.split(',').map(s => s.trim()).filter(Boolean) : undefined
      }];
      ev.event_custom_fields = next;
      if (isLiveMode) await supabase.from('events').update({ event_custom_fields: next }).eq('id', ev.id);
      if (persistLocalState) persistLocalState();
      redraw();
      showToast(type === 'file' ? 'Syarat lampiran berkas ditambahkan ke form event!' : 'Pertanyaan pendaftaran ditambahkan!');
    });
  }
  mount.querySelectorAll('[data-del-evfield]').forEach(b => b.addEventListener('click', async () => {
    const idx = Number(b.dataset.delEvfield);
    ev.event_custom_fields = (ev.event_custom_fields || []).filter((_, i) => i !== idx);
    if (isLiveMode) await supabase.from('events').update({ event_custom_fields: ev.event_custom_fields }).eq('id', ev.id);
    if (persistLocalState) persistLocalState();
    redraw();
  }));
}

// ==================== HALAMAN SCANNER QR SHAREABLE (TERHUBUNG KE DAFTAR SESI EVENT) ====================
export function renderAttendanceScannerView({
  eventId, token, initialSession = '', state, isLiveMode, supabase, showToast,
  onBack, onSaved, onRecordAttendanceGas
}) {
  stopCameraScanner();
  stopMatrixPolling();
  const mount = document.getElementById('attendanceScannerMount');
  if (!mount) return;
  const ev = state.events.find(e => e.id === Number(eventId)) || state.events[0];
  if (!ev) return;

  if (!Array.isArray(ev.attendance_session_list) || !ev.attendance_session_list.length) {
    ev.attendance_session_list = [...DEFAULT_ATTENDANCE_SESSIONS];
  }
  const sessions = [...ev.attendance_session_list];
  const requestedSess = String(initialSession || '').trim();
  if (requestedSess && !sessions.includes(requestedSess)) {
    sessions.push(requestedSess);
  }
  const defaultSess = requestedSess || ev.active_attendance_session || sessions[0];

  mount.innerHTML = `
    <div class="max-w-xl mx-auto space-y-4 text-xs">
      <div class="flex items-center justify-between">
        <button type="button" data-att-back class="px-3.5 py-2 rounded-xl bg-white border border-slate-200 font-semibold">&larr; Kembali</button>
        <span class="px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 font-semibold">Scanner Absensi Multi-Sesi</span>
      </div>

      <div class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
        <div>
          <div class="flex items-center gap-2 mb-1">${renderOrgBadge(ev.organisasi)} <span class="text-brand-600 font-bold">Presensi QR Peserta</span></div>
          <h1 class="text-base font-bold text-slate-900">${escapeHtml(ev.title)}</h1>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label class="block text-slate-600 mb-1">Kode Akses Petugas</label>
            <input type="text" data-att-token value="${escapeHtml(token || ev.attendance_token || 'PRESENSI26')}" class="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono" />
          </div>
          <div>
            <label class="block text-slate-600 mb-1">Pilih Sesi Absensi Saat Ini</label>
            <select data-att-sess-sel class="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold">
              ${sessions.map(s => `<option value="${escapeHtml(s)}" ${s === defaultSess ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
              <option value="__manual__">+ Ketik Sesi Baru Manual...</option>
            </select>
            <input type="text" data-att-sess-man placeholder="Ketik nama sesi baru..." class="hidden w-full px-3 py-2 rounded-xl border border-slate-200 mt-1.5" />
          </div>
        </div>

        <div class="p-3.5 rounded-xl bg-slate-900 text-white space-y-2.5 text-center">
          <video data-att-video autoplay playsinline muted class="hidden w-full max-h-56 rounded-lg object-cover bg-black"></video>
          <div class="flex flex-wrap justify-center gap-2">
            <label class="px-4 py-2 rounded-xl bg-[#a3e635] text-[#181b2c] font-bold cursor-pointer">
              Foto / Pilih Gambar QR
              <input type="file" accept="image/*" capture="environment" data-att-file class="hidden" />
            </label>
            <button type="button" data-start-cam class="px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold cursor-pointer">Aktifkan Kamera Live</button>
            <button type="button" data-stop-cam class="hidden px-4 py-2 rounded-xl bg-rose-600 text-white font-semibold cursor-pointer">Matikan Kamera</button>
          </div>
          <div data-cam-status class="text-slate-300 leading-relaxed">Di HP / Apps Script, gunakan <strong>Foto / Pilih Gambar QR</strong> (langsung buka kamera HP), atau ketik kode tiket / scan pakai scanner USB di bawah.</div>
        </div>

        <form data-att-form class="flex gap-2">
          <input type="text" data-att-code required placeholder="Ketik Kode Tiket QR (contoh: TKT-9018A)" class="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 font-mono uppercase" />
          <button type="submit" class="px-4 py-2.5 rounded-xl bg-brand-600 text-white font-semibold">Catat Hadir</button>
        </form>

        <div data-att-result class="hidden p-3.5 rounded-xl border text-xs space-y-1"></div>
      </div>
    </div>
  `;

  mount.querySelector('[data-att-back]').addEventListener('click', () => { stopCameraScanner(); onBack(); });

  const sessSel = mount.querySelector('[data-att-sess-sel]');
  const sessMan = mount.querySelector('[data-att-sess-man]');
  sessSel.addEventListener('change', () => sessMan.classList.toggle('hidden', sessSel.value !== '__manual__'));

  const submitAttendance = async (ticketCode) => {
    const accessToken = mount.querySelector('[data-att-token]').value.trim();
    const sessionName = sessSel.value === '__manual__' ? (sessMan.value.trim() || 'Sesi Tambahan') : sessSel.value;
    const resBox = mount.querySelector('[data-att-result]');
    resBox.classList.remove('hidden');

    if (sessSel.value === '__manual__' && sessionName && !ev.attendance_session_list.includes(sessionName)) {
      ev.attendance_session_list.push(sessionName);
      if (isLiveMode && supabase) await supabase.from('events').update({ attendance_session_list: ev.attendance_session_list }).eq('id', ev.id);
    }

    if (isLiveMode) {
      const resp = await fetch('/api/attendance-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_id: ev.id, access_token: accessToken, ticket_code: ticketCode, session_name: sessionName })
      });
      const data = await resp.json();
      if (!resp.ok) {
        resBox.className = 'p-3.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800';
        resBox.textContent = data.error || 'Gagal mencatat presensi.';
        return;
      }
      const p = data.participant;
      resBox.className = 'p-3.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 space-y-1';
      resBox.innerHTML = `<div class="font-bold">HADIR TERCATAT — ${escapeHtml(p.full_name)} (${escapeHtml(p.organisasi)})</div><div>${escapeHtml(p.pac_name)} • Sesi: <strong>${escapeHtml(p.session)}</strong> • Validasi: ${escapeHtml(p.verification_status)}</div>`;
      return;
    }

    // Mode Google Sheets / Apps Script (GitHub Pages atau native GAS): simpan atomik anti-bentrok
    if (onRecordAttendanceGas) {
      resBox.className = 'p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600';
      resBox.textContent = 'Mencatat & menyinkronkan presensi ke server...';
      try {
        const resp = await onRecordAttendanceGas(ev.id, accessToken, ticketCode, sessionName);
        if (!resp || !resp.ok) {
          resBox.className = resp?.unverified
            ? 'p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 space-y-1'
            : 'p-3.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800';
          resBox.textContent = resp?.error || 'Gagal mencatat presensi ke server.';
          return;
        }
        const p = resp.participant;
        const localReg = state.registrations.find(x => Number(x.id) === Number(p.id));
        if (localReg) {
          localReg.attended_at = p.time;
          localReg.attendance_sessions = p.attendance_sessions;
        }
        resBox.className = 'p-3.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 space-y-1';
        resBox.innerHTML = `<div class="font-bold">HADIR TERCATAT &amp; TERSIMPAN — ${escapeHtml(p.full_name)} (${escapeHtml(p.organisasi)})</div><div>${escapeHtml(p.pac_name)} • Sesi: <strong>${escapeHtml(p.session)}</strong> • Total Hadir: ${p.total_hadir}/${p.total_sesi} sesi</div>`;
        showToast(`Presensi ${p.full_name} (${p.session}) tersimpan!`);
        return;
      } catch (err) {
        resBox.className = 'p-3.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800';
        resBox.textContent = `Gagal terhubung ke server: ${err.message}`;
        return;
      }
    }

    if (accessToken.toUpperCase() !== (ev.attendance_token || 'PRESENSI26').toUpperCase()) {
      resBox.className = 'p-3.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800';
      resBox.textContent = 'Kode akses petugas tidak cocok.';
      return;
    }
    const r = state.registrations.find(x => x.event_id === ev.id && (x.ticket_qr_code || '').toUpperCase() === ticketCode.toUpperCase());
    if (!r) {
      resBox.className = 'p-3.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800';
      resBox.textContent = `Tiket "${ticketCode}" tidak ditemukan pada event ini.`;
      return;
    }
    if (r.verification_status !== 'verified') {
      resBox.className = 'p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 space-y-1';
      resBox.innerHTML = `<div class="font-bold">PERINGATAN: BELUM TERVALIDASI TRANSAKSI</div><div>${escapeHtml(r.full_name)} (${escapeHtml(r.organisasi || 'IPNU')}) masih berada di Antrean Validasi Pembayaran (${escapeHtml(r.payment_status)}). Arahkan ke meja bendahara/validasi.</div>`;
      return;
    }
    const now = new Date().toISOString();
    r.attended_at = now;
    const filtered = (r.attendance_sessions || []).filter(s => s.session !== sessionName);
    r.attendance_sessions = [...filtered, { session: sessionName, time: now }];
    resBox.className = 'p-3.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 space-y-1';
    resBox.innerHTML = `<div class="font-bold">HADIR TERCATAT — ${escapeHtml(r.full_name)} (${escapeHtml(r.organisasi || 'IPNU')})</div><div>${escapeHtml(r.pac_name)} • Sesi: <strong>${escapeHtml(sessionName)}</strong> • Total Hadir: ${r.attendance_sessions.length}/${ev.attendance_session_list.length} sesi</div>`;
    if (onSaved) onSaved();
    showToast(`Presensi ${r.full_name} di sesi "${sessionName}" tercatat!`);
  };

  mount.querySelector('[data-att-form]').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = mount.querySelector('[data-att-code]');
    const code = inp.value.trim();
    if (code) submitAttendance(code);
    inp.value = '';
  });

  const videoEl = mount.querySelector('[data-att-video]');
  const startBtn = mount.querySelector('[data-start-cam]');
  const stopBtn = mount.querySelector('[data-stop-cam]');
  const fileInp = mount.querySelector('[data-att-file]');
  const camStatus = mount.querySelector('[data-cam-status]');
  const isInGas = Boolean(window.google && window.google.script && window.google.script.run);

  let jsQrPromise = null;
  const ensureJsQr = () => {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    if (!jsQrPromise) {
      jsQrPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
        s.onload = () => (window.jsQR ? resolve(window.jsQR) : reject(new Error('jsQR gagal dimuat')));
        s.onerror = () => reject(new Error('Gagal memuat jsQR'));
        document.head.appendChild(s);
      });
    }
    return jsQrPromise;
  };

  const decodeQrFromSource = async (source, width, height) => {
    if ('BarcodeDetector' in window) {
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const codes = await detector.detect(source);
        if (codes.length && codes[0].rawValue) return codes[0].rawValue;
      } catch {}
    }
    const jsQR = await ensureJsQr().catch(() => null);
    if (!jsQR || !width || !height) return '';
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const cw = Math.max(1, Math.round(width * scale));
    const ch = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, cw, ch);
    const imgData = ctx.getImageData(0, 0, cw, ch);
    const decoded = jsQR(imgData.data, cw, ch);
    return decoded?.data || '';
  };

  // Mode Foto / Pilih Gambar QR (bekerja langsung di HP & Google Apps Script)
  fileInp?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    camStatus.textContent = 'Membaca kode QR dari gambar...';
    try {
      const objUrl = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = objUrl;
      });
      const code = await decodeQrFromSource(img, img.naturalWidth, img.naturalHeight);
      URL.revokeObjectURL(objUrl);
      if (code) {
        camStatus.textContent = `QR terbaca: ${code}`;
        await submitAttendance(code);
      } else {
        camStatus.textContent = 'QR tidak terbaca pada foto. Pastikan QR terang, fokus, dan tidak terpotong, lalu coba lagi.';
      }
    } catch {
      camStatus.textContent = 'Gagal memproses foto QR. Pastikan koneksi internet aktif atau ketik kode tiket manual.';
    }
  });

  startBtn.addEventListener('click', async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      camStatus.innerHTML = isInGas
        ? 'Kamera live diblokir iframe Google Apps Script. Gunakan tombol hijau <strong>Foto / Pilih Gambar QR</strong> (langsung buka kamera HP).'
        : 'Browser ini tidak mengizinkan kamera (wajib HTTPS atau localhost). Gunakan <strong>Foto / Pilih Gambar QR</strong>.';
      return;
    }
    try {
      try {
        scannerStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
      } catch {
        scannerStream = await navigator.mediaDevices.getUserMedia({ video: true });
      }
      videoEl.srcObject = scannerStream;
      await videoEl.play().catch(() => {});
      videoEl.classList.remove('hidden');
      startBtn.classList.add('hidden');
      stopBtn.classList.remove('hidden');
      camStatus.textContent = 'Kamera aktif — arahkan ke QR ID Card / Tiket peserta...';
      let lastCode = '';
      let lastTick = 0;
      const tick = async (ts) => {
        if (!scannerStream) return;
        if (ts - lastTick >= 260 && videoEl.readyState >= 2) {
          lastTick = ts;
          try {
            const raw = await decodeQrFromSource(videoEl, videoEl.videoWidth, videoEl.videoHeight);
            if (raw && raw !== lastCode) {
              lastCode = raw;
              await submitAttendance(lastCode);
              setTimeout(() => { lastCode = ''; }, 2500);
            }
          } catch {}
        }
        scannerRaf = requestAnimationFrame(tick);
      };
      scannerRaf = requestAnimationFrame(tick);
    } catch (err) {
      const name = err?.name || '';
      if (isInGas || name === 'SecurityError') {
        camStatus.innerHTML = 'Kamera live diblokir oleh kebijakan iframe Google Apps Script. Silakan gunakan tombol hijau <strong>Foto / Pilih Gambar QR</strong> untuk langsung memotret QR dari kamera HP.';
      } else if (name === 'NotAllowedError') {
        camStatus.textContent = 'Izin kamera ditolak browser. Aktifkan izin kamera atau gunakan tombol Foto / Pilih Gambar QR.';
      } else if (name === 'NotFoundError') {
        camStatus.textContent = 'Kamera tidak ditemukan pada perangkat ini. Gunakan Foto / Pilih Gambar QR atau input kode tiket manual.';
      } else {
        camStatus.textContent = `Kamera tidak dapat diakses (${name || 'error'}). Gunakan Foto / Pilih Gambar QR atau input kode tiket di bawah.`;
      }
    }
  });

  stopBtn.addEventListener('click', () => {
    stopCameraScanner();
    videoEl.classList.add('hidden');
    startBtn.classList.remove('hidden');
    stopBtn.classList.add('hidden');
    camStatus.textContent = 'Kamera dimatikan.';
  });
}
