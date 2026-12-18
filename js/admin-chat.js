import { escapeHtml, formatNowTimeWib } from './renderers.js';

let activeChatRoom = '';
let chatSearchQuery = '';
let chatFilterTab = 'all'; // 'all' | 'group' | 'dm' | 'member'
let mobileShowingThread = false;
let showCreateGroupPanel = false;
const lastSeenCountByRoom = {};

function makeDmRoom(a, b) {
  return 'dm_' + [String(a), String(b)].sort().join('__');
}

function initialsOf(name) {
  const parts = String(name || 'U').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'U';
}

function avatarColor(badge) {
  if (badge === 'PC') return 'bg-[#181b2c] text-[#a3e635]';
  if (badge === 'GRUP') return 'bg-brand-600 text-white';
  if (badge === 'PAC' || badge === 'PAC ANDA') return 'bg-sky-600 text-white';
  if (badge === 'EVENT' || badge === 'EVENT ANDA') return 'bg-amber-500 text-white';
  if (badge === 'ANGGOTA' || badge === 'WILAYAH ANDA' || badge === 'PESERTA') return 'bg-emerald-600 text-white';
  return 'bg-slate-600 text-white';
}

function roleLabel(role) {
  if (role === 'admin_main') return 'Admin PC';
  if (role === 'admin_pac') return 'Admin PAC';
  if (role === 'admin_pr') return 'Admin PR/PK';
  if (role === 'admin_event') return 'Admin Event';
  return 'Anggota';
}

function renderAvatar(label, badge, photoUrl, sizeCls = 'w-10 h-10 text-xs') {
  if (photoUrl) {
    return `<img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(label)}" class="${sizeCls} rounded-full object-cover border border-slate-200 shrink-0" />`;
  }
  return `<div class="${sizeCls} rounded-full ${avatarColor(badge)} font-display font-extrabold flex items-center justify-center shrink-0">${escapeHtml(initialsOf(label))}</div>`;
}

