import { normalizeDesil } from './desil';
import { refreshGoogleAccessToken } from './googleOAuth';
import {
  countPickupsInMonth,
  formatPickupDates,
  getCurrentJakartaDate,
  getCurrentJakartaMonth,
  getEffectivePickupDates,
  parsePickupDates,
} from './pickupHistory';
import type { ApplicantRecord, DuplicateCheckResponse, KkMember, QueueStatus } from './types';
import { digitsOnly } from './validators';

const SHEET_WAITING_LIST = 'Waiting_List';
const SHEET_ANGGOTA_KK = 'Anggota_KK';

const WAITING_HEADERS = [
  'Kode Antrean',
  'Waktu Input',
  'Petugas Input',
  'Status Antrean',
  'NIK',
  'Nama Lengkap',
  'No. KK',
  'Nama Kepala Keluarga',
  'Hubungan dlm KK',
  'Tempat Lahir',
  'Tanggal Lahir',
  'Jenis Kelamin',
  'Gol. Darah',
  'Alamat',
  'RT',
  'RW',
  'Dusun',
  'Desa / Kelurahan',
  'Kecamatan',
  'Kabupaten / Kota',
  'Provinsi',
  'Agama',
  'Status Perkawinan',
  'Pekerjaan',
  'Kewarganegaraan',
  'Berlaku Hingga',
  'No. HP / WA',
  'Kategori Pengguna',
  'Jenis Tabung',
  'Jumlah Tabung',
  'Jumlah Anggota KK',
  'Link Foto KTP',
  'Link Foto KK',
  'Sumber Baca',
  'Catatan',
  'Terakhir Update',
  'Preview Foto KTP',
  'Preview Foto KK',
  'Desil',
  'Riwayat Ambil',
  'NFC UID',
];

const ANGGOTA_HEADERS = [
  'Kode Antrean',
  'No. KK',
  'No. Urut',
  'NIK Anggota',
  'Nama Lengkap',
  'Jenis Kelamin',
  'Tempat Lahir',
  'Tanggal Lahir',
  'Agama',
  'Pendidikan',
  'Jenis Pekerjaan',
  'Status Perkawinan',
  'Hubungan Keluarga',
  'Kewarganegaraan',
  'Nama Ayah',
  'Nama Ibu',
  'Waktu Sinkron',
];

function formatJakartaTimestamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
}

function formatJakartaShortDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}${map.month}${map.day}`;
}

function safeSlug(str: string): string {
  return String(str || 'WARGA')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);
}

function buildSheetImageFormula(driveUrl: string): string {
  if (!driveUrl) return '';
  const match =
    String(driveUrl).match(/\/d\/([a-zA-Z0-9_-]+)/) ||
    String(driveUrl).match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (!match?.[1]) return '';
  return `=IMAGE("https://drive.google.com/uc?export=view&id=${match[1]}")`;
}

async function googleApiFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Record<string, unknown>> {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (!headers.has('Content-Type') && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Respons Google API tidak valid (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const errObj = json.error as Record<string, unknown> | undefined;
    const msg = String(errObj?.message || `Google API error HTTP ${res.status}`);
    throw new Error(msg);
  }
  return json;
}

export async function provisionSpreadsheetAndDrive(params: {
  refreshToken: string;
  kopdesName: string;
  desa: string;
}): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  driveFolderId: string;
  driveFolderUrl: string;
}> {
  const accessToken = await refreshGoogleAccessToken(params.refreshToken);
  const desaUpper = (params.desa || 'DESA').toUpperCase();
  const folderName = `Arsip Foto KTP KK - Data Waiting List KDKMP ${desaUpper}`;
  const sheetTitle = `Data Waiting List KDKMP ${desaUpper}`;

  // 1. Create Google Drive Folder
  const folderRes = await googleApiFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );

  const driveFolderId = String(folderRes.id || '');
  const driveFolderUrl =
    String(folderRes.webViewLink || '') ||
    `https://drive.google.com/drive/folders/${driveFolderId}`;

  // 2. Create Google Spreadsheet with Waiting_List and Anggota_KK sheets
  const createdSheet = await googleApiFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: {
          title: sheetTitle,
          timeZone: 'Asia/Jakarta',
        },
        sheets: [
          {
            properties: {
              title: SHEET_WAITING_LIST,
              gridProperties: { frozenRowCount: 1, columnCount: WAITING_HEADERS.length },
            },
          },
          {
            properties: {
              title: SHEET_ANGGOTA_KK,
              gridProperties: { frozenRowCount: 1, columnCount: ANGGOTA_HEADERS.length },
            },
          },
        ],
      }),
    }
  );

  const spreadsheetId = String(createdSheet.spreadsheetId || '');
  const spreadsheetUrl =
    String(createdSheet.spreadsheetUrl || '') ||
    `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  const sheetsMeta = (createdSheet.sheets as Array<{ properties?: { sheetId?: number; title?: string } }>) || [];
  const waitingSheetId =
    sheetsMeta.find((s) => s.properties?.title === SHEET_WAITING_LIST)?.properties?.sheetId ?? 0;
  const anggotaSheetId =
    sheetsMeta.find((s) => s.properties?.title === SHEET_ANGGOTA_KK)?.properties?.sheetId ?? 1;

  // 3. Write headers
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [
          { range: `${SHEET_WAITING_LIST}!A1`, values: [WAITING_HEADERS] },
          { range: `${SHEET_ANGGOTA_KK}!A1`, values: [ANGGOTA_HEADERS] },
        ],
      }),
    }
  );

  // 4. Style headers + force text format on NIK/No. KK/RT/RW/HP columns
  const textFormatColsWaiting = [4, 6, 14, 15, 26]; // 0-indexed: E, G, O, P, AA
  const textFormatColsAnggota = [1, 3]; // 0-indexed: B, D

  const styleRequests: Array<Record<string, unknown>> = [
    {
      repeatCell: {
        range: {
          sheetId: waitingSheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: WAITING_HEADERS.length,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.6, green: 0.106, blue: 0.106 },
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId: anggotaSheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: ANGGOTA_HEADERS.length,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.6, green: 0.106, blue: 0.106 },
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
      },
    },
    ...textFormatColsWaiting.map((colIdx) => ({
      repeatCell: {
        range: {
          sheetId: waitingSheetId,
          startRowIndex: 1,
          endRowIndex: 5000,
          startColumnIndex: colIdx,
          endColumnIndex: colIdx + 1,
        },
        cell: { userEnteredFormat: { numberFormat: { type: 'TEXT', pattern: '@' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    })),
    ...textFormatColsAnggota.map((colIdx) => ({
      repeatCell: {
        range: {
          sheetId: anggotaSheetId,
          startRowIndex: 1,
          endRowIndex: 5000,
          startColumnIndex: colIdx,
          endColumnIndex: colIdx + 1,
        },
        cell: { userEnteredFormat: { numberFormat: { type: 'TEXT', pattern: '@' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    })),
  ];

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ requests: styleRequests }),
    }
  );

  return {
    spreadsheetId,
    spreadsheetUrl,
    driveFolderId,
    driveFolderUrl,
  };
}

function rowsToObjects(rows: string[][]): Array<Record<string, string> & { _rowNumber: number }> {
  if (!rows || rows.length < 2) return [];
  const headers = rows[0] || [];
  const list: Array<Record<string, string> & { _rowNumber: number }> = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const obj: Record<string, string> & { _rowNumber: number } = { _rowNumber: r + 1 } as Record<
      string,
      string
    > & { _rowNumber: number };
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = String(row[c] ?? '');
    }
    list.push(obj);
  }
  return list;
}

async function fetchBothSheetValues(accessToken: string, spreadsheetId: string) {
  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet` +
    `?ranges=${encodeURIComponent(`${SHEET_WAITING_LIST}!A1:AJ`)}` +
    `&ranges=${encodeURIComponent(`${SHEET_ANGGOTA_KK}!A1:Q`)}` +
    `&valueRenderOption=FORMATTED_VALUE`;
  const data = await googleApiFetch(url, accessToken);
  const ranges = (data.valueRanges as Array<{ values?: string[][] }>) || [];
  const waitingRows = rowsToObjects(ranges[0]?.values || []);
  const anggotaRows = rowsToObjects(ranges[1]?.values || []);
  return { waitingRows, anggotaRows };
}

export async function pingDirectWorkspace(params: {
  refreshToken: string;
  spreadsheetId: string;
  driveFolderId: string;
}) {
  const accessToken = await refreshGoogleAccessToken(params.refreshToken);

  const [ssMeta, waitingColA, folderMeta] = await Promise.all([
    googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}?fields=properties.title,spreadsheetUrl`,
      accessToken
    ),
    googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}/values/${encodeURIComponent(`${SHEET_WAITING_LIST}!A1:A`)}`,
      accessToken
    ),
    params.driveFolderId
      ? googleApiFetch(
          `https://www.googleapis.com/drive/v3/files/${params.driveFolderId}?fields=id,name,webViewLink,trashed`,
          accessToken
        ).catch(() => null)
      : Promise.resolve(null),
  ]);

  const props = (ssMeta.properties as { title?: string }) || {};
  const ssName = String(props.title || 'Google Spreadsheet');
  const ssUrl =
    String(ssMeta.spreadsheetUrl || '') ||
    `https://docs.google.com/spreadsheets/d/${params.spreadsheetId}/edit`;
  const values = (waitingColA.values as string[][]) || [];
  const totalRows = Math.max(0, values.length - 1);
  const driveOk = Boolean(folderMeta && !folderMeta.trashed);
  const folderName = driveOk ? String(folderMeta?.name || '') : '';

  return {
    ok: true,
    message:
      `Terhubung ke Google Spreadsheet "${ssName}"` +
      (driveOk ? ` & Folder Drive "${folderName}"` : '') +
      '.',
    spreadsheet_name: ssName,
    spreadsheet_url: ssUrl,
    drive_enabled: driveOk,
    drive_folder_name: folderName,
    drive_folder_url: driveOk
      ? String(folderMeta?.webViewLink || `https://drive.google.com/drive/folders/${params.driveFolderId}`)
      : '',
    total_rows: totalRows,
  };
}

