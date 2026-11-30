/**
 * Plano Financeiro — API no Google Apps Script.
 * Os dados ficam nesta planilha, nas abas "Lançamentos" e "Categorias".
 * O app (no GitHub Pages) conversa com esta API usando uma chave secreta.
 *
 * Primeira vez: rode a função gerarChave (menu Executar) e copie a chave que aparece no log.
 * @OnlyCurrentDoc
 */
const SH_E = 'Lançamentos';
const SH_C = 'Categorias';
const EH = ['id','data','valor','tipo','categoria','subitem','descricao','pago','parcela','categoria_id','subitem_id','parc_grupo','atualizado_em'];
const CH = ['id','grupo','nome','pai_id'];
const GL = {receita:'Receita', fixa:'Despesa fixa', variavel:'Despesa variável', economia:'Economia'};

/* ---------- chave secreta ---------- */
function gerarChave() {
  const k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  PropertiesService.getScriptProperties().setProperty('API_KEY', k);
  Logger.log('SUA CHAVE (copie e cole no app): ' + k);
  return k;
}

/* ---------- entrada HTTP ---------- */
function doGet() {
  return ContentService.createTextOutput('API do Plano Financeiro funcionando. Use o endereço desta página no app.');
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const key = PropertiesService.getScriptProperties().getProperty('API_KEY');
    if (!key) throw new Error('Chave não configurada. No Apps Script, rode a função gerarChave.');
    if (req.key !== key) throw new Error('Chave inválida');
    let data;
    if (req.fn === 'ping') data = {ok: true};
    else if (req.fn === 'getAll') data = getAll();
    else if (req.fn === 'pushChanges') data = pushChanges(req.arg || {});
    else throw new Error('Função desconhecida');
    return json_({data: data});
  } catch (err) {
    return json_({error: String((err && err.message) || err)});
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- operações ---------- */
function getAll() {
  return {categories: readCats_(), entries: readEntries_(), url: SpreadsheetApp.getActive().getUrl()};
}

/** ch = {upserts:[lançamentos], deletes:[ids], categories:[...] | null} */
function pushChanges(ch) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    let cats = ch.categories;
    if (cats) writeCats_(cats); else cats = readCats_();
    const names = names_(cats);
    const sh = sheet_(SH_E, EH);
    const last = sh.getLastRow();
    let rows = last > 1 ? sh.getRange(2, 1, last - 1, EH.length).getValues() : [];
    const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
    rows = rows.filter(r => r[0] !== '');
    rows.forEach(r => { r[1] = dstr_(r[1], tz); });
    const del = new Set(ch.deletes || []);
    const up = new Map((ch.upserts || []).map(e => [String(e.id), e]));
    rows = rows.filter(r => !del.has(String(r[0])));
    rows = rows.map(r => {
      const e = up.get(String(r[0]));
      if (e) { up.delete(String(r[0])); return rowOf_(e, names); }
      if (ch.categories) { // atualiza nomes legíveis se categorias foram renomeadas
        const c = names.cat[String(r[9])];
        if (c) { r[3] = GL[c.group] || ''; r[4] = c.name; r[5] = names.sub[String(r[10])] || ''; }
      }
      return r;
    });
    up.forEach(e => rows.push(rowOf_(e, names)));
    rows.sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    if (last > 1) sh.getRange(2, 1, last - 1, EH.length).clearContent();
    if (rows.length) sh.getRange(2, 1, rows.length, EH.length).setValues(rows);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return getAll();
}

/* ---------- planilha ---------- */
function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (name === SH_E) {
      sh.getRange('B:B').setNumberFormat('@');           // data como texto AAAA-MM-DD
      sh.getRange('C:C').setNumberFormat('#,##0.00');
      sh.getRange('I:I').setNumberFormat('@');           // parcela "3/12"
      sh.hideColumns(10, 4);                             // colunas técnicas
    } else {
      sh.hideColumns(1);
    }
  }
  return sh;
}

function readCats_() {
  const sh = sheet_(SH_C, CH);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const rows = sh.getRange(2, 1, last - 1, CH.length).getValues().filter(r => r[0] !== '');
  const cats = [], byId = {};
  rows.filter(r => !r[3]).forEach(r => {
    const c = {id: String(r[0]), group: String(r[1]), name: String(r[2]), subs: []};
    cats.push(c); byId[c.id] = c;
  });
  rows.filter(r => r[3]).forEach(r => {
    const p = byId[String(r[3])];
    if (p) p.subs.push({id: String(r[0]), name: String(r[2])});
  });
  return cats;
}

function writeCats_(cats) {
  const sh = sheet_(SH_C, CH);
  const rows = [];
  cats.forEach(c => {
    rows.push([c.id, c.group, c.name, '']);
    (c.subs || []).forEach(s => rows.push([s.id, c.group, s.name, c.id]));
  });
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, CH.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, CH.length).setValues(rows);
}

function readEntries_() {
  const sh = sheet_(SH_E, EH);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  return sh.getRange(2, 1, last - 1, EH.length).getValues()
    .filter(r => r[0] !== '' && r[9] !== '')
    .map(r => {
      const e = {
        id: String(r[0]), date: dstr_(r[1], tz), value: Number(r[2]) || 0,
        catId: String(r[9]), desc: String(r[6] || ''),
        paid: r[7] === true || String(r[7]).toUpperCase() === 'TRUE'
      };
      if (r[10] !== '') e.subId = String(r[10]);
      const p = String(r[8] || '').split('/');
      if (r[11] !== '' && p.length === 2) e.parc = {g: String(r[11]), i: Number(p[0]), n: Number(p[1])};
      return e;
    });
}

function names_(cats) {
  const n = {cat: {}, sub: {}};
  cats.forEach(c => { n.cat[c.id] = c; (c.subs || []).forEach(s => { n.sub[s.id] = s.name; }); });
  return n;
}

function rowOf_(e, names) {
  const c = names.cat[e.catId] || {};
  return [
    String(e.id), String(e.date), Number(e.value) || 0, GL[c.group] || '', c.name || '',
    e.subId ? (names.sub[e.subId] || '') : '', e.desc || '', e.paid === true,
    e.parc ? e.parc.i + '/' + e.parc.n : '', e.catId, e.subId || '', e.parc ? e.parc.g : '', new Date()
  ];
}

function dstr_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  return String(v);
}
