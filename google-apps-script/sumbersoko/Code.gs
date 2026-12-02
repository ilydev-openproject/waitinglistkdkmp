/**
 * Google Apps Script Web App — Database Waiting List Gas LPG
 * Kopdes Merah Putih Desa Sumbersoko
 *
 * Cara Pasang / Update:
 * 1. Buka Google Spreadsheet Anda -> menu Ekstensi (Extensions) -> Apps Script.
 * 2. Hapus kode bawaan, tempel seluruh isi file ini.
 * 3. (Opsional) Jika ingin folder Drive tertentu, isi DRIVE_FOLDER_ID.
 *    Jika dikosongkan (''), script OTOMATIS membuat 1 folder Drive bernama
 *    "Arsip Foto KTP KK - <Nama Spreadsheet>" dan menyimpan link + preview foto ke Sheet!
 * 4. Samakan SECRET_TOKEN dengan GAS_SECRET_TOKEN di Vercel / .env.local.
 * 5. Klik Terapkan (Deploy) -> Deployment Baru / Manage deployments -> Edit -> New version -> Deploy:
 *    - Execute as: Me (Email Anda)
 *    - Who has access: Anyone (Siapa saja)
 * 6. Salin URL Web App (.../exec) ke GAS_WEBAPP_URL di Vercel / .env.local.
 */

var SECRET_TOKEN = 'kopdes-sumbersoko-2026';
var DRIVE_FOLDER_ID = ''; // Kosongkan agar otomatis membuat folder arsip di Google Drive Anda
var SAVE_PHOTOS_ENABLED = true;
var SHEET_WAITING_LIST = 'Waiting_List';
var SHEET_ANGGOTA_KK = 'Anggota_KK';

var WAITING_HEADERS = [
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
  'Preview Foto KK'
];

var ANGGOTA_HEADERS = [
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
  'Waktu Sinkron'
];

function doGet(e) {
  return handleRequest({
    action: (e && e.parameter && e.parameter.action) ? e.parameter.action : 'ping',
    secret_token: (e && e.parameter && e.parameter.token) ? e.parameter.token : ''
  });
}

function doPost(e) {
  var payload = {};
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    payload = JSON.parse(raw);
  } catch (err) {
    return jsonResponse({ ok: false, error: 'Payload JSON tidak valid: ' + err.message });
  }
  return handleRequest(payload);
}

