import { DEFAULT_CERT_TEMPLATE, DEFAULT_IDCARD_TEMPLATE } from './demo-data.js?v=6.3.0';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatRp(n) {
  return Number(n || 0) === 0 ? 'Gratis' : 'Rp ' + Number(n).toLocaleString('id-ID');
}

export function formatNowTimeWib() {
  const now = new Date();
  const d = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(now);
  const t = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).format(now).replace('.', ':');
  return `${d}, ${t} WIB`;
}

// Render KTA Digital Holografik Siap Cetak (rasio presisi kartu 1.58:1)
export function renderKtaCardHtml(kader) {
  const org = String(kader.organisasi || (kader.gender === 'P' ? 'IPPNU' : 'IPNU')).toUpperCase();
  const isActive = (kader.status_anggota || 'aktif') !== 'non_aktif';
  const tingkatan = kader.tingkatan || 'Ranting';
  return `
    <div class="kta-sheet holo-card relative w-full max-w-[480px] aspect-[1.58/1] mx-auto rounded-[22px] p-4 sm:p-5 overflow-hidden border border-slate-200/90 select-none text-left">
      <div class="absolute -bottom-9 -right-9 w-28 h-24 rounded-[22px] bg-brand-600 rotate-12 flex items-start justify-start p-3.5 pointer-events-none" aria-hidden="true">
        <span class="text-[9px] font-extrabold text-white tracking-wider -rotate-12">${escapeHtml(org)} • TA</span>
      </div>
      <div class="relative h-full flex flex-col justify-between gap-1.5">
        <div class="flex items-start justify-between gap-2 pb-1.5 border-b border-slate-200/70">
          <div class="min-w-0">
            <div class="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-widest text-brand-700 truncate">Kartu Tanda Anggota • ${escapeHtml(org)}</div>
            <div class="font-display text-xs sm:text-sm font-extrabold text-[#181b2c] truncate">PC IPNU IPPNU TULUNGAGUNG</div>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[8px] sm:text-[9px] font-extrabold shrink-0 ${isActive ? 'bg-[#181b2c] text-[#a3e635]' : 'bg-rose-600 text-white'}">
            ${isActive ? 'AKTIF • ' + escapeHtml(String(tingkatan).toUpperCase()) : 'NON-AKTIF'}
          </span>
        </div>

        <div class="flex items-center justify-between gap-2.5 sm:gap-3 flex-1 min-h-0">
          <div class="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div class="w-14 h-[74px] sm:w-16 sm:h-[86px] rounded-xl bg-white border-2 border-white shadow-sm overflow-hidden shrink-0 flex items-center justify-center text-[8px] font-bold text-slate-400">
              ${kader.photo_url ? `<img src="${escapeHtml(kader.photo_url)}" alt="Foto ${escapeHtml(kader.full_name)}" class="w-full h-full object-cover" />` : 'FOTO 3×4'}
            </div>
            <div class="min-w-0 space-y-0.5">
              <div class="font-display text-sm sm:text-base font-extrabold text-[#181b2c] uppercase leading-tight truncate">${escapeHtml(kader.full_name || '-')}</div>
              <div class="text-[10px] sm:text-[11px] font-semibold text-slate-600 truncate">${escapeHtml(kader.pac_name || '-')}</div>
              ${kader.pr_pk_name ? `<div class="text-[9px] sm:text-[10px] text-slate-500 truncate">${escapeHtml(kader.pr_pk_name)}</div>` : ''}
              <div class="inline-block px-2 py-0.5 rounded-full bg-white/90 border border-slate-200 text-[9px] sm:text-[10px] font-bold text-brand-700 mt-0.5">Jenjang: ${escapeHtml(kader.jenjang_terakhir || 'Calon')}</div>
            </div>
          </div>
          <div class="w-14 h-14 sm:w-16 sm:h-16 p-1 rounded-xl bg-white border border-slate-200 shadow-xs shrink-0">
            ${generateRealQrSvg(kader.nia || kader.full_name || 'KTA')}
          </div>
        </div>

        <div class="flex items-end justify-between pr-20 pt-1">
          <div class="min-w-0">
            <div class="text-[8px] sm:text-[9px] text-slate-400 uppercase font-semibold">Nomor Induk Anggota (NIA)</div>
            <div class="font-mono text-[11px] sm:text-sm font-bold text-[#181b2c] tracking-wider truncate">${escapeHtml(kader.nia || '-')}</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// Download KTA Digital HD Proporsional 1280x810 px (Canvas Murni — 100% Presisi di HP & Laptop)
export async function downloadKtaCanvas(kader, format = 'png', resolveImageFn = null) {
  const W = 1280;
  const H = 810; // Rasio standar kartu ISO/IEC 7810 ID-1 (1.58:1)
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const org = String(kader.organisasi || (kader.gender === 'P' ? 'IPPNU' : 'IPNU')).toUpperCase();
  const isActive = (kader.status_anggota || 'aktif') !== 'non_aktif';
  const tingkatan = String(kader.tingkatan || 'Ranting').toUpperCase();
  const fullName = String(kader.full_name || 'ANGGOTA').toUpperCase();
  const pacName = String(kader.pac_name || 'Kabupaten Tulungagung');
  const prPkName = String(kader.pr_pk_name || '');
  const jenjang = String(kader.jenjang_terakhir || 'Calon');
  const niaText = String(kader.nia || '-');
  const fontSans = "'Plus Jakarta Sans', 'Outfit', system-ui, -apple-system, 'Segoe UI', sans-serif";
  const fontMono = "'JetBrains Mono', ui-monospace, 'Cascadia Mono', Consolas, monospace";

  const drawRoundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
  };

  const fitEllipsis = (txt, maxW) => {
    let out = String(txt || '');
    if (ctx.measureText(out).width <= maxW) return out;
    while (out.length > 3 && ctx.measureText(out + '…').width > maxW) {
      out = out.slice(0, -1);
    }
    return out + '…';
  };

  // Latar putih untuk JPG agar sudut luar bersih
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Clip seluruh kartu melengkung
  ctx.save();
  drawRoundRect(14, 14, W - 28, H - 28, 46);
  ctx.clip();

  // Gradient Holografik Lembut (serasi desain Master Kard)
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#f8f9fe');
  bgGrad.addColorStop(0.28, '#ebf4ff');
  bgGrad.addColorStop(0.54, '#f7e9ff');
  bgGrad.addColorStop(0.78, '#e3faf0');
  bgGrad.addColorStop(1, '#ffffff');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(14, 14, W - 28, H - 28);

  // Ornamen lembut kanan atas
  const rad1 = ctx.createRadialGradient(W - 140, 120, 20, W - 140, 120, 340);
  rad1.addColorStop(0, 'rgba(163, 230, 53, 0.22)');
  rad1.addColorStop(1, 'rgba(163, 230, 53, 0)');
  ctx.fillStyle = rad1;
  ctx.fillRect(0, 0, W, H);

  // Aksen sudut kanan bawah (Kapsul Violet)
  ctx.save();
  ctx.translate(W - 120, H - 70);
  ctx.rotate((12 * Math.PI) / 180);
  drawRoundRect(-170, -110, 340, 260, 48);
  ctx.fillStyle = '#6338f6';
  ctx.fill();
  ctx.rotate((-12 * Math.PI) / 180);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 26px ${fontSans}`;
  ctx.fillText(`${org} • TA`, -108, -12);
  ctx.restore();

  // Header
  ctx.fillStyle = '#4f26d9';
  ctx.font = `800 22px ${fontSans}`;
  ctx.fillText(`KARTU TANDA ANGGOTA  •  ${org}`, 64, 92);

  ctx.fillStyle = '#181b2c';
  ctx.font = `800 36px ${fontSans}`;
  ctx.fillText('PC IPNU IPPNU TULUNGAGUNG', 64, 140);

  // Status Pill kanan atas
  const statusLabel = isActive ? `AKTIF • ${tingkatan}` : 'NON-AKTIF';
  ctx.font = `800 21px ${fontSans}`;
  const stW = Math.min(340, ctx.measureText(statusLabel).width + 48);
  const stX = W - 64 - stW;
  drawRoundRect(stX, 66, stW, 54, 27);
  ctx.fillStyle = isActive ? '#181b2c' : '#e11d48';
  ctx.fill();
  ctx.fillStyle = isActive ? '#a3e635' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(fitEllipsis(statusLabel, stW - 28), stX + stW / 2, 101);
  ctx.textAlign = 'left';

  // Garis pemisah tipis
  ctx.strokeStyle = 'rgba(24, 27, 44, 0.10)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 174);
  ctx.lineTo(W - 64, 174);
  ctx.stroke();

  // Foto Formal 3x4 (kiri)
  const phX = 64, phY = 212, phW = 216, phH = 288;
  ctx.save();
  drawRoundRect(phX - 6, phY - 6, phW + 12, phH + 12, 30);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(24, 27, 44, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();
  drawRoundRect(phX, phY, phW, phH, 24);
  ctx.clip();
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(phX, phY, phW, phH);

  let photoLoaded = false;
  if (kader.photo_url) {
    let src = kader.photo_url;
    if (typeof resolveImageFn === 'function' && src.includes('drive.google.com') && !src.startsWith('data:')) {
      try {
        const fetched = await resolveImageFn(src);
        if (fetched) src = fetched;
      } catch {}
    }
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = src;
      });
      // Center-crop cover math (100% proporsional, tidak gepeng)
      const imgRatio = img.width / Math.max(1, img.height);
      const boxRatio = phW / phH;
      let sx = 0, sy = 0, sw = img.width, sh = img.height;
      if (imgRatio > boxRatio) {
        sw = img.height * boxRatio;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / boxRatio;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, phX, phY, phW, phH);
      photoLoaded = true;
    } catch {}
  }
  if (!photoLoaded) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 24px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText('FOTO 3×4', phX + phW / 2, phY + phH / 2 + 8);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Kolom Teks Identitas Tengah (auto-fit agar nama panjang tidak meluap atau membesar)
  const textX = 320;
  const textMaxW = 610;
  let nameSize = 44;
  ctx.font = `800 ${nameSize}px ${fontSans}`;
  while (nameSize > 28 && ctx.measureText(fullName).width > textMaxW) {
    nameSize -= 2;
    ctx.font = `800 ${nameSize}px ${fontSans}`;
  }
  ctx.fillStyle = '#181b2c';
  ctx.fillText(fitEllipsis(fullName, textMaxW), textX, 274);

  ctx.fillStyle = '#334155';
  ctx.font = `700 28px ${fontSans}`;
  ctx.fillText(fitEllipsis(pacName, textMaxW), textX, 326);

  let nextY = 368;
  if (prPkName) {
    ctx.fillStyle = '#64748b';
    ctx.font = `600 24px ${fontSans}`;
    ctx.fillText(fitEllipsis(prPkName, textMaxW), textX, nextY);
    nextY += 46;
  } else {
    nextY += 10;
  }

  // Pill Jenjang
  const jenjangLbl = `Jenjang: ${jenjang}`;
  ctx.font = `700 23px ${fontSans}`;
  const jW = Math.min(textMaxW, ctx.measureText(jenjangLbl).width + 44);
  drawRoundRect(textX, nextY - 2, jW, 48, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#4f26d9';
  ctx.fillText(fitEllipsis(jenjangLbl, jW - 28), textX + 22, nextY + 30);

  // Kotak QR Code Asli (kanan) — digambar langsung modul per modul dari window.qrcode
  const qrBox = 248;
  const qrX = W - 64 - qrBox;
  const qrY = 212;
  drawRoundRect(qrX, qrY, qrBox, qrBox, 28);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  const qrPayload = String(kader.nia || kader.full_name || 'KTA-NU-TA');
  let qrDrawn = false;
  if (typeof window !== 'undefined' && typeof window.qrcode === 'function') {
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(qrPayload);
      qr.make();
      const count = qr.getModuleCount();
      const pad = 20;
      const cell = (qrBox - pad * 2) / count;
      ctx.fillStyle = '#181b2c';
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(
              Math.floor(qrX + pad + c * cell),
              Math.floor(qrY + pad + r * cell),
              Math.ceil(cell),
              Math.ceil(cell)
            );
          }
        }
      }
      qrDrawn = true;
    } catch {}
  }
  if (!qrDrawn) {
    ctx.fillStyle = '#181b2c';
    ctx.font = `700 20px ${fontMono}`;
    ctx.textAlign = 'center';
    ctx.fillText('QR VERIF', qrX + qrBox / 2, qrY + qrBox / 2);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#64748b';
  ctx.font = `700 18px ${fontSans}`;
  ctx.textAlign = 'center';
  ctx.fillText('Scan Verifikasi KTA', qrX + qrBox / 2, qrY + qrBox + 28);
  ctx.textAlign = 'left';

  // Footer NIA
  ctx.fillStyle = '#64748b';
  ctx.font = `700 20px ${fontSans}`;
  ctx.fillText('NOMOR INDUK ANGGOTA (NIA)', 64, 622);

  ctx.fillStyle = '#181b2c';
  ctx.font = `700 42px ${fontMono}`;
  ctx.fillText(fitEllipsis(niaText, 840), 64, 678);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 19px ${fontSans}`;
  ctx.fillText('Belajar • Berjuang • Bertaqwa  —  Kabupaten Tulungagung', 64, 738);

  ctx.restore();

  // Garis tepi kartu luar halus
  drawRoundRect(14, 14, W - 28, H - 28, 46);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.stroke();

  const isJpg = format === 'jpg' || format === 'jpeg';
  const safeName = String(kader.full_name || 'kader').replace(/[^a-zA-Z0-9_-]/g, '_');
  const a = document.createElement('a');
  a.href = isJpg ? canvas.toDataURL('image/jpeg', 0.95) : canvas.toDataURL('image/png');
  a.download = `KTA-${safeName}.${isJpg ? 'jpg' : 'png'}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function formatSkPeriod(start, end) {
  if (!start && !end) return 'Periode belum diisi';
  const fmt = (d) => {
    if (!d) return '?';
    try {
      return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(d));
    } catch { return String(d); }
  };
  return `${fmt(start)} s.d. ${fmt(end)}`;
}