function buildRoomsForUser(state, currentProfile) {
  const role = currentProfile.role || 'kader';
  const isMember = role === 'kader';
  const isPc = role === 'admin_main';
  const isPac = role === 'admin_pac' || role === 'admin_pr';
  const isEv = role === 'admin_event';
  const myId = String(currentProfile.id);
  const myPac = (currentProfile.wilayah?.nama || '').toLowerCase();

  const allAdmins = (state.users || []).filter(
    (u) => ['admin_main', 'admin_pac', 'admin_pr', 'admin_event'].includes(u.role) && u.is_active !== false
  );
  const allKaders = state.kaders || [];
  const allMsgs = state.admin_messages || [];
  const customGroups = Array.isArray(state.chat_groups) ? state.chat_groups : [];

  const rooms = [];
  const seen = new Set();
  const pushRoom = (r) => {
    if (seen.has(r.id)) return;
    seen.add(r.id);
    rooms.push(r);
  };

  if (!isMember) {
    // 1. Grup bawaan internal admin
    pushRoom({
      id: 'global',
      type: 'group',
      label: 'Grup Koordinasi Semua Admin',
      subtitle: 'PC, PAC & Panitia Event',
      badge: 'GRUP',
      priority: 100
    });
    if (isPc || isPac) {
      pushRoom({
        id: 'pac_forum',
        type: 'group',
        label: 'Forum Khusus Antar Admin PAC',
        subtitle: 'Diskusi & koordinasi wilayah',
        badge: 'PAC',
        priority: 95
      });
    }

    // 2. Grup kustom buatan Admin PC
    for (const g of customGroups) {
      const mems = Array.isArray(g.members) ? g.members.map(String) : [];
      const allowed = isPc
        || mems.includes('ROLE:all')
        || mems.includes(myId)
        || (isPac && mems.includes('ROLE:admin_pac'))
        || (isEv && mems.includes('ROLE:admin_event'));
      if (!allowed) continue;
      const catLabel = g.category === 'pac' ? 'Grup PAC' : (g.category === 'event' ? 'Grup Event' : 'Grup Kustom');
      pushRoom({
        id: g.id,
        type: 'group',
        isCustomGroup: true,
        label: g.name,
        subtitle: `${catLabel} • dibuat oleh Admin PC`,
        badge: g.category === 'event' ? 'EVENT' : 'GRUP',
        priority: 90
      });
    }

    // 3. Direct Message ke sesama admin
    for (const p of allAdmins) {
      if (String(p.id) === myId) continue;
      const b = p.role === 'admin_main' ? 'PC' : (p.role === 'admin_event' ? 'EVENT' : 'PAC');
      pushRoom({
        id: makeDmRoom(myId, p.id),
        type: 'dm',
        label: p.full_name,
        subtitle: `${roleLabel(p.role)}${p.wilayah?.nama ? ' • ' + p.wilayah.nama : ''}`,
        badge: b,
        priority: p.role === 'admin_main' ? 85 : 60
      });
    }

    // 4. Direct Message ke / dari Anggota (Kader)
    const evRegs = isEv
      ? new Set((state.registrations || []).filter((r) => !currentProfile.assigned_event_id || Number(r.event_id) === Number(currentProfile.assigned_event_id)).map((r) => String(r.nia || '').toLowerCase()))
      : null;

    for (const k of allKaders) {
      const kId = 'kd-' + k.id;
      const dmId = makeDmRoom(myId, kId);
      const hasMsg = allMsgs.some((m) => m.room === dmId);
      const samePac = isPac && myPac && String(k.pac_name || '').toLowerCase() === myPac;
      const isParticipant = isEv && evRegs && k.nia && evRegs.has(String(k.nia).toLowerCase());
      const badge = samePac ? 'WILAYAH ANDA' : (isParticipant ? 'PESERTA' : 'ANGGOTA');
      pushRoom({
        id: dmId,
        type: 'member',
        hasMsg,
        label: k.full_name,
        subtitle: `${k.organisasi || 'IPNU'} • ${k.pac_name || 'Tulungagung'}${k.nia ? ' • ' + k.nia : ''}`,
        photoUrl: k.photo_url || '',
        badge,
        priority: hasMsg ? 75 : (samePac || isParticipant ? 40 : 10)
      });
    }
  } else {
    // Akun Anggota: hanya bisa DM ke Admin PC, Admin PAC (wilayahnya di atas), dan Admin Event
    const myRegEventIds = new Set(
      (state.registrations || [])
        .filter((r) => (currentProfile.nia && r.nia === currentProfile.nia) || r.full_name === currentProfile.full_name)
        .map((r) => Number(r.event_id))
    );

    for (const p of allAdmins) {
      if (p.role === 'admin_main') {
        pushRoom({
          id: makeDmRoom(myId, p.id),
          type: 'dm',
          label: p.full_name,
          subtitle: 'Admin Utama PC Tulungagung • Pusat Bantuan',
          badge: 'PC',
          priority: 100
        });
      } else if (p.role === 'admin_pac' || p.role === 'admin_pr') {
        const isMine = myPac && String(p.wilayah?.nama || '').toLowerCase() === myPac;
        pushRoom({
          id: makeDmRoom(myId, p.id),
          type: 'dm',
          label: p.full_name,
          subtitle: `${roleLabel(p.role)} • ${p.wilayah?.nama || 'Tulungagung'}`,
          badge: isMine ? 'PAC ANDA' : 'PAC',
          priority: isMine ? 95 : 50
        });
      } else if (p.role === 'admin_event') {
        const isMine = p.assigned_event_id && myRegEventIds.has(Number(p.assigned_event_id));
        pushRoom({
          id: makeDmRoom(myId, p.id),
          type: 'dm',
          label: p.full_name,
          subtitle: `Panitia Event${p.events?.title ? ' • ' + p.events.title : ''}`,
          badge: isMine ? 'EVENT ANDA' : 'EVENT',
          priority: isMine ? 90 : 40
        });
      }
    }
  }

  // Lampirkan pesan terakhir & urutkan berdasarkan pesan terbaru lalu prioritas
  for (const r of rooms) {
    const rMsgs = allMsgs.filter((m) => m.room === r.id);
    r.count = rMsgs.length;
    r.lastMsg = rMsgs.length ? rMsgs[rMsgs.length - 1] : null;
    r.lastTs = r.lastMsg ? Number(r.lastMsg.id || 0) : 0;
    const seenCnt = lastSeenCountByRoom[r.id];
    r.unread = typeof seenCnt === 'number' && r.count > seenCnt ? r.count - seenCnt : 0;
  }

  rooms.sort((a, b) => {
    if (b.lastTs !== a.lastTs) return b.lastTs - a.lastTs;
    return (b.priority || 0) - (a.priority || 0);
  });

  return rooms;
}