function handleRequest(payload) {
  try {
    if (SECRET_TOKEN && String(payload.secret_token || '') !== String(SECRET_TOKEN)) {
      return jsonResponse({ ok: false, error: 'Secret token tidak cocok.' });
    }

    var action = String(payload.action || 'ping');

    if (action === 'ping') {
      var sheets = ensureSheets();
      var folder = SAVE_PHOTOS_ENABLED ? getOrCreatePhotoFolder(sheets.ss) : null;
      return jsonResponse({
        ok: true,
        message: 'Terhubung ke Google Spreadsheet "' + sheets.ss.getName() + '"' + (folder ? ' & Folder Drive "' + folder.getName() + '"' : '') + '.',
        spreadsheet_name: sheets.ss.getName(),
        spreadsheet_url: sheets.ss.getUrl(),
        drive_enabled: Boolean(folder),
        drive_folder_name: folder ? folder.getName() : '',
        drive_folder_url: folder ? folder.getUrl() : '',
        total_rows: Math.max(0, sheets.waiting.getLastRow() - 1)
      });
    }

    if (action === 'list') {
      return jsonResponse(listAllData());
    }

    if (action === 'check_duplicate') {
      return jsonResponse(checkDuplicate(String(payload.nik || ''), String(payload.no_kk || ''), String(payload.exclude_code || '')));
    }

    if (action === 'save_applicant') {
      return withLock(function () {
        return saveApplicant(payload);
      });
    }

    if (action === 'update_status') {
      return withLock(function () {
        return updateApplicantStatus(String(payload.queue_code || ''), String(payload.status_antrean || ''));
      });
    }

    if (action === 'delete_applicant') {
      return withLock(function () {
        return deleteApplicant(String(payload.queue_code || ''));
      });
    }

    return jsonResponse({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function withLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var result = fn();
    SpreadsheetApp.flush();
    return jsonResponse(result);
  } finally {
    lock.releaseLock();
  }
}

function getOrCreatePhotoFolder(ss) {
  if (!SAVE_PHOTOS_ENABLED) return null;

  if (DRIVE_FOLDER_ID) {
    return DriveApp.getFolderById(DRIVE_FOLDER_ID);
  }

  var props = PropertiesService.getScriptProperties();
  var cachedId = props.getProperty('AUTO_DRIVE_FOLDER_ID');
  if (cachedId) {
    try {
      var existing = DriveApp.getFolderById(cachedId);
      if (existing && !existing.isTrashed()) {
        return existing;
      }
    } catch (e) {
      // Folder deleted or inaccessible, recreate below
    }
  }

  var folderName = 'Arsip Foto KTP KK - ' + ss.getName();
  var parentFolder = null;
  try {
    var ssFile = DriveApp.getFileById(ss.getId());
    var parents = ssFile.getParents();
    if (parents.hasNext()) {
      parentFolder = parents.next();
    }
  } catch (e) {
    parentFolder = null;
  }

  var iter = parentFolder ? parentFolder.getFoldersByName(folderName) : DriveApp.getFoldersByName(folderName);
  var folder = iter.hasNext()
    ? iter.next()
    : (parentFolder ? parentFolder.createFolder(folderName) : DriveApp.createFolder(folderName));

  props.setProperty('AUTO_DRIVE_FOLDER_ID', folder.getId());
  return folder;
}

function ensureSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var waiting = ss.getSheetByName(SHEET_WAITING_LIST);
  if (!waiting) {
    waiting = ss.insertSheet(SHEET_WAITING_LIST);
  }
  initHeaderRow(waiting, WAITING_HEADERS, [5, 7, 15, 16, 27]);

  var anggota = ss.getSheetByName(SHEET_ANGGOTA_KK);
  if (!anggota) {
    anggota = ss.insertSheet(SHEET_ANGGOTA_KK);
  }
  initHeaderRow(anggota, ANGGOTA_HEADERS, [2, 4]);

  return { ss: ss, waiting: waiting, anggota: anggota };
}

function initHeaderRow(sheet, headers, textColumns) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    styleHeaderRange(sheet.getRange(1, 1, 1, headers.length));
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 30);

    for (var i = 0; i < textColumns.length; i++) {
      sheet.getRange(1, textColumns[i], 5000, 1).setNumberFormat('@');
    }
  } else if (sheet.getLastColumn() < headers.length) {
    var oldCols = sheet.getLastColumn();
    var addedCount = headers.length - oldCols;
    var extraHeaders = headers.slice(oldCols);
    var extraRange = sheet.getRange(1, oldCols + 1, 1, addedCount);
    extraRange.setValues([extraHeaders]);
    styleHeaderRange(extraRange);
  }
}

function styleHeaderRange(range) {
  range
    .setBackground('#991B1B')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
}

