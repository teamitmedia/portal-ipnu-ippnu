export const APP_VERSION = '6.3.0';
export const STATE_SCHEMA_VERSION = 8;

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export const QUIZ_CATEGORIES = [
  'Sejarah NU',
  'Aswaja',
  'Ke-IPNU-an',
  'Ke-IPPNU-an',
  'Amaliyah',
  'Keorganisasian',
  'Dasar Makesta',
  'Lakmud'
];

export const CERT_PAPER_PRESETS = [
  { id: 'a4_landscape', label: 'A4 Landscape (297 × 210 mm)', width_mm: 297, height_mm: 210 },
  { id: 'a4_portrait',  label: 'A4 Portrait (210 × 297 mm)',  width_mm: 210, height_mm: 297 },
  { id: 'f4_landscape', label: 'F4 / Folio Landscape (330 × 215 mm)', width_mm: 330, height_mm: 215 },
  { id: 'f4_portrait',  label: 'F4 / Folio Portrait (215 × 330 mm)',  width_mm: 215, height_mm: 330 },
  { id: 'a5_landscape', label: 'A5 Landscape (210 × 148 mm)', width_mm: 210, height_mm: 148 },
  { id: 'square',       label: 'Persegi / Feed (210 × 210 mm)', width_mm: 210, height_mm: 210 },
  { id: 'custom',       label: 'Ukuran Manual (Atur mm sendiri)', width_mm: 297, height_mm: 210 }
];

export const IDCARD_PAPER_PRESETS = [
  { id: 'b2_portrait',   label: 'B2 Panitia Vertikal (86 × 124 mm)',  width_mm: 86,  height_mm: 124 },
  { id: 'b3_portrait',   label: 'B3 Besar Vertikal (95 × 126 mm)',    width_mm: 95,  height_mm: 126 },
  { id: 'b4_portrait',   label: 'B4 Jumbo Vertikal (105 × 150 mm)',   width_mm: 105, height_mm: 150 },
  { id: 'pvc_portrait',  label: 'PVC / KTP Vertikal (54 × 86 mm)',    width_mm: 54,  height_mm: 86 },
  { id: 'pvc_landscape', label: 'PVC / KTP Horizontal (86 × 54 mm)',  width_mm: 86,  height_mm: 54 },
  { id: 'b2_landscape',  label: 'B2 Horizontal (124 × 86 mm)',        width_mm: 124, height_mm: 86 },
  { id: 'custom',        label: 'Ukuran Manual (Atur mm sendiri)',    width_mm: 86,  height_mm: 124 }
];

export const NUPEDIA_CATEGORIES = [
  'Sejarah NU',
  'Ke-IPNU-an',
  'Ke-IPPNU-an',
  'Aswaja',
  'Amaliyah',
  'Keorganisasian',
  'Biografi Tokoh',
  'Literasi Digital'
];

export const EVENT_CATEGORIES = [
  'Makesta',
  'Lakmud',
  'Lakut',
  'Diklatama',
  'Media & Jurnalistik',
  'Olahraga & Seni',
  'Keagamaan / PHBI',
  'Sosial & Ekologi',
  'Seminar / Lomba',
  'Rapat / Konferensi',
  'Event'
];

export const THEME_PALETTES = {
  violet:  { c50: '#f4f0ff', c100: '#e9e2ff', c500: '#7c3aed', c600: '#6338f6', c700: '#4f26d9', c950: '#181b2c' },
  emerald: { c50: '#ecfdf5', c100: '#d1fae5', c500: '#10b981', c600: '#059669', c700: '#047857', c950: '#142422' },
  teal:    { c50: '#f0fdfa', c100: '#ccfbf1', c500: '#14b8a6', c600: '#0d9488', c700: '#0f766e', c950: '#132529' },
  indigo:  { c50: '#eef2ff', c100: '#e0e7ff', c500: '#6366f1', c600: '#4f46e5', c700: '#4338ca', c950: '#181b2c' },
  amber:   { c50: '#fffbeb', c100: '#fef3c7', c500: '#f59e0b', c600: '#d97706', c700: '#b45309', c950: '#241a14' }
};

export const DEFAULT_CERT_TEMPLATE = {
  bg_url: '',
  paper_preset: 'a4_landscape',
  width_mm: 297,
  height_mm: 210,
  fields: {
    nomor:   { x: 50, y: 27, size: 13, color: '#065f46', bold: true },
    nama:    { x: 50, y: 47, size: 28, color: '#0f172a', bold: true },
    wilayah: { x: 50, y: 56, size: 14, color: '#334155', bold: false },
    event:   { x: 50, y: 68, size: 15, color: '#047857', bold: true },
    tanggal: { x: 50, y: 76, size: 12, color: '#475569', bold: false },
    qr:      { x: 86, y: 76, size: 58 }
  }
};

export const DEFAULT_IDCARD_TEMPLATE = {
  bg_url: '',
  orientation: 'portrait',
  paper_preset: 'b2_portrait',
  width_mm: 86,
  height_mm: 124,
  fields: {
    event:      { x: 50, y: 14, size: 11, color: '#ffffff', bold: true },
    organisasi: { x: 50, y: 26, size: 12, color: '#065f46', bold: true },
    qr:         { x: 50, y: 48, size: 96 },
    nama:       { x: 50, y: 73, size: 16, color: '#0f172a', bold: true },
    wilayah:    { x: 50, y: 81, size: 11, color: '#475569', bold: false },
    tiket:      { x: 50, y: 90, size: 11, color: '#047857', bold: true }
  }
};

export const DEFAULT_ATTENDANCE_SESSIONS = [
  'Registrasi Awal',
  'Materi 1 (Aswaja)',
  'Materi 2 (Ke-IPNU-IPPNU-an)',
  'Materi 3 (Kepemimpinan)',
  'Pembaiatan / Penutupan'
];

