'use strict';
/* =====================================================================
   form.js — formulário de lançamento, edição de parcelamento, pagamento de fatura
   e um formulário genérico em janela (usado por cartões, contas, metas, orçamento...)
   ===================================================================== */
let F = null;
const lastOwner = () => lsGet(P+'lastOwner') || (state.owners[0]||{}).id || '';
function defaultPay(type){ const p = lsGet(P+'lastPay.'+type); return p || (type==='receita' ? 'transferencia' : 'pix'); }

function openSheet(editId, preset={}){
  const e = editId && state.entries.find(x=>x.id===editId);
  const defDate = ui.lastDate && ui.lastDate.startsWith(ui.ym) ? ui.lastDate : (ui.ym===curYM()?todayISO():ui.ym+'-'+pad(Math.min(10,lastDayOf(ui.ym))));
  if(e){
    F = {id:e.id, type:typeOfGroup(groupOf(e)), value:String(e.value.toFixed(2)).replace('.',','), catId:e.catId, subId:e.subId||'', desc:e.desc, date:e.date,
         paid:!!e.paid, parcelas:1, parcStart:1, parc:e.parc, owner:e.owner||'', pay:e.pay||'', cardId:e.cardId||'', accId:e.accId||'', recId:e.recId||'', est:!!e.est};
  } else {
    const type = preset.type || 'despesa';
    F = {id:null, type, value:preset.value!=null?String(preset.value.toFixed ? preset.value.toFixed(2) : preset.value).replace('.',','):'', catId:preset.catId||'', subId:preset.subId||'', desc:preset.desc||'',
         date:preset.date||defDate, paid:preset.paid ?? false, parcelas:preset.parcelas||1, parcStart:1,
         owner:preset.owner ?? lastOwner(), pay:preset.pay ?? defaultPay(type), cardId:preset.cardId||'', accId:preset.accId||'',
         rec:{on:false, freq:'mensal', end:'', variable:false}};
    if(F.pay==='credito' && !F.cardId && state.cards.length) F.cardId = (state.cards.find(c=>!c.arch)||{}).id||'';
  }
  renderSheet(true);
}
function closeSheet(){ F=null; closePicker(); $('#sheet').innerHTML=''; }