export function renderSkStatusMeta(st) {
  if (st === 'aktif') return { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Aktif' };
  if (st === 'segera_habis') return { cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Segera Habis' };
  if (st === 'demisioner') return { cls: 'bg-rose-50 text-rose-700 border-rose-200', label: 'Demisioner' };
  if (st === 'non_aktif') return { cls: 'bg-slate-200 text-slate-700 border-slate-300', label: 'Non-Aktif' };
  return { cls: 'bg-slate-100 text-slate-600 border-slate-200', label: String(st || 'Aktif') };
}

export function normalizeWaPhone(raw) {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('62')) return digits;
  return '62' + digits;
}

export function buildWaConfirmationUrl({ reg, ev, settings }) {
  const rawWa = ev?.admin_wa || settings?.contact_wa || '6281200001954';
  const wa = normalizeWaPhone(rawWa);
  const tpl = settings?.wa_template ||
    'Assalamualaikum Admin, saya *{nama}* ({organisasi}, NIA: {nia}) dari {pac} telah mendaftar *{event}* (Order ID: {order_id}, Nominal: {nominal}). Mohon validasinya.';
  const text = tpl
    .replaceAll('{nama}', reg.full_name || '-')
    .replaceAll('{organisasi}', reg.organisasi || 'IPNU')
    .replaceAll('{nia}', reg.nia || '-')
    .replaceAll('{pac}', reg.pac_name || '-')
    .replaceAll('{event}', ev?.title || reg.events?.title || 'Event')
    .replaceAll('{order_id}', reg.order_id || '-')
    .replaceAll('{nominal}', formatRp(reg.gross_amount))
    .replaceAll('{metode}', reg.payment_method || 'transfer_bank');
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
}

// Kompresi khusus foto formal anggota (target <= ~65KB JPEG agar ringan di penyimpanan)
export function compressFormalPhoto(file, maxDim = 800, targetBytes = 280000) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(120, Math.round(img.width * ratio));
        canvas.height = Math.max(120, Math.round(img.height * ratio));
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        let quality = 0.92;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length * 0.75 > targetBytes && quality > 0.68) {
          quality -= 0.06;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve({
          dataUrl,
          originalBytes: file.size || 0,
          compressedBytes: Math.round(dataUrl.length * 0.75)
        });
      };
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Gagal membaca foto formal.'));
    reader.readAsDataURL(file);
  });
}

