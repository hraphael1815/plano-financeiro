/**
 * Plano Financeiro — API no Google Apps Script (versão 3).
 *
 * Abas usadas nesta planilha:
 *   Lançamentos  — um lançamento por linha (colunas antigas preservadas; novas colunas no fim)
 *   Categorias   — espelho legível das categorias (só leitura para conferência)
 *   Cadastros    — cartões, contas, pagamentos de fatura, orçamentos, metas, recorrências, responsáveis
 *   Backup ...   — cópias automáticas feitas antes da migração
 *
 * Segurança e sincronização:
 *   - Toda chamada exige a chave secreta (função gerarChave).
 *   - Cada registro guarda "upd" (versão). Uma alteração só é gravada se o aparelho conhecia a versão atual;
 *     se outro aparelho mudou antes, a alteração volta como CONFLITO (nada é sobrescrito em silêncio).
 *   - Compatível com o app da versão anterior (formato antigo de envio).
 *
 * Primeira vez: rode gerarChave (menu Executar) e copie a chave do log.
 * @OnlyCurrentDoc
 */
const SH_E = 'Lançamentos', SH_C = 'Categorias', SH_K = 'Cadastros';
const EH = ['id','data','valor','tipo','categoria','subitem','descricao','pago','parcela','categoria_id','subitem_id','parc_grupo','atualizado_em',
            'responsavel','forma_pagamento','cartao','conta','fatura','recorrencia_id','responsavel_id','cartao_id','conta_id','estimado','upd','dispositivo'];
const CH = ['id','grupo','nome','pai_id'];
const KH = ['tipo','id','nome','dados_json','upd','dispositivo','excluido'];
const GL = {receita:'Receita', fixa:'Despesa fixa', variavel:'Despesa variável', economia:'Economia'};
const PL = {pix:'Pix', debito:'Débito', credito:'Crédito', dinheiro:'Dinheiro', transferencia:'Transferência', outros:'Outros'};
// coleção do app  ->  tipo na aba Cadastros
const KIND = {categories:'categoria', cards:'cartao', accounts:'conta', payments:'pagamento_fatura', budgets:'orcamento',
              goals:'meta', recs:'recorrencia', owners:'responsavel', meta:'config'};
const SCHEMA = 3;

/* ---------- chave secreta ---------- */
function gerarChave() {
  const k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  PropertiesService.getScriptProperties().setProperty('API_KEY', k);
  Logger.log('SUA CHAVE (copie e cole no app): ' + k);
  return k;
}

/* ---------- entrada HTTP ---------- */
function doGet() {
  return ContentService.createTextOutput('API do Plano Financeiro funcionando (v' + SCHEMA + '). Use o endereço desta página no app.');
}
function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const key = PropertiesService.getScriptProperties().getProperty('API_KEY');
    if (!key) throw new Error('Chave não configurada. No Apps Script, rode a função gerarChave.');
    if (req.key !== key) throw new Error('Chave inválida');
    let data;
    if (req.fn === 'ping') data = {ok: true, schema: SCHEMA};
    else if (req.fn === 'rev') data = {rev: rev_()};
    else if (req.fn === 'getAll') data = getAll();
    else if (req.fn === 'pushChanges') data = pushChanges(req.arg || {});
    else throw new Error('Função desconhecida');
    return json_({data: data});
  } catch (err) {
    return json_({error: String((err && err.message) || err)});
  }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function props_() { return PropertiesService.getScriptProperties(); }
function rev_() { return Number(props_().getProperty('REV') || 0); }
function bumpRev_() { const r = rev_() + 1; props_().setProperty('REV', String(r)); return r; }

/* ---------- migração segura (roda sozinha uma vez) ---------- */
function ensureSchema_() {
  const p = props_();
  if (Number(p.getProperty('SCHEMA') || 0) >= SCHEMA && sheetOrNull_(SH_K)) return;
  const ss = SpreadsheetApp.getActive();
  const stamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH.mm');
  // 1) backup das abas existentes (cópias dentro da própria planilha)
  [SH_E, SH_C].forEach(function (n) {
    const sh = sheetOrNull_(n);
    if (sh && sh.getLastRow() > 1) sh.copyTo(ss).setName('Backup ' + n + ' ' + stamp).hideSheet();
  });
  // 2) Lançamentos: acrescenta as colunas novas no fim (as antigas ficam iguais)
  const e = sheet_(SH_E, EH);
  e.getRange(1, 1, 1, EH.length).setValues([EH]).setFontWeight('bold');
  formatEntries_(e);
  // 3) Cadastros: importa as categorias da aba antiga
  const k = sheet_(SH_K, KH);
  k.getRange('A:D').setNumberFormat('@');
  if (!readKind_(k, 'categoria').length) {
    const cats = readCatsLegacy_();
    const now = Date.now();
    const rows = cats.map(function (c) { return ['categoria', c.id, c.name, JSON.stringify(c), now, 'migracao', '']; });
    if (rows.length) k.getRange(k.getLastRow() + 1, 1, rows.length, KH.length).setValues(rows);
  }
  p.setProperty('SCHEMA', String(SCHEMA));
}
function formatEntries_(sh) {
  ['A:A', 'B:B', 'I:I', 'J:J', 'K:K', 'L:L', 'R:R', 'S:S', 'T:T', 'U:U', 'V:V', 'Y:Y'].forEach(function (a) { sh.getRange(a).setNumberFormat('@'); });
  sh.getRange('C:C').setNumberFormat('#,##0.00');
  try { sh.hideColumns(10, 3); sh.hideColumns(19, 7); } catch (err) {}
}