export async function listApplicantsDirect(params: {
  refreshToken: string;
  spreadsheetId: string;
  spreadsheetUrl?: string;
  driveEnabled?: boolean;
}) {
  const accessToken = await refreshGoogleAccessToken(params.refreshToken);
  const { waitingRows, anggotaRows } = await fetchBothSheetValues(
    accessToken,
    params.spreadsheetId
  );

  const membersByCode: Record<string, KkMember[]> = {};
  for (const m of anggotaRows) {
    const code = String(m['Kode Antrean'] || '');
    if (!membersByCode[code]) membersByCode[code] = [];
    membersByCode[code].push({
      no_urut: Number(m['No. Urut'] || 1),
      nik: digitsOnly(m['NIK Anggota']),
      nama_lengkap: String(m['Nama Lengkap'] || ''),
      jenis_kelamin: String(m['Jenis Kelamin'] || ''),
      tempat_lahir: String(m['Tempat Lahir'] || ''),
      tanggal_lahir: String(m['Tanggal Lahir'] || ''),
      agama: String(m['Agama'] || ''),
      pendidikan: String(m['Pendidikan'] || ''),
      jenis_pekerjaan: String(m['Jenis Pekerjaan'] || ''),
      status_perkawinan: String(m['Status Perkawinan'] || ''),
      hubungan_keluarga: String(m['Hubungan Keluarga'] || ''),
      kewarganegaraan: String(m['Kewarganegaraan'] || 'WNI'),
      nama_ayah: String(m['Nama Ayah'] || ''),
      nama_ibu: String(m['Nama Ibu'] || ''),
    });
  }

  const items: ApplicantRecord[] = [];
  for (let j = waitingRows.length - 1; j >= 0; j--) {
    const r = waitingRows[j];
    const qCode = String(r['Kode Antrean'] || '');
    if (!qCode) continue;
    items.push({
      queue_code: qCode,
      registered_at: String(r['Waktu Input'] || ''),
      input_by: String(r['Petugas Input'] || ''),
      status_antrean: (String(r['Status Antrean'] || 'MENUNGGU') as QueueStatus),
      nik: digitsOnly(r['NIK']),
      nama_lengkap: String(r['Nama Lengkap'] || ''),
      no_kk: digitsOnly(r['No. KK']),
      nama_kepala_keluarga: String(r['Nama Kepala Keluarga'] || ''),
      hubungan_pendaftar_kk: String(r['Hubungan dlm KK'] || ''),
      tempat_lahir: String(r['Tempat Lahir'] || ''),
      tanggal_lahir: String(r['Tanggal Lahir'] || ''),
      jenis_kelamin: String(r['Jenis Kelamin'] || ''),
      golongan_darah: String(r['Gol. Darah'] || ''),
      alamat: String(r['Alamat'] || ''),
      rt: String(r['RT'] || ''),
      rw: String(r['RW'] || ''),
      dusun: String(r['Dusun'] || ''),
      desa_kelurahan: String(r['Desa / Kelurahan'] || ''),
      kecamatan: String(r['Kecamatan'] || ''),
      kabupaten_kota: String(r['Kabupaten / Kota'] || ''),
      provinsi: String(r['Provinsi'] || ''),
      agama: String(r['Agama'] || ''),
      status_perkawinan: String(r['Status Perkawinan'] || ''),
      pekerjaan: String(r['Pekerjaan'] || ''),
      kewarganegaraan: String(r['Kewarganegaraan'] || 'WNI'),
      berlaku_hingga: String(r['Berlaku Hingga'] || 'SEUMUR HIDUP'),
      no_hp: String(r['No. HP / WA'] || ''),
      kategori_pengguna: (String(r['Kategori Pengguna'] || 'Rumah Tangga') as ApplicantRecord['kategori_pengguna']),
      jenis_tabung: (String(r['Jenis Tabung'] || 'LPG 3 Kg (Subsidi)') as ApplicantRecord['jenis_tabung']),
      jumlah_tabung: Number(r['Jumlah Tabung'] || 1),
      jumlah_anggota_kk: Number(r['Jumlah Anggota KK'] || 0),
      link_foto_ktp: String(r['Link Foto KTP'] || ''),
      link_foto_kk: String(r['Link Foto KK'] || ''),
      ocr_source: String(r['Sumber Baca'] || 'manual'),
      catatan: String(r['Catatan'] || ''),
      desil: normalizeDesil(r['Desil']),
      riwayat_ambil: formatPickupDates(parsePickupDates(String(r['Riwayat Ambil'] || ''))),
      nfc_uid: String(r['NFC UID'] || '').trim().toUpperCase(),
      updated_at: String(r['Terakhir Update'] || ''),
      anggota_keluarga: membersByCode[qCode] || [],
    });
  }

  return {
    ok: true,
    spreadsheet_url:
      params.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${params.spreadsheetId}/edit`,
    drive_enabled: Boolean(params.driveEnabled),
    items,
  };
}

export async function checkDuplicateDirect(params: {
  refreshToken: string;
  spreadsheetId: string;
  nik: string;
  noKk: string;
  excludeCode?: string;
}): Promise<DuplicateCheckResponse> {
  const accessToken = await refreshGoogleAccessToken(params.refreshToken);
  const { waitingRows, anggotaRows } = await fetchBothSheetValues(
    accessToken,
    params.spreadsheetId
  );

  const cleanNik = digitsOnly(params.nik);
  const cleanKk = digitsOnly(params.noKk);
  const excludeCode = params.excludeCode || '';

  let nikMatch: DuplicateCheckResponse['nik_duplicate'] = null;
  const kkMatches: DuplicateCheckResponse['kk_duplicates'] = [];

  for (const row of waitingRows) {
    const code = String(row['Kode Antrean'] || '');
    if (excludeCode && code === excludeCode) continue;

    const rowNik = digitsOnly(row['NIK']);
    const rowKk = digitsOnly(row['No. KK']);

    if (cleanNik && rowNik === cleanNik && !nikMatch) {
      nikMatch = {
        queue_code: code,
        nama_lengkap: String(row['Nama Lengkap'] || ''),
        no_kk: rowKk,
        status_antrean: String(row['Status Antrean'] || ''),
        input_by: String(row['Petugas Input'] || ''),
        via_kk_member: false,
      };
    }

    if (cleanKk && rowKk === cleanKk) {
      const curMonth = getCurrentJakartaMonth();
      const monthlyPickups = countPickupsInMonth(
        {
          riwayat_ambil: String(row['Riwayat Ambil'] || ''),
          status_antrean: String(row['Status Antrean'] || ''),
          updated_at: String(row['Terakhir Update'] || ''),
          registered_at: String(row['Waktu Input'] || ''),
        },
        curMonth
      );
      kkMatches.push({
        queue_code: code,
        nik: rowNik,
        nama_lengkap: String(row['Nama Lengkap'] || ''),
        status_antrean: String(row['Status Antrean'] || ''),
        input_by: String(row['Petugas Input'] || ''),
        monthly_pickups: monthlyPickups,
      });
    }
  }

  if (cleanNik && !nikMatch) {
    for (const m of anggotaRows) {
      const mCode = String(m['Kode Antrean'] || '');
      if (excludeCode && mCode === excludeCode) continue;
      if (digitsOnly(m['NIK Anggota']) === cleanNik) {
        nikMatch = {
          queue_code: mCode,
          nama_lengkap: String(m['Nama Lengkap'] || ''),
          no_kk: digitsOnly(m['No. KK']),
          status_antrean: 'TERCATAT DI ANGGOTA KK',
          input_by: '',
          via_kk_member: true,
        };
        break;
      }
    }
  }

  return {
    ok: true,
    nik_duplicate: nikMatch,
    kk_duplicates: kkMatches,
  };
}

async function uploadPhotoToDriveDirect(
  accessToken: string,
  folderId: string,
  dataUrlOrBase64: string,
  fileName: string
): Promise<string> {
  let mime = 'image/jpeg';
  let base64 = dataUrlOrBase64;
  const match = String(dataUrlOrBase64).match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    mime = match[1];
    base64 = match[2];
  }

  const boundary = 'kdkmp_boundary_' + Math.random().toString(36).slice(2);
  const metadata = JSON.stringify({
    name: fileName,
    ...(folderId ? { parents: [folderId] } : {}),
  });

  const head = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`,
    'utf8'
  );
  const imgBuf = Buffer.from(base64, 'base64');
  const tail = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const body = Buffer.concat([head, imgBuf, tail]);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
      signal: AbortSignal.timeout(30000),
    }
  );
  const uploaded = await uploadRes.json();
  if (!uploadRes.ok || !uploaded?.id) {
    throw new Error(uploaded?.error?.message || 'Gagal mengunggah foto ke Google Drive.');
  }

  const fileId = String(uploaded.id);
  return String(uploaded.webViewLink || `https://drive.google.com/file/d/${fileId}/view`);
}