function listAllData() {
  var sheets = ensureSheets();
  var waitingData = readSheetObjects(sheets.waiting);
  var anggotaData = readSheetObjects(sheets.anggota);

  var membersByCode = {};
  for (var i = 0; i < anggotaData.length; i++) {
    var m = anggotaData[i];
    var code = String(m['Kode Antrean'] || '');
    if (!membersByCode[code]) membersByCode[code] = [];
    membersByCode[code].push({
      no_urut: Number(m['No. Urut'] || 1),
      nik: cleanDigits(m['NIK Anggota']),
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
      nama_ibu: String(m['Nama Ibu'] || '')
    });
  }

  var items = [];
  for (var j = waitingData.length - 1; j >= 0; j--) {
    var r = waitingData[j];
    var qCode = String(r['Kode Antrean'] || '');
    items.push({
      queue_code: qCode,
      registered_at: String(r['Waktu Input'] || ''),
      input_by: String(r['Petugas Input'] || ''),
      status_antrean: String(r['Status Antrean'] || 'MENUNGGU'),
      nik: cleanDigits(r['NIK']),
      nama_lengkap: String(r['Nama Lengkap'] || ''),
      no_kk: cleanDigits(r['No. KK']),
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
      kategori_pengguna: String(r['Kategori Pengguna'] || 'Rumah Tangga'),
      jenis_tabung: String(r['Jenis Tabung'] || 'LPG 3 Kg (Subsidi)'),
      jumlah_tabung: Number(r['Jumlah Tabung'] || 1),
      jumlah_anggota_kk: Number(r['Jumlah Anggota KK'] || 0),
      link_foto_ktp: String(r['Link Foto KTP'] || ''),
      link_foto_kk: String(r['Link Foto KK'] || ''),
      ocr_source: String(r['Sumber Baca'] || 'manual'),
      catatan: String(r['Catatan'] || ''),
      updated_at: String(r['Terakhir Update'] || ''),
      anggota_keluarga: membersByCode[qCode] || []
    });
  }

  return {
    ok: true,
    spreadsheet_url: sheets.ss.getUrl(),
    drive_enabled: SAVE_PHOTOS_ENABLED,
    items: items
  };
}

function checkDuplicate(nik, noKk, excludeCode) {
  var sheets = ensureSheets();
  var cleanNik = cleanDigits(nik);
  var cleanKk = cleanDigits(noKk);
  var waitingRows = readSheetObjects(sheets.waiting);
  var anggotaRows = readSheetObjects(sheets.anggota);

  var nikMatch = null;
  var kkMatches = [];

  for (var i = 0; i < waitingRows.length; i++) {
    var row = waitingRows[i];
    var code = String(row['Kode Antrean'] || '');
    if (excludeCode && code === excludeCode) continue;

    var rowNik = cleanDigits(row['NIK']);
    var rowKk = cleanDigits(row['No. KK']);

    if (cleanNik && rowNik === cleanNik && !nikMatch) {
      nikMatch = {
        queue_code: code,
        nama_lengkap: String(row['Nama Lengkap'] || ''),
        no_kk: rowKk,
        status_antrean: String(row['Status Antrean'] || ''),
        input_by: String(row['Petugas Input'] || ''),
        via_kk_member: false
      };
    }

    if (cleanKk && rowKk === cleanKk) {
      kkMatches.push({
        queue_code: code,
        nik: rowNik,
        nama_lengkap: String(row['Nama Lengkap'] || ''),
        status_antrean: String(row['Status Antrean'] || ''),
        input_by: String(row['Petugas Input'] || '')
      });
    }
  }

  if (cleanNik && !nikMatch) {
    for (var j = 0; j < anggotaRows.length; j++) {
      var m = anggotaRows[j];
      var mCode = String(m['Kode Antrean'] || '');
      if (excludeCode && mCode === excludeCode) continue;
      if (cleanDigits(m['NIK Anggota']) === cleanNik) {
        nikMatch = {
          queue_code: mCode,
          nama_lengkap: String(m['Nama Lengkap'] || ''),
          no_kk: cleanDigits(m['No. KK']),
          status_antrean: 'TERCATAT DI ANGGOTA KK',
          input_by: '',
          via_kk_member: true
        };
        break;
      }
    }
  }

  return {
    ok: true,
    nik_duplicate: nikMatch,
    kk_duplicates: kkMatches
  };
}

