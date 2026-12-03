/**
 * Accommodation Manager - Google Apps Script backend (v3).
 * Reads the Registrations / Participants / Payments tabs of your REGISTRATION sheet,
 * lets admins allocate rooms, and writes everything to a Master sheet.
 * Paste into the Apps Script editor of a NEW, separate Google Sheet (see SETUP.md).
 */
const CONFIG = {
  REG_SPREADSHEET_ID: 'PASTE_REGISTRATION_SPREADSHEET_ID',  // id from the registration sheet's web address (/d/<ID>/edit)
  REGISTRATIONS_TAB: 'Registrations',
  PARTICIPANTS_TAB: 'Participants',
  PAYMENTS_TAB: 'Payments',
  MASTER_SPREADSHEET_ID: '',            // '' = a "Master" tab in THIS sheet; or paste another sheet's id
  APPROVED_WORDS: 'approved|verified|paid|received|cleared|confirmed|complete|success',  // payment words that count as approved
  NO_STAY_WORDS: '^(no|none|own|self|without|not required|day|local)',                    // Stay Type words meaning "no room needed"
  // When an admin approves a payment on the website, also write it back to the registration sheet
  // (Registrations > Payment Status, Payments > Verification Status + Verified By). Needs edit access to that sheet.
  WRITE_BACK_PAYMENT: true,
  APPROVED_VALUE: 'Approved',
  PENDING_VALUE: 'Pending'
};

const ROOM_H = ['id','ord','building','room','ac','category','beds','floor','max','gender','remarks','keyPid','keyBy','keyAt','venue'];
const PEOPLE_H = ['pid','regId','name','age','gender','category','stay','blanket','district','center','mobile','regType','contact','members','amount','method','payStatus','verification','received','txn','payDate','regStatus','regRemarks','regAt','pay','needs','allocation','roomId','building','room','allocBy','allocAt','shot','payBy','payAt','payManual','pAmount'];
const LOG_H = ['time','admin','action','pid','name','details'];
// Two venues share ONE spreadsheet. Every room belongs to a venue (empty = Kashi Vishwanath).
const DEFAULT_VENUE = 'Kashi Vishwanath';
const BSS = 'Biswanath Seva Samity';
const VENUE_BUILDINGS = {
  'Kashi Vishwanath': ['Satyam','Shivam','Sundaram','Whitehouse','Suite'],
  'Biswanath Seva Samity': ['Front Building','Annex Building','New Building']
};
const venueOf_ = r => (r && r.venue) || DEFAULT_VENUE;
const venueParam_ = v => VENUE_BUILDINGS[v] ? v : DEFAULT_VENUE;
const NUM = ['ord','beds','floor','max'];

// ===================== setup =====================
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const mk = n => ss.getSheetByName(n) || ss.insertSheet(n);
  const head = (sh, H, textCols) => {
    ensure_(sh, 2, H.length);
    sh.getRange(1, 1, sh.getMaxRows(), H.length).setNumberFormat(textCols ? '@' : 'General');
    sh.getRange(1, 1, 1, H.length).setValues([H]); sh.setFrozenRows(1);
  };
  const r = mk('Rooms'); head(r, ROOM_H, false);
  r.getRange(1, 4, r.getMaxRows(), 1).setNumberFormat('@');
  if (r.getLastRow() < 2) { const rows = seedRooms_().map(x => ROOM_H.map(h => x[h] === undefined ? '' : x[h])); r.getRange(2, 1, rows.length, ROOM_H.length).setValues(rows); }
  head(mk('People'), PEOPLE_H, true);
  head(mk('Log'), LOG_H, true);
  const a = mk('Admins');
  if (a.getLastRow() < 2) a.getRange(1, 1, 4, 2).setValues([['Name', 'Password'], ['Admin 1', 'change-me-1'], ['Admin 2', 'change-me-2'], ['Admin 3', 'change-me-3']]);
  writeMaster_();
  Logger.log('Setup done. Edit the Admins tab, then run installTrigger, then deploy as a web app.');
}
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'syncTrigger') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncTrigger').timeBased().everyMinutes(5).create();
}
function syncTrigger() { withLock_(() => { sync_(); writeMaster_(); }); }