/* ---------- leitura ---------- */
function getAll() {
  ensureSchema_();
  const k = sheet_(SH_K, KH);
  const out = {schema: SCHEMA, rev: rev_(), url: SpreadsheetApp.getActive().getUrl(), entries: readEntries_()};
  Object.keys(KIND).forEach(function (coll) { out[coll] = readKind_(k, KIND[coll]); });
  out.version = out.meta.some(function (m) { return m.id === 'v3'; }) ? 3 : 2;
  return out;
}
function readKind_(k, kind) {
  const last = k.getLastRow(); if (last < 2) return [];
  return k.getRange(2, 1, last - 1, KH.length).getValues()
    .filter(function (r) { return r[0] === kind && r[1] !== '' && r[6] !== true && String(r[6]).toUpperCase() !== 'TRUE'; })
    .map(function (r) { let o; try { o = JSON.parse(r[3]); } catch (err) { o = {}; } o.id = String(r[1]); o.upd = Number(r[4]) || 0; return o; });
}
function readEntries_() {
  const sh = sheet_(SH_E, EH);
  const last = sh.getLastRow(); if (last < 2) return [];
  const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  return sh.getRange(2, 1, last - 1, EH.length).getValues()
    .filter(function (r) { return r[0] !== '' && r[9] !== ''; })
    .map(function (r) { return rowToEntry_(r, tz); });
}
function rowToEntry_(r, tz) {
  const e = {id: String(r[0]), date: dstr_(r[1], tz), value: Number(r[2]) || 0, catId: String(r[9]), desc: String(r[6] || ''),
             paid: r[7] === true || String(r[7]).toUpperCase() === 'TRUE'};
  if (r[10] !== '') e.subId = String(r[10]);
  const p = String(r[8] || '').split('/');
  if (r[11] !== '' && p.length === 2) e.parc = {g: String(r[11]), i: Number(p[0]), n: Number(p[1])};
  if (r[19] !== '' && r[19] != null) e.owner = String(r[19]);
  const pay = String(r[14] || ''); for (const key in PL) if (PL[key] === pay) e.pay = key;
  if (r[20] !== '' && r[20] != null) e.cardId = String(r[20]);
  if (r[17] !== '' && r[17] != null) e.inv = dstr_(r[17], tz).slice(0, 7);
  if (r[21] !== '' && r[21] != null) e.accId = String(r[21]);
  if (r[18] !== '' && r[18] != null) e.recId = String(r[18]);
  if (r[22] === true || String(r[22]).toUpperCase() === 'TRUE') e.est = true;
  e.upd = Number(r[23]) || 0;
  return e;
}
function readCatsLegacy_() {
  const sh = sheetOrNull_(SH_C); if (!sh || sh.getLastRow() < 2) return [];
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, CH.length).getValues().filter(function (r) { return r[0] !== ''; });
  const cats = [], byId = {};
  rows.filter(function (r) { return !r[3]; }).forEach(function (r) { const c = {id: String(r[0]), group: String(r[1]), name: String(r[2]), subs: []}; cats.push(c); byId[c.id] = c; });
  rows.filter(function (r) { return r[3]; }).forEach(function (r) { const p = byId[String(r[3])]; if (p) p.subs.push({id: String(r[0]), name: String(r[2])}); });
  return cats;
}

/* ---------- gravação com controle de versão ----------
   ch (formato novo) = {dev, entries:{up:[{item, base}], del:[{id, base}]}, colls:{nome:{up:[...], del:[...]}}}
   ch (formato antigo) = {upserts:[...], deletes:[...], categories:[...]|null} */