// Render & Download Nota Pembayaran / Pendaftaran ke PNG (Canvas murni, tanpa library)
export function downloadReceiptPng(reg, ev) {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 980;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#f8f9fe';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Card
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(36, 36, 688, 908, 28);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header Midnight Navy
  ctx.fillStyle = '#181b2c';
  ctx.beginPath();
  ctx.roundRect(36, 36, 688, 175, [28, 28, 0, 0]);
  ctx.fill();

  ctx.fillStyle = '#a3e635';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('NOTA RESMI PENDAFTARAN & PEMBAYARAN', 72, 92);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('PC IPNU IPPNU TULUNGAGUNG', 72, 134);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px sans-serif';
  ctx.fillText('Gedung PCNU Kabupaten Tulungagung • Portal Pelajar NU', 72, 168);

  // Status Pill
  const isPaid = reg.verification_status === 'verified' || reg.payment_status === 'paid';
  const isReview = reg.payment_status === 'pending_review';
  ctx.fillStyle = isPaid ? '#dcfce7' : (isReview ? '#fef3c7' : '#fee2e2');
  ctx.beginPath();
  ctx.roundRect(72, 240, 290, 44, 22);
  ctx.fill();
  ctx.fillStyle = isPaid ? '#166534' : (isReview ? '#92400e' : '#991b1b');
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(isPaid ? 'STATUS: LUNAS & TERVERIFIKASI' : (isReview ? 'STATUS: MENUNGGU VALIDASI' : 'STATUS: BELUM TERBAYAR'), 94, 267);

  ctx.fillStyle = '#64748b';
  ctx.font = '14px monospace';
  ctx.fillText('Order ID: ' + (reg.order_id || '-'), 420, 267);

  // Details
  const rows = [
    ['Kegiatan / Event', ev?.title || reg.events?.title || '-'],
    ['Nama Peserta', reg.full_name || '-'],
    ['NIA Anggota', reg.nia || '-'],
    ['Organisasi', reg.organisasi || 'IPNU'],
    ['Asal PAC / PR-PK', `${reg.pac_name || '-'}${reg.pr_pk_name ? ' • ' + reg.pr_pk_name : ''}`],
    ['No. WhatsApp', reg.phone_wa || '-'],
    ['Metode Pembayaran', String(reg.payment_method || 'transfer_bank').replaceAll('_', ' ').toUpperCase()],
    ['Kode Tiket QR', reg.ticket_qr_code || '-'],
    ['Tanggal Daftar', String(reg.created_at || new Date().toISOString().slice(0, 10)).slice(0, 10)],
    ['Keterangan', reg.status_note || (isPaid ? 'Resmi masuk Daftar Peserta' : 'Simpan nota ini & konfirmasi ke WA Admin')]
  ];

  let y = 338;
  rows.forEach(([k, v]) => {
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(k, 72, y);
    ctx.fillStyle = '#181b2c';
    ctx.font = '15px sans-serif';
    const valStr = String(v).slice(0, 50);
    ctx.fillText(valStr, 275, y);
    ctx.strokeStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(72, y + 16);
    ctx.lineTo(688, y + 16);
    ctx.stroke();
    y += 42;
  });

  // Total Box
  ctx.fillStyle = '#f4f0ff';
  ctx.beginPath();
  ctx.roundRect(72, 775, 616, 86, 18);
  ctx.fill();
  ctx.fillStyle = '#4f26d9';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('TOTAL TAGIHAN PEMBAYARAN', 100, 812);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(formatRp(reg.gross_amount), 100, 846);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px sans-serif';
  ctx.fillText('Dicetak otomatis dari Portal PC IPNU IPPNU Kabupaten Tulungagung', 72, 906);

  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `NOTA-${reg.order_id || reg.ticket_qr_code || 'EVENT'}.png`;
  a.click();
}