// [room, AC/Non-AC, category, beds, floor, maximum, gender rule, remarks, building]
const ROOM_TABLE = [
  ['4', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Satyam'],
  ['5', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Satyam'],
  ['6', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Satyam'],
  ['7', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Satyam'],
  ['8', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Satyam'],
  ['9', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Satyam'],
  ['14', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Shivam'],
  ['15', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Shivam'],
  ['16', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Shivam'],
  ['23', 'Non-AC', 'Regular', 5, 0, 0, '', '', 'Satyam'],
  ['24', 'Non-AC', 'Regular', 5, 0, 0, '', '', 'Satyam'],
  ['25', 'Non-AC', 'Regular', 5, 0, 0, '', '', 'Satyam'],
  ['26', 'Non-AC', 'Regular', 5, 0, 0, '', '', 'Satyam'],
  ['27', 'Non-AC', 'Regular', 5, 0, 0, '', '', 'Satyam'],
  ['28', 'Non-AC', 'Regular', 5, 0, 0, '', '', 'Satyam'],
  ['29', 'Non-AC', 'Regular', 5, 0, 0, '', '', 'Satyam'],
  ['30', 'Non-AC', 'Regular', 5, 0, 0, '', '', 'Satyam'],
  ['31', 'Non-AC', 'Regular', 5, 0, 1, '', 'Special', 'Satyam'],
  ['10', 'AC', 'Regular', 6, 0, 4, '', 'Special', 'Shivam'],
  ['11', 'AC', 'Regular', 4, 0, 2, '', '', 'Shivam'],
  ['12', 'AC', 'Regular', 4, 0, 2, '', '', 'Shivam'],
  ['13', 'AC', 'Regular', 4, 0, 2, '', '', 'Shivam'],
  ['17', 'AC', 'Regular', 8, 6, 0, '', 'Special with 2 washrooms', 'Shivam'],
  ['18', 'AC', 'Regular', 4, 0, 2, '', '', 'Shivam'],
  ['19', 'AC', 'Regular', 4, 0, 2, '', '', 'Shivam'],
  ['20', 'AC', 'Regular', 4, 0, 2, '', '', 'Shivam'],
  ['21', 'AC', 'Regular', 6, 1, 0, '', 'Special', 'Shivam'],
  ['22', 'AC', 'Regular', 10, 5, 0, '', 'Special', 'Shivam'],
  ['32', 'AC', 'Regular', 5, 0, 1, 'Female', '', 'Sundaram'],
  ['33', 'AC', 'Regular', 5, 0, 1, 'Female', '', 'Sundaram'],
  ['34', 'AC', 'Regular', 5, 0, 1, 'Female', '', 'Sundaram'],
  ['35', 'AC', 'Regular', 5, 0, 1, 'Female', '', 'Sundaram'],
  ['36', 'AC', 'Regular', 5, 0, 1, 'Female', '', 'Sundaram'],
  ['37', 'AC', 'Regular', 5, 0, 1, 'Female', '', 'Sundaram'],
  ['38', 'AC', 'W/H (Whitehouse)', 4, 2, 2, '', '', 'Whitehouse'],
  ['39', 'AC', 'W/H (Whitehouse)', 4, 2, 2, '', 'Yuva', 'Whitehouse'],
  ['40', 'AC', 'W/H (Whitehouse)', 4, 2, 2, '', 'Yuva', 'Whitehouse'],
  ['41', 'AC', 'W/H (Whitehouse)', 4, 2, 2, '', '', 'Whitehouse'],
  ['1', 'AC', 'Suite', 10, 10, 0, '', '', 'Suite'],
  ['2', 'AC', 'Suite', 10, 10, 0, '', '', 'Suite'],
  ['3', 'AC', 'Suite', 10, 10, 0, '', '', 'Suite'],
  ['1B ground floor', 'AC', 'Suite', 8, 3, 0, '', '', 'Suite'],
  ['1', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Satyam'],
  ['2', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Satyam'],
  ['3', 'Non-AC', 'Regular', 4, 0, 1, '', '', 'Satyam'],
];
// Biswanath Seva Samity (Malia): 39 rooms x 5 + 2 halls (60 + 40) = 295 places.  [room, category, beds, remarks, building]
function bssRooms_() {
  const rows = [], B = ['Front Building', 'Annex Building', 'New Building'];
  const add = (room, cat, beds, rem, b) => rows.push([room, cat, beds, rem, b]);
  for (let n = 1; n <= 15; n++) if (n !== 14) add(String(n), 'Regular', 5, 'Ground floor', B[0]);
  for (let n = 16; n <= 23; n++) add(String(n), 'Regular', 5, '1st floor', B[0]);
  add('Hall', 'Hall', 60, '1st floor hall, 2 washrooms', B[0]);
  add('1', 'Regular', 5, 'Ground floor', B[1]);
  for (let n = 2; n <= 9; n++) add(String(n), 'Regular', 5, '1st floor', B[1]);
  for (let n = 1; n <= 2; n++) add(String(n), 'Regular', 5, 'Ground floor', B[2]);
  for (let n = 3; n <= 8; n++) add(String(n), 'Regular', 5, '1st floor', B[2]);
  add('Hall', 'Hall', 40, 'Ground floor hall, 2 washrooms', B[2]);
  return rows.map((t, i) => ({ id: 'b' + (i + 1), ord: 100 + i, building: t[4], room: t[0], ac: 'Non-AC', category: t[1], beds: t[2], floor: 0, max: 0, gender: '', remarks: t[3], venue: BSS }));
}
// Run ONCE on an existing system: adds the Biswanath rooms to the same Rooms tab (safe to run twice).
function addBiswanathRooms() {
  const have = read_('Rooms', ROOM_H);
  if (have.some(r => r.venue === BSS)) { Logger.log('Biswanath rooms already exist.'); return; }
  const sh = sheet_('Rooms'), rows = bssRooms_().map(x => ROOM_H.map(h => x[h] === undefined ? '' : x[h]));
  ensure_(sh, sh.getLastRow() + rows.length + 2, ROOM_H.length);
  sh.getRange(1, 1, 1, ROOM_H.length).setValues([ROOM_H]);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, ROOM_H.length).setValues(rows);
  props_().setProperty('ver', String(Number(ver_()) + 1)); dropBld_();
  writeMaster_();
  Logger.log(rows.length + ' Biswanath rooms added.');
}
function seedRooms_() {
  return ROOM_TABLE.map((t, i) => ({ id: 'r' + (i + 1), ord: i, building: t[8], room: t[0], ac: t[1], category: t[2], beds: t[3], floor: t[4], max: t[5], gender: t[6], remarks: t[7], venue: DEFAULT_VENUE })).concat(bssRooms_());
}
// Run ONCE if your Rooms tab already exists: sets the building names to match ROOM_TABLE (nothing else is changed).
function fixBuildings() {
  const key = (room, ac, cat) => [String(room).trim().toLowerCase(), ac, cat].join('|');
  const want = {}; ROOM_TABLE.forEach(t => { want[key(t[0], t[1], t[2])] = t[8]; });
  let n = 0;
  read_('Rooms', ROOM_H).forEach(r => { const b = want[key(r.room, r.ac, r.category)]; if (b && b !== r.building) { r.building = b; writeRow_('Rooms', ROOM_H, r); n++; } });
  props_().setProperty('ver', String(Number(ver_()) + 1));
  dropBld_();
  writeMaster_();
  Logger.log(n + ' rooms updated.');
}

// ===================== helpers =====================
const sheet_ = n => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n);
const norm_ = s => String(s === null || s === undefined ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
function cell_(x) { if (x instanceof Date) return x.toISOString(); return x === null || x === undefined ? '' : String(x).trim(); }
function normId_(x) { const s = cell_(x); return /^\d+$/.test(s) ? (s.length < 4 ? ('0000' + s).slice(-4) : s) : s; }  // 1 -> 0001
function ensure_(sh, rows, cols) {
  if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
}
function read_(n, H) {
  const v = sheet_(n).getDataRange().getValues(), out = [];
  for (let i = 1; i < v.length; i++) {
    const o = {};
    H.forEach((h, j) => { const x = v[i][j]; o[h] = NUM.indexOf(h) >= 0 ? (Number(x) || 0) : cell_(x); });
    if (o[H[0]] !== '') { o._row = i + 1; out.push(o); }
  }
  return out;
}
function writeRow_(n, H, o) { sheet_(n).getRange(o._row, 1, 1, H.length).setValues([H.map(h => o[h] === undefined ? '' : o[h])]); }
function log_(admin, action, p, details) { sheet_('Log').appendRow([new Date().toISOString(), admin, action, p ? p.pid : '', p ? p.name : '', details || '']); }
const props_ = () => PropertiesService.getScriptProperties();
const ver_ = () => props_().getProperty('ver') || '1';
function dropBld_() { const c = CacheService.getScriptCache(); c.remove('bld'); Object.keys(VENUE_BUILDINGS).forEach(v => c.remove('bld_' + v)); }
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { const r = fn(); props_().setProperty('ver', String(Number(ver_()) + 1)); return r; } finally { lock.releaseLock(); dropBld_(); }
}
function gender_(g) {
  const s = norm_(g);
  if (!s) return '';
  if (/^(m|male|man|boy|gents|gent)$/.test(s)) return 'Male';
  if (/^(f|female|woman|girl|ladies|lady)$/.test(s)) return 'Female';
  return 'Other';
}

// ===================== registration sheet -> People tab =====================
function tbl_(sh) {
  const v = sh.getDataRange().getValues(), out = [];
  if (v.length < 1) return out;
  const H = v[0].map(norm_);
  for (let i = 1; i < v.length; i++) { const o = { _row: i + 1 }; H.forEach((h, j) => { if (h) o[h] = cell_(v[i][j]); }); out.push(o); }
  return out;
}
function sync_() {
  if (!CONFIG.REG_SPREADSHEET_ID || CONFIG.REG_SPREADSHEET_ID.indexOf('PASTE') === 0) throw new Error('REG_SPREADSHEET_ID is not set in Code.gs.');
  const ss = SpreadsheetApp.openById(CONFIG.REG_SPREADSHEET_ID);
  const get = n => { const sh = ss.getSheetByName(n); if (!sh) throw new Error('Tab "' + n + '" was not found in the registration sheet.'); return tbl_(sh); };
  const regs = get(CONFIG.REGISTRATIONS_TAB), parts = get(CONFIG.PARTICIPANTS_TAB), pays = get(CONFIG.PAYMENTS_TAB);
  const okRe = new RegExp('^(' + CONFIG.APPROVED_WORDS + ')', 'i'), noStay = new RegExp(CONFIG.NO_STAY_WORDS, 'i');
  const R = {}; regs.forEach(r => { const id = normId_(r.registrationid); if (id) R[id] = r; });
  const P = {};
  pays.forEach(p => {
    const id = normId_(p.registrationid); if (!id) return;
    const x = P[id] || (P[id] = { received: 0, ok: false, txn: '', date: '', ver: '', shot: '', by: '' });
    x.received += parseFloat(p.amountreceived) || 0;
    if (okRe.test(p.verificationstatus || '')) x.ok = true;
    if (p.transactionid) x.txn = p.transactionid;
    if (p.paymentdate) x.date = p.paymentdate;
    if (p.verificationstatus) x.ver = p.verificationstatus;
    if (p.screenshotlink) x.shot = p.screenshotlink;
    if (p.verifiedby) x.by = p.verifiedby;
  });
  const people = read_('People', PEOPLE_H), byPid = {}; people.forEach(p => { byPid[p.pid] = p; });
  const ord = {}; let added = 0, seen = 0;
  parts.forEach(p => {
    const regId = normId_(p.registrationid), name = p.participantname;
    if (!regId || !name) return;
    ord[regId] = (ord[regId] || 0) + 1;
    const pid = regId + '-' + ord[regId], r = R[regId] || {}, pay = P[regId] || { received: 0, ok: false, txn: '', date: '', ver: '', shot: '', by: '' };
    const payState = /cancel|reject|void|duplicate|declin/i.test(r.registrationstatus || '') ? 'cancelled' : ((okRe.test(r.paymentstatus || '') || pay.ok) ? 'approved' : 'pending');
    const stay = p.staytype || '';
    const fresh = { regId: regId, name: name, age: p.age || '', gender: gender_(p.gender), category: p.category || '', stay: stay, blanket: p.blanketsleepingbag || '',
      district: p.district || r.district || '', center: p.center || r.center || '', mobile: p.mobile || '', regType: r.registrationtype || '', contact: r.contactnumber || '',
      members: r.totalmembers || '', amount: r.totalamount || '', method: r.paymentmethod || '', payStatus: r.paymentstatus || '', verification: pay.ver || '',
      received: pay.received ? String(pay.received) : '', txn: pay.txn || '', payDate: pay.date || '', regStatus: r.registrationstatus || '', regRemarks: r.adminremarks || '',
      regAt: r.submissiondate || '', pAmount: p.amount || '', shot: pay.shot || '', payBy: pay.by || '', pay: payState, needs: (stay && noStay.test(stay)) ? 'No' : 'Yes' };
    let x = byPid[pid]; seen++;
    if (x) { const m = x.payManual, pb = x.payBy, pa = x.payAt; Object.assign(x, fresh); if (m) { x.payManual = m; x.payBy = pb; x.payAt = pa; if (x.pay !== 'cancelled') x.pay = m; } }
    else { x = Object.assign({ pid: pid, allocation: 'Not allocated', roomId: '', building: '', room: '', allocBy: '', allocAt: '', payAt: '', payManual: '' }, fresh); people.push(x); byPid[pid] = x; added++; }
  });
  const sh = sheet_('People');
  ensure_(sh, people.length + 2, PEOPLE_H.length);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), PEOPLE_H.length).clearContent();
  if (people.length) sh.getRange(2, 1, people.length, PEOPLE_H.length).setValues(people.map(p => PEOPLE_H.map(h => p[h] === undefined ? '' : p[h])));
  props_().setProperty('lastSync', new Date().toISOString());
  return { added: added, total: seen };
}

// ===================== People tab -> Master sheet =====================
function masterSheet_() {
  const ss = CONFIG.MASTER_SPREADSHEET_ID ? SpreadsheetApp.openById(CONFIG.MASTER_SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName('Master') || ss.insertSheet('Master');
}
function writeMaster_() {
  const people = read_('People', PEOPLE_H), rooms = {};
  read_('Rooms', ROOM_H).forEach(r => { rooms[r.id] = r; });
  const head = ['Registration ID','Participant ID','Participant Name','Age','Gender','Category','Stay Type','Blanket / Sleeping Bag','District','Center','Mobile','Registration Type','Contact Number','Total Members','Total Amount','Payment Method','Payment Status','Verification Status','Amount Received','Transaction ID','Payment Date','Registration Status','Admin Remarks','Submitted On','Payment Approved','Needs Stay','Allocation Status','Building','Room','Room Type','Allocated By','Allocated On','Payment Verified By','Payment Verified On','Payment Screenshot','Participant Amount','Key Holder','Venue'];
  const rows = people.map(p => {
    const rm = p.allocation === 'Allocated' ? rooms[p.roomId] : null;
    return [p.regId, p.pid, p.name, p.age, p.gender, p.category, p.stay, p.blanket, p.district, p.center, p.mobile, p.regType, p.contact, p.members, p.amount, p.method, p.payStatus, p.verification, p.received, p.txn, p.payDate, p.regStatus, p.regRemarks, p.regAt,
      p.pay === 'approved' ? 'Yes' : p.pay === 'cancelled' ? 'Cancelled' : 'No', p.needs, p.allocation, rm ? rm.building : '', rm ? rm.room : '', rm ? rm.ac + ' ' + rm.category : '', p.allocBy, p.allocAt, p.payBy, p.payAt, p.shot, p.pAmount, rm && rm.keyPid === p.pid ? 'Yes' : '', rm ? venueOf_(rm) : ''];
  });
  const sh = masterSheet_();
  sh.clear(); ensure_(sh, rows.length + 2, head.length);
  sh.getRange(1, 1, rows.length + 1, head.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#D04A02').setFontColor('#FFFFFF');
  if (rows.length) sh.getRange(2, 1, rows.length, head.length).setValues(rows);
  sh.setFrozenRows(1);
}

// ===================== web app =====================
const out_ = s => ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
const who_ = t => t ? CacheService.getScriptCache().get('tok_' + t) : null;
function login_(b) {
  const name = String(b.name || '').trim().toLowerCase(), pw = String(b.password || '');
  const v = sheet_('Admins').getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (pw && String(v[i][0]).trim().toLowerCase() === name && String(v[i][1]) === pw) {
      const t = Utilities.getUuid() + Utilities.getUuid();
      CacheService.getScriptCache().put('tok_' + t, String(v[i][0]).trim(), 21600);
      return { token: t, name: String(v[i][0]).trim() };
    }
  }
  Utilities.sleep(800);
  return { error: 'Wrong name or password.' };
}
function roomMap_() { const m = {}; read_('Rooms', ROOM_H).forEach(r => { m[r.id] = r; }); return m; }

// General profile: search only. Returns just name, registration id, centre, allocation status and room.
function find_(q) {
  q = String(q || '').trim();
  if (q.length < 2) return { results: [] };
  const people = read_('People', PEOPLE_H), rooms = roomMap_();
  let hits;
  if (/^\d{1,6}(-\d+)?$/.test(q)) { const a = q.split('-'), id = normId_(a[0]); hits = people.filter(p => p.regId === id && (!a[1] || p.pid === id + '-' + a[1])); }
  else { if (q.length < 3) return { results: [], hint: 'Type at least 3 letters.' }; const l = q.toLowerCase(); hits = people.filter(p => p.name.toLowerCase().indexOf(l) >= 0); }
  return { results: hits.slice(0, 15).map(p => {
    const rm = p.allocation === 'Allocated' ? rooms[p.roomId] : null;
    return { name: p.name, regId: p.regId, center: p.center, venue: rm ? venueOf_(rm) : '', building: rm ? rm.building : '', room: rm ? rm.room : '',
      status: rm ? 'Allocated' : p.pay === 'approved' ? 'Pending allocation' : p.pay === 'cancelled' ? 'Not eligible' : 'Awaiting payment approval' };
  }) };
}
// General (no login): who is staying in each building. Only room, name and participant ID are shared.
function buildings_(venue) {
  const rooms = read_('Rooms', ROOM_H).filter(r => venueOf_(r) === venue).sort((a, b) => a.ord - b.ord), byRoom = {};
  read_('People', PEOPLE_H).filter(p => p.allocation === 'Allocated').forEach(p => { (byRoom[p.roomId] = byRoom[p.roomId] || []).push(p); });
  const out = [], idx = {};
  rooms.forEach(r => {
    let b = idx[r.building];
    if (!b) { b = idx[r.building] = { name: r.building, rooms: 0, capacity: 0, allocated: 0, left: 0, people: [] }; out.push(b); }
    const occ = (byRoom[r.id] || []).sort((x, y) => x.pid.localeCompare(y.pid));
    b.rooms++; b.capacity += r.beds + r.floor + r.max; b.allocated += occ.length;
    occ.forEach(p => b.people.push({ room: r.room, name: p.name, id: p.pid }));
  });
  out.forEach(b => { b.left = b.capacity - b.allocated; });
  return { buildings: out };
}
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'buildings') {
    const v = venueParam_(p.venue), c = CacheService.getScriptCache(); let s = c.get('bld_' + v);
    if (!s) { s = JSON.stringify(buildings_(v)); try { c.put('bld_' + v, s, 20); } catch (x) {} }
    return out_(s);
  }
  if (p.action === 'find') return out_(JSON.stringify(find_(p.q)));
  return out_(JSON.stringify({ ok: true, app: 'Accommodation Manager' }));
}
function adminPayload_(admin, venue) {
  venue = venueParam_(venue);
  const rooms = roomMap_();
  const roomsArr = read_('Rooms', ROOM_H).filter(r => venueOf_(r) === venue).sort((a, b) => a.ord - b.ord).map(r => { delete r._row; return r; });
  const raw = read_('People', PEOPLE_H);
  const people = raw.map(p => {
    const rm = p.allocation === 'Allocated' ? rooms[p.roomId] : null;
    return { pid: p.pid, regId: p.regId, name: p.name, age: p.age, gender: p.gender, category: p.category, stay: p.stay, needs: p.needs, district: p.district, center: p.center, regType: p.regType, contact: p.contact, mobile: p.mobile,
      pay: p.pay, regAt: p.regAt, allocation: p.allocation, roomId: p.roomId, venue: rm ? venueOf_(rm) : '', building: rm ? rm.building : '', room: rm ? rm.room : '' };
  });
  const pm = {};
  raw.forEach(p => { const x = pm[p.regId] || (pm[p.regId] = { regId: p.regId, type: p.regType, center: p.center, district: p.district, contact: p.contact, amount: p.amount, received: p.received, txn: p.txn, payDate: p.payDate, shot: p.shot, payStatus: p.payStatus, verification: p.verification, pay: p.pay, payBy: p.payBy, payAt: p.payAt, names: [], allocated: 0 }); x.names.push(p.name); if (p.allocation === 'Allocated') x.allocated++; });
  const payments = Object.keys(pm).sort().map(k => pm[k]);
  const meta = { lastSync: props_().getProperty('lastSync') || '', ver: ver_() };
  try { meta.masterUrl = masterSheet_().getParent().getUrl(); } catch (x) {}
  return { rooms: roomsArr, people: people, payments: payments, meta: meta, admin: admin };
}
function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents), a = b.action;
    if (a === 'login') return out_(JSON.stringify(login_(b)));
    const admin = who_(b.token);
    if (!admin) return out_(JSON.stringify({ error: 'auth' }));
    if (a === 'data') return out_(JSON.stringify(b.ver && String(b.ver) === ver_() ? { same: true, admin: admin } : adminPayload_(admin, b.venue)));
    if (a === 'detail') return out_(JSON.stringify(detail_(b.pid)));
    if (a === 'regDetail') return out_(JSON.stringify(regDetail_(b.regId)));
    const fn = { setKey: setKey_, setPayment: setPayment_, allocate: allocate_, unallocate: unallocate_, sync: syncAction_, editRoom: editRoom_, bulkBuilding: bulkBuilding_ }[a];
    if (!fn) throw new Error('Unknown action');
    let res;
    withLock_(() => { res = fn(b, admin); writeMaster_(); });
    return out_(JSON.stringify(Object.assign({ ok: true }, res, adminPayload_(admin, b.venue))));
  } catch (err) { return out_(JSON.stringify({ error: String(err && err.message || err) })); }
}

// ===================== admin actions (run inside a lock) =====================
function detail_(pid) {
  const all = read_('People', PEOPLE_H), p = all.filter(x => x.pid === String(pid))[0];
  if (!p) throw new Error('Person not found. Try Sync.');
  const rooms = roomMap_();
  return { reg: { regId: p.regId, type: p.regType, district: p.district, center: p.center, contact: p.contact, mobile: p.mobile, members: p.members, amount: p.amount, received: p.received,
      method: p.method, payStatus: p.payStatus, verification: p.verification, txn: p.txn, payDate: p.payDate, regStatus: p.regStatus, remarks: p.regRemarks, regAt: p.regAt,
      category: p.category, stay: p.stay, blanket: p.blanket, allocBy: p.allocBy, allocAt: p.allocAt, shot: p.shot, payBy: p.payBy, payAt: p.payAt },
    members: all.filter(x => x.regId === p.regId).map(x => { const rm = x.allocation === 'Allocated' ? rooms[x.roomId] : null;
      return { pid: x.pid, name: x.name, gender: x.gender, age: x.age, pay: x.pay, needs: x.needs, allocation: x.allocation, building: rm ? rm.building : '', room: rm ? rm.room : '' }; }) };
}
function regDetail_(regId) {
  const id = normId_(regId), all = read_('People', PEOPLE_H).filter(p => p.regId === id);
  if (!all.length) throw new Error('Registration not found. Try Sync.');
  const p = all[0], rooms = roomMap_();
  return { reg: { regId: id, type: p.regType, district: p.district, center: p.center, contact: p.contact, members: p.members, amount: p.amount, received: p.received, method: p.method,
      payStatus: p.payStatus, verification: p.verification, txn: p.txn, payDate: p.payDate, shot: p.shot, regStatus: p.regStatus, remarks: p.regRemarks, regAt: p.regAt, pay: p.pay, payBy: p.payBy, payAt: p.payAt },
    members: all.map(x => { const rm = x.allocation === 'Allocated' ? rooms[x.roomId] : null;
      return { pid: x.pid, name: x.name, age: x.age, gender: x.gender, category: x.category, stay: x.stay, blanket: x.blanket, mobile: x.mobile, pAmount: x.pAmount, pay: x.pay, needs: x.needs, allocation: x.allocation, building: rm ? rm.building : '', room: rm ? rm.room : '' }; }) };
}
function dropKeys_(pids, keepRoomId) {   // a key holder who moves out of a room no longer holds that room's key
  read_('Rooms', ROOM_H).forEach(r => { if (r.keyPid && pids.indexOf(r.keyPid) >= 0 && r.id !== keepRoomId) { r.keyPid = ''; r.keyBy = ''; r.keyAt = ''; writeRow_('Rooms', ROOM_H, r); } });
}
function setKey_(b, admin) {
  const R = read_('Rooms', ROOM_H).filter(r => r.id === String(b.roomId))[0];
  if (!R) throw new Error('That room no longer exists.');
  const pid = String(b.pid || ''); let who = null;
  if (pid) { who = read_('People', PEOPLE_H).filter(p => p.pid === pid && p.allocation === 'Allocated' && p.roomId === R.id)[0]; if (!who) throw new Error('That person is not staying in this room.'); }
  R.keyPid = pid; R.keyBy = pid ? admin : ''; R.keyAt = pid ? new Date().toISOString() : '';
  writeRow_('Rooms', ROOM_H, R);
  log_(admin, pid ? 'Key handed over' : 'Key cleared', who, 'Room ' + R.room);
  return {};
}
function syncAction_(b, admin) { const s = sync_(); log_(admin, 'Sync', null, s.total + ' people, ' + s.added + ' new'); return { synced: s }; }

// Approve (or undo) a payment for a whole registration. Optionally writes it back to the registration sheet.
function setPayment_(b, admin) {
  const id = normId_(b.regId), st = b.status === 'approved' ? 'approved' : b.status === 'pending' ? 'pending' : '';
  if (!st) throw new Error('Invalid payment status.');
  const rows = read_('People', PEOPLE_H).filter(p => p.regId === id);
  if (!rows.length) throw new Error('Registration not found. Try Sync.');
  if (rows.some(p => p.pay === 'cancelled')) throw new Error('This registration is cancelled.');
  if (st === 'pending') { const n = rows.filter(p => p.allocation === 'Allocated').length; if (n) throw new Error(n + ' of the people in this registration already have rooms. Unallocate them first.'); }
  const now = new Date().toISOString();
  rows.forEach(p => { p.pay = st; p.payManual = st; p.payBy = admin; p.payAt = now; writeRow_('People', PEOPLE_H, p); });
  log_(admin, st === 'approved' ? 'Payment approved' : 'Payment set to pending', rows[0], 'Reg ' + id + ' (' + rows.length + ' people)');
  return { regId: id, wb: writeBack_(id, st === 'approved', admin) };
}
function writeBack_(id, approved, admin) {
  if (!CONFIG.WRITE_BACK_PAYMENT) return 'off';
  try {
    const ss = SpreadsheetApp.openById(CONFIG.REG_SPREADSHEET_ID), val = approved ? CONFIG.APPROVED_VALUE : CONFIG.PENDING_VALUE;
    const setCols = (tabName, setters) => {
      const sh = ss.getSheetByName(tabName), v = sh.getDataRange().getValues(), H = v[0].map(norm_), ix = H.indexOf('registrationid');
      for (let i = 1; i < v.length; i++) if (normId_(v[i][ix]) === id) Object.keys(setters).forEach(h => { const c = H.indexOf(h); if (c >= 0) sh.getRange(i + 1, c + 1).setValue(setters[h]); });
    };
    setCols(CONFIG.REGISTRATIONS_TAB, { paymentstatus: val });
    setCols(CONFIG.PAYMENTS_TAB, { verificationstatus: val, verifiedby: approved ? admin : '' });
    return 'ok';
  } catch (e) { return 'failed: ' + (e && e.message || e); }
}

function allocate_(b, admin) {
  const pids = (b.pids || []).map(String).slice(0, 60), rid = String(b.roomId);
  if (!pids.length) throw new Error('Nobody selected.');
  const all = read_('People', PEOPLE_H), R = read_('Rooms', ROOM_H).filter(x => x.id === rid)[0];
  if (!R) throw new Error('That room no longer exists.');
  const sel = pids.map(id => { const p = all.filter(x => x.pid === id)[0]; if (!p) throw new Error('Person not found. Try Sync.'); return p; });
  sel.forEach(p => { if (p.pay !== 'approved') throw new Error(p.name + ' cannot be allocated: payment is ' + (p.pay === 'cancelled' ? 'cancelled' : 'not approved yet') + '.'); });
  const T = R.beds + R.floor + R.max;
  const o = all.filter(x => x.allocation === 'Allocated' && x.roomId === rid && pids.indexOf(x.pid) < 0).length;
  if (o + sel.length > T) throw new Error(o >= T ? 'Room ' + R.room + ' is FILLED UP.' : 'Room ' + R.room + ' has only ' + (T - o) + ' place(s) left, but ' + sel.length + ' are being allocated.');
  if (R.gender) sel.forEach(p => { if (p.gender !== R.gender) throw new Error('Room ' + R.room + ' is for ' + R.gender + ' guests only (' + p.name + ' is ' + (p.gender || 'not set') + ').'); });
  const now = new Date().toISOString();
  sel.forEach(p => {
    const was = p.allocation === 'Allocated' ? p.building + ' Room ' + p.room + ' -> ' : '';
    p.allocation = 'Allocated'; p.roomId = rid; p.building = R.building; p.room = R.room; p.allocBy = admin; p.allocAt = now;
    writeRow_('People', PEOPLE_H, p); log_(admin, was ? 'Moved' : 'Allocated', p, was + R.building + ' Room ' + R.room);
  });
  dropKeys_(pids, rid);
  return { rem: T - o - sel.length, count: sel.length };
}
function unallocate_(b, admin) {
  const pids = (b.pids || []).map(String).slice(0, 30), all = read_('People', PEOPLE_H);
  pids.forEach(id => {
    const p = all.filter(x => x.pid === id)[0]; if (!p || p.allocation !== 'Allocated') return;
    const was = p.building + ' Room ' + p.room;
    p.allocation = 'Not allocated'; p.roomId = ''; p.building = ''; p.room = ''; p.allocBy = ''; p.allocAt = '';
    writeRow_('People', PEOPLE_H, p); log_(admin, 'Unallocated', p, was);
  });
  dropKeys_(pids, '');
  return {};
}
function editRoom_(b, admin) {
  const R = read_('Rooms', ROOM_H).filter(r => r.id === String(b.id))[0];
  if (!R) throw new Error('That room no longer exists.');
  const n = v => Math.max(0, Math.min(500, Math.floor(Number(v) || 0)));
  const beds = n(b.beds), floor = n(b.floor), max = n(b.max), gender = String(b.gender || '');
  if (['', 'Male', 'Female'].indexOf(gender) < 0) throw new Error('Invalid gender rule.');
  if ((VENUE_BUILDINGS[venueOf_(R)] || []).indexOf(b.building) < 0 && b.building !== R.building) throw new Error('Invalid building.');
  const occ = read_('People', PEOPLE_H).filter(p => p.allocation === 'Allocated' && p.roomId === R.id);
  if (beds + floor + max < occ.length) throw new Error(occ.length + ' people are already in this room, so capacity cannot be below ' + occ.length + '.');
  if (gender && occ.some(p => p.gender !== gender)) throw new Error('Current guests do not match that gender rule.');
  const o = Object.assign({}, R, { building: b.building, beds: beds, floor: floor, max: max, gender: gender, remarks: String(b.remarks || '').trim().slice(0, 80) });
  writeRow_('Rooms', ROOM_H, o); log_(admin, 'Edited room', null, 'Room ' + R.room + ' ' + b.building);
  return {};
}
function bulkBuilding_(b, admin) {
  const v = venueParam_(b.venue);
  if (VENUE_BUILDINGS[v].indexOf(b.building) < 0) throw new Error('Invalid building.');
  const ids = (b.ids || []).map(String).slice(0, 200);
  read_('Rooms', ROOM_H).forEach(r => { if (ids.indexOf(r.id) >= 0 && venueOf_(r) === v) { r.building = b.building; writeRow_('Rooms', ROOM_H, r); } });
  log_(admin, 'Bulk building', null, ids.length + ' rooms -> ' + b.building);
  return {};
}