export function renderAdminChat({ mountId, state, currentProfile, onSave, showToast }) {
  const mount = document.getElementById(mountId);
  if (!mount || !currentProfile) return;

  const isMember = currentProfile.role === 'kader';
  const isPc = currentProfile.role === 'admin_main';
  const myId = String(currentProfile.id);

  const allRooms = buildRoomsForUser(state, currentProfile);
  if (!allRooms.length) {
    mount.innerHTML = `<div class="porcelain-card rounded-3xl p-8 text-center text-xs text-slate-400">Belum ada kontak admin aktif untuk dihubungi.</div>`;
    return;
  }

  let curRoom = allRooms.find((r) => r.id === activeChatRoom) || allRooms[0];
  activeChatRoom = curRoom.id;
  lastSeenCountByRoom[curRoom.id] = curRoom.count;
  curRoom.unread = 0;

  const q = chatSearchQuery.trim().toLowerCase();
  const visibleRooms = allRooms.filter((r) => {
    if (chatFilterTab === 'group' && r.type !== 'group') return false;
    if (chatFilterTab === 'dm' && r.type !== 'dm') return false;
    if (chatFilterTab === 'member' && r.type !== 'member') return false;
    // Pada tab 'all', tampilkan anggota hanya jika sudah ada riwayat chat / sedang dicari (agar daftar tidak terlalu panjang)
    if (!isMember && chatFilterTab === 'all' && r.type === 'member' && !r.hasMsg && !q) return false;
    if (!q) return true;
    return r.label.toLowerCase().includes(q) || (r.subtitle || '').toLowerCase().includes(q) || (r.badge || '').toLowerCase().includes(q);
  });

  const msgs = (state.admin_messages || []).filter((m) => m.room === curRoom.id);
  const allAdmins = (state.users || []).filter((u) => ['admin_main', 'admin_pac', 'admin_pr', 'admin_event'].includes(u.role) && u.is_active !== false);

  const listPaneCls = mobileShowingThread ? 'hidden md:flex' : 'flex';
  const threadPaneCls = mobileShowingThread ? 'flex' : 'hidden md:flex';

  mount.innerHTML = `
    <div class="porcelain-card rounded-[28px] overflow-hidden grid grid-cols-1 md:grid-cols-12 text-xs h-[540px] border border-slate-200/80 shadow-sm">
      <!-- PANEL KIRI: DAFTAR CHAT & KONTAK -->
      <div class="md:col-span-4 ${listPaneCls} flex-col border-b md:border-b-0 md:border-r border-slate-200 bg-white min-h-0">
        <div class="p-3.5 border-b border-slate-100 space-y-2.5 bg-[#f8f9fe]">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="font-display font-extrabold text-sm text-[#181b2c]">${isMember ? 'Hubungi Pengurus' : 'Pesan &amp; Koordinasi'}</div>
              <div class="text-[10px] text-slate-400">${isMember ? 'Chat langsung ke PC, PAC, atau Panitia' : 'Grup &amp; DM antar admin dan anggota'}</div>
            </div>
            ${isPc ? `<button type="button" data-toggle-newgrp class="px-3 py-1.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold cursor-pointer shrink-0">+ Grup</button>` : ''}
          </div>
          <input type="text" data-chat-search value="${escapeHtml(chatSearchQuery)}" placeholder="Cari nama, PAC, atau grup..." class="w-full px-3.5 py-2 rounded-full border border-slate-200 bg-white text-[11px] focus:outline-none focus:border-brand-500" />
          ${!isMember ? `
            <div class="flex gap-1 overflow-x-auto pb-0.5 text-[10px] font-bold">
              ${[
                ['all', 'Semua'],
                ['group', 'Grup'],
                ['dm', 'Admin'],
                ['member', `Anggota (${(state.kaders || []).length})`]
              ].map(([k, lbl]) => `
                <button type="button" data-chat-tab="${k}" class="px-2.5 py-1 rounded-full shrink-0 cursor-pointer transition ${chatFilterTab === k ? 'bg-[#181b2c] text-[#a3e635]' : 'bg-white border border-slate-200 text-slate-600 hover:border-brand-500'}">${lbl}</button>
              `).join('')}
            </div>
          ` : ''}
        </div>

        ${isPc && showCreateGroupPanel ? `
          <form data-form-newgrp class="p-3 bg-brand-50/70 border-b border-brand-200 space-y-2 overflow-y-auto max-h-72">
            <div class="flex items-center justify-between">
              <strong class="text-brand-700 text-[11px]">Buat Grup Chat Baru</strong>
              <button type="button" data-toggle-newgrp class="text-[10px] text-slate-500 hover:text-rose-600 font-bold cursor-pointer">Tutup</button>
            </div>
            <input name="name" type="text" required placeholder="Nama grup (mis: Panitia Lakmud 2026)" class="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px]" />
            <select name="category" class="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-semibold">
              <option value="pac">Grup Antar PAC</option>
              <option value="event">Grup Event / Panitia</option>
              <option value="custom">Grup Kustom / Gabungan</option>
            </select>
            <div class="text-[10px] font-bold text-slate-600 pt-0.5">Anggota Grup:</div>
            <div class="space-y-1 max-h-28 overflow-y-auto bg-white p-2 rounded-xl border border-slate-200 text-[11px]">
              <label class="flex items-center gap-2 cursor-pointer font-semibold text-sky-700"><input type="checkbox" name="members" value="ROLE:admin_pac" checked /> Semua Admin PAC / PR / PK</label>
              <label class="flex items-center gap-2 cursor-pointer font-semibold text-amber-700"><input type="checkbox" name="members" value="ROLE:admin_event" /> Semua Admin Event</label>
              <div class="border-t border-slate-100 my-1"></div>
              ${allAdmins.filter((u) => String(u.id) !== myId).map((u) => `
                <label class="flex items-center gap-2 cursor-pointer"><input type="checkbox" name="members" value="${escapeHtml(String(u.id))}" /> <span class="truncate">${escapeHtml(u.full_name)}</span></label>
              `).join('')}
            </div>
            <button type="submit" class="w-full py-1.5 rounded-full bg-brand-600 text-white font-bold cursor-pointer">Buat Grup Sekarang</button>
          </form>
        ` : ''}

        <div class="flex-1 overflow-y-auto divide-y divide-slate-100 min-h-0">
          ${visibleRooms.map((r) => {
            const active = r.id === curRoom.id;
            const preview = r.lastMsg
              ? `${r.type === 'group' ? r.lastMsg.sender_name.split(' ')[0] + ': ' : ''}${r.lastMsg.text}`
              : r.subtitle;
            const shortTime = r.lastMsg?.time ? String(r.lastMsg.time).split(',').pop().trim().replace(' WIB', '') : '';
            return `
              <button type="button" data-chat-room="${escapeHtml(r.id)}" class="w-full text-left px-3.5 py-3 flex items-center gap-3 cursor-pointer transition ${active ? 'bg-brand-50/90 border-l-4 border-brand-600' : 'hover:bg-slate-50 border-l-4 border-transparent'}">
                ${renderAvatar(r.label, r.badge, r.photoUrl, 'w-10 h-10 text-xs')}
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-1.5">
                    <span class="font-bold text-[#181b2c] truncate text-xs">${escapeHtml(r.label)}</span>
                    <span class="text-[9px] text-slate-400 shrink-0">${escapeHtml(shortTime)}</span>
                  </div>
                  <div class="flex items-center justify-between gap-1.5 mt-0.5">
                    <span class="text-[11px] text-slate-500 truncate">${escapeHtml(preview || '')}</span>
                    ${r.unread > 0
                      ? `<span class="px-1.5 py-0.5 rounded-full bg-brand-600 text-white text-[9px] font-extrabold shrink-0">${r.unread}</span>`
                      : `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[8px] font-extrabold shrink-0">${escapeHtml(r.badge)}</span>`
                    }
                  </div>
                </div>
              </button>
            `;
          }).join('') || '<div class="text-center text-slate-400 py-10 px-4">Tidak ada kontak yang cocok.</div>'}
        </div>
      </div>

      <!-- PANEL KANAN: RUANG PERCAKAPAN -->
      <div class="md:col-span-8 ${threadPaneCls} flex-col bg-[#f3f5fb] min-h-0">
        <div class="px-4 py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <button type="button" data-chat-back class="md:hidden w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold text-[#181b2c] shrink-0 cursor-pointer" aria-label="Kembali ke daftar chat">&larr;</button>
            ${renderAvatar(curRoom.label, curRoom.badge, curRoom.photoUrl, 'w-9 h-9 text-[11px]')}
            <div class="min-w-0">
              <div class="font-display font-extrabold text-sm text-[#181b2c] truncate">${escapeHtml(curRoom.label)}</div>
              <div class="text-[10px] text-slate-500 truncate">${escapeHtml(curRoom.subtitle || '')}</div>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="hidden sm:inline px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[10px] font-bold">${msgs.length} pesan</span>
            ${isPc && curRoom.isCustomGroup ? `<button type="button" data-del-grp="${escapeHtml(curRoom.id)}" class="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold cursor-pointer">Hapus Grup</button>` : ''}
          </div>
        </div>

        <div data-chat-scroll class="flex-1 p-4 space-y-2.5 overflow-y-auto min-h-0" style="background-image: radial-gradient(rgba(99,56,246,0.06) 1px, transparent 1px); background-size: 18px 18px;">
          ${msgs.map((m) => {
            const mine = String(m.sender_id) === myId || m.sender_name === currentProfile.full_name;
            return `
              <div class="flex ${mine ? 'justify-end' : 'justify-start'}">
                <div class="max-w-[85%] sm:max-w-[75%] px-3.5 py-2.5 rounded-2xl shadow-xs ${mine ? 'bg-brand-600 text-white rounded-br-sm' : 'bg-white border border-slate-200/80 text-[#181b2c] rounded-bl-sm'} space-y-1">
                  ${!mine && curRoom.type === 'group' ? `
                    <div class="flex items-center gap-1.5 text-[10px]">
                      <strong class="text-brand-700">${escapeHtml(m.sender_name)}</strong>
                      <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[8px] font-bold">${escapeHtml(roleLabel(m.sender_role))}</span>
                    </div>
                  ` : ''}
                  <div class="leading-relaxed whitespace-pre-wrap break-words text-[12px]">${escapeHtml(m.text)}</div>
                  <div class="text-right text-[9px] ${mine ? 'text-white/75' : 'text-slate-400'}">${escapeHtml(m.time || '')}${mine ? ' ✓' : ''}</div>
                </div>
              </div>
            `;
          }).join('') || `
            <div class="h-full flex flex-col items-center justify-center text-center text-slate-400 px-6 space-y-1.5">
              <div class="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-brand-600 font-display font-extrabold text-lg shadow-xs">&#9993;</div>
              <div class="font-bold text-slate-600">Belum ada percakapan</div>
              <div class="text-[11px] max-w-xs">Mulai kirim pesan ke <strong>${escapeHtml(curRoom.label)}</strong>. Pesan tersimpan otomatis ke database.</div>
            </div>
          `}
        </div>

        <form data-chat-form class="p-3 border-t border-slate-200 flex items-end gap-2 bg-white shrink-0">
          <textarea name="message" rows="1" required placeholder="Ketik pesan... (Enter untuk kirim)" class="flex-1 px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 resize-none max-h-28 text-xs focus:outline-none focus:border-brand-500"></textarea>
          <button type="submit" class="w-10 h-10 rounded-full bg-brand-600 hover:bg-brand-700 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-sm" aria-label="Kirim pesan">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>
          </button>
        </form>
      </div>
    </div>
  `;

  const rerender = () => renderAdminChat({ mountId, state, currentProfile, onSave, showToast });

  const scrollBox = mount.querySelector('[data-chat-scroll]');
  if (scrollBox) scrollBox.scrollTop = scrollBox.scrollHeight;

  mount.querySelectorAll('[data-chat-room]').forEach((b) => b.addEventListener('click', () => {
    activeChatRoom = b.dataset.chatRoom;
    mobileShowingThread = true;
    rerender();
  }));

  mount.querySelector('[data-chat-back]')?.addEventListener('click', () => {
    mobileShowingThread = false;
    rerender();
  });

  mount.querySelectorAll('[data-chat-tab]').forEach((b) => b.addEventListener('click', () => {
    chatFilterTab = b.dataset.chatTab;
    rerender();
  }));

  const searchInp = mount.querySelector('[data-chat-search]');
  if (searchInp) {
    searchInp.addEventListener('input', (e) => {
      chatSearchQuery = e.target.value;
      const pos = e.target.selectionStart;
      rerender();
      const next = mount.querySelector('[data-chat-search]');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });
  }

  mount.querySelectorAll('[data-toggle-newgrp]').forEach((b) => b.addEventListener('click', () => {
    showCreateGroupPanel = !showCreateGroupPanel;
    rerender();
  }));

  mount.querySelector('[data-form-newgrp]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const name = f.elements.name.value.trim();
    const category = f.elements.category.value;
    const checked = Array.from(f.querySelectorAll('input[name="members"]:checked')).map((c) => c.value);
    if (!name) return;
    if (!checked.length) return showToast?.('Pilih minimal 1 anggota atau peran grup.');
    if (!Array.isArray(state.chat_groups)) state.chat_groups = [];
    const newId = 'grp_' + Date.now();
    state.chat_groups.push({
      id: newId,
      name,
      category,
      members: checked,
      created_by: myId,
      created_at: formatNowTimeWib()
    });
    activeChatRoom = newId;
    mobileShowingThread = true;
    showCreateGroupPanel = false;
    if (onSave) onSave();
    showToast?.(`Grup "${name}" berhasil dibuat!`);
    rerender();
  });

  mount.querySelector('[data-del-grp]')?.addEventListener('click', (e) => {
    const gid = e.currentTarget.dataset.delGrp;
    if (!confirm('Hapus grup chat ini? Riwayat pesan grup tidak lagi ditampilkan.')) return;
    state.chat_groups = (state.chat_groups || []).filter((g) => g.id !== gid);
    activeChatRoom = 'global';
    mobileShowingThread = false;
    if (onSave) onSave();
    showToast?.('Grup chat dihapus.');
    rerender();
  });

  const form = mount.querySelector('[data-chat-form]');
  const ta = form?.querySelector('textarea[name="message"]');
  const submitMsg = () => {
    const txt = (ta?.value || '').trim();
    if (!txt) return;
    if (!Array.isArray(state.admin_messages)) state.admin_messages = [];
    state.admin_messages.push({
      id: Date.now(),
      room: curRoom.id,
      sender_id: myId,
      sender_name: currentProfile.full_name,
      sender_role: currentProfile.role,
      text: txt,
      time: formatNowTimeWib()
    });
    lastSeenCountByRoom[curRoom.id] = (curRoom.count || 0) + 1;
    if (onSave) onSave();
    rerender();
    mount.querySelector('textarea[name="message"]')?.focus();
  };

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    submitMsg();
  });
  ta?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMsg();
    }
  });
}
