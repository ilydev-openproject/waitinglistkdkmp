export type QueueStatus =
  | 'MENUNGGU'
  | 'TERVERIFIKASI'
  | 'DIHUBUNGI'
  | 'SUDAH AMBIL'
  | 'DITOLAK';

export type UserCategory =
  | 'Rumah Tangga'
  | 'Usaha Mikro'
  | 'Pengecer/Lainnya';

export type LpgType =
  | 'LPG 3 Kg (Subsidi)'
  | 'Bright Gas 5.5 Kg'
  | 'LPG 12 Kg';

export interface KtpFields {
  nik: string;
  nama_lengkap: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  jenis_kelamin: string;
  golongan_darah: string;
  alamat: string;
  rt: string;
  rw: string;
  dusun: string;
  desa_kelurahan: string;
  kecamatan: string;
  kabupaten_kota: string;
  provinsi: string;
  agama: string;
  status_perkawinan: string;
  pekerjaan: string;
  kewarganegaraan: string;
  berlaku_hingga: string;
}

export interface KkFields {
  no_kk: string;
  nama_kepala_keluarga: string;
  hubungan_pendaftar_kk: string;
  alamat: string;
  rt: string;
  rw: string;
  dusun: string;
  desa_kelurahan: string;
  kecamatan: string;
  kabupaten_kota: string;
  provinsi: string;
  kode_pos: string;
}

export interface KkMember {
  no_urut: number;
  nik: string;
  nama_lengkap: string;
  jenis_kelamin: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  agama: string;
  pendidikan: string;
  jenis_pekerjaan: string;
  status_perkawinan: string;
  hubungan_keluarga: string;
  kewarganegaraan: string;
  nama_ayah: string;
  nama_ibu: string;
}

export interface CrossCheckResult {
  status: 'matched' | 'warning' | 'mismatch' | 'incomplete';
  message: string;
  matched_relation: string;
}

export interface OcrExtractionResponse {
  ok: boolean;
  source: string;
  ktp: KtpFields;
  kk: KkFields;
  anggota_keluarga: KkMember[];
  cross_check: CrossCheckResult;
  notes: string;
}

export interface ApplicantRecord extends KtpFields {
  queue_code?: string;
  registered_at?: string;
  updated_at?: string;
  input_by: string;
  status_antrean: QueueStatus;
  no_kk: string;
  nama_kepala_keluarga: string;
  hubungan_pendaftar_kk: string;
  jumlah_anggota_kk: number;
  no_hp: string;
  kategori_pengguna: UserCategory;
  jenis_tabung: LpgType;
  jumlah_tabung: number;
  link_foto_ktp?: string;
  link_foto_kk?: string;
  ocr_source: string;
  catatan: string;
  desil?: string;
  riwayat_ambil?: string;
  nfc_uid?: string;
  anggota_keluarga: KkMember[];
}

export interface DuplicateMatch {
  queue_code: string;
  nik?: string;
  nama_lengkap: string;
  no_kk?: string;
  status_antrean: string;
  input_by?: string;
  via_kk_member?: boolean;
  monthly_pickups?: number;
}

export interface DuplicateCheckResponse {
  ok: boolean;
  nik_duplicate: DuplicateMatch | null;
  kk_duplicates: DuplicateMatch[];
}

export interface HealthStatus {
  ok: boolean;
  slug: string;
  locked: boolean;
  gemini_configured: boolean;
  gemini_model: string;
  sheet_configured: boolean;
  drive_enabled?: boolean;
  kopdes_name: string;
  defaults: {
    desa: string;
    kecamatan: string;
    kabupaten: string;
    provinsi: string;
  };
  oauth_configured?: boolean;
  database_configured?: boolean;
  storage_mode?: 'google_oauth' | 'apps_script' | 'unconfigured';
  owner_email?: string;
  spreadsheet_url?: string;
  drive_folder_url?: string;
  auth_required?: boolean;
  allowed_emails?: string;
  login_username?: string;
  login_configured?: boolean;
  access_denied?: boolean;
  can_manage?: boolean;
  env_keys?: {
    gemini: string;
    gas_url: string;
    gas_token: string;
    lock: string;
  };
}

export interface SessionUser {
  email: string;
  name: string;
  picture: string;
}