function renderSheet(focus){
  if(F.grp) return renderGroupSheet(focus);
  const isExp = F.type==='despesa', credit = F.pay==='credito';
  const cat = catById(F.catId);
  const subN = cat && F.subId ? (cat.subs.find(s=>s.id===F.subId)||{}).name : '';
  const catHtml = `<button type="button" class="catfield" id="pickCat">
      ${cat ? avatar(cat) : '<span class="av empty">?</span>'}
      <span class="cf-t${cat?'':' ph'}">${cat ? esc(cat.name)+(subN?` <small>· ${esc(subN)}</small>`:'') : 'Escolher categoria'}</span>
      ${cat?`<span class="cf-g">${GROUPS[cat.group].short}</span>`:''}${icon('chev','i')}
    </button>${cat && cat.subs.length && !subN ? `<div class="cf-warn">Toque para escolher o subitem</div>`:''}`;
  const pays = PAY.filter(([k])=> isExp || k!=='credito');
  const cards = state.cards.filter(c=>!c.arch || c.id===F.cardId);
  const accs = state.accounts.filter(a=>!a.arch || a.id===F.accId);
  let invInfoHtml = '';
  if(credit && F.cardId){ const c = cardById(F.cardId); if(c){ const inv = invoiceOf(c, F.date);
    invInfoHtml = `<div class="hint-box">${icon('card')}<span>${F.parcelas>1?'1ª parcela na':'Entra na'} fatura de <b>${ymLabel(inv)}</b> · fecha ${dm(invClose(c,inv))} · vence ${dm(invDue(c,inv))}</span></div>`; } }
  const isNewParc = isExp && !F.id && F.parcelas>1;
  const totalVal = parseValor(F.value)||0;
  const paidLabel = isExp ? 'Já está pago' : F.type==='receita' ? 'Já recebido' : 'Já realizada';

  $('#sheet').innerHTML = `<div class="sheet-bg" id="sbg"><form class="sheet" id="sf" autocomplete="off">
    <div class="hd"><h3>${F.id?'Editar lançamento':'Novo lançamento'}</h3><button type="button" class="xbtn" id="sx" aria-label="Fechar">${icon('x')}</button></div>
    <div class="seg">${['despesa','receita','economia'].map(t=>`<button type="button" data-type="${t}" aria-pressed="${F.type===t}">${{despesa:'Despesa',receita:'Receita',economia:'Economia'}[t]}</button>`).join('')}</div>
    <div class="amount"><span>R$</span><input id="sv" inputmode="decimal" placeholder="0,00" value="${esc(F.value)}" aria-label="Valor"></div>
    ${isNewParc?`<div class="sub" style="text-align:center;margin-top:-6px">valor total da compra</div>`:''}${F.est?`<div class="sub" style="text-align:center;margin-top:-6px">valor estimado (recorrência com valor variável)</div>`:''}
    <div class="flbl">Categoria</div>${catHtml}
    <div class="flbl">Responsável</div>${chipRow('owner', state.owners.map(o=>[o.id,o.name]), F.owner)}
    <div class="flbl">Forma de pagamento</div>${chipRow('pay', pays.map(([k,l])=>[k,l]), F.pay)}
    ${credit ? `<div class="flbl">Cartão</div>${cards.length ? chipRow('card', cards.map(c=>[c.id,c.name,c.color]), F.cardId) : `<div class="hint-box warn">${icon('alert')}<span>Nenhum cartão cadastrado. <button type="button" class="link" id="newCardInline">Cadastrar cartão</button></span></div>`}${invInfoHtml}`
      : (accs.length ? `<div class="flbl">Conta ${F.type==='receita'?'que recebe':'de onde sai'} <span class="opt">opcional</span></div>${chipRow('acc', [['','Nenhuma'], ...accs.map(a=>[a.id,a.name,a.color])], F.accId)}` : '')}
    <div class="frow" style="margin-top:16px">
      <label class="field">${credit?'Data da compra':isExp?'Vencimento':'Data'}<input class="in" type="date" id="sd" value="${F.date}"></label>
      ${isExp && !F.id && !F.rec.on ? `<label class="field">Parcelas<input class="in" type="number" min="1" max="120" id="sp" value="${F.parcelas}"></label>` : `<label class="field">Descrição<input class="in" id="sdesc" value="${esc(F.desc)}" placeholder="opcional"></label>`}
    </div>
    ${isExp && !F.id && !F.rec.on ? `<label class="field" style="margin-top:10px">Descrição<input class="in" id="sdesc" value="${esc(F.desc)}" placeholder="opcional — ex.: geladeira, fatura…"></label>` : ''}
    ${F.parc?`<div class="sub" style="margin-top:8px">Parcela ${F.parc.i} de ${F.parc.n}</div>`:''}
    ${isNewParc ? `<div class="frow" style="margin-top:10px">
        <label class="field">Próxima parcela é a<input class="in" type="number" min="1" max="${F.parcelas}" id="spi" value="${F.parcStart}"></label>
        <div class="sub" style="align-self:end;padding-bottom:4px">Compra nova: 1. Já em andamento (ex.: 10x e a próxima é a 4ª): 4.</div></div>
      <div class="hint-box">${icon('layers')}<span>${fmt(totalVal)} em ${F.parcelas}x de <b>${fmt(splitParcelas(totalVal,F.parcelas)[0])}</b> · serão criadas ${F.parcelas-F.parcStart+1} parcelas${F.parcStart>1?` (1 a ${F.parcStart-1} contam como pagas)`:''}.</span></div>`:''}
    ${credit ? `<div class="sub" style="margin-top:10px">Compras no crédito ficam pagas quando a fatura do cartão é paga.</div>` : `<label class="switch" style="margin-top:12px">${paidLabel}<input type="checkbox" id="spaid" ${F.paid?'checked':''}></label>`}
    ${!F.id && !isNewParc ? `<label class="switch" style="margin-top:10px">${icon('repeat')}<span style="flex:1">Repetir automaticamente</span><input type="checkbox" id="srec" ${F.rec.on?'checked':''}></label>
      ${F.rec.on?`<div class="recbox">${chipRow('freq', FREQS, F.rec.freq)}
        <div class="frow" style="margin-top:10px"><label class="field">Até (opcional)<input class="in" type="date" id="srend" value="${F.rec.end}"></label>
        <label class="switch sm" style="align-self:end">Valor varia<input type="checkbox" id="srvar" ${F.rec.variable?'checked':''}></label></div>
        <div class="sub" style="margin-top:6px">Os próximos lançamentos são criados automaticamente (até 12 meses à frente). ${F.rec.variable?'O valor fica marcado como estimado até você ajustar.':''}</div></div>`:''}` : ''}
    <button class="btn primary save" type="submit">${F.id?'Salvar alterações':'Adicionar'}</button>
    ${F.id?`<div class="sheet-actions">
      ${F.parc?`<button type="button" class="btn sm" id="sgrp">${icon('layers')}Compra inteira</button>`:''}
      ${F.recId?`<button type="button" class="btn sm" id="srecgo">${icon('repeat')}Recorrência</button>`:''}
      <button type="button" class="btn sm" id="sdup">${icon('copy')}Duplicar</button>
      <button type="button" class="btn sm danger" id="sdel">${icon('trash')}Excluir</button></div>`:''}
  </form></div>`;

  const sync = () => {
    F.value=$('#sv').value; F.date=$('#sd').value||F.date; const de=$('#sdesc'); if(de) F.desc=de.value;
    if($('#sp')) F.parcelas=Math.max(1,Math.min(120,parseInt($('#sp').value)||1));
    if($('#spi')) F.parcStart=parseInt($('#spi').value)||1; F.parcStart=Math.max(1,Math.min(F.parcelas,F.parcStart));
    if($('#spaid')) F.paid=$('#spaid').checked;
    if($('#srend')) F.rec.end=$('#srend').value; if($('#srvar')) F.rec.variable=$('#srvar').checked;
  };
  $('#sbg').onclick = ev => { if(ev.target.id==='sbg') closeSheet(); };
  $('#sx').onclick = closeSheet;
  document.querySelectorAll('#sf [data-type]').forEach(b=>b.onclick=()=>{ sync(); if(F.type!==b.dataset.type){ F.type=b.dataset.type; F.catId=''; F.subId=''; F.pay=defaultPay(F.type); if(F.type!=='despesa'){ F.parcelas=1; } } renderSheet(); });
  $('#pickCat').onclick = () => { sync(); openPicker(); };
  document.querySelectorAll('#sf [data-chips]').forEach(row=>row.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{ sync();
    const v=b.dataset.v, k=row.dataset.chips;
    if(k==='owner') F.owner=v; else if(k==='pay'){ F.pay=v; if(v==='credito' && !F.cardId && state.cards.length) F.cardId=(state.cards.find(c=>!c.arch)||{}).id||''; }
    else if(k==='card') F.cardId=v; else if(k==='acc') F.accId=v; else if(k==='freq') F.rec.freq=v;
    renderSheet(); }));
  if($('#newCardInline')) $('#newCardInline').onclick = async () => { sync(); const c = await editCard(); if(c && F){ F.cardId=c.id; renderSheet(); } };
  $('#sd').onchange = () => { sync(); renderSheet(); };
  if($('#sp')) $('#sp').onchange = () => { sync(); renderSheet(); };
  if($('#spi')) $('#spi').onchange = () => { sync(); renderSheet(); };
  if($('#srec')) $('#srec').onchange = () => { sync(); F.rec.on = $('#srec').checked; if(F.rec.on) F.parcelas=1; renderSheet(); };
  $('#sv').onchange = () => { sync(); if(F.parcelas>1) renderSheet(); };
  if($('#sgrp')) $('#sgrp').onclick = () => openGroupEdit(F.parc.g);
  if($('#srecgo')) $('#srecgo').onclick = () => { const r = state.recs.find(x=>x.id===F.recId); closeSheet(); if(r) editRecurrence(r.id); else toast('Recorrência não encontrada', 'warn'); };
  if($('#sdup')) $('#sdup').onclick = () => { sync(); const src = {...F}; closeSheet();
    openSheet(null, {type:src.type, value:parseValor(src.value)||'', catId:src.catId, subId:src.subId, desc:src.desc, date:src.date, owner:src.owner, pay:src.pay, cardId:src.cardId, accId:src.accId});
    toast('Cópia aberta — ajuste e salve'); };
  if($('#sdel')) $('#sdel').onclick = () => deleteEntry(F.id);
  $('#sf').onkeydown = ev => { if(ev.key==='Escape') closeSheet(); };
  $('#sf').onsubmit = ev => { ev.preventDefault(); sync(); submitSheet(); };
  if(focus) setTimeout(()=>{ const v=$('#sv'); if(v && !F.id){ v.focus(); v.select(); } }, 30);
}