async function getSheetIdsByTitle(accessToken: string, spreadsheetId: string) {
  const meta = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties(sheetId,title,gridProperties.columnCount)`,
    accessToken
  );
  const sheets =
    (meta.sheets as Array<{
      properties?: { sheetId?: number; title?: string; gridProperties?: { columnCount?: number } };
    }>) || [];
  const map: Record<string, number> = {};
  const colCounts: Record<string, number> = {};
  for (const s of sheets) {
    if (s.properties?.title !== undefined && s.properties.sheetId !== undefined) {
      map[s.properties.title] = s.properties.sheetId;
      colCounts[s.properties.title] = s.properties.gridProperties?.columnCount ?? 0;
    }
  }
  return Object.assign(map, { __colCounts: colCounts }) as Record<string, number> & {
    __colCounts: Record<string, number>;
  };
}

/** Expand Waiting_List grid columnCount when an older sheet only has 38 columns (A..AL). */
async function ensureWaitingListMinColumns(
  accessToken: string,
  spreadsheetId: string,
  minCols = WAITING_HEADERS.length
) {
  const meta = await getSheetIdsByTitle(accessToken, spreadsheetId);
  const sheetId = meta[SHEET_WAITING_LIST];
  const currentCols = meta.__colCounts?.[SHEET_WAITING_LIST] ?? 0;
  if (sheetId !== undefined && currentCols > 0 && currentCols < minCols) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              updateSheetProperties: {
                properties: {
                  sheetId,
                  gridProperties: { columnCount: minCols },
                },
                fields: 'gridProperties.columnCount',
              },
            },
          ],
        }),
      }
    );
  }
}

async function deleteRowsByNumbers(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowNumbers: number[]
) {
  if (rowNumbers.length === 0) return;
  const sorted = [...rowNumbers].sort((a, b) => b - a);
  const requests = sorted.map((rowNum) => ({
    deleteDimension: {
      range: {
        sheetId,
        dimension: 'ROWS',
        startIndex: rowNum - 1,
        endIndex: rowNum,
      },
    },
  }));
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ requests }),
    }
  );
}

export async function saveApplicantDirect(params: {
  refreshToken: string;
  spreadsheetId: string;
  spreadsheetUrl?: string;
  driveFolderId: string;
  defaultDesa: string;
  applicant: ApplicantRecord;
  ktp_base64?: string;
  kk_base64?: string;
  allow_duplicate_kk?: boolean;
}) {
  const accessToken = await refreshGoogleAccessToken(params.refreshToken);
  const { waitingRows, anggotaRows } = await fetchBothSheetValues(
    accessToken,
    params.spreadsheetId
  );

  const a = params.applicant;
  const members = Array.isArray(a.anggota_keluarga) ? a.anggota_keluarga : [];
  const allowDuplicateKk = Boolean(params.allow_duplicate_kk);
  const nik = digitsOnly(a.nik);
  const noKk = digitsOnly(a.no_kk);
  const editingCode = String(a.queue_code || '').trim();

  let existingRowNumber = -1;
  let existingLinkKtp = '';
  let existingLinkKk = '';
  let existingRiwayat = '';
  let existingNfcUid = '';
  let existingStatus = '';
  let existingUpdatedAt = '';
  let existingRegisteredAt = '';

  const todayShort = formatJakartaShortDate();
  const codePrefix = `LPG-${todayShort}-`;
  let maxSeq = 0;

  for (const row of waitingRows) {
    const rowCode = String(row['Kode Antrean'] || '');
    const rowNik = digitsOnly(row['NIK']);
    const rowKk = digitsOnly(row['No. KK']);
    const rowStatus = String(row['Status Antrean'] || '');

    if (rowCode.startsWith(codePrefix)) {
      const seq = parseInt(rowCode.slice(codePrefix.length), 10);
      if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }

    if (editingCode && rowCode === editingCode) {
      existingRowNumber = row._rowNumber;
      existingLinkKtp = String(row['Link Foto KTP'] || '');
      existingLinkKk = String(row['Link Foto KK'] || '');
      existingRiwayat = String(row['Riwayat Ambil'] || '');
      existingNfcUid = String(row['NFC UID'] || '').trim().toUpperCase();
      existingStatus = rowStatus;
      existingUpdatedAt = String(row['Terakhir Update'] || '');
      existingRegisteredAt = String(row['Waktu Input'] || '');
      continue;
    }

    if (rowNik === nik) {
      const err = new Error(
        `NIK ${nik} sudah terdaftar atas nama ${row['Nama Lengkap']} (Kode ${rowCode}).`
      ) as Error & { code?: string };
      err.code = 'DUPLICATE_NIK';
      throw err;
    }

    if (noKk && rowKk === noKk && !allowDuplicateKk && rowStatus !== 'DITOLAK') {
      const err = new Error(
        `No. KK ${noKk} sudah terdaftar atas nama ${row['Nama Lengkap']} (Kode ${rowCode}). Centang "Izinkan No. KK Sama" jika memang diperbolehkan.`
      ) as Error & { code?: string };
      err.code = 'DUPLICATE_KK';
      throw err;
    }
  }

  const nowStr = formatJakartaTimestamp();
  let queueCode = editingCode || `${codePrefix}${String(maxSeq + 1).padStart(3, '0')}`;

  const [uploadedKtp, uploadedKk] = await Promise.all([
    params.ktp_base64
      ? uploadPhotoToDriveDirect(
          accessToken,
          params.driveFolderId,
          params.ktp_base64,
          `${queueCode}_KTP_${safeSlug(a.nama_lengkap)}.jpg`
        )
      : Promise.resolve(''),
    params.kk_base64
      ? uploadPhotoToDriveDirect(
          accessToken,
          params.driveFolderId,
          params.kk_base64,
          `${queueCode}_KK_${safeSlug(a.nama_lengkap)}.jpg`
        )
      : Promise.resolve(''),
  ]);

  const linkKtp = uploadedKtp || String(a.link_foto_ktp || existingLinkKtp || '');
  const linkKk = uploadedKk || String(a.link_foto_kk || existingLinkKk || '');
  const previewKtpFormula = buildSheetImageFormula(linkKtp);
  const previewKkFormula = buildSheetImageFormula(linkKk);
  const registeredAt =
    existingRowNumber > 0 && a.registered_at ? String(a.registered_at) : nowStr;

  if (existingRowNumber <= 0 && !editingCode) {
    // Re-read column A after Drive uploads to avoid duplicate queue_code on concurrent saves
    try {
      const colARes = (await googleApiFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}/values/${encodeURIComponent(
          `${SHEET_WAITING_LIST}!A2:A`
        )}`,
        accessToken
      )) as { values?: string[][] };
      let freshMaxSeq = maxSeq;
      for (const rowArr of colARes.values || []) {
        const c = String(rowArr[0] || '');
        if (c.startsWith(codePrefix)) {
          const seq = parseInt(c.slice(codePrefix.length), 10);
          if (!isNaN(seq) && seq > freshMaxSeq) freshMaxSeq = seq;
        }
      }
      queueCode = `${codePrefix}${String(freshMaxSeq + 1).padStart(3, '0')}`;
    } catch {
      // Fall back to initial queueCode if quick re-check fails
    }
  }

  const baseRowValues = [
    queueCode,
    registeredAt,
    String(a.input_by || ''),
    String(a.status_antrean || 'MENUNGGU'),
    nik,
    String(a.nama_lengkap || ''),
    noKk,
    String(a.nama_kepala_keluarga || ''),
    String(a.hubungan_pendaftar_kk || ''),
    String(a.tempat_lahir || ''),
    String(a.tanggal_lahir || ''),
    String(a.jenis_kelamin || ''),
    String(a.golongan_darah || ''),
    String(a.alamat || ''),
    String(a.rt || ''),
    String(a.rw || ''),
    String(a.dusun || ''),
    String(a.desa_kelurahan || params.defaultDesa || ''),
    String(a.kecamatan || ''),
    String(a.kabupaten_kota || ''),
    String(a.provinsi || ''),
    String(a.agama || ''),
    String(a.status_perkawinan || ''),
    String(a.pekerjaan || ''),
    String(a.kewarganegaraan || 'WNI'),
    String(a.berlaku_hingga || 'SEUMUR HIDUP'),
    String(a.no_hp || ''),
    String(a.kategori_pengguna || 'Rumah Tangga'),
    String(a.jenis_tabung || 'LPG 3 Kg (Subsidi)'),
    Number(a.jumlah_tabung || 1),
    members.length,
    linkKtp,
    linkKk,
    String(a.ocr_source || 'manual'),
    String(a.catatan || ''),
    nowStr,
  ];

  let writtenRowNumber = existingRowNumber;
  if (existingRowNumber > 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}/values/${encodeURIComponent(
        `${SHEET_WAITING_LIST}!A${existingRowNumber}:AJ${existingRowNumber}`
      )}?valueInputOption=RAW`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [baseRowValues] }),
      }
    );
  } else {
    const appendRes = await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}/values/${encodeURIComponent(
        `${SHEET_WAITING_LIST}!A:AJ`
      )}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ values: [baseRowValues] }),
      }
    );
    const updates = (appendRes.updates as { updatedRange?: string }) || {};
    const m = String(updates.updatedRange || '').match(/![A-Z]+(\d+):/);
    writtenRowNumber = m?.[1] ? parseInt(m[1], 10) : waitingRows.length + 2;
  }

  const desilVal = normalizeDesil(a.desil);
  const baseRiwayat = a.riwayat_ambil !== undefined
    ? parsePickupDates(a.riwayat_ambil)
    : getEffectivePickupDates({
        riwayat_ambil: existingRiwayat,
        status_antrean: existingStatus || a.status_antrean,
        updated_at: existingUpdatedAt,
        registered_at: existingRegisteredAt,
      });
  if (a.status_antrean === 'SUDAH AMBIL' && existingStatus !== 'SUDAH AMBIL' && baseRiwayat.length === 0) {
    baseRiwayat.push(getCurrentJakartaDate());
  }
  const riwayatVal = formatPickupDates(baseRiwayat);
  const nfcUidVal =
    a.nfc_uid !== undefined
      ? String(a.nfc_uid || '').trim().toUpperCase()
      : existingNfcUid;

  if ((previewKtpFormula || previewKkFormula || desilVal || riwayatVal || nfcUidVal || existingRowNumber > 0) && writtenRowNumber > 0) {
    const extraUpdates: Array<{ range: string; values: string[][] }> = [];
    if (previewKtpFormula || previewKkFormula) {
      extraUpdates.push({
        range: `${SHEET_WAITING_LIST}!AK${writtenRowNumber}:AL${writtenRowNumber}`,
        values: [[previewKtpFormula, previewKkFormula]],
      });
    }
    if (desilVal || riwayatVal || nfcUidVal || existingRowNumber > 0) {
      await ensureWaitingListMinColumns(accessToken, params.spreadsheetId);
    }
    if (desilVal || existingRowNumber > 0) {
      extraUpdates.push({ range: `${SHEET_WAITING_LIST}!AM1`, values: [['Desil']] });
      extraUpdates.push({
        range: `${SHEET_WAITING_LIST}!AM${writtenRowNumber}`,
        values: [[desilVal]],
      });
    }
    if (riwayatVal || existingRowNumber > 0) {
      extraUpdates.push({ range: `${SHEET_WAITING_LIST}!AN1`, values: [['Riwayat Ambil']] });
      extraUpdates.push({
        range: `${SHEET_WAITING_LIST}!AN${writtenRowNumber}`,
        values: [[riwayatVal]],
      });
    }
    if (nfcUidVal || existingRowNumber > 0) {
      extraUpdates.push({ range: `${SHEET_WAITING_LIST}!AO1`, values: [['NFC UID']] });
      extraUpdates.push({
        range: `${SHEET_WAITING_LIST}!AO${writtenRowNumber}`,
        values: [[nfcUidVal]],
      });
    }
    if (extraUpdates.length > 0) {
      await googleApiFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}/values:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: extraUpdates,
          }),
        }
      );
    }
  }

  const existingMemberRows = anggotaRows
    .filter((m) => String(m['Kode Antrean'] || '') === queueCode)
    .map((m) => m._rowNumber);

  if (existingMemberRows.length > 0) {
    const sheetIds = await getSheetIdsByTitle(accessToken, params.spreadsheetId);
    if (sheetIds[SHEET_ANGGOTA_KK] !== undefined) {
      await deleteRowsByNumbers(
        accessToken,
        params.spreadsheetId,
        sheetIds[SHEET_ANGGOTA_KK],
        existingMemberRows
      );
    }
  }

  if (members.length > 0) {
    const memberRows = members.map((mem, idx) => [
      queueCode,
      noKk,
      Number(mem.no_urut || idx + 1),
      digitsOnly(mem.nik),
      String(mem.nama_lengkap || ''),
      String(mem.jenis_kelamin || ''),
      String(mem.tempat_lahir || ''),
      String(mem.tanggal_lahir || ''),
      String(mem.agama || ''),
      String(mem.pendidikan || ''),
      String(mem.jenis_pekerjaan || ''),
      String(mem.status_perkawinan || ''),
      String(mem.hubungan_keluarga || ''),
      String(mem.kewarganegaraan || 'WNI'),
      String(mem.nama_ayah || ''),
      String(mem.nama_ibu || ''),
      nowStr,
    ]);
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}/values/${encodeURIComponent(
        `${SHEET_ANGGOTA_KK}!A:Q`
      )}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ values: memberRows }),
      }
    );
  }

  return {
    ok: true,
    queue_code: queueCode,
    registered_at: registeredAt,
    updated_at: nowStr,
    link_foto_ktp: linkKtp,
    link_foto_kk: linkKk,
    spreadsheet_url:
      params.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${params.spreadsheetId}/edit`,
  };
}

