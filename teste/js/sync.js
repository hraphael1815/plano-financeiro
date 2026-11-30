'use strict';
/* =====================================================================
   sync.js — onde os dados ficam guardados
   ---------------------------------------------------------------------
   Sem planilha: navegador (localStorage) e, opcionalmente, um arquivo .json no computador.
   Com planilha (REMOTE):
     - "synced" é a cópia do que a planilha tem (com a versão "upd" de cada registro).
     - Alterações locais = diferença entre os dados atuais e "synced". Essa diferença é a FILA:
       fica salva no aparelho, então nada se perde se o app fechar sem internet.
     - Ao enviar, cada alteração leva a versão que o aparelho conhecia ("base"). Se outro aparelho
       alterou o mesmo registro antes, a planilha recusa e devolve um CONFLITO para você decidir.
   ===================================================================== */
const LS_SYNC = P + 'synced.v3', LS_CONF = P + 'conflicts', LS_REV = P + 'rev';
const FS_OK = 'showSaveFilePicker' in window;
let fileHandle = null, fileReady = false, writeTimer = null, fileError = '';
let synced = null, pushing = false, pushTimer = null, retryN = 0, sheetUrl = '', lastRev = lsGet(LS_REV, -1);
let conflicts = lsGet(LS_CONF, []) || [];
const SYNC = {status:'loading', err:''};

/* ---------- carregar ---------- */
function loadLocal(){
  try { const raw = localStorage.getItem(LS_KEY); state = raw ? normalize(JSON.parse(raw)) : defaultState(); }
  catch(e){ state = defaultState(); }
  if(REMOTE){ const s = lsGet(LS_SYNC); if(s && s.e) synced = unpackSnap(s); }
  bump();
}

/* ---------- salvar (todas as telas chamam isto depois de alterar "state") ---------- */
function save(){
  bump();
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch(e){}
  if(REMOTE){ schedulePush(); return; }
  if(fileReady){ clearTimeout(writeTimer); writeTimer = setTimeout(writeFile, 300); }
}