function pushChanges(ch) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  const conflicts = [];
  try {
    ensureSchema_();
    if (ch.upserts || ch.deletes || ch.categories) ch = fromLegacy_(ch);
    const dev = String(ch.dev || '');
    const now = Date.now();
    const ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone();
    const k = sheet_(SH_K, KH);
    // 1) cadastros
    let kRows = k.getLastRow() > 1 ? k.getRange(2, 1, k.getLastRow() - 1, KH.length).getValues() : [];
    let kChanged = false;
    Object.keys(ch.colls || {}).forEach(function (coll) {
      const kind = KIND[coll]; if (!kind) return;
      const c = ch.colls[coll];
      const idx = {}; kRows.forEach(function (r, i) { if (r[0] === kind) idx[String(r[1])] = i; });
      (c.up || []).forEach(function (u) {
        const item = u.item, i = idx[String(item.id)], base = Number(u.base) || 0;
        const clean = JSON.parse(JSON.stringify(item)); delete clean.upd;
        if (i !== undefined) {
          const r = kRows[i], rowUpd = Number(r[4]) || 0, dead = r[6] === true || String(r[6]).toUpperCase() === 'TRUE';
          if (base !== -1 && rowUpd !== base) {
            conflicts.push({kind: coll, id: item.id, reason: dead ? 'excluído em outro aparelho' : 'alterado em outro aparelho', mine: item,
                            theirs: dead ? null : withUpd_(r)});
            return;
          }
          kRows[i] = [kind, String(item.id), String(item.name || item.desc || ''), JSON.stringify(clean), now, dev, ''];
        } else {
          if (base > 0) { conflicts.push({kind: coll, id: item.id, reason: 'excluído em outro aparelho', mine: item, theirs: null}); return; }
          kRows.push([kind, String(item.id), String(item.name || item.desc || ''), JSON.stringify(clean), now, dev, '']);
          idx[String(item.id)] = kRows.length - 1;
        }
        kChanged = true;
      });
      (c.del || []).forEach(function (d) {
        const i = idx[String(d.id)]; if (i === undefined) return;
        const r = kRows[i], rowUpd = Number(r[4]) || 0, base = Number(d.base) || 0;
        if (base !== -1 && rowUpd !== base) { conflicts.push({kind: coll, id: d.id, reason: 'alterado em outro aparelho antes da exclusão', mine: null, theirs: withUpd_(r)}); return; }
        kRows[i] = [kind, String(r[1]), r[2], r[3], now, dev, true];   // marca como excluído (outros aparelhos ficam sabendo)
        kChanged = true;
      });
    });
    if (kChanged) {
      if (k.getLastRow() > 1) k.getRange(2, 1, k.getLastRow() - 1, KH.length).clearContent();
      if (kRows.length) k.getRange(2, 1, kRows.length, KH.length).setValues(kRows);
    }
    const names = names_(k);
    // 2) lançamentos
    const sh = sheet_(SH_E, EH);
    const last = sh.getLastRow();
    let rows = last > 1 ? sh.getRange(2, 1, last - 1, EH.length).getValues() : [];
    rows = rows.filter(function (r) { return r[0] !== ''; });
    rows.forEach(function (r) { r[1] = dstr_(r[1], tz); if (r[17] !== '') r[17] = dstr_(r[17], tz).slice(0, 7); });
    const idx = {}; rows.forEach(function (r, i) { idx[String(r[0])] = i; });
    const E = ch.entries || {};
    const dead = {};
    (E.del || []).forEach(function (d) {
      const i = idx[String(d.id)]; if (i === undefined) return;
      const rowUpd = Number(rows[i][23]) || 0, base = Number(d.base) || 0;
      if (base !== -1 && rowUpd !== base) { conflicts.push({kind: 'entries', id: d.id, reason: 'alterado em outro aparelho antes da exclusão', mine: null, theirs: rowToEntry_(rows[i], tz)}); return; }
      dead[i] = true;
    });
    (E.up || []).forEach(function (u) {
      const e = u.item, i = idx[String(e.id)], base = Number(u.base) || 0;
      if (i !== undefined && !dead[i]) {
        const rowUpd = Number(rows[i][23]) || 0;
        if (base !== -1 && rowUpd !== base) {
          if (base === 0 && e.recId) return;   // mesmo lançamento recorrente gerado por dois aparelhos: não duplica
          conflicts.push({kind: 'entries', id: e.id, reason: 'alterado em outro aparelho', mine: e, theirs: rowToEntry_(rows[i], tz)});
          return;
        }
        rows[i] = rowOf_(e, names, now, dev, rows[i]);
      } else if (i === undefined) {
        if (base > 0) { conflicts.push({kind: 'entries', id: e.id, reason: 'excluído em outro aparelho', mine: e, theirs: null}); return; }
        rows.push(rowOf_(e, names, now, dev, null));
        idx[String(e.id)] = rows.length - 1;
      }
    });
    rows = rows.filter(function (r, i) { return !dead[i]; });
    // nomes legíveis sempre atualizados (categoria, responsável, cartão, conta)
    rows.forEach(function (r) {
      const c = names.cat[String(r[9])];
      if (c) { r[3] = GL[c.group] || ''; r[4] = c.name; r[5] = names.sub[String(r[10])] || ''; }
      if (r[19] !== '') r[13] = names.owner[String(r[19])] || r[13];
      if (r[20] !== '') r[15] = names.card[String(r[20])] || r[15];
      if (r[21] !== '') r[16] = names.acc[String(r[21])] || r[16];
    });
    rows.sort(function (a, b) { return String(a[1]).localeCompare(String(b[1])); });
    if (last > 1) sh.getRange(2, 1, last - 1, EH.length).clearContent();
    if (rows.length) sh.getRange(2, 1, rows.length, EH.length).setValues(rows);
    // espelho legível das categorias
    if ((ch.colls || {}).categories) writeCatsMirror_(readKind_(k, 'categoria'));
    bumpRev_();
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return {data: getAll(), conflicts: conflicts};
}
function withUpd_(r) { let o; try { o = JSON.parse(r[3]); } catch (err) { o = {}; } o.id = String(r[1]); o.upd = Number(r[4]) || 0; return o; }
function fromLegacy_(ch) {   // app antigo: grava sem controle de versão (base -1), preservando campos novos
  const out = {dev: 'app-antigo', entries: {up: [], del: []}, colls: {}};
  (ch.upserts || []).forEach(function (e) { out.entries.up.push({item: e, base: -1}); });
  (ch.deletes || []).forEach(function (id) { out.entries.del.push({id: id, base: -1}); });
  if (ch.categories) {
    const k = sheet_(SH_K, KH), cur = readKind_(k, 'categoria');
    const keep = {}; ch.categories.forEach(function (c) { keep[c.id] = true; });
    out.colls.categories = {up: ch.categories.map(function (c) { return {item: c, base: -1}; }),
                            del: cur.filter(function (c) { return !keep[c.id]; }).map(function (c) { return {id: c.id, base: -1}; })};
  }
  return out;
}
function names_(k) {
  const n = {cat: {}, sub: {}, owner: {}, card: {}, acc: {}};
  readKind_(k, 'categoria').forEach(function (c) { n.cat[c.id] = c; (c.subs || []).forEach(function (s) { n.sub[s.id] = s.name; }); });
  readKind_(k, 'responsavel').forEach(function (o) { n.owner[o.id] = o.name; });
  readKind_(k, 'cartao').forEach(function (o) { n.card[o.id] = o.name; });
  readKind_(k, 'conta').forEach(function (o) { n.acc[o.id] = o.name; });
  return n;
}
function rowOf_(e, names, now, dev, prev) {
  const c = names.cat[e.catId] || {};
  const has = function (f) { return Object.prototype.hasOwnProperty.call(e, f); };
  const keep = function (f, col, v) { return (!has(f) && prev) ? prev[col] : v; };   // app antigo não conhece os campos novos
  return [
    String(e.id), String(e.date), Number(e.value) || 0, GL[c.group] || '', c.name || '',
    e.subId ? (names.sub[e.subId] || '') : '', e.desc || '', e.paid === true,
    e.parc ? e.parc.i + '/' + e.parc.n : '', e.catId, e.subId || '', e.parc ? e.parc.g : '', new Date(),
    keep('owner', 13, names.owner[e.owner] || ''), keep('pay', 14, PL[e.pay] || ''), keep('cardId', 15, names.card[e.cardId] || ''),
    keep('accId', 16, names.acc[e.accId] || ''), keep('inv', 17, e.inv || ''), keep('recId', 18, e.recId || ''),
    keep('owner', 19, e.owner || ''), keep('cardId', 20, e.cardId || ''), keep('accId', 21, e.accId || ''), keep('est', 22, e.est === true),
    now, dev
  ];
}
function writeCatsMirror_(cats) {
  const sh = sheet_(SH_C, CH), rows = [];
  cats.forEach(function (c) { rows.push([c.id, c.group, c.name, '']); (c.subs || []).forEach(function (s) { rows.push([s.id, c.group, s.name, c.id]); }); });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, CH.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, CH.length).setValues(rows);
}

/* ---------- utilidades da planilha ---------- */
function sheetOrNull_(name) { return SpreadsheetApp.getActive().getSheetByName(name); }
function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (name === SH_E) formatEntries_(sh);
    else if (name === SH_C) { sh.getRange('A:A').setNumberFormat('@'); sh.getRange('D:D').setNumberFormat('@'); try { sh.hideColumns(1); } catch (err) {} }
    else if (name === SH_K) { sh.getRange('A:D').setNumberFormat('@'); try { sh.hideColumns(4); } catch (err) {} }
  }
  return sh;
}
function dstr_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  return String(v);
}