export async function updateStatusDirect(params: {
  refreshToken: string;
  spreadsheetId: string;
  queueCode: string;
  status?: QueueStatus;
  desil?: string;
  riwayat_ambil?: string;
  add_pickup_today?: boolean;
  nfc_uid?: string;
}) {
  const accessToken = await refreshGoogleAccessToken(params.refreshToken);
  const { waitingRows } = await fetchBothSheetValues(accessToken, params.spreadsheetId);
  const match = waitingRows.find((r) => String(r['Kode Antrean'] || '') === params.queueCode);
  if (!match) {
    throw new Error(`Kode antrean ${params.queueCode} tidak ditemukan di Spreadsheet.`);
  }
  const nowStr = formatJakartaTimestamp();
  const prevStatus = String(match['Status Antrean'] || 'MENUNGGU') as QueueStatus;
  const nextStatus = params.status || (params.add_pickup_today ? 'SUDAH AMBIL' : prevStatus);

  const data: Array<{ range: string; values: string[][] }> = [
    { range: `${SHEET_WAITING_LIST}!AJ${match._rowNumber}`, values: [[nowStr]] },
  ];
  if (params.status || params.add_pickup_today) {
    data.push({ range: `${SHEET_WAITING_LIST}!D${match._rowNumber}`, values: [[nextStatus]] });
  }
  const hasDesilUpdate = params.desil !== undefined;
  const normalizedDesil = hasDesilUpdate ? normalizeDesil(params.desil) : undefined;
  const hasNfcUpdate = params.nfc_uid !== undefined;
  const normalizedNfcUid = hasNfcUpdate
    ? String(params.nfc_uid || '').trim().toUpperCase()
    : undefined;

  let nextRiwayat: string | undefined;
  if (params.riwayat_ambil !== undefined) {
    nextRiwayat = formatPickupDates(parsePickupDates(params.riwayat_ambil));
  } else if (
    params.add_pickup_today ||
    (params.status === 'SUDAH AMBIL' && prevStatus !== 'SUDAH AMBIL')
  ) {
    const existingDates = getEffectivePickupDates({
      riwayat_ambil: String(match['Riwayat Ambil'] || ''),
      status_antrean: prevStatus,
      updated_at: String(match['Terakhir Update'] || ''),
      registered_at: String(match['Waktu Input'] || ''),
    });
    const today = getCurrentJakartaDate();
    nextRiwayat = formatPickupDates([...existingDates, today]);
  }

  if (hasDesilUpdate || nextRiwayat !== undefined || hasNfcUpdate) {
    await ensureWaitingListMinColumns(accessToken, params.spreadsheetId);
  }
  if (hasDesilUpdate) {
    data.push({ range: `${SHEET_WAITING_LIST}!AM1`, values: [['Desil']] });
    data.push({
      range: `${SHEET_WAITING_LIST}!AM${match._rowNumber}`,
      values: [[normalizedDesil ?? '']],
    });
  }
  if (nextRiwayat !== undefined) {
    data.push({ range: `${SHEET_WAITING_LIST}!AN1`, values: [['Riwayat Ambil']] });
    data.push({
      range: `${SHEET_WAITING_LIST}!AN${match._rowNumber}`,
      values: [[nextRiwayat]],
    });
  }
  if (hasNfcUpdate) {
    data.push({ range: `${SHEET_WAITING_LIST}!AO1`, values: [['NFC UID']] });
    data.push({
      range: `${SHEET_WAITING_LIST}!AO${match._rowNumber}`,
      values: [[normalizedNfcUid ?? '']],
    });
  }

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data,
      }),
    }
  );
  return {
    ok: true,
    queue_code: params.queueCode,
    status_antrean: nextStatus,
    ...(hasDesilUpdate ? { desil: normalizedDesil } : {}),
    ...(nextRiwayat !== undefined ? { riwayat_ambil: nextRiwayat } : {}),
    ...(hasNfcUpdate ? { nfc_uid: normalizedNfcUid } : {}),
    updated_at: nowStr,
  };
}