/* ---------- arquivo local (.json) ---------- */
const idb = {
  _db:null,
  open(){ if(this._db) return Promise.resolve(this._db);
    return new Promise((res,rej)=>{ const r=indexedDB.open('planfin',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('kv');
      r.onsuccess=()=>{this._db=r.result;res(r.result)}; r.onerror=()=>rej(r.error); }); },
  async op(mode,fn){ const db=await this.open(); return new Promise((res,rej)=>{ const r=fn(db.transaction('kv',mode).objectStore('kv')); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); },
  get(k){return this.op('readonly',s=>s.get(k))}, set(k,v){return this.op('readwrite',s=>s.put(v,k))}, del(k){return this.op('readwrite',s=>s.delete(k))},
};
async function writeFile(){
  if(!fileHandle || !fileReady) return;
  try { const w = await fileHandle.createWritable(); await w.write(JSON.stringify({...state, savedAt:new Date().toISOString()}, null, 1)); await w.close(); fileError=''; }
  catch(e){ fileError = 'Falha ao salvar no arquivo'; fileReady=false; }
  renderFileStatus();
}
async function readFile(){
  const txt = (await (await fileHandle.getFile()).text()).trim();
  if(!txt){ await writeFile(); return; }
  state = normalize(JSON.parse(txt)); bump();
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch(e){}
}
async function initFile(){
  if(!FS_OK) return renderFileStatus();
  try {
    fileHandle = await idb.get('handle') || null;
    if(fileHandle && await fileHandle.queryPermission({mode:'readwrite'})==='granted'){ await readFile(); fileReady=true; render(); }
  } catch(e){ fileError = 'Não foi possível ler o arquivo vinculado'; }
  renderFileStatus();
}
async function reconnectFile(){
  try { if(await fileHandle.requestPermission({mode:'readwrite'})==='granted'){ await readFile(); fileReady=true; fileError=''; render(); toast('Arquivo reconectado'); } }
  catch(e){ fileError='Não foi possível abrir o arquivo'; renderFileStatus(); }
}
const FTYPES = [{description:'Dados do Plano Financeiro',accept:{'application/json':['.json']}}];
async function createFile(){
  try { fileHandle = await window.showSaveFilePicker({suggestedName:'financas.json', types:FTYPES});
    await idb.set('handle', fileHandle); fileReady = true; await writeFile(); render(); toast('Arquivo criado — salvando automaticamente'); }
  catch(e){ if(e.name!=='AbortError') toast('Não foi possível criar o arquivo', 'error'); }
}
async function openFile(){
  try { const [h] = await window.showOpenFilePicker({types:FTYPES}); const prev=fileHandle; fileHandle=h;
    if(await h.requestPermission({mode:'readwrite'})!=='granted'){ fileHandle=prev; return; }
    await readFile(); await idb.set('handle', h); fileReady=true; fileError=''; render(); toast('Arquivo aberto'); }
  catch(e){ if(e.name!=='AbortError') toast('Arquivo inválido: '+e.message, 'error'); }
}
async function unlinkFile(){ fileHandle=null; fileReady=false; try{await idb.del('handle')}catch(e){} render(); toast('Arquivo desvinculado — dados continuam no navegador'); }

/* ---------- comunicação com a planilha ---------- */
async function apiCall(fn, arg, cfg=CFG){
  const ctl = 'AbortController' in window ? new AbortController() : null;
  const timer = ctl ? setTimeout(()=>ctl.abort(), 45000) : null;
  let r;
  try { r = await fetch(cfg.url, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify({key:cfg.key, fn, arg}), redirect:'follow', signal: ctl && ctl.signal}); }
  catch(e){ const err = new Error(navigator.onLine===false ? 'Sem conexão com a internet' : 'Não foi possível falar com a planilha'); err.offline = true; throw err; }
  finally { if(timer) clearTimeout(timer); }
  let j; try { j = await r.json(); } catch(e){ throw new Error('Resposta inválida da planilha — confira o endereço (deve terminar em /exec)'); }
  if(j.error) throw new Error(j.error);
  return j.data;
}

/* ---------- foto do que a planilha tem ---------- */
function snapshotOf(st){
  const s = {e:new Map(), c:{}};
  for(const e of st.entries) s.e.set(e.id, JSON.stringify(e));
  for(const k of COLLS){ s.c[k] = new Map(); for(const it of st[k]) s.c[k].set(it.id, JSON.stringify(it)); }
  return s;
}
const packSnap = s => ({e:Object.fromEntries(s.e), c:Object.fromEntries(COLLS.map(k=>[k, Object.fromEntries(s.c[k])]))});
const unpackSnap = o => ({e:new Map(Object.entries(o.e||{})), c:Object.fromEntries(COLLS.map(k=>[k, new Map(Object.entries((o.c||{})[k]||{}))]))});
const updOf = j => { try { return JSON.parse(j).upd || 0; } catch(e){ return 0; } };
function persistSynced(){ if(synced) lsSet(LS_SYNC, packSnap(synced)); }

/* ---------- diferença = alterações ainda não enviadas ---------- */
function computeDiff(){
  const d = {entries:{up:[],del:[]}, colls:{}}; let n = 0;
  const diffList = (list, snap, out) => {
    const cur = new Set();
    for(const it of list){ cur.add(it.id); const j = JSON.stringify(it), s = snap.get(it.id); if(s!==j){ out.up.push({item:it, base: s ? updOf(s) : 0}); n++; } }
    for(const [id, s] of snap) if(!cur.has(id)){ out.del.push({id, base:updOf(s)}); n++; }
  };
  diffList(state.entries, synced.e, d.entries);
  for(const k of COLLS){ const o = {up:[],del:[]}; diffList(state[k], synced.c[k], o); if(o.up.length||o.del.length) d.colls[k] = o; }
  d.n = n; return d;
}
const pendingCount = () => synced ? computeDiff().n : 0;
const hasDiff = () => pendingCount() > 0;

function setSync(s, err=''){ SYNC.status=s; SYNC.err=err; renderFileStatus(); }
function schedulePush(delay=500){ if(!synced) return; clearTimeout(pushTimer); setSync('pending'); pushTimer=setTimeout(push, delay); }

async function push(){
  if(pushing || !synced) return;
  const d = computeDiff();
  if(!d.n){ setSync('ok'); return; }
  pushing = true; setSync('saving');
  const sent = snapshotOf(state);
  try {
    const res = await apiCall('pushChanges', JSON.parse(JSON.stringify({dev:DEVICE, entries:d.entries, colls:d.colls})));
    pushing = false; retryN = 0;
    const later = diffBetween(state, sent);              // o que mudou enquanto enviava
    applyServer(res.data, later);
    if(res.conflicts && res.conflicts.length) addConflicts(res.conflicts);
    if(hasDiff()) schedulePush(200); else setSync('ok');
  } catch(err){
    pushing = false;
    setSync(err.offline ? 'offline' : 'error', err.message || String(err));
    clearTimeout(pushTimer); pushTimer = setTimeout(push, Math.min(60000, 3000*Math.pow(2, retryN++)));
  }
}
/* alterações entre o estado atual e uma foto (para não perder o que foi feito durante o envio) */
function diffBetween(st, snap){
  const out = {entries:{up:[],del:[]}, colls:{}};
  const one = (list, sm, o) => { const cur=new Set(); for(const it of list){ cur.add(it.id); if(sm.get(it.id)!==JSON.stringify(it)) o.up.push(it); } for(const id of sm.keys()) if(!cur.has(id)) o.del.push(id); };
  one(st.entries, snap.e, out.entries);
  for(const k of COLLS){ const o={up:[],del:[]}; one(st[k], snap.c[k], o); if(o.up.length||o.del.length) out.colls[k]=o; }
  return out;
}
/* aplica os dados da planilha e reaplica por cima o que ainda está pendente neste aparelho */
function applyServer(d, later){
  if(d.url) sheetUrl = d.url;
  if(d.rev!=null){ lastRev = d.rev; lsSet(LS_REV, lastRev); }
  const before = JSON.stringify(state);
  let fresh;
  if(!d.categories || !d.categories.length){
    // planilha nova: cria a estrutura padrão (e envia)
    fresh = defaultState(); synced = snapshotOf({entries:[], ...Object.fromEntries(COLLS.map(k=>[k,[]]))});
    // mantém o que já existia localmente (ex.: lançamentos feitos antes de conectar)
    if(state && state.entries.length){ fresh = state; }
    state = fresh; bump(); persistSynced();
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch(e){}
    render(); schedulePush(0); return;
  }
  fresh = normalize(d);                                   // converte dados antigos, se for o caso
  // a foto representa a planilha como ela está; se houve conversão, a diferença vai na fila e é enviada
  synced = snapshotOf(normalize(d, {migrate:false}));
  if(later){
    const upd = (list, id) => { const x = list.find(i=>i.id===id); return x ? x.upd : undefined; };
    const merge = (list, o) => { for(const it of o.up){ const copy = JSON.parse(JSON.stringify(it)); const u = upd(list, it.id); if(u!==undefined) copy.upd = u; const i = list.findIndex(x=>x.id===it.id); if(i>=0) list[i]=copy; else list.push(copy); }
      for(const id of o.del){ const i = list.findIndex(x=>x.id===id); if(i>=0) list.splice(i,1); } };
    merge(fresh.entries, later.entries);
    for(const k in later.colls) merge(fresh[k], later.colls[k]);
  }
  state = fresh; bump();
  if(ensureRecurrences(maxYM(ymAdd(curYM(),2), ui.ym))) {}
  persistSynced();
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch(e){}
  if(JSON.stringify(state)!==before) render();
  if(hasDiff()) schedulePush(300);
}
const maxYM = (a,b) => a>b ? a : b;

async function pull(force=false){
  if(!REMOTE || pushing) return;
  if(hasDiff()){ push(); return; }
  try {
    if(!force){ const r = await apiCall('rev'); if(r.rev===lastRev && lastRev>=0){ setSync('ok'); return; } }
    applyServer(await apiCall('getAll'));
    if(SYNC.status!=='pending') setSync('ok');
  } catch(err){ setSync(err.offline?'offline':'error', err.message||String(err)); }
}

/* ---------- conflitos ---------- */
const CONF_NAME = {entries:'Lançamento', categories:'Categoria', cards:'Cartão', accounts:'Conta', payments:'Pagamento de fatura', budgets:'Orçamento', goals:'Meta', recs:'Recorrência', owners:'Responsável', meta:'Configuração'};
function addConflicts(list){
  for(const c of list){ c.at = new Date().toISOString(); c.key = c.kind+'|'+c.id; conflicts = conflicts.filter(x=>x.key!==c.key); conflicts.push(c); }
  lsSet(LS_CONF, conflicts);
  toast(`${list.length} alteração${list.length>1?'ões':''} em conflito com outro aparelho — veja em Ajustes`, 'warn');
  renderNav();
}
function describeItem(kind, it){
  if(!it) return '—';
  if(kind==='entries'){ const c = catById(it.catId); return `${c?c.name:'Lançamento'}${it.desc?' · '+it.desc:''} · ${fmt(it.value)} · ${dmy(it.date)}`; }
  return it.name || it.desc || it.id;
}
/* "usar a minha": regrava minha versão por cima da atual (com a versão atual como base) */
function resolveConflict(key, useMine){
  const c = conflicts.find(x=>x.key===key); if(!c) return;
  if(useMine){
    const list = c.kind==='entries' ? state.entries : state[c.kind];
    const i = list.findIndex(x=>x.id===c.id);
    if(c.mine){
      const copy = JSON.parse(JSON.stringify(c.mine));
      const theirsUpd = c.theirs ? c.theirs.upd : undefined;
      if(i>=0){ copy.upd = list[i].upd; list[i] = copy; }
      else { delete copy.upd; list.push(copy); if(theirsUpd===undefined){ /* foi excluído lá: recria */ } }
    } else if(i>=0){ list.splice(i,1); }          // minha exclusão vence
    save();
  }
  conflicts = conflicts.filter(x=>x.key!==key); lsSet(LS_CONF, conflicts);
  render();
}

/* ---------- inicialização com planilha ---------- */
async function initRemote(){
  const hasSnap = !!synced;
  let sp = null;
  if(!hasSnap){ sp = document.createElement('div'); sp.id='splash'; sp.innerHTML='<b>R$</b><div class="spin"></div><div>Conectando à planilha…</div>'; document.body.appendChild(sp); }
  else { setSync(hasDiff() ? 'pending' : 'loading'); }
  for(let i=0;;i++){
    try {
      if(hasSnap && hasDiff()){ await push(); }
      else applyServer(await apiCall('getAll'));
      if(sp) sp.remove();
      if(!hasDiff() && SYNC.status!=='error' && SYNC.status!=='offline') setSync('ok');
      break;
    } catch(err){
      const msg = (err&&err.message)||String(err);
      setSync(err.offline?'offline':'error', msg);
      if(sp){ sp.lastChild.innerHTML = `Não consegui acessar a planilha:<br><b>${esc(msg)}</b><br><br>Tentando de novo… <button class="btn sm" onclick="disconnectSheet()">Desconectar</button>`; }
      else break;                                   // já temos dados no aparelho: segue offline e tenta depois
      await new Promise(r=>setTimeout(r, Math.min(15000,2000*(i+1))));
    }
  }
  setInterval(()=>{ if(!document.hidden) pull(); }, 45000);
  document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) pull(); });
  window.addEventListener('online', ()=>{ toast('Conexão de volta — sincronizando'); hasDiff() ? push() : pull(true); });
  window.addEventListener('offline', ()=>setSync('offline', 'Sem conexão com a internet'));
  window.addEventListener('beforeunload', e=>{ if(pushing){ e.preventDefault(); e.returnValue=''; } });
}
async function connectSheet(url, key){
  url = url.trim(); key = key.trim();
  if(!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)){ toast('O endereço deve começar com https://script.google.com e terminar em /exec', 'error'); return; }
  toast('Testando conexão…');
  try { const r = await apiCall('ping', null, {url,key}); if(!r.schema || r.schema<3){ await dialog({title:'Atualize o código da planilha', msg:'A planilha respondeu, mas está com o código antigo. Cole o novo Code.gs no Apps Script e implante uma nova versão (veja o guia).', buttons:[{label:'OK',value:null}]}); return; } }
  catch(err){
    const m = (err&&err.message)||String(err);
    const blocked = err.offline || /fetch|network|load failed/i.test(m);
    await dialog({title:'Não conectou', msg: blocked
      ? 'O Google bloqueou o acesso ao endereço. Normalmente é um destes:\n\n• A implantação não está com “Quem pode acessar: Qualquer pessoa”.\n• O código novo foi colado mas não foi implantado como “Nova versão”.\n• O endereço copiado não é o da implantação (/exec).\n\nTeste: abra o endereço numa aba anônima. Deve aparecer “API do Plano Financeiro funcionando”.'
      : m, buttons:[{label:'OK',value:null}]});
    return;
  }
  localStorage.setItem(CFG_KEY, JSON.stringify({url,key}));
  location.reload();
}
async function disconnectSheet(){
  const n = pendingCount();
  if(!await askConfirm('Desconectar da planilha', (n?`ATENÇÃO: ${n} alteração(ões) ainda não foram enviadas e serão perdidas neste aparelho.\n\n`:'')+'Este aparelho deixa de usar a planilha (os dados continuam nela). Você pode conectar de novo depois com o endereço e a chave.', 'Desconectar', true)) return;
  for(const k of [CFG_KEY, P+'remote.v1', LS_SYNC, LS_REV, LS_CONF]) localStorage.removeItem(k);
  location.reload();
}
function configLink(){ return location.origin + location.pathname + '#cfg=' + encodeURIComponent(btoa(JSON.stringify({url:CFG.url,key:CFG.key}))); }

