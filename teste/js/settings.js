'use strict';
/* =====================================================================
   settings.js — Ajustes: planilha, conflitos, responsáveis, categorias, backup
   ===================================================================== */
function renderAjustes(){
  const used={}, usedSub={}; state.entries.forEach(e=>{ used[e.catId]=(used[e.catId]||0)+1; if(e.subId) usedSub[e.subId]=(usedSub[e.subId]||0)+1; });
  for(const r of state.recs){ used[r.catId]=(used[r.catId]||0)+1; }
  let h = '';
  // conflitos
  if(conflicts.length){
    h += `<div class="card conflicts"><h2>${icon('alert','i hicon')}Conflitos com outro aparelho · ${conflicts.length}</h2>
      <p class="note">Estas alterações deste aparelho não foram gravadas porque o mesmo registro foi mudado em outro aparelho antes. Nada foi perdido: escolha qual versão fica.</p>
      ${conflicts.map(c=>`<div class="conf"><div class="conf-h"><b>${CONF_NAME[c.kind]||c.kind}</b><span class="sub">${esc(c.reason)} · ${dmy((c.at||'').slice(0,10))}</span></div>
        <div class="conf-v"><div><span class="sub">Neste aparelho</span><span>${c.mine?esc(describeItem(c.kind,c.mine)):'(excluído aqui)'}</span></div><div><span class="sub">No outro aparelho</span><span>${c.theirs?esc(describeItem(c.kind,c.theirs)):'(excluído lá)'}</span></div></div>
        <div class="actions"><button class="btn sm" data-ckeep="${esc(c.key)}">Manter a do outro aparelho</button><button class="btn sm primary" data-cmine="${esc(c.key)}">Usar a deste aparelho</button></div></div>`).join('')}</div>`;
  }
  // planilha
  if(REMOTE){
    const n = pendingCount(), S = syncLabel();
    h += `<div class="card${conflicts.length?' mt':''}"><h2>Planilha do Google</h2>
      <p class="note">Os dados ficam na sua planilha (abas <b>Lançamentos</b>, <b>Categorias</b> e <b>Cadastros</b>). Mudanças de outro aparelho chegam em até 1 minuto ou ao voltar para o app.</p>
      <div class="syncbox"><i class="dot" style="background:${S[0]}"></i><b>${esc(S[1])}</b>${n?`<span class="sub">${n} alteração(ões) guardada(s) neste aparelho, aguardando envio</span>`:'<span class="sub">Nada pendente</span>'}${SYNC.err?`<span class="sub neg">${esc(SYNC.err)}</span>`:''}</div>
      <div class="actions"><button class="btn sm primary" id="bSync">${icon('sync')}Sincronizar agora</button>${sheetUrl?`<a class="btn sm" href="${esc(sheetUrl)}" target="_blank" rel="noopener">Abrir planilha</a>`:''}
        <button class="btn sm" id="bLink">Copiar link para outro celular</button><button class="btn sm danger" id="bDisc">Desconectar</button></div>
      <p class="sub" style="margin:10px 0 0">O link para outro celular já leva o endereço e a chave. Envie só para quem pode ver suas finanças. Sem internet, os lançamentos ficam guardados no aparelho e são enviados quando a conexão voltar.</p></div>`;
  } else {
    h += `<div class="card"><h2>Conectar à planilha do Google</h2><p class="note">Cole o endereço da implantação (termina em <b>/exec</b>) e a chave gerada no Apps Script. Ficam salvos só neste aparelho.</p>
      <form class="cfgform" id="cfgf" autocomplete="off"><input class="in" id="cfgUrl" placeholder="https://script.google.com/macros/s/…/exec" inputmode="url">
        <input class="in" id="cfgKey" placeholder="Chave secreta" autocomplete="off"><div class="actions"><button class="btn sm primary" type="submit">Conectar</button></div></form></div>`;
    let fb;
    if(!FS_OK) fb = `<p class="note">Sem planilha, os dados ficam só neste aparelho. Use Exportar para backup.</p>`;
    else if(fileReady) fb = `<p class="note">Salvando automaticamente em <b>${esc(fileHandle.name)}</b>.</p><div class="actions"><button class="btn sm" id="bOpen">Abrir outro arquivo</button><button class="btn sm" id="bUnlink">Desvincular</button></div>`;
    else if(fileHandle) fb = `<p class="note">O arquivo <b>${esc(fileHandle.name)}</b> está vinculado — o navegador pede permissão a cada vez que o app abre.</p><div class="actions"><button class="btn sm primary" id="bRe">Reconectar</button><button class="btn sm" id="bOpen">Abrir outro</button><button class="btn sm" id="bUnlink">Desvincular</button></div>`;
    else fb = `<p class="note">Sem planilha, os dados ficam só neste navegador. Você pode salvar num arquivo <b>.json</b> no computador.</p><div class="actions"><button class="btn sm" id="bNew">Criar arquivo de dados</button><button class="btn sm" id="bOpen">Abrir existente</button></div>`;
    h += `<div class="card mt"><h2>Arquivo local</h2>${fb}</div>`;
  }
  // responsáveis
  const usedOwner = {}; state.entries.forEach(e=>{ if(e.owner) usedOwner[e.owner]=(usedOwner[e.owner]||0)+1; });
  h += `<div class="card mt"><h2>Responsáveis</h2><p class="note">Quem fez ou responde pelo lançamento. Serve para filtrar extrato, contas e relatórios.</p>
    <div class="ownlist">${state.owners.map(o=>`<div class="catcard"><div class="row"><span class="av" style="background:var(--surface);color:var(--ink-2)">${icon('user')}</span>
      <input class="in" data-oren="${o.id}" value="${esc(o.name)}" aria-label="Nome do responsável"><span class="n">${usedOwner[o.id]||''}</span>
      <button class="iconbtn" data-odel="${o.id}" ${usedOwner[o.id]?'disabled title="Tem lançamentos"':'title="Remover"'}>${icon('trash')}</button></div></div>`).join('')}</div>
    <button class="btn sm" id="oadd">${icon('plus')}Responsável</button></div>`;
  // categorias
  const movable = g => g==='fixa' || g==='variavel';
  const catCard = c => `<div class="catcard" data-cid="${c.id}"><div class="row">${movable(c.group)?`<span class="grip" data-grip title="Arraste para mover entre Fixas e Variáveis" aria-label="Arrastar">⋮⋮</span>`:''}${avatar(c)}<input class="in" data-ren="${c.id}" value="${esc(c.name)}" aria-label="Nome da categoria"><span class="n" title="lançamentos">${used[c.id]||''}</span>
      <button class="iconbtn" data-cdel="${c.id}" ${used[c.id]?'disabled title="Tem lançamentos ou recorrências"':'title="Excluir categoria"'}>${icon('trash')}</button></div>
    <div class="subs">${c.subs.map(s=>`<span class="subchip">${esc(s.name)}${usedSub[s.id]?` <span class="n">${usedSub[s.id]}</span>`:''}<button data-sdel="${c.id}|${s.id}" ${usedSub[s.id]?'disabled style="opacity:.3" title="Tem lançamentos"':'title="Remover"'}>×</button></span>`).join('')}
      <span class="subchip addsub" data-sadd="${c.id}" role="button" tabindex="0">+ ${c.subs.length?'subcategoria':'subcategorias'}</span></div></div>`;
  h += `<div class="card mt"><h2>Categorias</h2>
    <p class="note">Categorias dizem <b>onde</b> o dinheiro foi gasto ou de onde veio. A forma de pagamento (Pix, débito, crédito…) e o cartão são escolhidos no lançamento. Segure o <b>⋮⋮</b> para mover entre Fixas e Variáveis.</p>
    <div class="catgrid">${['fixa','variavel','receita','economia'].map(g=>`<div><div class="daylbl" style="display:flex;align-items:center;gap:6px">${sw(g)}${GROUPS[g].label}</div>
      <div ${movable(g)?`data-drop="${g}"`:''}>${state.categories.filter(c=>c.group===g).map(catCard).join('')}</div>
      <button class="btn sm" data-cadd="${g}">${icon('plus')}Categoria</button></div>`).join('')}</div></div>
  <div class="card mt"><h2>Backup</h2><p class="note">${state.entries.length} lançamentos · ${state.categories.length} categorias · ${state.cards.length} cartões · ${state.accounts.length} contas · ${state.recs.length} recorrências · ${state.goals.length} metas</p>
    <div class="actions"><button class="btn sm" id="bExp">${icon('download')}Exportar backup (.json)</button><button class="btn sm" id="bImp">Importar backup</button><button class="btn sm" id="bCsv">${icon('download')}Lançamentos em CSV</button>
      <button class="btn sm" id="bEx">Carregar exemplo</button><button class="btn sm danger" id="bClr">Apagar lançamentos</button></div></div>`;
  const el = $('#content'); el.innerHTML = h;
  enableCatDrag(el);
  el.querySelectorAll('[data-ckeep]').forEach(b=>b.onclick=()=>resolveConflict(b.dataset.ckeep, false));
  el.querySelectorAll('[data-cmine]').forEach(b=>b.onclick=()=>resolveConflict(b.dataset.cmine, true));
  el.querySelectorAll('[data-ren]').forEach(i=>i.onchange=()=>{ const c=catById(i.dataset.ren), v=i.value.trim(); if(!c) return; if(v){c.name=v; save(); toast('Categoria renomeada'); renderNav();} else i.value=c.name; });
  el.querySelectorAll('[data-cdel]').forEach(b=>b.onclick=async()=>{ const c=catById(b.dataset.cdel); if(!c) return;
    if(!await askConfirm('Excluir categoria', `Excluir a categoria "${c.name}"?`, 'Excluir', true)) return;
    const i=state.categories.indexOf(c); state.categories.splice(i,1); state.budgets=state.budgets.filter(x=>x.id!==c.id); save(); render(); toast(`Categoria "${c.name}" excluída`,()=>{state.categories.splice(i,0,c); save(); render();}); });
  el.querySelectorAll('[data-sdel]').forEach(b=>b.onclick=()=>{ const [cid,sid]=b.dataset.sdel.split('|'); const c=catById(cid); if(!c) return; c.subs=c.subs.filter(s=>s.id!==sid); save(); render(); });
  el.querySelectorAll('[data-sadd]').forEach(b=>b.onclick=async()=>{ const n=await askText(`Nova subcategoria em ${catById(b.dataset.sadd).name}`, 'Nome'); const c=catById(b.dataset.sadd); if(n&&c){ c.subs.push({id:uid(),name:n}); save(); render(); } });
  el.querySelectorAll('[data-cadd]').forEach(b=>b.onclick=async()=>{ const n=await askText(`Nova categoria em ${GROUPS[b.dataset.cadd].label}`, 'Nome da categoria'); if(n){ state.categories.push({id:uid(),name:n,group:b.dataset.cadd,subs:[]}); save(); render(); } });
  el.querySelectorAll('[data-oren]').forEach(i=>i.onchange=()=>{ const o=state.owners.find(x=>x.id===i.dataset.oren), v=i.value.trim(); if(!o) return; if(v){ o.name=v; save(); toast('Responsável renomeado'); } else i.value=o.name; });
  el.querySelectorAll('[data-odel]').forEach(b=>b.onclick=async()=>{ const o=state.owners.find(x=>x.id===b.dataset.odel); if(!o) return;
    if(!await askConfirm('Remover responsável', `Remover "${o.name}"?`, 'Remover', true)) return; state.owners=state.owners.filter(x=>x!==o); save(); render(); });
  $('#oadd').onclick = async () => { const n = await askText('Novo responsável', 'Nome'); if(n){ state.owners.push({id:uid(), name:n}); save(); render(); } };
  const on = (id,fn) => { const n=$('#'+id); if(n) n.onclick=fn; };
  on('bNew',createFile); on('bOpen',openFile); on('bUnlink',unlinkFile); on('bRe',reconnectFile);
  on('bExp',exportJSON); on('bImp',()=>$('#importInput').click()); on('bEx',loadExample); on('bCsv',()=>exportEntriesCSV(state.entries,'todos-os-lancamentos'));
  on('bClr',async()=>{ if(!state.entries.length) return; if(!await askConfirm('Apagar lançamentos', `Apagar todos os ${state.entries.length} lançamentos${REMOTE?' (também da planilha)':''}? Categorias, cartões e contas continuam. Não dá para desfazer, a não ser com um backup.`, 'Apagar tudo', true)) return;
    state.entries=[]; state.payments=[]; save(); render(); toast('Lançamentos apagados'); });
  on('bSync',()=>{ pull(true); toast('Sincronizando…'); });
  on('bDisc',disconnectSheet);
  on('bLink',async()=>{ const l=configLink(); try{ await navigator.clipboard.writeText(l); toast('Link copiado — envie para o outro celular', 'ok'); }catch(e){ await dialog({title:'Link para outro celular', msg:l, buttons:[{label:'Fechar',value:null}]}); } });
  const cf = $('#cfgf'); if(cf) cf.onsubmit = ev => { ev.preventDefault(); connectSheet($('#cfgUrl').value, $('#cfgKey').value); };
}
function exportJSON(){
  const a = document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,1)],{type:'application/json'}));
  a.download=`financas-backup-${todayISO()}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  toast('Backup exportado', 'ok');
}
$('#importInput').onchange = async e => {
  const f = e.target.files[0]; e.target.value=''; if(!f) return;
  try { const d = normalize(JSON.parse(await f.text()));
    if(state.entries.length && !await askConfirm('Importar backup', `Substituir os dados atuais (${state.entries.length} lançamentos) pelos do backup (${d.entries.length} lançamentos)?`, 'Substituir', true)) return;
    // mantém as versões conhecidas da planilha para que a troca seja enviada como alteração normal
    const keepUpd = (list, cur) => { const m = new Map(cur.map(x=>[x.id,x.upd])); for(const x of list){ delete x.upd; if(m.get(x.id)) x.upd = m.get(x.id); } };
    keepUpd(d.entries, state.entries); for(const k of COLLS) keepUpd(d[k], state[k]);
    state=d; save(); render(); toast('Backup importado', 'ok'); }
  catch(err){ toast('Arquivo inválido: '+err.message, 'error'); }
};

/* dados de EXEMPLO (só quando você pede; ficam marcados na descrição) */
async function loadExample(){
  if(!await askConfirm('Carregar exemplo', 'Adicionar lançamentos de EXEMPLO (out e nov/2023) para conhecer o app? Eles ficam marcados como "exemplo" na descrição e podem ser apagados depois.', 'Adicionar')) return;
  const ref = (group,name) => { let c = state.categories.find(c=>c.group===group&&c.name===name); if(!c){ c={id:uid(),name,group,subs:[]}; state.categories.push(c); } return c.id; };
  const o = state.owners.map(x=>x.id);
  const rows = [
    ['2023-11-05','receita','Salário',4200,o[0],'transferencia'],['2023-11-05','receita','Salário',2800,o[1],'transferencia'],
    ['2023-11-10','fixa','Financiamento',1450,o[2],'debito'],['2023-11-10','fixa','Condomínio',420,o[2],'pix'],['2023-11-15','fixa','Internet',110,o[2],'debito'],
    ['2023-11-08','variavel','Mercado',980,o[2],'debito'],['2023-11-20','variavel','Luz',230,o[2],'pix'],['2023-11-25','economia','Investimentos',500,o[0],'transferencia'],
  ];
  for(const [date,g,name,value,owner,pay] of rows) state.entries.push({id:uid(),date,value,desc:'exemplo',paid:true,catId:ref(g,name),owner,pay});
  ui.ym='2023-11'; ui.screen='home'; save(); render(); toast('Exemplo carregado: nov/2023', 'ok');
}
