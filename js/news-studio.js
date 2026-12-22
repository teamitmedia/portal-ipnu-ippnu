import { escapeHtml, renderRichArticle, compressImageToDataUrl, renderOrgBadge } from './renderers.js?v=6.3.0';

export function renderNewsStudio({ mountId, role, currentUserId, currentUserName, state, isLiveMode, supabase, onDataChange, showToast, openNewsPage }) {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  const isMain = role === 'admin_main';
  const canAutoPac = Boolean(state.settings?.feature_flags?.auto_publish_pac_news);

  const canModifyArticle = (n) => isMain || (currentUserId && n.created_by === currentUserId);

  mount.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <div class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-sm font-bold">${isMain ? 'Studio Penulisan Berita Cabang' : 'Tulis Berita Liputan PAC / PR / PK'}</h3>
            <p class="text-slate-500">Hanya penulis/pengunggah dan Admin PC yang dapat mengedit berita ini</p>
          </div>
          <button type="button" data-action="reset-news" class="text-slate-500 hover:text-slate-800">Reset</button>
        </div>

        <!-- Panduan Unsur Berita 5W + 1H -->
        <details class="p-2.5 rounded-xl bg-brand-50 border border-brand-200 text-brand-700">
          <summary class="font-bold cursor-pointer">Panduan Unsur Berita Jurnalistik (5W + 1H) — Klik untuk lihat</summary>
          <ul class="list-disc pl-4 mt-2 space-y-0.5 text-slate-700">
            <li><strong>What (Apa):</strong> Kegiatan/peristiwa apa yang terjadi (mis: Makesta, Pelantikan, Bakti Sosial).</li>
            <li><strong>Who (Siapa):</strong> Tokoh, pemateri, panitia, dan jumlah peserta yang terlibat.</li>
            <li><strong>When (Kapan):</strong> Hari, tanggal, dan waktu pelaksanaan kegiatan.</li>
            <li><strong>Where (Di mana):</strong> Lokasi gedung, desa, kecamatan, atau sekolah/pesantren.</li>
            <li><strong>Why (Mengapa):</strong> Tujuan, tema kegiatan, dan latar belakang acara digelar.</li>
            <li><strong>How (Bagaimana):</strong> Jalannya acara, respons peserta, dan kutipan narasumber.</li>
          </ul>
        </details>

        <form data-form="news-studio" class="space-y-2.5">
          <input type="hidden" name="news_id" value="" />
          <div>
            <div class="flex justify-between mb-1">
              <label class="font-semibold text-slate-700">Judul Berita *</label>
              <span data-title-count class="text-slate-400">0 karakter</span>
            </div>
            <input type="text" name="title" required placeholder="Judul informatif & aktif..." class="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label class="block text-slate-600 mb-1">Organisasi</label>
              <select name="organisasi" class="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold">
                <option value="IPNU & IPPNU">IPNU &amp; IPPNU (Bersama)</option>
                <option value="IPNU">IPNU</option>
                <option value="IPPNU">IPPNU</option>
              </select>
            </div>
            <div>
              <label class="block text-slate-600 mb-1">Rubrik (Bisa Ketik Manual)</label>
              <select name="tag" class="w-full px-3 py-2 rounded-xl border border-slate-200">
                <option value="Cabang">Cabang</option>
                <option value="PAC">PAC / Wilayah</option>
                <option value="Pengkaderan">Pengkaderan</option>
                <option value="Opini">Opini Pelajar</option>
                <option value="CBP-KPP">CBP-KPP</option>
                <option value="Beasiswa">Prestasi &amp; Beasiswa</option>
                <option value="__manual__">Lainnya (Ketik Manual...)</option>
              </select>
              <input type="text" name="tag_manual" placeholder="Ketik rubrik..." class="hidden w-full px-3 py-2 rounded-xl border border-slate-200 mt-1.5" />
            </div>
            <div>
              <label class="block text-slate-600 mb-1">Penulis / Pewarta *</label>
              <input type="text" name="author_name" required value="${escapeHtml(currentUserName || 'Tim Media NU')}" class="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label class="block text-slate-600 mb-1">Penyunting / Editor</label>
              <input type="text" name="editor_name" placeholder="Nama Editor / LPJ" value="Redaksi LPJ PC Tulungagung" class="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
            <div>
              <label class="block text-slate-600 mb-1">Fotografer / Dokumentasi</label>
              <input type="text" name="photographer_name" placeholder="Nama Fotografer" class="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label class="block text-slate-600 mb-1">Lokasi Liputan</label>
              <input type="text" name="location_name" value="Tulungagung" placeholder="Kecamatan / Kota" class="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
            <div>
              <label class="block text-slate-600 mb-1">Tanggal Peristiwa</label>
              <input type="date" name="event_date" class="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="block text-slate-600">Foto Utama &amp; Keterangan Foto (Caption)</label>
            <div class="flex gap-2">
              <input type="text" name="thumbnail_url" value="./assets/slide-lakmud.svg" placeholder="URL Foto atau Upload →" class="flex-1 px-3 py-2 rounded-xl border border-slate-200" />
              <label class="px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 font-semibold cursor-pointer shrink-0">
                Upload Foto
                <input type="file" accept="image/*" data-action="upload-news-img" class="hidden" />
              </label>
            </div>
            <input type="text" name="photo_caption" placeholder="Keterangan foto (mis: Peserta Makesta foto bersama usai pembukaan...)" class="w-full px-3 py-2 rounded-xl border border-slate-200" />
          </div>

          <input type="text" name="keywords" placeholder="Kata kunci / Tag (pisahkan koma: Makesta, Tulungagung, Pelajar NU)" class="w-full px-3 py-2 rounded-xl border border-slate-200" />
          <input type="text" name="summary" required placeholder="Teras berita / ringkasan singkat (Lead)..." class="w-full px-3 py-2 rounded-xl border border-slate-200" />

          <div class="flex flex-wrap items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-1.5">
            <span class="text-slate-500 px-1.5">Format:</span>
            <button type="button" data-fmt="h2" class="px-2 py-1 rounded bg-white border border-slate-200 font-bold">Subjudul</button>
            <button type="button" data-fmt="bold" class="px-2 py-1 rounded bg-white border border-slate-200 font-bold">B</button>
            <button type="button" data-fmt="italic" class="px-2 py-1 rounded bg-white border border-slate-200 italic">I</button>
            <button type="button" data-fmt="list" class="px-2 py-1 rounded bg-white border border-slate-200">• Poin</button>
            <button type="button" data-fmt="quote" class="px-2 py-1 rounded bg-white border border-slate-200">“ Kutipan</button>
            <button type="button" data-action="toggle-preview" class="ml-auto px-2.5 py-1 rounded bg-brand-50 text-brand-700 font-semibold">Live Preview</button>
          </div>

          <textarea name="content" rows="7" required placeholder="Tulis naskah berita lengkap di sini (awali dengan NAMA KOTA — ...)..." class="w-full px-3 py-2.5 rounded-xl border border-slate-200 leading-relaxed"></textarea>
          <details class="rounded-xl bg-brand-50/50 border border-brand-200 px-3 py-2 text-[11px] text-slate-600">
            <summary class="font-bold text-brand-700 cursor-pointer select-none">Panduan Format Penulisan Berita (Klik untuk lihat contoh)</summary>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2">
              <div><code class="px-1 rounded bg-white border font-mono">**teks**</code> &rarr; <strong>tebal</strong></div>
              <div><code class="px-1 rounded bg-white border font-mono">*teks*</code> &rarr; <em>miring</em></div>
              <div><code class="px-1 rounded bg-white border font-mono">## Judul Bagian</code> &rarr; <strong>Subjudul besar</strong></div>
              <div><code class="px-1 rounded bg-white border font-mono">### Sub-bagian</code> &rarr; <strong>Subjudul kecil</strong></div>
              <div><code class="px-1 rounded bg-white border font-mono">- isi poin</code> &rarr; Daftar bullet / poin</div>
              <div><code class="px-1 rounded bg-white border font-mono">&gt; isi kutipan</code> &rarr; Kotak kutipan narasumber</div>
            </div>
            <div class="text-[10px] text-slate-500 pt-1.5">Tips: Tekan <strong>Enter 2 kali</strong> untuk membuat paragraf baru. Kamu juga bisa pakai tombol cepat di atas kotak teks, lalu klik <strong>Live Preview</strong>.</div>
          </details>
          <div data-preview-box class="hidden p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 max-h-60 overflow-y-auto"></div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            ${isMain ? `
              <div class="flex items-center gap-3">
                <select name="status" class="px-3 py-2 rounded-xl border border-slate-200">
                  <option value="published">Terbitkan Langsung</option>
                  <option value="draft">Simpan Draft</option>
                </select>
                <label class="flex items-center gap-1.5">
                  <input type="checkbox" name="is_featured" />
                  <span>Berita Unggulan</span>
                </label>
              </div>
            ` : `
              <span class="text-slate-500">${canAutoPac ? 'Auto-Tayang aktif' : 'Status: Dikirim untuk ACC Admin PC'}</span>
            `}
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700">Simpan Berita</button>
          </div>
        </form>
      </div>

      <div class="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <h3 class="text-sm font-bold">Daftar Berita &amp; Liputan (${state.news.length})</h3>
        <div class="space-y-2 max-h-[650px] overflow-y-auto pr-1" data-news-list>
          ${state.news.map(n => {
            const editable = canModifyArticle(n);
            return `
              <div class="p-3 rounded-xl border border-slate-200 space-y-2">
                <div>
                  <div class="flex flex-wrap items-center gap-1.5 mb-1">
                    ${renderOrgBadge(n.organisasi)}
                    <span class="px-2 py-0.5 rounded bg-brand-50 text-brand-700 font-semibold">${escapeHtml(n.tag)}</span>
                    <span class="px-2 py-0.5 rounded ${n.status === 'published' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'} font-semibold">${escapeHtml(n.status)}</span>
                    ${n.is_featured ? '<span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">Unggulan</span>' : ''}
                    ${!editable ? '<span class="px-2 py-0.5 rounded bg-slate-100 text-slate-500">Milik Penulis Lain</span>' : ''}
                  </div>
                  <div class="font-bold text-slate-900">${escapeHtml(n.title)}</div>
                  <div class="text-slate-500">Penulis: ${escapeHtml(n.author_name || '-')} • ${escapeHtml(n.location_name || 'Tulungagung')} • ${String(n.published_at || '').slice(0, 10)}</div>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" data-open-id="${n.id}" class="px-2.5 py-1 rounded-lg bg-slate-100 font-semibold hover:bg-slate-200">Lihat Halaman</button>
                  ${editable ? `<button type="button" data-edit-id="${n.id}" class="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 font-semibold">Edit</button>` : ''}
                  ${isMain && n.status !== 'published' ? `<button type="button" data-acc-id="${n.id}" class="px-2.5 py-1 rounded-lg bg-brand-600 text-white font-semibold">ACC &amp; Tayangkan</button>` : ''}
                  ${editable ? `<button type="button" data-del-id="${n.id}" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold ml-auto">Hapus</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  const form = mount.querySelector('[data-form="news-studio"]');
  const contentArea = form.elements.content;
  const previewBox = mount.querySelector('[data-preview-box]');
  const titleCount = mount.querySelector('[data-title-count]');
  const tagSelectEl = form.elements.tag;
  const tagManualEl = form.elements.tag_manual;
  tagSelectEl.addEventListener('change', () => tagManualEl.classList.toggle('hidden', tagSelectEl.value !== '__manual__'));

  form.elements.title.addEventListener('input', () => {
    titleCount.textContent = `${form.elements.title.value.length} karakter`;
  });

  mount.querySelector('[data-action="reset-news"]').addEventListener('click', () => {
    form.reset();
    form.elements.news_id.value = '';
    titleCount.textContent = '0 karakter';
    previewBox.classList.add('hidden');
  });

  mount.querySelector('[data-action="upload-news-img"]').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    form.elements.thumbnail_url.value = await compressImageToDataUrl(file, 2400, 0.96, 2000000);
    showToast('Foto berita dikompres otomatis & siap dipakai!');
  });

  mount.querySelectorAll('[data-fmt]').forEach(btn => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.fmt;
      const start = contentArea.selectionStart || 0;
      const end = contentArea.selectionEnd || 0;
      const sel = contentArea.value.slice(start, end) || 'Teks di sini';
      const snippets = { h2: `\n## ${sel}\n`, bold: `**${sel}**`, italic: `*${sel}*`, list: `\n- ${sel}`, quote: `\n> ${sel}\n` };
      const ins = snippets[kind] || sel;
      contentArea.value = contentArea.value.slice(0, start) + ins + contentArea.value.slice(end);
      contentArea.focus();
    });
  });

  mount.querySelector('[data-action="toggle-preview"]').addEventListener('click', () => {
    const isHidden = previewBox.classList.toggle('hidden');
    if (!isHidden) {
      previewBox.innerHTML = `<div class="font-bold text-slate-900 text-sm">${escapeHtml(form.elements.title.value || 'Preview Judul')}</div>` + renderRichArticle(contentArea.value);
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = form.elements.news_id.value ? Number(form.elements.news_id.value) : null;
    if (editId) {
      const existing = state.news.find(x => x.id === editId);
      if (!existing || !canModifyArticle(existing)) {
        return showToast('Akses ditolak: Anda hanya bisa mengedit berita yang Anda unggah sendiri.');
      }
    }

    const chosenTag = tagSelectEl.value === '__manual__' ? (tagManualEl.value.trim() || 'Umum') : tagSelectEl.value;
    const status = isMain ? form.elements.status.value : (canAutoPac ? 'published' : 'pending');
    const payload = {
      organisasi: form.elements.organisasi.value || 'IPNU & IPPNU',
      title: form.elements.title.value.trim(),
      tag: chosenTag,
      author_name: form.elements.author_name.value.trim(),
      editor_name: form.elements.editor_name.value.trim(),
      photographer_name: form.elements.photographer_name.value.trim(),
      location_name: form.elements.location_name.value.trim() || 'Tulungagung',
      event_date: form.elements.event_date.value || null,
      thumbnail_url: form.elements.thumbnail_url.value.trim() || './assets/slide-lakmud.svg',
      photo_caption: form.elements.photo_caption.value.trim(),
      keywords: form.elements.keywords.value.trim(),
      summary: form.elements.summary.value.trim(),
      content: form.elements.content.value.trim(),
      is_featured: isMain ? Boolean(form.elements.is_featured.checked) : false,
      status,
      published_at: new Date().toISOString()
    };

    if (editId) {
      if (isLiveMode) {
        const { error } = await supabase.from('news').update(payload).eq('id', editId);
        if (error) return showToast(error.message);
      }
      const idx = state.news.findIndex(x => x.id === editId);
      if (idx !== -1) state.news[idx] = { ...state.news[idx], ...payload };
      showToast('Berita berhasil diperbarui!');
    } else {
      const insertPayload = { ...payload, created_by: currentUserId || null };
      if (isLiveMode) {
        const { data, error } = await supabase.from('news').insert(insertPayload).select('*').single();
        if (error) return showToast(error.message);
        state.news.unshift(data);
      } else {
        state.news.unshift({ id: Date.now(), ...insertPayload });
      }
      showToast(status === 'published' ? 'Berita diterbitkan ke Portal Publik!' : 'Berita dikirim menunggu ACC Admin Utama.');
    }
    form.reset();
    form.elements.news_id.value = '';
    onDataChange();
  });

  mount.querySelectorAll('[data-open-id]').forEach(btn => {
    btn.addEventListener('click', () => openNewsPage(Number(btn.dataset.openId)));
  });

  mount.querySelectorAll('[data-edit-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = state.news.find(x => x.id === Number(btn.dataset.editId));
      if (!item || !canModifyArticle(item)) return showToast('Hanya pembuat berita atau Admin PC yang dapat mengedit.');
      form.elements.news_id.value = item.id;
      form.elements.organisasi.value = item.organisasi || 'IPNU & IPPNU';
      form.elements.title.value = item.title || '';
      titleCount.textContent = `${(item.title || '').length} karakter`;
      const tagSelect = form.elements.tag;
      const itemTag = item.tag || 'Cabang';
      if (![...tagSelect.options].some(o => o.value === itemTag)) {
        tagSelect.add(new Option(itemTag, itemTag));
      }
      tagSelect.value = itemTag;
      form.elements.author_name.value = item.author_name || '';
      form.elements.editor_name.value = item.editor_name || '';
      form.elements.photographer_name.value = item.photographer_name || '';
      form.elements.location_name.value = item.location_name || 'Tulungagung';
      form.elements.event_date.value = item.event_date || '';
      form.elements.thumbnail_url.value = item.thumbnail_url || '';
      form.elements.photo_caption.value = item.photo_caption || '';
      form.elements.keywords.value = item.keywords || '';
      form.elements.summary.value = item.summary || '';
      form.elements.content.value = item.content || '';
      if (isMain) {
        form.elements.status.value = item.status || 'published';
        form.elements.is_featured.checked = Boolean(item.is_featured);
      }
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  mount.querySelectorAll('[data-acc-id]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.accId);
      if (isLiveMode) await supabase.from('news').update({ status: 'published' }).eq('id', id);
      const item = state.news.find(x => x.id === id);
      if (item) item.status = 'published';
      onDataChange();
      showToast('Berita disetujui dan langsung tayang!');
    });
  });

  mount.querySelectorAll('[data-del-id]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.delId);
      const item = state.news.find(x => x.id === id);
      if (!item || !canModifyArticle(item)) return;
      if (isLiveMode) await supabase.from('news').delete().eq('id', id);
      state.news = state.news.filter(x => x.id !== id);
      onDataChange();
      showToast('Berita dihapus.');
    });
  });
}