export async function deleteApplicantDirect(params: {
  refreshToken: string;
  spreadsheetId: string;
  queueCode: string;
}) {
  const accessToken = await refreshGoogleAccessToken(params.refreshToken);
  const [{ waitingRows, anggotaRows }, sheetIds] = await Promise.all([
    fetchBothSheetValues(accessToken, params.spreadsheetId),
    getSheetIdsByTitle(accessToken, params.spreadsheetId),
  ]);

  const waitingToDelete = waitingRows
    .filter((r) => String(r['Kode Antrean'] || '') === params.queueCode)
    .map((r) => r._rowNumber);
  if (waitingToDelete.length === 0) {
    throw new Error(`Kode antrean ${params.queueCode} tidak ditemukan.`);
  }

  const anggotaToDelete = anggotaRows
    .filter((r) => String(r['Kode Antrean'] || '') === params.queueCode)
    .map((r) => r._rowNumber);

  await Promise.all([
    sheetIds[SHEET_WAITING_LIST] !== undefined
      ? deleteRowsByNumbers(
          accessToken,
          params.spreadsheetId,
          sheetIds[SHEET_WAITING_LIST],
          waitingToDelete
        )
      : Promise.resolve(),
    sheetIds[SHEET_ANGGOTA_KK] !== undefined && anggotaToDelete.length > 0
      ? deleteRowsByNumbers(
          accessToken,
          params.spreadsheetId,
          sheetIds[SHEET_ANGGOTA_KK],
          anggotaToDelete
        )
      : Promise.resolve(),
  ]);

  return { ok: true, queue_code: params.queueCode };
}