export function createInitialState() {
  const pacNames = [
    'PAC Tulungagung', 'PAC Boyolangu', 'PAC Kedungwaru', 'PAC Ngantru', 'PAC Karangrejo',
    'PAC Kauman', 'PAC Gondang', 'PAC Pagerwojo', 'PAC Sendang', 'PAC Sumbergempol',
    'PAC Ngunut', 'PAC Rejotangan', 'PAC Kalidawir', 'PAC Pucanglaban', 'PAC Tanggunggunung',
    'PAC Campurdarat', 'PAC Besuki', 'PAC Bandung', 'PAC Pakel'
  ];

  const wilayah = [
    {
      id: 1, kode: 'PC-3504', kode_pac_angka: '00', nama: 'PC IPNU IPPNU Kabupaten Tulungagung', tingkat: 'PC', organisasi: 'IPNU & IPPNU', parent_id: null,
      sk_status: 'aktif', sk_mulai_at: '2026-06-30', sk_expired_at: '2028-06-30',
      sk_status_ipnu: 'aktif', sk_nomor_ipnu: 'SK/012/PP/A.I/73.54/VI/2026', sk_mulai_ipnu: '2026-06-30', sk_expired_ipnu: '2028-06-30',
      sk_status_ippnu: 'aktif', sk_nomor_ippnu: 'SK/019/PP/A.II/74.55/VI/2026', sk_mulai_ippnu: '2026-06-30', sk_expired_ippnu: '2028-06-30',
      contact_wa: '0812-0000-1954'
    },
    ...pacNames.map((nama, i) => ({
      id: i + 2,
      kode: `PAC-${String(i + 1).padStart(2, '0')}`,
      kode_pac_angka: String(i + 1).padStart(2, '0'),
      nama,
      tingkat: 'PAC',
      organisasi: 'IPNU & IPPNU',
      parent_id: 1,
      sk_status: i === 13 ? 'non_aktif' : (i === 10 ? 'segera_habis' : 'aktif'),
      sk_mulai_at: '2026-01-15',
      sk_expired_at: i === 10 ? '2027-01-15' : '2027-12-31',
      sk_status_ipnu: i === 13 ? 'non_aktif' : (i === 10 ? 'segera_habis' : 'aktif'),
      sk_nomor_ipnu: i === 13 ? '-' : `SP/${String(10 + i).padStart(3, '0')}/PC/A.I/73.54/I/2026`,
      sk_mulai_ipnu: i === 13 ? '' : '2026-01-15',
      sk_expired_ipnu: i === 13 ? '' : (i === 10 ? '2027-01-15' : '2027-12-31'),
      sk_status_ippnu: i === 13 ? 'non_aktif' : (i === 14 ? 'segera_habis' : 'aktif'),
      sk_nomor_ippnu: i === 13 ? '-' : `SP/${String(10 + i).padStart(3, '0')}/PC/A.II/74.55/I/2026`,
      sk_mulai_ippnu: i === 13 ? '' : '2026-02-01',
      sk_expired_ippnu: i === 13 ? '' : (i === 14 ? '2027-02-01' : '2027-12-31'),
      contact_wa: `0812-3504-${String(1000 + i)}`
    })),
    {
      id: 101, kode: 'PR-BYL-01', kode_pac_angka: '02', nama: 'PR Beji', tingkat: 'PR', organisasi: 'IPNU & IPPNU', parent_id: 3,
      sk_status: 'aktif', sk_mulai_at: '2025-08-15', sk_expired_at: '2027-08-15',
      sk_status_ipnu: 'aktif', sk_nomor_ipnu: 'SP/041/PC/A.I/73.54/VIII/2026', sk_mulai_ipnu: '2025-08-15', sk_expired_ipnu: '2027-08-15',
      sk_status_ippnu: 'aktif', sk_nomor_ippnu: 'SP/037/PC/A.II/74.55/VIII/2026', sk_mulai_ippnu: '2025-08-15', sk_expired_ippnu: '2027-08-15',
      contact_wa: '0856-0001-0002'
    },
    {
      id: 102, kode: 'PK-TLG-01', kode_pac_angka: '01', nama: 'PK MAN 2 Tulungagung', tingkat: 'PK', organisasi: 'IPNU & IPPNU', parent_id: 2,
      sk_status: 'aktif', sk_mulai_at: '2026-05-20', sk_expired_at: '2027-05-20',
      sk_status_ipnu: 'aktif', sk_nomor_ipnu: 'SP/042/PC/A.I/73.54/V/2026', sk_mulai_ipnu: '2026-05-20', sk_expired_ipnu: '2027-05-20',
      sk_status_ippnu: 'aktif', sk_nomor_ippnu: 'SP/038/PC/A.II/74.55/V/2026', sk_mulai_ippnu: '2026-05-20', sk_expired_ippnu: '2027-05-20',
      contact_wa: '0857-0002-0003'
    }
  ];

  return {
    settings: {
      site_title: 'PC IPNU IPPNU',
      site_subtitle: 'PC IPNU IPPNU Kabupaten Tulungagung',
      theme_color: 'violet',
      maintenance_mode: false,
      payment_mode: 'manual',
      bank_account_info: 'BRI 0110-01-xxxx a.n. PC IPNU Tulungagung',
      qris_image_url: '',
      gas_webapp_url: '',
      gas_api_token: '',
      wa_template: 'Assalamualaikum Admin, saya *{nama}* ({organisasi}, NIA: {nia}) dari {pac} telah mendaftar *{event}* (Order ID: {order_id}, Nominal: {nominal}). Berikut saya lampirkan bukti pembayarannya. Mohon validasinya, terima kasih.',
      stat_overrides: { pac_pk: '', kader: '', event: '' },
      contact_address: 'Gedung PCNU Kabupaten Tulungagung, Jl. Wahid Hasyim',
      contact_wa: '0812-0000-1954',
      contact_email: 'sekretariat@ipnuippnutulungagung.or.id',
      social_links: [
        { label: 'Instagram PC IPNU', url: 'https://instagram.com/pcipnutulungagung', category: 'Medsos' },
        { label: 'Instagram PC IPPNU', url: 'https://instagram.com/pcippnutulungagung', category: 'Medsos' },
        { label: 'Google Drive Foto & Dokumentasi', url: 'https://drive.google.com', category: 'Drive' },
        { label: 'Grup Koordinasi PAC', url: 'https://chat.whatsapp.com', category: 'Komunitas' }
      ],
      numbering_settings: {
        nia_auto: true,
        nia_pattern_ipnu: '13.04.{pac}.{tahun}.{urut}',
        nia_counter_ipnu: 1930,
        nia_pattern_ippnu: '35.04.{pac}.{tahun}.{urut}',
        nia_counter_ippnu: 2115,
        sp_pattern_ipnu: 'SP/{urut}/PC/A.I/73.54/{bulan}/{tahun}',
        sp_counter_ipnu: 42,
        sp_pattern_ippnu: 'SP/{urut}/PC/A.II/74.55/{bulan}/{tahun}',
        sp_counter_ippnu: 38,
        cert_pattern: 'SERT-PC/{kode_event}/{organisasi}/{tahun}/{urut}',
        cert_counter: 85
      },
      certificate_template: deepClone(DEFAULT_CERT_TEMPLATE),
      idcard_template: deepClone(DEFAULT_IDCARD_TEMPLATE),
      feature_flags: {
        show_prayer_widget: true,
        show_pac_stats: true,
        show_pac_directory: true,
        show_aspiration_box: true,
        auto_publish_pac_news: false,
        auto_publish_pac_event: false,
        extra_reg_fields: true,
        slider_interval_ms: 5000
      },
      custom_reg_fields: [
        { key: 'shirt_size', label: 'Ukuran Kaos', type: 'select', options: ['S', 'M', 'L', 'XL', 'XXL'], required: false },
        { key: 'health_notes', label: 'Riwayat Kesehatan / Alergi', type: 'text', required: false }
      ]
    },
    wilayah,
    sliders: [
      {
        id: 1,
        badge: 'Pendaftaran Dibuka • Cabang',
        title: 'LAKMUD PC IPNU IPPNU Tulungagung 2026',
        description: 'Registrasi online khusus anggota terdaftar, pembayaran transfer/QR manual dengan nota resmi, ID Card, dan E-Sertifikat cabang.',
        image_url: './assets/slide-lakmud.svg',
        cta_text: 'Daftar Lakmud Sekarang',
        action_type: 'event',
        target_event_id: 1,
        target_news_id: null,
        action_url: '',
        sort_order: 1,
        is_active: true
      },
      {
        id: 2,
        badge: 'Galeri Foto & Arsip Drive',
        title: 'Dokumentasi Foto Kegiatan & Materi Pengkaderan',
        description: 'Unduh dokumentasi kegiatan cabang, logo resmi IPNU & IPPNU, serta materi presentasi melalui tautan Drive cabang.',
        image_url: './assets/slide-pac.svg',
        cta_text: 'Buka Google Drive Foto',
        action_type: 'link',
        target_event_id: null,
        target_news_id: null,
        action_url: 'https://drive.google.com',
        sort_order: 2,
        is_active: true
      }
    ],
    events: [
      {
        id: 1,
        kode_event: 'LKM26',
        organisasi: 'IPNU & IPPNU',
        title: 'LAKMUD PC IPNU IPPNU Tulungagung 2026',
        event_type: 'Lakmud',
        organizer_wilayah_id: 1,
        organizer_name: 'PC IPNU IPPNU Tulungagung',
        start_date: '2026-12-22',
        end_date: '2026-12-24',
        location: 'PP Al-Azhaar Tulungagung',
        fee: 50000,
        quota: 80,
        description: 'Latihan Kader Muda (LAKMUD) tingkat Cabang untuk mencetak kader militan, berwawasan Aswaja, dan cakap manajerial organisasi.',
        requirements: 'Alumni Makesta, Surat Mandat PAC/PK, dan menyelesaikan administrasi pendaftaran.',
        payment_override: 'manual',
        payment_note: 'BRI 0110-01-889922 a.n. Panitia LAKMUD PC IPNU Tulungagung',
        qris_image_url: '',
        admin_wa: '6281200001954',
        wa_group_url: 'https://chat.whatsapp.com',
        event_custom_fields: [
          { key: 'asal_sekolah_kampus', label: 'Asal Sekolah / Kampus / Pondok', type: 'text' }
        ],
        attendance_session_list: [...DEFAULT_ATTENDANCE_SESSIONS],
        active_attendance_session: 'Registrasi Awal',
        attendance_token: 'LAKMUD26',
        certificate_template: null,
        idcard_template: null,
        approval_status: 'approved',
        pc_note: 'Disetujui Admin Utama PC. Silakan buka pendaftaran.',
        created_by: 'demo-ev',
        is_open: true
      },
      {
        id: 2,
        kode_event: 'MKS26',
        organisasi: 'IPNU & IPPNU',
        title: 'MAKESTA Zona Selatan (PAC Campurdarat)',
        event_type: 'Makesta',
        organizer_wilayah_id: 17,
        organizer_name: 'PAC Campurdarat',
        start_date: '2026-12-18',
        end_date: '2026-12-19',
        location: 'MWC NU Campurdarat',
        fee: 25000,
        quota: 75,
        description: 'Masa Kesetiaan Anggota (MAKESTA) pengenalan awal IPNU dan IPPNU bagi pelajar SMP/MTs/SMA/SMK/MA.',
        requirements: 'Pelajar usia 13-22 tahun dan mendapat izin orang tua/wali.',
        payment_override: 'inherit',
        payment_note: '',
        wa_group_url: '',
        event_custom_fields: [],
        attendance_session_list: ['Registrasi Awal', 'Materi Aswaja', 'Materi Keorganisasian', 'Pembaiatan'],
        active_attendance_session: 'Registrasi Awal',
        attendance_token: 'CAMPUR26',
        certificate_template: null,
        idcard_template: null,
        approval_status: 'approved',
        is_open: true
      },
      {
        id: 3,
        kode_event: 'LATKPP',
        organisasi: 'IPPNU',
        title: 'DIKLATAMA KPP PC IPPNU Tulungagung',
        event_type: 'Diklatama',
        organizer_wilayah_id: 1,
        organizer_name: 'DKC KPP IPPNU Tulungagung',
        start_date: '2027-01-16',
        end_date: '2027-01-18',
        location: 'Bumi Perkemahan Sendang',
        fee: 45000,
        quota: 60,
        description: 'Pendidikan dan Pelatihan Pertama Korp Pelajar Putri (KPP) tingkat cabang.',
        requirements: 'Kader IPPNU lulus Makesta & sehat jasmani.',
        payment_override: 'inherit',
        payment_note: '',
        wa_group_url: '',
        event_custom_fields: [],
        attendance_session_list: [...DEFAULT_ATTENDANCE_SESSIONS],
        active_attendance_session: 'Registrasi Awal',
        attendance_token: 'KPP2027',
        certificate_template: null,
        idcard_template: null,
        approval_status: 'approved',
        is_open: true
      }
    ],
    news: [
      {
        id: 1,
        organisasi: 'IPNU & IPPNU',
        title: 'PC IPNU IPPNU Tulungagung Resmi Hadirkan Portal Pelajar NU Terpadu',
        tag: 'Cabang',
        author_name: 'Sekretaris PC Tulungagung',
        editor_name: 'Redaksi LPJ PC Tulungagung',
        photographer_name: 'Tim Dokumentasi LPJ',
        location_name: 'Tulungagung',
        event_date: '2026-12-06',
        photo_caption: 'Tampilan Portal Pelajar NU Terpadu PC IPNU IPPNU Kabupaten Tulungagung.',
        keywords: 'Portal Pelajar NU, Tulungagung, IPNU, IPPNU, Digitalisasi',
        summary: 'Seluruh pendaftaran pengkaderan, pemisahan tracking IPNU & IPPNU, format SK/SP hingga ID Card kini terpusat.',
        content: 'TULUNGAGUNG — Pimpinan Cabang Ikatan Pelajar Nahdlatul Ulama (IPNU) dan Ikatan Pelajar Putri Nahdlatul Ulama (IPPNU) Kabupaten Tulungagung meluncurkan Portal Pelajar NU Terpadu.\n\n## Tracking Terpisah IPNU & IPPNU\nKarena IPNU dan IPPNU memiliki administrasi, format nomor NIA, dan penomoran Surat Pengesahan (SP/SK) masing-masing, portal ini menyediakan pemisahan dan filter lengkap untuk keduanya.',
        thumbnail_url: './assets/slide-lakmud.svg',
        is_featured: true,
        status: 'published',
        published_at: '2026-12-06',
        created_by: 'demo-pc'
      },
      {
        id: 2,
        organisasi: 'IPPNU',
        title: 'PC IPPNU Tulungagung Perkuat Literasi & Pendataan Kader Putri di PAC',
        tag: 'PAC',
        author_name: 'Admin PAC Boyolangu',
        editor_name: 'Tim Media PAC Boyolangu',
        photographer_name: 'Rekanita Alya',
        location_name: 'Boyolangu, Tulungagung',
        event_date: '2026-12-04',
        photo_caption: 'Konsolidasi pendataan kader putri IPPNU tingkat Anak Cabang.',
        keywords: 'IPPNU, Kader Putri, PAC Boyolangu',
        summary: 'Optimalisasi database kader putri dan penertiban masa berlaku SP Ranting serta Komisariat se-Tulungagung.',
        content: 'BOYOLANGU — Jajaran pengurus IPPNU terus mengintensifkan pendataan anggota putri melalui sistem NIA otomatis khusus IPPNU serta pelacakan masa khidmat SP di tiap ranting.',
        thumbnail_url: './assets/slide-pac.svg',
        is_featured: false,
        status: 'published',
        published_at: '2026-12-04',
        created_by: 'demo-pac'
      },
      {
        id: 3,
        organisasi: 'IPNU',
        title: 'DKC CBP KPP Tulungagung Gelar Diklat Ekologi & Siaga Bencana Pelajar',
        tag: 'Pengkaderan',
        author_name: 'Komandan DKC CBP',
        editor_name: 'Redaksi LPJ PC Tulungagung',
        photographer_name: 'Tim Media CBP',
        location_name: 'Sendang, Tulungagung',
        event_date: '2026-12-02',
        photo_caption: 'Simulasi tanggap bencana dan penghijauan lereng Wilis oleh kader CBP KPP.',
        keywords: 'CBP, KPP, Ekologi, Tulungagung',
        summary: 'Ratusan kader Corp Brigade Pembangunan dan Korp Pelajar Putri memperkuat kapasitas kepanduan serta bakti lingkungan di kawasan lereng Gunung Wilis.',
        content: 'SENDANG — DKC CBP dan KPP Kabupaten Tulungagung mengadakan pelatihan lapangan terpadu yang memadukan kepemimpinan pelajar, kepedulian ekologi, serta kesiapsiagaan bencana daerah.',
        thumbnail_url: './assets/slide-lakmud.svg',
        is_featured: false,
        status: 'published',
        published_at: '2026-12-02',
        created_by: 'demo-pc'
      }
    ],
    guidelines: [
      { id: 1, organisasi: 'IPNU', title: 'Mars IPNU & PO Administrasi IPNU', category: 'Buku Saku', file_url: '', content_text: 'Wahai pelajar Indonesia\nSiapkanlah barisanmu\nBertekat bulat bersatu\nDi bawah kibaran panji IPNU...' },
      { id: 2, organisasi: 'IPPNU', title: 'Mars IPPNU & Pedoman Administrasi IPPNU', category: 'Buku Saku', file_url: '', content_text: 'Sirnalah gelap terbitlah terang\nMentari timur sudah bercahya\nAyunkan langkah pukul genderang...' },
      { id: 3, organisasi: 'IPNU & IPPNU', title: 'Ya Lal Wathon', category: 'Buku Saku', file_url: '', content_text: 'Ya Lal Wathon Ya Lal Wathon Ya Lal Wathon\nHubbul Wathon minal Iman...' },
      { id: 4, organisasi: 'IPNU & IPPNU', title: 'Format Berbeda Pengajuan SP/SK IPNU & IPPNU', category: 'Template Surat', file_url: '', content_text: 'Template berkas pengajuan Surat Pengesahan (SP) terpisah untuk IPNU (Kode A.I/73.54) dan IPPNU (Kode A.II/74.55).' }
    ],
    kaders: [
      { id: 1, organisasi: 'IPNU', tingkatan: 'PAC', nia: '13.04.02.26.01928', nik: '3504011205060001', username: 'fauzi_ipnu', password: '123', full_name: 'Ahmad Fauzi', gender: 'L', wilayah_id: 3, pac_name: 'PAC Boyolangu', pr_pk_name: 'PR Beji', jenjang_terakhir: 'Lakmud', phone_wa: '081234567890', shirt_size: 'L', health_notes: '-', photo_url: '', status_anggota: 'aktif', created_at: '2026-01-10' },
      { id: 2, organisasi: 'IPPNU', tingkatan: 'Ranting', nia: '35.04.11.26.02011', nik: '3504114508070002', username: 'nabila_ippnu', password: '123', full_name: 'Nabila Azzahra', gender: 'P', wilayah_id: 12, pac_name: 'PAC Ngunut', pr_pk_name: 'PR Sumberingin', jenjang_terakhir: 'Makesta', phone_wa: '085612349988', shirt_size: 'M', health_notes: '-', photo_url: '', status_anggota: 'aktif', created_at: '2026-02-14' },
      { id: 3, organisasi: 'IPPNU', tingkatan: 'Komisariat', nia: '35.04.03.26.02114', nik: '3504035102080003', username: 'siti_ippnu', password: '123', full_name: 'Siti Aminah', gender: 'P', wilayah_id: 4, pac_name: 'PAC Kedungwaru', pr_pk_name: 'PK MAN 2 Tulungagung', jenjang_terakhir: 'Makesta', phone_wa: '085712341122', shirt_size: 'M', health_notes: 'Maag ringan', photo_url: '', status_anggota: 'aktif', created_at: '2026-03-02' },
      { id: 4, organisasi: 'IPNU', tingkatan: 'Ranting', nia: '13.04.02.26.01955', nik: '3504021904070004', username: 'bagus_byl', password: '123', full_name: 'Bagus Setiawan', gender: 'L', wilayah_id: 3, pac_name: 'PAC Boyolangu', pr_pk_name: 'PR Moyoketen', jenjang_terakhir: 'Makesta', phone_wa: '085211223344', shirt_size: 'L', health_notes: '-', photo_url: '', status_anggota: 'non_aktif', created_at: '2026-04-05' }
    ],
    registrations: [
      {
        id: 1,
        event_id: 1,
        organisasi: 'IPNU',
        nia: '13.04.02.26.01928',
        full_name: 'Ahmad Fauzi',
        pac_name: 'PAC Boyolangu',
        pr_pk_name: 'PR Beji',
        phone_wa: '081234567890',
        extra_answers: { shirt_size: 'L', health_notes: '-' },
        order_id: 'NU-TA-100001',
        payment_method: 'transfer_bank',
        payment_status: 'paid',
        status_note: 'Pembayaran lunas & diverifikasi panitia.',
        gross_amount: 50000,
        verification_status: 'verified',
        ticket_qr_code: 'TKT-9018A',
        attended_at: '2026-12-22T08:15:00Z',
        attendance_sessions: [
          { session: 'Registrasi Awal', time: '2026-12-22T08:15:00Z' },
          { session: 'Materi 1 (Aswaja)', time: '2026-12-22T10:05:00Z' }
        ],
        graduation_status: 'lulus',
        eval_note: 'Aktif & Lulus Terbaik',
        is_graduated: true,
        certificate_code: 'SERT-PC/LKM26/IPNU/2026/0084',
        events: { title: 'LAKMUD PC IPNU IPPNU Tulungagung 2026', start_date: '2026-12-22', kode_event: 'LKM26' }
      },
      {
        id: 2,
        event_id: 1,
        organisasi: 'IPPNU',
        nia: '35.04.11.26.02011',
        full_name: 'Nabila Azzahra',
        pac_name: 'PAC Ngunut',
        pr_pk_name: 'PR Sumberingin',
        phone_wa: '085612349988',
        extra_answers: { shirt_size: 'M', health_notes: '-' },
        order_id: 'NU-TA-100002',
        payment_method: 'qris_manual',
        payment_status: 'paid',
        status_note: 'Pembayaran via QR manual terverifikasi.',
        gross_amount: 50000,
        verification_status: 'verified',
        ticket_qr_code: 'TKT-7742B',
        attended_at: '2026-12-22T08:22:00Z',
        attendance_sessions: [
          { session: 'Registrasi Awal', time: '2026-12-22T08:22:00Z' }
        ],
        graduation_status: 'belum',
        eval_note: '',
        is_graduated: false,
        certificate_code: null,
        events: { title: 'LAKMUD PC IPNU IPPNU Tulungagung 2026', start_date: '2026-12-22', kode_event: 'LKM26' }
      },
      {
        id: 3,
        event_id: 1,
        organisasi: 'IPNU',
        nia: '13.04.03.26.01999',
        full_name: 'M. Rizky Pratama',
        pac_name: 'PAC Kedungwaru',
        pr_pk_name: 'PR Plosokandang',
        phone_wa: '085800112233',
        extra_answers: { shirt_size: 'XL', health_notes: '-' },
        order_id: 'NU-TA-100003',
        payment_method: 'transfer_bank',
        payment_status: 'pending_review',
        status_note: 'Bukti transfer sedang dicek oleh Admin Event.',
        gross_amount: 50000,
        verification_status: 'pending',
        ticket_qr_code: 'TKT-3319C',
        attended_at: null,
        attendance_sessions: [],
        graduation_status: 'belum',
        eval_note: '',
        is_graduated: false,
        certificate_code: null,
        events: { title: 'LAKMUD PC IPNU IPPNU Tulungagung 2026', start_date: '2026-12-22', kode_event: 'LKM26' }
      }
    ],
    custom_modules: [
      {
        id: 1,
        title: 'Info Beasiswa & Karir Pelajar',
        subtitle: 'Panduan beasiswa KIP-K, santri berprestasi, dan program bimbingan masuk PTN.',
        badge: 'Program Pelajar',
        module_type: 'page',
        placement: 'home_section',
        target_url: '',
        content_body: 'Program Pendampingan Beasiswa PC IPNU IPPNU Tulungagung\n\n## Jalur Beasiswa Terbuka\n- Beasiswa Santri Berprestasi (PBSB Kemenag)\n- Beasiswa KIP Kuliah Jalur Organisasi Pelajar\n- Klinik Tryout & Konsultasi Kampus Bersama Alumni IPNU-IPPNU',
        sort_order: 1,
        is_active: true
      }
    ],
    aspirations: [
      { id: 1, organisasi: 'IPNU', sender_name: 'Rekan Dimas', pac_name: 'PAC Sumbergempol', phone_wa: '085233445566', category: 'Pendampingan PK', message: 'Mohon pendampingan pendirian Komisariat baru di SMK wilayah Sumbergempol.', status: 'baru', created_at: '2026-12-07' }
    ],
    admin_submissions: [
      { id: 1, organisasi: 'IPNU', wilayah_id: 3, wilayah_name: 'PAC Boyolangu', submission_type: 'Pengesahan SK/SP', title: 'Pengajuan SP PR IPNU Beji 2026-2028', nomor_sk_sp: 'SP/043/PC/A.I/73.54/XII/2026', drive_url: 'https://drive.google.com', notes: 'Berita acara rapat anggota IPNU lengkap.', status: 'diajukan', admin_reply: 'Berkas telah diterima sekretariat, menunggu jadwal rapat harian PC.', created_at: '2026-12-08' },
      { id: 2, organisasi: 'IPPNU', wilayah_id: 3, wilayah_name: 'PAC Boyolangu', submission_type: 'Pengesahan SK/SP', title: 'Pengajuan SP PR IPPNU Beji 2026-2028', nomor_sk_sp: 'SP/039/PC/A.II/74.55/XII/2026', drive_url: 'https://drive.google.com', notes: 'Berita acara rapat anggota IPPNU lengkap.', status: 'diproses', admin_reply: 'Sedang proses penandatanganan Ketua & Sekretaris PC IPPNU.', created_at: '2026-12-08' }
    ],
    notifications: [
      { id: 1, created_at: '2026-12-10 09:15 WIB', target_role: 'kader', target_key: '13.04.02.26.01928', title: 'Pembayaran LAKMUD Terverifikasi', message: 'Transaksi Rp 50.000 telah divalidasi panitia. Anda resmi terdaftar & E-Sertifikat sudah terbit.', status: 'success', is_read: false },
      { id: 2, created_at: '2026-12-09 14:40 WIB', target_role: 'admin_pac', target_key: 'PAC Boyolangu', title: 'Update Status SP PR IPPNU Beji', message: 'Status diperbarui menjadi DIPROSES: Sedang proses penandatanganan PC IPPNU.', status: 'info', is_read: false },
      { id: 3, created_at: '2026-12-08 19:20 WIB', target_role: 'admin_event', target_key: 'demo-ev', title: 'Event LAKMUD 2026 Disetujui Admin PC', message: 'Event Anda telah di-ACC oleh Admin Utama PC dan tayang di dashboard utama.', status: 'success', is_read: false }
    ],
    org_profile: {
      periode: 'Masa Khidmat 2026 – 2028',
      tagline: 'Belajar, Berjuang, Bertakwa — Pelajar NU Tulungagung Berdaya & Adaptif',
      about: 'Pimpinan Cabang Ikatan Pelajar Nahdlatul Ulama (IPNU) dan Ikatan Pelajar Putri Nahdlatul Ulama (IPPNU) Kabupaten Tulungagung adalah organisasi kaderisasi pelajar di bawah naungan Nahdlatul Ulama yang mengoordinasikan 19 Pimpinan Anak Cabang (PAC), Ranting (PR), dan Komisariat (PK) se-Kabupaten Tulungagung.',
      visi: 'Terwujudnya pelajar Nahdlatul Ulama Kabupaten Tulungagung yang bertakwa, berilmu amaliah, berkarakter Aswaja an-Nahdliyah, serta unggul dalam kepemimpinan, literasi digital, dan pengabdian masyarakat.',
      misi: [
        'Menguatkan sistem kaderisasi berjenjang (Makesta, Lakmud, Lakut, Diklatama) yang terukur dan terdata secara digital di seluruh PAC.',
        'Mengembangkan potensi pelajar di luar pengkaderan formal melalui bidang media & jurnalistik, olahraga, seni budaya, dakwah, dan kewirausahaan.',
        'Mewujudkan tata kelola administrasi organisasi (NIA, SK/SP, surat-menyurat, dan aset data) yang tertib, transparan, dan terintegrasi.',
        'Memperluas jaringan Komisariat (PK) di sekolah, madrasah, pesantren, dan Ranting (PR) hingga tingkat desa.'
      ]
    },
    org_departments: [
      { id: 1, short: 'Pengurus Harian', name: 'Pengurus Harian (PH)', org: 'IPNU & IPPNU', desc: 'Koordinasi kebijakan strategis, kepemimpinan cabang, kesekretariatan, dan kebendaharaan.', members: ['Ketua PC IPNU: Rekan M. Rizal F.', 'Ketua PC IPPNU: Rekanita Zahra N.', 'Sekretaris PC IPNU: Rekan Ahmad N.', 'Sekretaris PC IPPNU: Rekanita Dewi K.', 'Bendahara PC: Rekanita Putri A.'] },
      { id: 2, short: 'Dept. Organisasi', name: 'Departemen Pengembangan Organisasi', org: 'IPNU & IPPNU', desc: 'Penertiban administrasi SP/SK, akreditasi PAC/PR/PK, dan pendampingan wilayah non-aktif.', members: ['Koordinator IPNU: Rekan Fajar H.', 'Koordinator IPPNU: Rekanita Laila M.', 'Anggota: Rekan Dimas P., Rekanita Nisa R.'] },
      { id: 3, short: 'Dept. Kaderisasi', name: 'Departemen Kaderisasi', org: 'IPNU & IPPNU', desc: 'Merancang kurikulum Makesta, Lakmud, Lakut, serta pendampingan pasca-kaderisasi.', members: ['Koordinator IPNU: Rekan Arifin S.', 'Koordinator IPPNU: Rekanita Hanifah A.', 'Tim Instruktur Cabang'] },
      { id: 4, short: 'Jaringan Sekolah', name: 'Dept. Jaringan Sekolah & Pesantren', org: 'IPNU & IPPNU', desc: 'Pendirian dan pendampingan Pimpinan Komisariat (PK) di SMP/MTs, SMA/MA/SMK, dan pondok pesantren.', members: ['Koordinator IPNU: Rekan Irfan K.', 'Koordinator IPPNU: Rekanita Rahma S.'] },
      { id: 5, short: 'Dept. Dakwah', name: 'Departemen Dakwah & Sosial', org: 'IPNU & IPPNU', desc: 'Kajian Aswaja, peringatan hari besar Islam (PHBI), serta aksi sosial dan kepedulian masyarakat.', members: ['Koordinator IPNU: Rekan Wahyu T.', 'Koordinator IPPNU: Rekanita Aulia F.'] },
      { id: 6, short: 'Olahraga & Seni', name: 'Dept. Olahraga, Seni & Budaya', org: 'IPNU & IPPNU', desc: 'Menggelar turnamen olahraga pelajar, festival seni Islami, sholawat, dan ekspresi budaya.', members: ['Koordinator IPNU: Rekan Bayu A.', 'Koordinator IPPNU: Rekanita Sinta D.'] },
      { id: 7, short: 'CBP & KPP', name: 'DKC CBP & KPP Tulungagung', org: 'IPNU & IPPNU', desc: 'Lembaga semi-otonom kepanduan, ekologi, kedisiplinan, dan tanggap bencana pelajar NU.', members: ['Komandan CBP: Rekan Hendra W.', 'Komandan KPP: Rekanita Mei L.'] },
      { id: 8, short: 'LPJ & Media', name: 'Lembaga Pers & Jurnalistik (LPJ)', org: 'IPNU & IPPNU', desc: 'Produksi berita portal, desain publikasi, dokumentasi, dan literasi media digital pelajar.', members: ['Direktur LPJ: Rekan Farhan R.', 'Pemimpin Redaksi: Rekanita Nadia P.'] }
    ],
    org_topology: [
      { id: 1, org: 'IPNU', level: 'Pelindung', title: 'PCNU Kabupaten Tulungagung', holder: 'Rais Syuriyah & Ketua Tanfidziyah', parent: '' },
      { id: 2, org: 'IPNU', level: 'Pembina', title: 'Majelis Alumni & Pembina', holder: 'Dewan Pembina PC IPNU Tulungagung', parent: 'Pelindung' },
      { id: 3, org: 'IPNU', level: 'Ketua', title: 'Ketua Umum PC IPNU', holder: 'Rekan M. Rizal Fauzi', parent: 'Pembina' },
      { id: 4, org: 'IPNU', level: 'Harian', title: 'Sekretaris Cabang', holder: 'Rekan Ahmad Nabil', parent: 'Ketua' },
      { id: 5, org: 'IPNU', level: 'Harian', title: 'Bendahara Cabang', holder: 'Rekan Ilham Pratama', parent: 'Ketua' },
      { id: 6, org: 'IPNU', level: 'Departemen', title: 'Dept. Organisasi & Kaderisasi', holder: 'Rekan Fajar H. & Arifin S.', parent: 'Ketua' },
      { id: 7, org: 'IPNU', level: 'Lembaga', title: 'DKC CBP & LPJ IPNU', holder: 'Rekan Hendra W. & Farhan R.', parent: 'Ketua' },
      { id: 8, org: 'IPPNU', level: 'Pelindung', title: 'PCNU Kabupaten Tulungagung', holder: 'Rais Syuriyah & Ketua Tanfidziyah', parent: '' },
      { id: 9, org: 'IPPNU', level: 'Pembina', title: 'Majelis Pembina IPPNU', holder: 'Dewan Pembina PC IPPNU Tulungagung', parent: 'Pelindung' },
      { id: 10, org: 'IPPNU', level: 'Ketua', title: 'Ketua Umum PC IPPNU', holder: 'Rekanita Zahra Nabila', parent: 'Pembina' },
      { id: 11, org: 'IPPNU', level: 'Harian', title: 'Sekretaris Cabang', holder: 'Rekanita Dewi Kartika', parent: 'Ketua' },
      { id: 12, org: 'IPPNU', level: 'Harian', title: 'Bendahara Cabang', holder: 'Rekanita Putri Ayuningtyas', parent: 'Ketua' },
      { id: 13, org: 'IPPNU', level: 'Departemen', title: 'Dept. Organisasi & Kaderisasi', holder: 'Rekanita Laila M. & Hanifah A.', parent: 'Ketua' },
      { id: 14, org: 'IPPNU', level: 'Lembaga', title: 'DKC KPP & LPJ IPPNU', holder: 'Rekanita Mei L. & Nadia P.', parent: 'Ketua' }
    ],
    nupedia: [
      {
        id: 1,
        title: 'Sejarah Lahirnya Nahdlatul Ulama (1926)',
        subtitle: 'Dari Komite Hijaz hingga Jam’iyah Diniyah Ijtima’iyah terbesar',
        category: 'Sejarah NU',
        doc_type: 'Buku Ringkas',
        author: 'Tim Litbang PC IPNU IPPNU Tulungagung',
        year: '2026',
        cover_color: 'emerald',
        cover_url: '',
        summary: 'Mengulas latar belakang berdirinya NU pada 16 Rajab 1344 H / 31 Januari 1926 di Surabaya oleh para ulama pesantren dipimpin Hadratussyaikh KH. Hasyim Asy’ari.',
        content: '## Latar Belakang Kelahiran\nNahdlatul Ulama (NU) lahir pada **16 Rajab 1344 H** bertepatan dengan **31 Januari 1926 M** di Kampung Kertopaten, Surabaya. Kelahirannya didorong oleh semangat menjaga tradisi keislaman *Ahlussunnah wal Jama’ah* bermadzhab empat serta semangat kebangsaan melawan kolonialisme.\n\n## Peran Komite Hijaz\nSebelum resmi berdiri, KH. Abdul Wahab Chasbullah bersama KH. Bisri Syansuri dan para kiai membentuk **Komite Hijaz** untuk mengirim delegasi ke Makkah guna memperjuangkan kebebasan bermadzhab dan pelestarian situs sejarah Islam.\n\n> "NU adalah jam’iyah diniyah ijtima’iyah yang berkhidmat menjaga agama dan merawat keutuhan Negara Kesatuan Republik Indonesia."\n\n## Para Pendiri & Cikal Bakal\n- **Nahdlatul Wathan (1916):** Kebangkitan tanah air di bidang pendidikan.\n- **Taswirul Afkar (1918):** Forum diskusi intelektual dan keagamaan.\n- **Nahdlatut Tujjar (1918):** Gerakan kemandirian ekonomi umat.\n- **Hadratussyaikh KH. Hasyim Asy’ari:** Rais Akbar pertama dan perumus *Qanun Asasi NU*.',
        reference_url: '',
        status: 'published',
        is_featured: true,
        read_count: 142,
        updated_at: '2026-12-18'
      },
      {
        id: 2,
        title: 'Sejarah & Khittah Perjuangan IPNU (1954)',
        subtitle: 'Jejak lahirnya wadah pelajar putra Nahdlatul Ulama di Semarang',
        category: 'Ke-IPNU-an',
        doc_type: 'Modul',
        author: 'Departemen Kaderisasi PC IPNU',
        year: '2026',
        cover_color: 'indigo',
        cover_url: '',
        summary: 'Perjalanan berdirinya Ikatan Pelajar Nahdlatul Ulama pada 24 Februari 1954 / 20 Jumadil Akhir 1373 H dalam Konferensi Besar LP Ma’arif NU di Semarang.',
        content: '## Kelahiran IPNU\n**Ikatan Pelajar Nahdlatul Ulama (IPNU)** resmi didirikan pada **20 Jumadil Akhir 1373 H / 24 Februari 1954 M** di Semarang, bertepatan dengan Konferensi Besar Lembaga Pendidikan Ma’arif NU. Ketua Umum pertama yang terpilih adalah **Prof. Dr. KH. Moh. Tolchah Mansoer**.\n\n## Semboyan & Trilogi Kader\n- **Belajar:** Menuntut ilmu agama dan ilmu pengetahuan modern sepanjang hayat.\n- **Berjuang:** Berkhidmat memperjuangkan nilai-nilai Aswaja dan kepentingan umat.\n- **Bertaqwa:** Menjadikan akhlakul karimah dan ketakwaan kepada Allah SWT sebagai fondasi utama.\n\n## Jenjang Kaderisasi Formal\n- **MAKESTA** (Masa Kesetiaan Anggota) — gerbang awal menjadi anggota.\n- **LAKMUD** (Latihan Kader Muda) — penguatan kepemimpinan & manajemen organisasi.\n- **LAKUT** (Latihan Kader Utama) — pematangan pemikiran strategis tingkat cabang/wilayah.',
        reference_url: '',
        status: 'published',
        is_featured: false,
        read_count: 118,
        updated_at: '2026-12-18'
      },
      {
        id: 3,
        title: 'Sejarah & Peran Strategis IPPNU (1955)',
        subtitle: 'Semangat pelajar putri NU menuju kemandirian dan kecendekiaan',
        category: 'Ke-IPPNU-an',
        doc_type: 'Modul',
        author: 'Departemen Kaderisasi PC IPPNU',
        year: '2026',
        cover_color: 'teal',
        cover_url: '',
        summary: 'Mengenal kelahiran IPPNU pada 2 Maret 1955 / 8 Rajab 1374 H di Malang dengan ketua pertama Nyai Hj. Umroh Mahfudzoh, serta perannya di era modern.',
        content: '## Awal Berdirinya IPPNU\n**Ikatan Pelajar Putri Nahdlatul Ulama (IPPNU)** lahir pada **8 Rajab 1374 H / 2 Maret 1955 M** di Malang, Jawa Timur. Tokoh sentral pendirian sekaligus Ketua Umum pertama IPPNU adalah **Hj. Umroh Mahfudzoh**.\n\n## Peran Pelajar Putri NU\nIPPNU hadir agar pelajar putri pesantren, madrasah, dan sekolah umum memiliki ruang aktualisasi diri yang aman, intelektual, dan berakar pada nilai Aswaja.\n\n- Penguatan kepemimpinan perempuan muda NU.\n- Literasi pendidikan, kesehatan remaja, dan kewirausahaan.\n- Gerakan kepanduan melalui **Korps Pelajar Putri (KPP)**.',
        reference_url: '',
        status: 'published',
        is_featured: false,
        read_count: 109,
        updated_at: '2026-12-18'
      },
      {
        id: 4,
        title: 'Ahlussunnah wal Jama’ah An-Nahdliyah',
        subtitle: 'Empat pilar sikap kemasyarakatan: Tawasuth, Tawazun, Tasamuh, I’tidal',
        category: 'Aswaja',
        doc_type: 'Buku Ringkas',
        author: 'Dept. Dakwah & Kajian Aswaja',
        year: '2026',
        cover_color: 'navy',
        cover_url: '',
        summary: 'Ringkasan mudah dipahami mengenai manhaj Aswaja An-Nahdliyah dalam bidang akidah, fikih, tasawuf, serta prinsip moderasi beragama di Indonesia.',
        content: '## Tiga Pilar Keilmuan Aswaja NU\n- **Akidah:** Mengikuti Imam Abu Hasan Al-Asy’ari dan Imam Abu Mansur Al-Maturidi.\n- **Fikih:** Mengikuti salah satu dari empat madzhab (*Hanafi, Maliki, Syafi’i, Hanbali*).\n- **Tasawuf:** Mengikuti Imam Al-Junaid Al-Baghdadi dan Imam Al-Ghazali.\n\n## Empat Sikap Kemasyarakatan\n- **Tawasuth (Moderat):** Mengambil jalan tengah, tidak ekstrem kanan maupun kiri.\n- **Tawazun (Seimbang):** Menyelaraskan urusan duniawi dan ukhrawi, dalil naqli dan aqli.\n- **Tasamuh (Toleran):** Menghargai perbedaan pandangan dalam koridor persaudaraan (*Ukhuwah Islamiyah, Wathaniyah, Basyariyah*).\n- **I’tidal (Tegak Lurus/Adil):** Konsisten membela kebenaran dan keadilan.',
        reference_url: '',
        status: 'published',
        is_featured: false,
        read_count: 95,
        updated_at: '2026-12-18'
      },
      {
        id: 5,
        title: 'Tradisi Amaliyah Pelajar NU Sehari-hari',
        subtitle: 'Dalil singkat & makna Tahlilan, Yasinan, Shalawat, dan Ziarah Kubur',
        category: 'Amaliyah',
        doc_type: 'Artikel',
        author: 'Lembaga Pers & Jurnalistik (LPJ)',
        year: '2026',
        cover_color: 'amber',
        cover_url: '',
        summary: 'Panduan ringkas bagi pelajar NU agar memahami makna ruhani dan dasar tradisi amaliyah nahdliyah yang hidup di masyarakat Tulungagung.',
        content: '## Mengapa Amaliyah Perlu Dipahami?\nTradisi amaliyah NU bukan sekadar kebiasaan turun-temurun, melainkan rangkaian dzikir, doa, dan shalawat yang bersumber dari Al-Qur’an, Hadits, serta ijtihad ulama salaf.\n\n- **Tahlil & Yasin:** Membaca ayat Al-Qur’an, kalimat thayyibah, dan menghadiahkan doa bagi ahli kubur serta kaum muslimin.\n- **Shalawat (Diba’, Barzanji, Simtudduror):** Ekspresi cinta (*mahabbah*) kepada Nabi Muhammad SAW.\n- **Ziarah Kubur:** Mengingat akhirat dan meneladani perjuangan para ulama/auliya.\n- **Bahtsul Masail:** Tradisi musyawarah ilmiah pelajar & santri memecahkan persoalan kekinian berdasarkan kitab kuning.',
        reference_url: '',
        status: 'published',
        is_featured: false,
        read_count: 84,
        updated_at: '2026-12-18'
      },
      {
        id: 6,
        title: 'Mengenal PD/PRT & Hierarki Administrasi',
        subtitle: 'Panduan tertib struktur PP, PW, PC, PAC, PR, hingga PK',
        category: 'Keorganisasian',
        doc_type: 'Panduan',
        author: 'Kesekretariatan PC Tulungagung',
        year: '2026',
        cover_color: 'rose',
        cover_url: '',
        summary: 'Penjelasan singkat tingkatan kepengurusan, masa khidmat, perbedaan format SP/SK IPNU dan IPPNU, serta alur pengajuan surat pengesahan.',
        content: '## Tingkatan Kepengurusan\n- **PP** (Pimpinan Pusat) — tingkat nasional.\n- **PW** (Pimpinan Wilayah) — tingkat provinsi.\n- **PC** (Pimpinan Cabang) — tingkat kabupaten/kota (masa khidmat 2 tahun).\n- **PAC** (Pimpinan Anak Cabang) — tingkat kecamatan (masa khidmat 2 tahun).\n- **PR** (Pimpinan Ranting) — tingkat desa/kelurahan.\n- **PK** (Pimpinan Komisariat) — tingkat sekolah, madrasah, atau pondok pesantren.\n\n## Tertib Administrasi Digital\nMelalui portal ini, setiap PAC dapat mengajukan Surat Pengesahan (SP) dengan melampirkan tautan berkas Google Drive, memantau status secara langsung, serta memastikan periode aktif SK tercatat rapi.',
        reference_url: '',
        status: 'published',
        is_featured: false,
        read_count: 76,
        updated_at: '2026-12-18'
      }
    ],
    quiz_questions: [
      {
        id: 1, paket: 'Sejarah NU',
        question: 'Kapan Nahdlatul Ulama (NU) resmi didirikan di Surabaya?',
        options: ['31 Januari 1926 / 16 Rajab 1344 H', '24 Februari 1954 / 20 Jumadil Akhir 1373 H', '17 Agustus 1945 / 9 Ramadhan 1364 H', '2 Maret 1955 / 8 Rajab 1374 H'],
        answer: 0,
        explanation: 'NU didirikan pada 16 Rajab 1344 H bertepatan 31 Januari 1926 M di Kampung Kertopaten, Surabaya oleh para ulama pesantren dipimpin Hadratussyaikh KH. Hasyim Asy’ari.'
      },
      {
        id: 2, paket: 'Ke-IPNU-an',
        question: 'Siapakah Ketua Umum pertama Ikatan Pelajar Nahdlatul Ulama (IPNU) saat berdiri tahun 1954 di Semarang?',
        options: ['KH. Abdul Wahab Chasbullah', 'Prof. Dr. KH. Moh. Tolchah Mansoer', 'KH. Idham Chalid', 'KH. Bisri Syansuri'],
        answer: 1,
        explanation: 'Prof. Dr. KH. Moh. Tolchah Mansoer terpilih sebagai Ketua Umum pertama Pimpinan Pusat IPNU saat Konferensi Besar LP Ma’arif NU di Semarang pada 24 Februari 1954.'
      },
      {
        id: 3, paket: 'Ke-IPPNU-an',
        question: 'Kapan dan di mana Ikatan Pelajar Putri Nahdlatul Ulama (IPPNU) resmi didirikan?',
        options: ['24 Februari 1954 di Semarang', '2 Maret 1955 di Malang', '31 Januari 1926 di Surabaya', '22 Oktober 1945 di Jombang'],
        answer: 1,
        explanation: 'IPPNU lahir pada 8 Rajab 1374 H / 2 Maret 1955 M di Malang, Jawa Timur dengan Ketua Umum pertama Hj. Umroh Mahfudzoh.'
      },
      {
        id: 4, paket: 'Dasar Makesta',
        question: 'Apa trilogi semboyan perjuangan kader IPNU dan IPPNU?',
        options: ['Beriman, Bekerja, Berjaya', 'Belajar, Berjuang, Bertaqwa', 'Cerdas, Tangkas, Mandiri', 'Santri, Pelajar, Pemimpin'],
        answer: 1,
        explanation: 'Trilogi kader IPNU IPPNU adalah Belajar, Berjuang, dan Bertaqwa — memadukan keilmuan, pengabdian sosial, dan ketakwaan.'
      },
      {
        id: 5, paket: 'Aswaja',
        question: 'Dalam bidang akidah, Ahlussunnah wal Jama’ah An-Nahdliyah mengikuti manhaj ulama siapa?',
        options: ['Imam Syafi’i & Imam Malik', 'Imam Abu Hasan Al-Asy’ari & Imam Abu Mansur Al-Maturidi', 'Imam Al-Ghazali & Imam Al-Junaid', 'Imam Hanafi & Imam Hanbali'],
        answer: 1,
        explanation: 'Aswaja NU mengikuti Imam Abu Hasan Al-Asy’ari & Imam Abu Mansur Al-Maturidi dalam Akidah, empat madzhab dalam Fikih, serta Imam Al-Junaid & Imam Al-Ghazali dalam Tasawuf.'
      },
      {
        id: 6, paket: 'Aswaja',
        question: 'Sikap moderat atau mengambil jalan tengah dalam prinsip kemasyarakatan NU disebut?',
        options: ['Tasamuh', 'Tawasuth', 'Tawazun', 'I’tidal'],
        answer: 1,
        explanation: 'Tawasuth artinya moderat (jalan tengah), Tawazun (seimbang), Tasamuh (toleran), dan I’tidal (tegak lurus/adil).'
      },
      {
        id: 7, paket: 'Keorganisasian',
        question: 'Urutan jenjang kaderisasi formal berjenjang di IPNU IPPNU yang benar adalah...',
        options: ['Lakmud → Makesta → Lakut', 'Makesta → Lakmud → Lakut', 'Diklatama → Makesta → Lakmud', 'Makesta → Lakut → Lakmud'],
        answer: 1,
        explanation: 'Jenjang pengkaderan formal berurutan: MAKESTA (dasar), LAKMUD (menengah), lalu LAKUT (utama).'
      },
      {
        id: 8, paket: 'Keorganisasian',
        question: 'Tingkatan kepengurusan IPNU IPPNU di tingkat sekolah, madrasah, atau pondok pesantren disebut...',
        options: ['Pimpinan Ranting (PR)', 'Pimpinan Anak Cabang (PAC)', 'Pimpinan Komisariat (PK)', 'Pimpinan Cabang (PC)'],
        answer: 2,
        explanation: 'Pimpinan Komisariat (PK) berada di lingkungan lembaga pendidikan (sekolah/madrasah/pesantren), sedangkan PR berada di tingkat desa/kelurahan.'
      },
      {
        id: 9, paket: 'Keorganisasian',
        question: 'Lembaga semi-otonom kepanduan, lingkungan hidup, dan siaga bencana di IPNU dan IPPNU bernama...',
        options: ['LPJ & Litbang', 'CBP & KPP', 'Banser & Fatayat', 'Pagar Nusa & IPNU'],
        answer: 1,
        explanation: 'CBP (Corp Brigade Pembangunan) untuk IPNU dan KPP (Korp Pelajar Putri) untuk IPPNU.'
      },
      {
        id: 10, paket: 'Sejarah NU',
        question: 'Syair kebangsaan "Ya Lal Wathon" yang biasa dinyanyikan pelajar NU diciptakan oleh...',
        options: ['KH. Hasyim Asy’ari', 'KH. Abdul Wahab Chasbullah', 'KH. Bisri Mustofa', 'KH. Abdurrahman Wahid'],
        answer: 1,
        explanation: 'Syair Ya Lal Wathon (Hubbul Wathon Minal Iman) digubah oleh KH. Abdul Wahab Chasbullah pada tahun 1916 untuk membangkitkan cinta tanah air.'
      },
      {
        id: 11, paket: 'Sejarah NU',
        question: 'Resolusi Jihad NU yang memicu semangat pertempuran 10 November di Surabaya dicetuskan pada tanggal...',
        options: ['17 Agustus 1945', '22 Oktober 1945', '10 November 1945', '31 Januari 1926'],
        answer: 1,
        explanation: 'Resolusi Jihad dicetuskan oleh Hadratussyaikh KH. Hasyim Asy’ari pada 22 Oktober 1945 di Surabaya, yang kini diperingati sebagai Hari Santri Nasional.'
      },
      {
        id: 12, paket: 'Sejarah NU',
        question: 'Komite yang dibentuk para kiai sebelum NU berdiri untuk memperjuangkan kebebasan bermadzhab di Makkah adalah...',
        options: ['Komite Nasional', 'Komite Hijaz', 'Komite Pesantren', 'Komite Ma’arif'],
        answer: 1,
        explanation: 'Komite Hijaz dibentuk pada 1926 atas gagasan KH. Abdul Wahab Chasbullah untuk mengirim utusan kepada Raja Ibnu Saud di Hijaz.'
      },
      {
        id: 13, paket: 'Aswaja',
        question: 'Dalam bidang tasawuf, Aswaja An-Nahdliyah merujuk pada dua imam besar yaitu...',
        options: ['Imam Syafi’i & Imam Hanafi', 'Imam Al-Junaid Al-Baghdadi & Imam Al-Ghazali', 'Imam Bukhari & Imam Muslim', 'Imam Asy’ari & Imam Maturidi'],
        answer: 1,
        explanation: 'Imam Al-Junaid Al-Baghdadi dan Hujjatul Islam Imam Abu Hamid Al-Ghazali adalah rujukan utama tasawuf akhlaqi dalam tradisi NU.'
      },
      {
        id: 14, paket: 'Aswaja',
        question: 'Prinsip saling menghormati perbedaan pendapat, budaya, dan keyakinan dalam Aswaja NU disebut...',
        options: ['Tasamuh', 'Tawasuth', 'Tawazun', 'Amar Ma’ruf'],
        answer: 0,
        explanation: 'Tasamuh berarti sikap toleran terhadap perbedaan dalam kehidupan beragama dan bermasyarakat.'
      },
      {
        id: 15, paket: 'Aswaja',
        question: 'Konsep persaudaraan sesama warga bangsa dalam gagasan KH. Achmad Siddiq disebut...',
        options: ['Ukhuwah Islamiyah', 'Ukhuwah Wathaniyah', 'Ukhuwah Basyariyah', 'Ukhuwah Nahdliyah'],
        answer: 1,
        explanation: 'Trilogi Ukhuwah NU meliputi Ukhuwah Islamiyah (sesama muslim), Ukhuwah Wathaniyah (sesama anak bangsa), dan Ukhuwah Basyariyah (sesama umat manusia).'
      },
      {
        id: 16, paket: 'Ke-IPNU-an',
        question: 'Lambang IPNU berbentuk bulat dengan warna dasar hijau, memiliki bintang sembilan dan kitab serta pena. Berapa jumlah bulu pada pena di lambang IPNU?',
        options: ['2 helai', '3 helai', '5 helai', '9 helai'],
        answer: 0,
        explanation: 'Di lambang IPNU terdapat dua bulu angsa bersilang yang melambangkan perpaduan ilmu agama dan ilmu pengetahuan umum.'
      },
      {
        id: 17, paket: 'Ke-IPPNU-an',
        question: 'Bentuk geometris dasar lambang IPPNU yang melambangkan iman, Islam, dan ihsan adalah...',
        options: ['Lingkaran penuh', 'Segitiga sama sisi', 'Segi lima', 'Bintang delapan'],
        answer: 1,
        explanation: 'Lambang IPPNU berbentuk segitiga sama sisi yang mencerminkan keseimbangan Iman, Islam, dan Ihsan.'
      },
      {
        id: 18, paket: 'Ke-IPPNU-an',
        question: 'Siapakah tokoh pendiri sekaligus Ketua Umum pertama PP IPPNU tahun 1955?',
        options: ['Nyai Hj. Sholichah Wahid Hasyim', 'Nyai Hj. Umroh Mahfudzoh', 'Nyai Hj. Machfudhoh Aly Ubaid', 'Nyai Hj. Sinta Nuriyah'],
        answer: 1,
        explanation: 'Hj. Umroh Mahfudzoh terpilih sebagai Ketua Umum pertama Pimpinan Pusat IPPNU saat Muktamar LP Ma’arif di Malang tahun 1955.'
      },
      {
        id: 19, paket: 'Amaliyah',
        question: 'Tradisi forum musyawarah ilmiah para santri dan pelajar NU untuk menjawab persoalan hukum kontemporer merujuk kitab kuning disebut...',
        options: ['Manaqiban', 'Bahtsul Masail', 'Istighosah', 'Rutinan Diba’'],
        answer: 1,
        explanation: 'Bahtsul Masail adalah mekanisme pengambilan keputusan hukum (istinbath) secara kolektif dalam tradisi keilmuan Nahdlatul Ulama.'
      },
      {
        id: 20, paket: 'Amaliyah',
        question: 'Makna utama ziarah kubur dalam tradisi amaliyah warga Nahdliyin adalah...',
        options: ['Meminta kekayaan kepada penghuni makam', 'Mengingat kematian, mendoakan ahli kubur, dan meneladani ulama', 'Tradisi wisata tahunan semata', 'Menggantikan ibadah wajib'],
        answer: 1,
        explanation: 'Ziarah kubur dianjurkan Rasulullah SAW untuk melembutkan hati, mengingat akhirat, dan mendoakan kaum mukminin yang telah wafat.'
      },
      {
        id: 21, paket: 'Dasar Makesta',
        question: 'Apa kepanjangan dari MAKESTA sebagai gerbang pengkaderan pertama IPNU IPPNU?',
        options: ['Masa Kesetiaan Anggota', 'Masa Kepemimpinan Santri Tulungagung', 'Majelis Kaderisasi Tingkat Awal', 'Masa Kemandirian Pelajar'],
        answer: 0,
        explanation: 'MAKESTA (Masa Kesetiaan Anggota) adalah pelatihan kaderisasi formal tingkat pertama untuk mengesahkan seseorang menjadi anggota IPNU atau IPPNU.'
      },
      {
        id: 22, paket: 'Keorganisasian',
        question: 'Berapa lama masa khidmat kepengurusan Pimpinan Cabang (PC) dan Pimpinan Anak Cabang (PAC) IPNU IPPNU?',
        options: ['1 tahun', '2 tahun', '3 tahun', '5 tahun'],
        answer: 1,
        explanation: 'Sesuai PD/PRT IPNU IPPNU, masa khidmat PC dan PAC berlangsung selama 2 tahun (sedangkan PW 3 tahun dan PP 3 tahun).'
      },
      {
        id: 23, paket: 'Lakmud',
        question: 'Forum permusyawaratan tertinggi di tingkat Pimpinan Cabang (PC) untuk mengevaluasi LPJ dan memilih ketua baru disebut...',
        options: ['Rapat Anggota', 'Konferensi Anak Cabang (Konferancab)', 'Konferensi Cabang (Konfercab)', 'Kongres'],
        answer: 2,
        explanation: 'Konferensi Cabang (Konfercab) adalah forum permusyawaratan tertinggi di tingkat kabupaten/kota (PC).'
      },
      {
        id: 24, paket: 'Lakmud',
        question: 'Pelatihan kaderisasi non-formal IPNU IPPNU khusus untuk mencetak pelatih / instruktur kaderisasi disebut...',
        options: ['DIKLATAMA', 'LATIN & LATPEL', 'MAKESTA', 'RAKERANCAB'],
        answer: 1,
        explanation: 'LATIN (Latihan Instruktur) untuk IPNU dan LATPEL (Latihan Pelatih) untuk IPPNU adalah jenjang pencetakan fasilitator kaderisasi.'
      }
    ],
    quiz_scores: [
      { id: 1, name: 'Ahmad Fauzi', pac: 'PAC Boyolangu', paket: 'Semua Paket', score: 90, correct: 9, total: 10, date: '2026-12-20' },
      { id: 2, name: 'Nabila Azzahra', pac: 'PAC Ngunut', paket: 'Dasar Makesta', score: 100, correct: 3, total: 3, date: '2026-12-21' }
    ],
    pelajar_works: [
      {
        id: 1, title: 'Konveksi Jas & PDL IPNU IPPNU Tulungagung', category: 'UMKM & Produk',
        creator_name: 'Rekan Dimas Pratama', pac_name: 'PAC Boyolangu', organisasi: 'IPNU',
        price_label: 'Mulai Rp 135.000', phone_wa: '081234567890',
        description: 'Jahit jas resmi IPNU/IPPNU, seragam CBP/KPP, dan kaos panitia Makesta/Lakmud dengan bordir komputer presisi.',
        image_url: './assets/slide-lakmud.svg', link_url: '', likes: 24, status: 'approved', created_at: '2026-12-18'
      },
      {
        id: 2, title: 'Jasa Desain Pamflet, Feed IG & Live Streaming Event', category: 'Desain & Media',
        creator_name: 'Studio Pelajar Kreatif', pac_name: 'PAC Kedungwaru', organisasi: 'IPNU & IPPNU',
        price_label: 'Mulai Rp 35.000', phone_wa: '085612349988',
        description: 'Membantu PAC/Ranting membuat poster kegiatan, twibbon, backdrop panggung, hingga dokumentasi aftermovie.',
        image_url: './assets/slide-pac.svg', link_url: '', likes: 19, status: 'approved', created_at: '2026-12-19'
      },
      {
        id: 3, title: 'Kripik Tempe & Snack Box Rapat Pelajar', category: 'Kuliner Kader',
        creator_name: 'Rekanita Siti Aminah', pac_name: 'PAC Ngunut', organisasi: 'IPPNU',
        price_label: 'Rp 10.000 / box', phone_wa: '085712341122',
        description: 'Paket konsumsi snack box ekonomis & higienis khusus kegiatan rapat, seminar, dan pengkaderan di Tulungagung.',
        image_url: './assets/slide-pac.svg', link_url: '', likes: 31, status: 'approved', created_at: '2026-12-20'
      },
      {
        id: 4, title: 'Antologi Esai: Pelajar NU di Era Kecerdasan Buatan', category: 'Karya Tulis & Esai',
        creator_name: 'LPJ PC Tulungagung', pac_name: 'PC Tulungagung', organisasi: 'IPNU & IPPNU',
        price_label: 'Gratis / E-Book', phone_wa: '081200001954',
        description: 'Kumpulan gagasan reflektif kader pelajar Tulungagung tentang etika digital, literasi Aswaja, dan kepemimpinan muda.',
        image_url: './assets/slide-lakmud.svg', link_url: '', likes: 42, status: 'approved', created_at: '2026-12-21'
      }
    ],
    calendar_agendas: [
      { id: 1, title: 'Rapat Koordinasi Pimpinan Cabang & 19 PAC', date: '2026-12-27', org: 'IPNU & IPPNU', category: 'Rapat / Koordinasi', location: 'Gedung PCNU Tulungagung', note: 'Evaluasi akhir tahun & penjadwalan kaderisasi Q1 2027.' },
      { id: 2, title: 'Harlah Nahdlatul Ulama (NU)', date: '2027-01-31', org: 'IPNU & IPPNU', category: 'Hari Besar NU', location: 'Kabupaten Tulungagung', note: 'Istighosah & refleksi Harlah NU.' },
      { id: 3, title: 'Harlah IPNU (24 Februari)', date: '2027-02-24', org: 'IPNU', category: 'Hari Besar NU', location: 'Seluruh PAC/PR/PK', note: 'Peringatan Hari Lahir Ikatan Pelajar Nahdlatul Ulama.' },
      { id: 4, title: 'Harlah IPPNU (2 Maret)', date: '2027-03-02', org: 'IPPNU', category: 'Hari Besar NU', location: 'Seluruh PAC/PR/PK', note: 'Peringatan Hari Lahir Ikatan Pelajar Putri Nahdlatul Ulama.' }
    ],
    users: [
      { id: 'demo-pc', username: 'admin_pc_ipnu', password: '123', full_name: 'Sekretaris PC IPNU Tulungagung', organisasi: 'IPNU', role: 'admin_main', wilayah: { nama: 'PC Tulungagung' }, is_active: true },
      { id: 'demo-pac', username: 'admin_boyolangu', password: '123', full_name: 'Admin PAC Boyolangu', organisasi: 'IPNU & IPPNU', role: 'admin_pac', wilayah_id: 3, wilayah: { nama: 'PAC Boyolangu' }, is_active: true },
      { id: 'demo-ev', username: 'panitia_lakmud26', password: '123', full_name: 'Panitia LAKMUD 2026', organisasi: 'IPNU & IPPNU', role: 'admin_event', assigned_event_id: 1, events: { title: 'LAKMUD PC IPNU IPPNU Tulungagung 2026' }, is_active: true }
    ]
  };
}