// Helper Sinkronisasi Google Apps Script (Opsional, non-blocking)
export async function syncToGoogleSheet(settings, payload) {
  if (typeof window !== 'undefined' && (window.google?.script?.run || (window.__PORTAL_GAS_URL__ && String(window.__PORTAL_GAS_URL__).startsWith('https://script.google.com/')))) {
    return { ok: true, skipped: true, nativeGas: true };
  }
  const url = (settings?.gas_webapp_url || '').trim();
  if (!url) return { skipped: true };
  try {
    const body = Object.assign({ token: settings?.gas_api_token || '' }, payload);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
    return await res.json().catch(() => ({ ok: true }));
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function renderOrgBadge(org) {
  const clean = String(org || 'IPNU & IPPNU').toUpperCase();
  if (clean === 'IPNU') {
    return '<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">IPNU</span>';
  }
  if (clean === 'IPPNU') {
    return '<span class="px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 font-bold text-[11px]">IPPNU</span>';
  }
  return '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-[11px]">IPNU &amp; IPPNU</span>';
}

// Menghasilkan SVG QR Code asli yang 100% bisa di-scan kamera HP / BarcodeDetector
export function generateRealQrSvg(dataText) {
  const payload = String(dataText || 'NU-TULUNGAGUNG');
  if (typeof window !== 'undefined' && typeof window.qrcode === 'function') {
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(payload);
      qr.make();
      const svg = qr.createSvgTag({ scalable: true, margin: 1 });
      return svg.replace('<svg ', '<svg class="w-full h-full block" ');
    } catch {
      // fallback di bawah
    }
  }
  return `<svg class="w-full h-full text-slate-900" viewBox="0 0 36 36" fill="currentColor"><path d="M2 2h10v10H2V2zm2 2v6h6V4H4zm2 2h2v2H6V6zm18-4h10v10H24V2zm2 2v6h6V4h-6zm2 2h2v2h-2V6zM2 24h10v10H2V24zm2 2v6h6v-6H4zm2 2h2v2H6v-2zm12-16h4v4h-4V10zm6 6h4v4h-4v-4zm-6 6h4v4h-4v-4zm8 4h6v6h-6v-6z"/></svg>`;
}

export function renderRichArticle(rawText) {
  const safe = escapeHtml(rawText || '');
  const lines = safe.split(/\r?\n/);
  const out = [];
  let inList = false;

  const inlineFormat = (txt) => txt
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) { out.push('</ul>'); inList = false; }
      continue;
    }
    if (line.startsWith('### ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h3 class="text-sm sm:text-base font-bold text-brand-700 pt-2 pb-0.5">${inlineFormat(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h2 class="text-base sm:text-lg font-extrabold text-[#181b2c] pt-3 pb-1">${inlineFormat(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h2 class="text-lg sm:text-xl font-extrabold text-[#181b2c] pt-3 pb-1">${inlineFormat(line.slice(2))}</h2>`);
    } else if (line.startsWith('&gt; ')) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<blockquote class="border-l-4 border-brand-600 bg-brand-50 px-4 py-3 rounded-r-xl italic text-slate-700 my-2">${inlineFormat(line.slice(5))}</blockquote>`);
    } else if (line.startsWith('- ')) {
      if (!inList) { out.push('<ul class="list-disc pl-5 space-y-1 text-slate-700 my-2">'); inList = true; }
      out.push(`<li>${inlineFormat(line.slice(2))}</li>`);
    } else {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<p class="leading-relaxed text-slate-700">${inlineFormat(line)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('\n');
}

export function compressImageToDataUrl(file, maxWidth = 1800, quality = 0.92, skipIfSmallerBytes = 0) {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml') {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('Gagal membaca SVG.'));
      return r.readAsDataURL(file);
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        // Jika ukuran file sudah ringan & lebar tidak melebihi batas, pertahankan file asli tanpa kompresi ulang (tajam 100%)
        if (skipIfSmallerBytes > 0 && (file.size || 0) <= skipIfSmallerBytes && img.width <= maxWidth) {
          return resolve(rawDataUrl);
        }
        const ratio = img.width > maxWidth ? (maxWidth / img.width) : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(outMime === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export function parseCsvRobust(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '').trim();
  if (!text) return { headers: [], rows: [] };
  const firstLine = text.split(/\r?\n/)[0] || '';
  const delimiter = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';

  const parseLine = (line) => {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (!lines.length) return { headers: [], rows: [] };
  const headers = parseLine(lines[0]).map(h => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  const rows = lines.slice(1).map(l => {
    const vals = parseLine(l);
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = vals[idx] ?? ''; });
    return obj;
  });
  return { headers, rows };
}

export function formatAutoNumber(pattern, vars) {
  let out = String(pattern || '');
  Object.entries(vars).forEach(([k, v]) => {
    out = out.replaceAll(`{${k}}`, String(v ?? ''));
  });
  return out;
}

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// Generator NIA Terpisah IPNU vs IPPNU
export function generateNextNia(numberingSettings, pacCode = '01', organisasi = 'IPNU') {
  const cfg = numberingSettings || {};
  const isIppnu = String(organisasi).toUpperCase() === 'IPPNU';
  const counterKey = isIppnu ? 'nia_counter_ippnu' : 'nia_counter_ipnu';
  const patternKey = isIppnu ? 'nia_pattern_ippnu' : 'nia_pattern_ipnu';
  const fallbackPattern = isIppnu ? '35.04.{pac}.{tahun}.{urut}' : '13.04.{pac}.{tahun}.{urut}';

  const nextSeq = Number(cfg[counterKey] || cfg.nia_counter || 1) + 1;
  const yr2 = String(new Date().getFullYear()).slice(-2);
  const yr4 = String(new Date().getFullYear());
  const code = formatAutoNumber(cfg[patternKey] || cfg.nia_pattern || fallbackPattern, {
    pac: String(pacCode).padStart(2, '0'),
    tahun: yr2,
    tahun4: yr4,
    urut: String(nextSeq).padStart(5, '0')
  });
  return { code, nextCounter: nextSeq, counterKey };
}

// Generator Nomor Surat Pengesahan (SP/SK) Berbeda Format IPNU vs IPPNU
export function generateNextSpNumber(numberingSettings, organisasi = 'IPNU') {
  const cfg = numberingSettings || {};
  const isIppnu = String(organisasi).toUpperCase() === 'IPPNU';
  const counterKey = isIppnu ? 'sp_counter_ippnu' : 'sp_counter_ipnu';
  const patternKey = isIppnu ? 'sp_pattern_ippnu' : 'sp_pattern_ipnu';
  const fallback = isIppnu ? 'SP/{urut}/PC/A.II/74.55/{bulan}/{tahun}' : 'SP/{urut}/PC/A.I/73.54/{bulan}/{tahun}';

  const nextSeq = Number(cfg[counterKey] || 1) + 1;
  const now = new Date();
  const code = formatAutoNumber(cfg[patternKey] || fallback, {
    urut: String(nextSeq).padStart(3, '0'),
    bulan: ROMAN_MONTHS[now.getMonth()],
    tahun: String(now.getFullYear())
  });
  return { code, nextCounter: nextSeq, counterKey };
}

export function generateNextCertCode(numberingSettings, eventCode = 'EV', organisasi = 'IPNU') {
  const cfg = numberingSettings || {};
  const nextSeq = Number(cfg.cert_counter || 1) + 1;
  const yr4 = String(new Date().getFullYear());
  const code = formatAutoNumber(cfg.cert_pattern || 'SERT-PC/{kode_event}/{organisasi}/{tahun}/{urut}', {
    kode_event: String(eventCode || 'EV').toUpperCase(),
    organisasi: String(organisasi || 'IPNU').toUpperCase(),
    tahun: yr4,
    urut: String(nextSeq).padStart(4, '0')
  });
  return { code, nextCounter: nextSeq };
}

// Helper dimensi kertas (mm) untuk Sertifikat & ID Card — mendukung preset maupun ukuran manual
export function getTemplateDimensions(tpl, kind = 'cert') {
  const isId = kind === 'idcard';
  const defW = isId ? (tpl?.orientation === 'landscape' ? 124 : 86) : 297;
  const defH = isId ? (tpl?.orientation === 'landscape' ? 86 : 124) : 210;
  const w = Math.max(30, Math.min(1000, Number(tpl?.width_mm) || defW));
  const h = Math.max(30, Math.min(1000, Number(tpl?.height_mm) || defH));
  return {
    widthMm: w,
    heightMm: h,
    ratio: w / h,
    isLandscape: w >= h,
    label: `${w} × ${h} mm`
  };
}

// Render Sertifikat Visual dengan QR Asli (mendukung ukuran kertas preset/manual, tema Canva, opsi cetak, & drag-drop)
export function renderCertificateHtml(reg, rawTpl, fallbackEventTitle, opts = {}) {
  const tpl = rawTpl?.fields ? rawTpl : DEFAULT_CERT_TEMPLATE;
  const f = tpl.fields;
  const bg = tpl.bg_url;
  const theme = tpl.preset_theme || 'classic_nu';
  const dim = getTemplateDimensions(tpl, 'cert');
  const showBg = opts.showBg !== false;
  const showQr = opts.showQr !== false && !f.qr?.hidden;
  const showCode = opts.showCode !== false && !f.nomor?.hidden;
  const sel = opts.selectedField || '';

  const eventTitle = reg.events?.title || fallbackEventTitle || 'Kegiatan PC IPNU IPPNU Tulungagung';
  const wilayahTxt = `${reg.organisasi || 'IPNU'} • ${reg.pac_name || ''}${reg.pr_pk_name ? ' (' + reg.pr_pk_name + ')' : ''}`;
  const tanggalTxt = reg.events?.start_date ? `Tulungagung, ${reg.events.start_date}` : `Tulungagung, ${new Date().getFullYear()}`;
  const qrSize = Number(f.qr?.size || 58);

  const posStyle = (cfg) => `left:${cfg.x}%;top:${cfg.y}%;transform:translate(-50%,-50%);font-size:${cfg.size}px;color:${cfg.color};font-weight:${cfg.bold ? '700' : '500'};line-height:1.25;${opts.interactive ? 'touch-action:none;user-select:none;' : ''}`;
  const selCls = (k) => (sel === k ? 'z-20 ring-2 ring-brand-600 ring-offset-1 bg-brand-50/40 rounded px-1.5 cursor-grab active:cursor-grabbing' : (opts.interactive ? 'z-10 hover:ring-1 hover:ring-brand-500/80 rounded px-1 cursor-grab active:cursor-grabbing' : 'z-10'));
  const dragAttr = (k) => (opts.interactive ? `data-drag-field="${k}" draggable="false"` : '');

  const presetBg = () => {
    if (!showBg) return '<div class="absolute inset-0 bg-white pointer-events-none"></div>';
    if (bg) return `<img src="${escapeHtml(bg)}" alt="Desain Sertifikat" draggable="false" class="absolute inset-0 w-full h-full object-cover pointer-events-none" />`;
    if (theme === 'navy_gold') {
      return `<div class="absolute inset-0 p-4 pointer-events-none" style="background:linear-gradient(135deg,#0f172a 0%,#181b2c 60%,#312e81 100%);"><div class="w-full h-full border-2 border-[#a3e635]/80 rounded-lg p-1.5"><div class="w-full h-full border border-white/25 rounded flex flex-col items-center pt-5"><div class="text-[11px] font-bold tracking-[0.24em] text-[#a3e635] uppercase">PC IPNU &amp; IPPNU Kabupaten Tulungagung</div><div class="text-xl font-extrabold text-white mt-1 tracking-wide">SERTIFIKAT PENGHARGAAN</div></div></div></div>`;
    }
    if (theme === 'holographic') {
      return `<div class="absolute inset-0 p-4 pointer-events-none" style="background:linear-gradient(135deg,#f4f0ff 0%,#ffffff 48%,#ecfccb 100%);"><div class="w-full h-full border-[3px] border-[#6338f6] rounded-xl flex flex-col items-center pt-5 relative overflow-hidden"><div class="text-[11px] font-extrabold tracking-[0.2em] text-[#4f26d9] uppercase">PC IPNU &amp; IPPNU Kabupaten Tulungagung</div><div class="text-xl font-extrabold text-[#181b2c] mt-1">E-SERTIFIKAT RESMI</div></div></div>`;
    }
    return `<div class="absolute inset-0 bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-4 pointer-events-none"><div class="w-full h-full border-4 border-double border-emerald-700 rounded-lg flex flex-col items-center pt-5"><div class="text-[11px] font-bold tracking-[0.2em] text-emerald-800 uppercase">PC IPNU &amp; IPPNU Kabupaten Tulungagung</div><div class="text-xl font-extrabold text-slate-900 mt-1">SERTIFIKAT PENGKADERAN</div></div></div>`;
  };

  const maxWStyle = dim.isLandscape ? '100%' : '420px';

  return `
    <div class="cert-sheet relative w-full mx-auto rounded-xl overflow-hidden border border-slate-300 bg-white shadow-sm select-none" data-paper-w="${dim.widthMm}" data-paper-h="${dim.heightMm}" style="aspect-ratio:${dim.widthMm} / ${dim.heightMm};max-width:${maxWStyle};">
      ${presetBg()}
      ${showCode ? `<div ${dragAttr('nomor')} class="absolute whitespace-nowrap text-center ${selCls('nomor')}" style="${posStyle(f.nomor)}">${escapeHtml(reg.certificate_code || 'SERT-PC/2026/0001')}</div>` : ''}
      ${!f.nama?.hidden ? `<div ${dragAttr('nama')} class="absolute whitespace-nowrap text-center ${selCls('nama')}" style="${posStyle(f.nama)}">${escapeHtml(reg.full_name || 'Nama Lengkap Peserta')}</div>` : ''}
      ${!f.wilayah?.hidden ? `<div ${dragAttr('wilayah')} class="absolute whitespace-nowrap text-center ${selCls('wilayah')}" style="${posStyle(f.wilayah)}">${escapeHtml(wilayahTxt)}</div>` : ''}
      ${!f.event?.hidden ? `<div ${dragAttr('event')} class="absolute whitespace-nowrap text-center ${selCls('event')}" style="${posStyle(f.event)}">${escapeHtml(eventTitle)}</div>` : ''}
      ${!f.tanggal?.hidden ? `<div ${dragAttr('tanggal')} class="absolute whitespace-nowrap text-center ${selCls('tanggal')}" style="${posStyle(f.tanggal)}">${escapeHtml(tanggalTxt)}</div>` : ''}
      ${showQr ? `<div ${dragAttr('qr')} class="absolute bg-white p-1 rounded border border-slate-300 ${selCls('qr')}" style="left:${f.qr?.x || 86}%;top:${f.qr?.y || 76}%;transform:translate(-50%,-50%);width:${qrSize}px;height:${qrSize}px;${opts.interactive ? 'touch-action:none;user-select:none;' : ''}"><div class="w-full h-full pointer-events-none">${generateRealQrSvg(reg.certificate_code || reg.ticket_qr_code || 'VALID')}</div></div>` : ''}
      ${opts.interactive ? '<div data-guide-x class="hidden absolute inset-y-0 left-1/2 w-[1.5px] bg-brand-600/80 pointer-events-none z-30"></div><div data-guide-y class="hidden absolute inset-x-0 top-1/2 h-[1.5px] bg-brand-600/80 pointer-events-none z-30"></div>' : ''}
    </div>
  `;
}

// Render ID Card Peserta Visual (mendukung ukuran kertas preset/manual, tema Canva, opsi cetak, & drag-drop)
export function renderIdCardHtml(reg, rawTpl, fallbackEventTitle, opts = {}) {
  const tpl = rawTpl?.fields ? rawTpl : DEFAULT_IDCARD_TEMPLATE;
  const f = tpl.fields;
  const bg = tpl.bg_url;
  const theme = tpl.preset_theme || 'classic_nu';
  const dim = getTemplateDimensions(tpl, 'idcard');
  const showBg = opts.showBg !== false;
  const showQr = opts.showQr !== false && !f.qr?.hidden;
  const showCode = opts.showCode !== false && !f.tiket?.hidden;
  const sel = opts.selectedField || '';

  const maxWStyle = dim.isLandscape ? '440px' : (dim.ratio > 0.85 ? '340px' : '280px');
  const org = (reg.organisasi || 'IPNU').toUpperCase();
  const headerColor = theme === 'navy_gold'
    ? 'from-[#181b2c] to-[#312e81]'
    : (theme === 'holographic' ? 'from-[#6338f6] to-[#4f26d9]' : (org === 'IPPNU' ? 'from-teal-700 to-emerald-700' : 'from-emerald-800 to-emerald-600'));
  const eventTitle = reg.events?.title || fallbackEventTitle || 'KEGIATAN PC TULUNGAGUNG';
  const wilayahTxt = `${reg.pac_name || ''}${reg.pr_pk_name ? ' • ' + reg.pr_pk_name : ''}`;
  const qrSize = Number(f.qr?.size || 96);

  const posStyle = (cfg) => `left:${cfg.x}%;top:${cfg.y}%;transform:translate(-50%,-50%);font-size:${cfg.size}px;color:${cfg.color};font-weight:${cfg.bold ? '700' : '500'};line-height:1.2;${opts.interactive ? 'touch-action:none;user-select:none;' : ''}`;
  const selCls = (k) => (sel === k ? 'z-20 ring-2 ring-brand-600 ring-offset-1 rounded cursor-grab active:cursor-grabbing' : (opts.interactive ? 'z-10 hover:ring-1 hover:ring-brand-500/80 rounded cursor-grab active:cursor-grabbing' : 'z-10'));
  const dragAttr = (k) => (opts.interactive ? `data-drag-field="${k}" draggable="false"` : '');

  const bgMarkup = !showBg
    ? '<div class="absolute inset-0 bg-white pointer-events-none"></div>'
    : (bg
      ? `<img src="${escapeHtml(bg)}" alt="Desain ID Card" draggable="false" class="absolute inset-0 w-full h-full object-cover pointer-events-none" />`
      : `
        <div class="absolute inset-x-0 top-0 h-[22%] bg-gradient-to-r ${headerColor} flex items-start justify-center pt-2 pointer-events-none">
          <div class="w-10 h-1.5 rounded-full bg-white/40"></div>
        </div>
        <div class="absolute inset-x-0 bottom-0 h-3 bg-gradient-to-r ${headerColor} pointer-events-none"></div>
      `);

  return `
    <div class="idcard-sheet relative w-full mx-auto rounded-2xl overflow-hidden border-2 border-slate-300 bg-white shadow-sm select-none" data-paper-w="${dim.widthMm}" data-paper-h="${dim.heightMm}" style="aspect-ratio:${dim.widthMm} / ${dim.heightMm};max-width:${maxWStyle};">
      ${bgMarkup}
      ${!f.event?.hidden ? `<div ${dragAttr('event')} class="absolute w-[90%] text-center leading-tight truncate ${selCls('event')}" style="${posStyle(f.event)}">${escapeHtml(eventTitle)}</div>` : ''}
      ${!f.organisasi?.hidden ? `<div ${dragAttr('organisasi')} class="absolute whitespace-nowrap text-center px-2.5 py-0.5 rounded-full bg-emerald-50/90 border border-emerald-200 ${selCls('organisasi')}" style="${posStyle(f.organisasi)}">PESERTA ${escapeHtml(org)}</div>` : ''}
      ${showQr ? `<div ${dragAttr('qr')} class="absolute bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs ${selCls('qr')}" style="left:${f.qr?.x || 50}%;top:${f.qr?.y || 48}%;transform:translate(-50%,-50%);width:${qrSize}px;height:${qrSize}px;${opts.interactive ? 'touch-action:none;user-select:none;' : ''}"><div class="w-full h-full pointer-events-none">${generateRealQrSvg(reg.ticket_qr_code || 'TKT-DEMO')}</div></div>` : ''}
      ${!f.nama?.hidden ? `<div ${dragAttr('nama')} class="absolute w-[90%] text-center truncate ${selCls('nama')}" style="${posStyle(f.nama)}">${escapeHtml(reg.full_name || 'Nama Peserta')}</div>` : ''}
      ${!f.wilayah?.hidden ? `<div ${dragAttr('wilayah')} class="absolute w-[90%] text-center truncate ${selCls('wilayah')}" style="${posStyle(f.wilayah)}">${escapeHtml(wilayahTxt)}</div>` : ''}
      ${showCode ? `<div ${dragAttr('tiket')} class="absolute whitespace-nowrap text-center font-mono ${selCls('tiket')}" style="${posStyle(f.tiket)}">${escapeHtml(reg.ticket_qr_code || 'TKT-0000')}</div>` : ''}
      ${opts.interactive ? '<div data-guide-x class="hidden absolute inset-y-0 left-1/2 w-[1.5px] bg-brand-600/80 pointer-events-none z-30"></div><div data-guide-y class="hidden absolute inset-x-0 top-1/2 h-[1.5px] bg-brand-600/80 pointer-events-none z-30"></div>' : ''}
    </div>
  `;
}