function submitSheet(){
  const v = parseValor(F.value), c = catById(F.catId);
  if(!(v>0)){ toast('Informe o valor', 'error'); $('#sv').focus(); return; }
  if(!c){ toast('Escolha a categoria', 'error'); openPicker(); return; }
  if(c.subs.length && !F.subId){ toast(`Escolha o subitem de ${c.name}`, 'error'); openPicker(); return; }
  const credit = F.pay==='credito' && TYPES.despesa.includes(c.group);
  const card = credit ? cardById(F.cardId) : null;
  if(credit && !card){ toast('Escolha o cartão de crédito', 'error'); return; }
  const base = {value:v, catId:c.id, desc:F.desc.trim(), paid: credit ? false : !!F.paid};
  if(F.subId) base.subId = F.subId;
  if(F.owner) base.owner = F.owner;
  if(F.pay && (F.pay!=='credito' || credit)) base.pay = F.pay;
  if(credit) base.cardId = card.id; else if(F.accId) base.accId = F.accId;
  lsSet(P+'lastOwner', F.owner); lsSet(P+'lastPay.'+F.type, F.pay);
  let msg;
  if(F.id){
    const e = state.entries.find(x=>x.id===F.id);
    if(!e){ toast('Esse lançamento foi excluído em outro aparelho', 'warn'); closeSheet(); render(); return; }
    const keep = {id:e.id, parc:e.parc, recId:e.recId, upd:e.upd};
    for(const k of Object.keys(e)) delete e[k];
    Object.assign(e, keep, base, {date:F.date});
    if(!keep.parc) delete e.parc; if(!keep.recId) delete e.recId; if(keep.upd===undefined) delete e.upd;
    if(credit) e.inv = invoiceOf(card, F.date);
    msg = 'Lançamento atualizado';
  } else if(F.type==='despesa' && F.parcelas>1){
    const g=uid(), d0=+F.date.slice(8), start=F.parcStart||1, vals=splitParcelas(v, F.parcelas);
    for(let i=start;i<=F.parcelas;i++){ const k=i-start, ym=ymAdd(F.date.slice(0,7),k), date=clampDay(ym, d0);
      const e = {...base, value:vals[i-1], id:uid(), date, paid: credit ? false : (k===0 ? !!F.paid : false), parc:{g,i,n:F.parcelas}};
      if(credit) e.inv = invoiceOf(card, date);
      state.entries.push(e); }
    msg = `${fmt(v)} em ${F.parcelas}x de ${fmt(vals[0])} — ${F.parcelas-start+1} parcela${F.parcelas-start?'s':''} criada${F.parcelas-start?'s':''}`;
  } else if(F.rec.on){
    const r = {id:uid(), desc:base.desc, catId:c.id, subId:F.subId||'', value:v, owner:F.owner||'', pay:base.pay||'', cardId:credit?card.id:'', accId:credit?'':(F.accId||''),
               freq:F.rec.freq, start:F.date, end:F.rec.end||'', variable:!!F.rec.variable, active:true, skip:[]};
    state.recs.push(r);
    ensureRecurrences(maxYM(ymAdd(curYM(),2), F.date.slice(0,7)));
    const first = state.entries.find(e=>e.id===recEntryId(r, F.date)); if(first && F.paid && !credit) first.paid = true;
    msg = `Recorrência ${freqLabel(r.freq).toLowerCase()} criada — próximos lançamentos gerados`;
  } else {
    const e = {...base, id:uid(), date:F.date};
    if(credit) e.inv = invoiceOf(card, F.date);
    state.entries.push(e);
    msg = `${c.name}${F.subId?' · '+c.subs.find(s=>s.id===F.subId).name:''}: ${fmt(v)} adicionado`;
  }
  ui.lastDate = F.date;
  if(!F.id && F.date.slice(0,7)!==ui.ym) ui.ym = F.date.slice(0,7);
  save(); closeSheet(); render(); toast(msg, 'ok');
}