/**
 * Migrasi state aman agar update web tidak pernah merusak / menghapus data lama.
 * Hanya mengisi field atau koleksi baru yang belum ada pada data tersimpan.
 */
export function migrateAndMergeState(saved) {
  const base = createInitialState();
  if (!saved || typeof saved !== 'object') {
    return { ...base, _schema_version: STATE_SCHEMA_VERSION, _app_version: APP_VERSION };
  }
  const merged = {
    ...base,
    ...saved,
    _schema_version: STATE_SCHEMA_VERSION,
    _app_version: APP_VERSION,
    settings: {
      ...base.settings,
      ...(saved.settings || {}),
      stat_overrides: { ...base.settings.stat_overrides, ...(saved.settings?.stat_overrides || {}) },
      numbering_settings: { ...base.settings.numbering_settings, ...(saved.settings?.numbering_settings || {}) },
      feature_flags: { ...base.settings.feature_flags, ...(saved.settings?.feature_flags || {}) }
    },
    org_profile: { ...base.org_profile, ...(saved.org_profile || {}) },
    org_departments: Array.isArray(saved.org_departments) && saved.org_departments.length ? saved.org_departments : base.org_departments,
    org_topology: Array.isArray(saved.org_topology) && saved.org_topology.length ? saved.org_topology : base.org_topology,
    nupedia: Array.isArray(saved.nupedia) && saved.nupedia.length ? saved.nupedia : base.nupedia,
    quiz_questions: Array.isArray(saved.quiz_questions) && saved.quiz_questions.length ? saved.quiz_questions : base.quiz_questions,
    quiz_scores: Array.isArray(saved.quiz_scores) ? saved.quiz_scores : base.quiz_scores,
    pelajar_works: Array.isArray(saved.pelajar_works) && saved.pelajar_works.length ? saved.pelajar_works : base.pelajar_works,
    calendar_agendas: Array.isArray(saved.calendar_agendas) && saved.calendar_agendas.length ? saved.calendar_agendas : base.calendar_agendas,
    notifications: Array.isArray(saved.notifications) ? saved.notifications : base.notifications
  };
  delete merged.chat_groups;
  delete merged.admin_messages;

  merged.org_topology = (merged.org_topology || []).map((t) => ({
    photo_url: '',
    ...t
  }));
  merged.org_departments = (merged.org_departments || []).map((d) => ({
    head_photo_url: '',
    ...d
  }));

  // Pastikan setiap record anggota lama memiliki status_anggota, tingkatan, username, email
  merged.kaders = (merged.kaders || []).map((k) => ({
    tingkatan: 'Ranting',
    status_anggota: 'aktif',
    photo_url: '',
    email: '',
    ...k
  }));

  // Pastikan setiap event lama memiliki field logo_url, letter_url, approval_status, allow_public, lampiran
  merged.events = (merged.events || []).map((e) => ({
    logo_url: '',
    letter_url: '',
    admin_wa: '',
    pc_note: '',
    allow_public: false,
    require_ext_photo: false,
    require_rekom: false,
    require_prev_cert: false,
    ...e
  }));

  // Pastikan setiap wilayah lama memiliki sk_mulai_*
  merged.wilayah = (merged.wilayah || []).map((w) => ({
    sk_mulai_ipnu: '',
    sk_mulai_ippnu: '',
    ...w
  }));

  return merged;
}