/* ---------- indicador de sincronização ---------- */
function syncLabel(){
  const n = REMOTE && synced ? pendingCount() : 0;
  return ({loading:['var(--muted)','Conectando…'], ok:['var(--good)','Sincronizado'], pending:['var(--warn)',`Salvando… (${n})`], saving:['var(--warn)',`Enviando ${n} alteração${n===1?'':'ões'}…`],
    offline:['var(--warn)', n?`Offline · ${n} pendente${n===1?'':'s'}`:'Offline'], error:['var(--bad)', n?`Erro · ${n} pendente${n===1?'':'s'}`:'Erro ao sincronizar']})[SYNC.status] || ['var(--muted)',''];
}
function renderFileStatus(){
  const b = $('#filestat'); if(!b) return;
  if(REMOTE){
    const S = syncLabel();
    b.innerHTML = `<i class="dot" style="background:${S[0]}"></i><span>Planilha · ${S[1]}</span>`;
    b.title = SYNC.err;
    const d = $('#syncdot'); d.classList.add('show');
    d.innerHTML = `<i class="dot" style="background:${S[0]}"></i><span class="sdl">${SYNC.status==='ok'?'':esc(S[1])}</span>`;
    d.title = 'Google Sheets: '+S[1]+(SYNC.err?' ('+SYNC.err+')':'');
    return;
  }
  if(fileReady){ b.innerHTML = `<i class="dot" style="background:var(--good)"></i><span>Salvando em ${esc(fileHandle.name)}</span>`; }
  else if(fileHandle){ b.innerHTML = `<i class="dot" style="background:var(--warn)"></i><span>Reconectar ${esc(fileHandle.name)}</span>`; }
  else { b.innerHTML = `<i class="dot" style="background:var(--muted)"></i><span>Dados só neste aparelho</span>`; }
  b.title = fileError || '';
}