/* ---------- exclusão (sempre com confirmação) ---------- */
async function deleteEntry(id){
  const e = state.entries.find(x=>x.id===id); if(!e) return;
  const c = catById(e.catId), label = `${c?c.name:'Lançamento'} · ${fmt(e.value)} · ${dmy(e.date)}`;
  let ids = [id], recEnd = null;
  if(e.parc){
    const later = state.entries.filter(x=>x.parc&&x.parc.g===e.parc.g&&x.parc.i>e.parc.i&&!isPaid(x));
    const r = await dialog({title:'Excluir parcela', msg:`${label}\nParcela ${e.parc.i} de ${e.parc.n}.${later.length?` Existem ${later.length} parcela(s) seguinte(s) não paga(s).`:''}`,
      buttons:[{label:'Cancelar',value:null}, ...(later.length?[{label:'Esta e as seguintes',value:'all',danger:true}]:[]), {label:'Só esta',value:'one',primary:true,danger:true}]});
    if(!r) return; if(r.btn==='all') ids = ids.concat(later.map(x=>x.id));
  } else if(e.recId){
    const rec = state.recs.find(x=>x.id===e.recId);
    const r = await dialog({title:'Excluir lançamento recorrente', msg:`${label}\nEste lançamento faz parte de uma recorrência.`,
      buttons:[{label:'Cancelar',value:null},{label:'Este e os próximos',value:'all',danger:true},{label:'Só este',value:'one',primary:true,danger:true}]});
    if(!r) return;
    if(rec){
      if(r.btn==='all'){ recEnd = {rec, old:rec.end}; rec.end = addDays(e.date,-1); const fut = state.entries.filter(x=>x.recId===rec.id && x.date>e.date && !isPaid(x)); ids = ids.concat(fut.map(x=>x.id)); }
      else { rec.skip = [...new Set([...rec.skip, e.date])]; }
    }
  } else if(!await askConfirm('Excluir lançamento', label, 'Excluir', true)) return;
  const removed = state.entries.filter(x=>ids.includes(x.id));
  state.entries = state.entries.filter(x=>!ids.includes(x.id));
  save(); closeSheet(); render();
  toast(removed.length>1?`${removed.length} lançamentos excluídos`:`Excluído: ${label}`, ()=>{ state.entries.push(...removed);
    if(recEnd) recEnd.rec.end = recEnd.old; else if(e.recId){ const rec=state.recs.find(x=>x.id===e.recId); if(rec) rec.skip = rec.skip.filter(d=>d!==e.date); }
    save(); render(); });
}