function saveApplicant(payload) {
  var sheets = ensureSheets();
  var a = payload.applicant || {};
  var members = Array.isArray(payload.members) ? payload.members : [];
  var allowDuplicateKk = Boolean(payload.allow_duplicate_kk);

  var nik = cleanDigits(a.nik);
  var noKk = cleanDigits(a.no_kk);
  if (nik.length !== 16) {
    return { ok: false, error: 'NIK harus 16 digit angka.' };
  }

  var editingCode = String(a.queue_code || '').trim();
  var waitingRows = readSheetObjects(sheets.waiting);

  var existingRowNumber = -1;
  var existingLinkKtp = '';
  var existingLinkKk = '';

  for (var i = 0; i < waitingRows.length; i++) {
    var row = waitingRows[i];
    var rowCode = String(row['Kode Antrean'] || '');
    var rowNik = cleanDigits(row['NIK']);
    var rowKk = cleanDigits(row['No. KK']);
    var rowStatus = String(row['Status Antrean'] || '');

    if (editingCode && rowCode === editingCode) {
      existingRowNumber = row._rowNumber;
      existingLinkKtp = String(row['Link Foto KTP'] || '');
      existingLinkKk = String(row['Link Foto KK'] || '');
      continue;
    }

    if (rowNik === nik) {
      return {
        ok: false,
        code: 'DUPLICATE_NIK',
        error: 'NIK ' + nik + ' sudah terdaftar atas nama ' + row['Nama Lengkap'] + ' (Kode ' + rowCode + ').'
      };
    }

    if (noKk && rowKk === noKk && !allowDuplicateKk && rowStatus !== 'DITOLAK') {
      return {
        ok: false,
        code: 'DUPLICATE_KK',
        error: 'No. KK ' + noKk + ' sudah terdaftar atas nama ' + row['Nama Lengkap'] + ' (Kode ' + rowCode + '). Centang "Izinkan No. KK Sama" jika memang diperbolehkan.'
      };
    }
  }

  var nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');
  var queueCode = editingCode || generateQueueCode(sheets.waiting);

  var linkKtp = String(a.link_foto_ktp || existingLinkKtp || '');
  var linkKk = String(a.link_foto_kk || existingLinkKk || '');

  var photoFolder = SAVE_PHOTOS_ENABLED ? getOrCreatePhotoFolder(sheets.ss) : null;
  if (photoFolder) {
    if (payload.ktp_base64) {
      linkKtp = uploadPhotoToDrive(photoFolder, payload.ktp_base64, queueCode + '_KTP_' + safeSlug(a.nama_lengkap) + '.jpg');
    }
    if (payload.kk_base64) {
      linkKk = uploadPhotoToDrive(photoFolder, payload.kk_base64, queueCode + '_KK_' + safeSlug(a.nama_lengkap) + '.jpg');
    }
  }

  var previewKtpFormula = buildSheetImageFormula(linkKtp);
  var previewKkFormula = buildSheetImageFormula(linkKk);

  var registeredAt = (existingRowNumber > 0 && a.registered_at) ? String(a.registered_at) : nowStr;

  var rowValues = [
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
    String(a.desa_kelurahan || 'BATUREJO'),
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
    previewKtpFormula,
    previewKkFormula
  ];

  var targetRow = existingRowNumber > 0 ? existingRowNumber : sheets.waiting.getLastRow() + 1;
  var range = sheets.waiting.getRange(targetRow, 1, 1, rowValues.length);
  sheets.waiting.getRange(targetRow, 5).setNumberFormat('@');
  sheets.waiting.getRange(targetRow, 7).setNumberFormat('@');
  sheets.waiting.getRange(targetRow, 15).setNumberFormat('@');
  sheets.waiting.getRange(targetRow, 16).setNumberFormat('@');
  sheets.waiting.getRange(targetRow, 27).setNumberFormat('@');
  range.setValues([rowValues]);

  if (previewKtpFormula || previewKkFormula) {
    sheets.waiting.setRowHeight(targetRow, 80);
    sheets.waiting.setColumnWidth(37, 130);
    sheets.waiting.setColumnWidth(38, 130);
  }

  // Replace Anggota_KK rows for this queueCode
  deleteRowsByQueueCode(sheets.anggota, queueCode);
  if (members.length > 0) {
    var memberRows = [];
    for (var mIdx = 0; mIdx < members.length; mIdx++) {
      var mem = members[mIdx];
      memberRows.push([
        queueCode,
        noKk,
        Number(mem.no_urut || (mIdx + 1)),
        cleanDigits(mem.nik),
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
        nowStr
      ]);
    }
    var startRow = sheets.anggota.getLastRow() + 1;
    sheets.anggota.getRange(startRow, 2, memberRows.length, 1).setNumberFormat('@');
    sheets.anggota.getRange(startRow, 4, memberRows.length, 1).setNumberFormat('@');
    sheets.anggota.getRange(startRow, 1, memberRows.length, ANGGOTA_HEADERS.length).setValues(memberRows);
  }

  return {
    ok: true,
    queue_code: queueCode,
    registered_at: registeredAt,
    updated_at: nowStr,
    link_foto_ktp: linkKtp,
    link_foto_kk: linkKk,
    spreadsheet_url: sheets.ss.getUrl()
  };
}