/* ---------- compra parcelada inteira ---------- */
function openGroupEdit(gid){
  const items = state.entries.filter(e=>e.parc&&e.parc.g===gid).sort((a,b)=>a.parc.i-b.parc.i);
  if(!items.length) return;
  const ref = items.find(e=>!isPaid(e)) || items[0];
  F = {id:null, grp:gid, type:'despesa', value:String(ref.value.toFixed(2)).replace('.',','), catId:ref.catId, subId:ref.subId||'', owner:ref.owner||'',
       desc:(items.find(e=>e.desc)||{}).desc||'', date:ref.date, day:+ref.date.slice(8), scope:'unpaid', credit:isCredit(ref), cardId:ref.cardId||'',
       info:{n:items[0].parc.n, total:items.length, unpaid:items.filter(e=>!isPaid(e)).length}};
  renderSheet(true);
}
function renderGroupSheet(focus){
  const cat = catById(F.catId), subN = cat && F.subId ? (cat.subs.find(s=>s.id===F.subId)||{}).name : '';
  const card = F.credit ? cardById(F.cardId) : null;
  $('#sheet').innerHTML = `<div class="sheet-bg" id="sbg"><form class="sheet" id="sf" autocomplete="off">
    <div class="hd"><h3>Editar compra parcelada</h3><button type="button" class="xbtn" id="sx" aria-label="Fechar">${icon('x')}</button></div>
    <div class="sub">${F.info.n} parcelas no total · ${F.info.unpaid} ainda não paga${F.info.unpaid===1?'':'s'}${card?` · cartão ${esc(card.name)}`:''}</div>
    <div class="amount"><span>R$</span><input id="sv" inputmode="decimal" placeholder="0,00" value="${esc(F.value)}" aria-label="Valor da parcela"></div>
    <div class="sub" style="text-align:center;margin-top:-6px">valor de cada parcela</div>
    <div class="flbl">Categoria</div><button type="button" class="catfield" id="pickCat">${cat?avatar(cat):'<span class="av empty">?</span>'}<span class="cf-t">${cat?esc(cat.name)+(subN?` <small>· ${esc(subN)}</small>`:''):'Escolher categoria'}</span>${icon('chev','i')}</button>
    <div class="flbl">Responsável</div>${chipRow('owner', state.owners.map(o=>[o.id,o.name]), F.owner)}
    <div class="frow" style="margin-top:16px">
      <label class="field">${F.credit?'Dia da compra':'Dia do vencimento'}<input class="in" type="number" min="1" max="31" id="sday" value="${F.day}"></label>
      <label class="field">Descrição<input class="in" id="sdesc" value="${esc(F.desc)}" placeholder="ex.: geladeira"></label>
    </div>
    <div class="flbl">Aplicar alterações em</div>
    <div class="seg" style="grid-template-columns:1fr 1fr">${[['unpaid',`Só não pagas (${F.info.unpaid})`],['all',`Todas (${F.info.total})`]].map(([k,l])=>`<button type="button" data-scope="${k}" aria-pressed="${F.scope===k}">${l}</button>`).join('')}</div>
    <div class="sub" style="margin-top:6px">Parcelas já pagas nunca têm o valor alterado no modo "Só não pagas".</div>
    <button class="btn primary save" type="submit">Salvar alterações</button>
    <div class="sheet-actions">
      <button type="button" class="btn sm" id="scancel">${icon('x')}Cancelar parcelas futuras</button>
      <button type="button" class="btn sm danger" id="sdelg">${icon('trash')}Excluir compra inteira</button></div>
  </form></div>`;
  const syncG = () => { F.value=$('#sv').value; F.desc=$('#sdesc').value; F.day=Math.max(1,Math.min(31,parseInt($('#sday').value)||F.day)); };
  $('#sbg').onclick = ev => { if(ev.target.id==='sbg') closeSheet(); };
  $('#sx').onclick = closeSheet;
  $('#pickCat').onclick = () => { syncG(); openPicker(); };
  document.querySelectorAll('#sf [data-chips="owner"] [data-v]').forEach(b=>b.onclick=()=>{ syncG(); F.owner=b.dataset.v; renderSheet(); });
  document.querySelectorAll('#sf [data-scope]').forEach(b=>b.onclick=()=>{ syncG(); F.scope=b.dataset.scope; renderSheet(); });
  $('#sf').onkeydown = ev => { if(ev.key==='Escape') closeSheet(); };
  $('#sf').onsubmit = ev => { ev.preventDefault(); syncG(); submitGroupEdit(); };
  $('#scancel').onclick = async () => {
    const fut = state.entries.filter(e=>e.parc&&e.parc.g===F.grp&&!isPaid(e));
    if(!fut.length){ toast('Não há parcelas pendentes para cancelar', 'warn'); return; }
    if(!await askConfirm('Cancelar parcelas futuras', `Excluir as ${fut.length} parcela(s) ainda não paga(s)? As parcelas já pagas continuam registradas.`, 'Cancelar parcelas', true)) return;
    const ids = new Set(fut.map(e=>e.id)); state.entries = state.entries.filter(e=>!ids.has(e.id)); save(); closeSheet(); render();
    toast(`${fut.length} parcela(s) cancelada(s)`, ()=>{ state.entries.push(...fut); save(); render(); });
  };
  $('#sdelg').onclick = async () => {
    const items = state.entries.filter(e=>e.parc&&e.parc.g===F.grp);
    if(!await askConfirm('Excluir compra parcelada', `Excluir as ${items.length} parcelas desta compra (pagas e não pagas)?`, 'Excluir tudo', true)) return;
    state.entries = state.entries.filter(e=>!(e.parc&&e.parc.g===F.grp)); save(); closeSheet(); render();
    toast(`${items.length} parcelas excluídas`, ()=>{ state.entries.push(...items); save(); render(); });
  };
  if(focus) setTimeout(()=>{ const v=$('#sv'); if(v){ v.focus(); v.select(); } }, 30);
}
function submitGroupEdit(){
  const v = parseValor(F.value), c = catById(F.catId);
  if(!(v>0)){ toast('Informe o valor da parcela', 'error'); $('#sv').focus(); return; }
  if(!c){ toast('Escolha a categoria', 'error'); return; }
  if(c.subs.length && !F.subId){ toast(`Escolha o subitem de ${c.name}`, 'error'); openPicker(); return; }
  const all = state.entries.filter(e=>e.parc && e.parc.g===F.grp);
  const targets = all.filter(e=>F.scope==='all' || !isPaid(e));
  for(const e of targets){
    e.value = v; const ym = e.date.slice(0,7); e.date = clampDay(ym, F.day);
    if(isCredit(e)){ const card = cardById(e.cardId); if(card) e.inv = invoiceOf(card, e.date); }
  }
  for(const e of all){ e.desc=F.desc.trim(); e.catId=c.id; if(F.subId) e.subId=F.subId; else delete e.subId; if(F.owner) e.owner=F.owner; else delete e.owner; }
  save(); closeSheet(); render();
  toast(`Compra atualizada (${targets.length} parcela${targets.length===1?'':'s'})`, 'ok');
}

/* ---------- formulário genérico em janela ----------
   fields: [{id, label, type:'text'|'money'|'date'|'number'|'select'|'color', value, options, placeholder, hint}] */
function formDialog({title, fields, ok='Salvar', danger=null, validate}){
  return new Promise(resolve => {
    const el = $('#dlg');
    const fh = f => {
      const v = f.value ?? '';
      if(f.type==='select') return `<label class="field">${esc(f.label)}<select class="in" id="fd_${f.id}">${f.options.map(([k,l])=>`<option value="${esc(k)}"${String(k)===String(v)?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
      if(f.type==='color') return `<div class="field">${esc(f.label)}<div class="chips pick" id="fd_${f.id}" data-val="${esc(v)}">${PALETTE.map(c=>`<button type="button" class="chip swatch" data-c="${c}" aria-pressed="${c===v}" style="--sc:${c}" aria-label="Cor ${c}"></button>`).join('')}</div></div>`;
      const t = f.type==='date' ? 'date' : 'text', im = f.type==='money' ? ' inputmode="decimal"' : f.type==='number' ? ' inputmode="numeric"' : '';
      const val = f.type==='money' && v!=='' ? String((+v).toFixed(2)).replace('.',',') : v;
      return `<label class="field">${esc(f.label)}<input class="in" id="fd_${f.id}" type="${t}"${im} value="${esc(val)}" placeholder="${esc(f.placeholder||'')}">${f.hint?`<span class="fhint">${esc(f.hint)}</span>`:''}</label>`;
    };
    el.innerHTML = `<div class="dlg-bg"><form class="dlg fdlg" autocomplete="off"><h3>${esc(title)}</h3>
      <div class="fgrid">${fields.map(fh).join('')}</div>
      <div class="dlg-btns">${danger?`<button type="button" class="btn danger" data-act="danger" style="margin-right:auto">${esc(danger)}</button>`:''}<button type="button" class="btn" data-act="cancel">Cancelar</button><button type="submit" class="btn primary">${esc(ok)}</button></div></form></div>`;
    const done = v => { el.innerHTML=''; resolve(v); };
    el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ const box=b.parentElement; box.dataset.val=b.dataset.c; box.querySelectorAll('[data-c]').forEach(x=>x.setAttribute('aria-pressed', String(x===b))); });
    el.querySelector('.dlg-bg').onclick = e => { if(e.target.classList.contains('dlg-bg')) done(null); };
    el.querySelector('[data-act="cancel"]').onclick = () => done(null);
    const dz = el.querySelector('[data-act="danger"]'); if(dz) dz.onclick = () => done({_danger:true});
    const form = el.querySelector('form');
    form.onkeydown = e => { if(e.key==='Escape'){ e.stopPropagation(); done(null); } };
    form.onsubmit = e => { e.preventDefault();
      const out = {};
      for(const f of fields){ const n = $('#fd_'+f.id);
        out[f.id] = f.type==='color' ? n.dataset.val : f.type==='money' ? (n.value.trim()==='' ? 0 : parseValor(n.value)) : f.type==='number' ? (parseInt(n.value)||0) : n.value.trim(); }
      const err = validate ? validate(out) : '';
      if(err){ toast(err, 'error'); return; }
      done(out); };
    setTimeout(()=>{ const i = el.querySelector('input,select'); if(i) i.focus(); }, 30);
  });
}