function updateApplicantStatus(queueCode, status) {
  if (!queueCode || !status) {
    return { ok: false, error: 'Kode antrean dan status wajib diisi.' };
  }
  var sheets = ensureSheets();
  var rows = readSheetObjects(sheets.waiting);
  var nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss');

  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i]['Kode Antrean'] || '') === queueCode) {
      sheets.waiting.getRange(rows[i]._rowNumber, 4).setValue(status);
      sheets.waiting.getRange(rows[i]._rowNumber, 36).setValue(nowStr);
      return { ok: true, queue_code: queueCode, status_antrean: status, updated_at: nowStr };
    }
  }
  return { ok: false, error: 'Kode antrean ' + queueCode + ' tidak ditemukan di Spreadsheet.' };
}

function deleteApplicant(queueCode) {
  if (!queueCode) {
    return { ok: false, error: 'Kode antrean wajib diisi.' };
  }
  var sheets = ensureSheets();
  var deletedMain = deleteRowsByQueueCode(sheets.waiting, queueCode);
  deleteRowsByQueueCode(sheets.anggota, queueCode);
  if (deletedMain === 0) {
    return { ok: false, error: 'Kode antrean ' + queueCode + ' tidak ditemukan.' };
  }
  return { ok: true, queue_code: queueCode };
}

function deleteRowsByQueueCode(sheet, queueCode) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  var codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  var deleted = 0;
  for (var r = codes.length - 1; r >= 0; r--) {
    if (String(codes[r][0] || '') === queueCode) {
      sheet.deleteRow(r + 2);
      deleted++;
    }
  }
  return deleted;
}

function generateQueueCode(sheet) {
  var today = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyMMdd');
  var prefix = 'LPG-' + today + '-';
  var lastRow = sheet.getLastRow();
  var maxSeq = 0;
  if (lastRow >= 2) {
    var vals = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < vals.length; i++) {
      var code = String(vals[i][0] || '');
      if (code.indexOf(prefix) === 0) {
        var seq = parseInt(code.substring(prefix.length), 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    }
  }
  var nextStr = ('000' + (maxSeq + 1)).slice(-3);
  return prefix + nextStr;
}

function uploadPhotoToDrive(folder, dataUrlOrBase64, fileName) {
  var base64 = dataUrlOrBase64;
  var mime = 'image/jpeg';
  var match = String(dataUrlOrBase64).match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    mime = match[1];
    base64 = match[2];
  }
  var bytes = Utilities.base64Decode(base64);
  var blob = Utilities.newBlob(bytes, mime, fileName);
  var file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (err) {
    // Tetap kembalikan URL file jika kebijakan org membatasi sharing publik
  }
  return file.getUrl();
}

function buildSheetImageFormula(driveUrl) {
  if (!driveUrl) return '';
  var match = String(driveUrl).match(/\/d\/([a-zA-Z0-9_-]+)/) || String(driveUrl).match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (!match || !match[1]) return '';
  return '=IMAGE("https://drive.google.com/uc?export=view&id=' + match[1] + '")';
}

function readSheetObjects(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  var values = sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues();
  var headers = values[0];
  var list = [];
  for (var r = 1; r < values.length; r++) {
    var obj = { _rowNumber: r + 1 };
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[r][c];
    }
    list.push(obj);
  }
  return list;
}

function cleanDigits(val) {
  return String(val || '').replace(/\D+/g, '');
}

function safeSlug(str) {
  return String(str || 'WARGA').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