/* ---------- pagamento de fatura (quita, não gera despesa nova) ---------- */
async function payInvoice(cardId, inv){
  const card = cardById(cardId), i = invInfo(cardId, inv);
  if(!card) return;
  if(i.open<=0){ toast('Esta fatura já está paga', 'ok'); return; }
  const accs = state.accounts.filter(a=>!a.arch);
  const r = await formDialog({title:`Pagar fatura ${card.name} · ${mesCurto(inv)}`, ok:'Registrar pagamento', fields:[
    {id:'value', label:`Valor pago (em aberto: ${fmt(i.open)})`, type:'money', value:i.open, hint:'Pode ser menor que o total: fica como pagamento parcial.'},
    {id:'date', label:'Data do pagamento', type:'date', value:todayISO()},
    ...(accs.length?[{id:'accId', label:'Conta de onde saiu o dinheiro', type:'select', value:'', options:[['','Não informar'], ...accs.map(a=>[a.id,a.name])]}]:[]),
  ], validate:o=> !(o.value>0) ? 'Informe o valor pago' : o.value>i.open+0.001 ? `O valor não pode passar do que está em aberto (${fmt(i.open)})` : !o.date ? 'Informe a data' : ''});
  if(!r) return;
  const p = {id:uid(), cardId, inv, value:r2(r.value), date:r.date, accId:r.accId||''};
  state.payments.push(p); save(); render();
  const rest = r2(i.open - p.value);
  toast(rest>0 ? `Pagamento parcial registrado — ainda faltam ${fmt(rest)}` : 'Fatura paga', ()=>{ state.payments = state.payments.filter(x=>x.id!==p.id); save(); render(); });
}
