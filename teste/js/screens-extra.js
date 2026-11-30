'use strict';
/* =====================================================================
   screens-extra.js — Cartões e faturas, Contas bancárias, Calendário,
   Orçamento, Metas e Recorrências
   ===================================================================== */

/* ================= CARTÕES DE CRÉDITO ================= */
async function editCard(card){
  const r = await formDialog({title: card ? `Editar ${card.name}` : 'Novo cartão de crédito', danger: card ? 'Excluir' : null, fields:[
    {id:'name', label:'Nome do cartão', value:card?card.name:'', placeholder:'ex.: Nubank, Itaú Platinum'},
    {id:'inst', label:'Instituição financeira', value:card?card.inst:'', placeholder:'ex.: Nubank'},
    {id:'limit', label:'Limite total (R$)', type:'money', value:card?card.limit:''},
    {id:'close', label:'Dia de fechamento', type:'number', value:card?card.close:'', hint:'Compras a partir deste dia vão para a fatura seguinte.'},
    {id:'due', label:'Dia de vencimento', type:'number', value:card?card.due:''},
    {id:'color', label:'Cor', type:'color', value:card?card.color:PALETTE[state.cards.length%PALETTE.length]},
  ], validate:o=> o._danger ? '' : !o.name ? 'Informe o nome do cartão' : !(o.close>=1&&o.close<=31) ? 'Dia de fechamento entre 1 e 31' : !(o.due>=1&&o.due<=31) ? 'Dia de vencimento entre 1 e 31' : ''});
  if(!r) return null;
  if(r._danger){
    const used = state.entries.filter(e=>e.cardId===card.id).length + state.payments.filter(p=>p.cardId===card.id).length;
    if(used){
      if(!await askConfirm('Arquivar cartão', `Este cartão tem ${used} lançamento(s)/pagamento(s) e não pode ser excluído sem apagar o histórico. Ele será ARQUIVADO: some das escolhas, mas o histórico continua.`, 'Arquivar')) return null;
      card.arch = true; save(); render(); toast('Cartão arquivado'); return null;
    }
    if(!await askConfirm('Excluir cartão', `Excluir o cartão ${card.name}?`, 'Excluir', true)) return null;
    state.cards = state.cards.filter(c=>c.id!==card.id); if(ui.cardSel===card.id) ui.cardSel=null; save(); render(); toast('Cartão excluído'); return null;
  }
  const data = {name:r.name, inst:r.inst, limit:r2(r.limit), close:r.close, due:r.due, color:r.color||PALETTE[0]};
  if(card){
    const changedDays = card.close!==data.close || card.due!==data.due;
    Object.assign(card, data);
    if(changedDays){   // recalcula só as faturas ainda não pagas (histórico pago não muda)
      for(const e of state.entries) if(e.cardId===card.id && e.inv && !invFullyPaid(card.id, e.inv)) e.inv = invoiceOf(card, e.date);
    }
    save(); render(); toast('Cartão atualizado', 'ok'); return card;
  }
  const c = {id:uid(), ...data, arch:false}; state.cards.push(c); ui.cardSel = c.id; save(); render(); toast('Cartão cadastrado', 'ok'); return c;
}
function renderCartoes(){
  const cards = state.cards.filter(c=>!c.arch);
  if(!ui.cardSel || !cardById(ui.cardSel)) ui.cardSel = cards[0] ? cards[0].id : null;
  let h = '';
  if(!cards.length){
    h = `<div class="card"><div class="empty">Nenhum cartão cadastrado.<br>Cadastre seus cartões para acompanhar faturas, limite e parcelas no crédito.</div>
      <div class="actions" style="justify-content:center"><button class="btn primary" id="newCard">${icon('plus')}Cadastrar cartão</button></div></div>`;
    const el=$('#content'); el.innerHTML=h; $('#newCard').onclick=()=>editCard(); return;
  }
  h += `<div class="cardstrip">${cards.map(c=>{ const u = cardUsage(c), pct = c.limit>0 ? Math.min(100,u.used/c.limit*100) : 0, cur = invInfo(c.id, invoiceOf(c, todayISO()));
    return `<button class="ccard${c.id===ui.cardSel?' sel':''}" data-csel="${c.id}" style="--cc:${c.color}">
      <div class="cc-top"><b>${esc(c.name)}</b><span>${esc(c.inst||'')}</span></div>
      <div class="cc-v num">${fmt(cur.total)}<small>fatura atual · ${mesCurto(cur.inv)}</small></div>
      ${c.limit>0?`<div class="progress"><div style="width:${pct.toFixed(1)}%;background:${pct>=90?'var(--bad)':pct>=70?'var(--warn)':'var(--cc)'}"></div></div>
      <div class="cc-l num"><span>Usado ${fmt(u.used)}</span><span>Disponível ${fmt(u.avail)}</span></div>`:`<div class="cc-l"><span class="sub">Limite não informado</span></div>`}
    </button>`; }).join('')}
    <button class="ccard add" id="newCard">${icon('plus')}<span>Novo cartão</span></button></div>`;
  const c = cardById(ui.cardSel), u = cardUsage(c);
  const inv = ui.ym, i = invInfo(c.id, inv);
  const purchases = state.entries.filter(e=>e.cardId===c.id && e.inv===inv).sort((a,b)=>b.date.localeCompare(a.date));
  const pays = state.payments.filter(p=>p.cardId===c.id && p.inv===inv).sort((a,b)=>a.date.localeCompare(b.date));
  const st = {paga:['ok','Paga'], atrasada:['bad','Atrasada'], parcial:['warn','Pagamento parcial'], fechada:['warn','Fechada'], aberta:['soon','Aberta']}[i.status];
  h += `<div class="grid g-2 mt">
    <div class="card"><div class="card-h"><h2>${icon('card','i hicon')}${esc(c.name)} · fatura de ${esc(ymLabel(inv))}</h2><button class="link" id="editCard">${icon('edit')}Editar</button></div>
      <div class="invsum"><div><span class="sub">Total da fatura</span><b class="num">${fmt(i.total)}</b></div><div><span class="sub">Pago</span><b class="num pos">${fmt(i.paid)}</b></div><div><span class="sub">Em aberto</span><b class="num ${i.open>0?'neg':''}">${fmt(i.open)}</b></div></div>
      <div class="t2line"><span class="badge ${st[0]}">${st[1]}</span><span class="sub">Fecha ${dmy(i.close)} · vence ${dmy(i.due)}</span></div>
      <div class="actions" style="margin-top:12px">${i.open>0?`<button class="btn primary sm" id="payInv">${icon('check')}Pagar fatura</button>`:''}<button class="btn sm" id="newPurchase">${icon('plus')}Nova compra no crédito</button></div>
      ${pays.length?`<div class="flbl">Pagamentos desta fatura</div><div class="items">${pays.map(p=>`<div class="item"><span class="av" style="background:color-mix(in srgb,var(--good) 18%,transparent);color:var(--good)">${icon('check')}</span><div class="mid"><div class="t1">Pagamento · ${dmy(p.date)}</div><div class="t2">${p.accId&&accById(p.accId)?esc(accById(p.accId).name):'Conta não informada'}</div></div><div class="amt num">${fmt(p.value)}</div><button class="iconbtn" data-delpay="${p.id}" title="Excluir pagamento" aria-label="Excluir pagamento">${icon('trash')}</button></div>`).join('')}</div>`:''}
      <div class="flbl">Compras nesta fatura · ${purchases.length}</div>
      ${purchases.length?`<div class="items">${purchases.map(e=>itemRow(e,{showDate:true})).join('')}</div>`:`<div class="empty">Nenhuma compra nesta fatura.</div>`}
    </div>
    <div class="card"><h2>Limite e próximas faturas</h2>
      <div class="invsum"><div><span class="sub">Limite total</span><b class="num">${c.limit?fmt(c.limit):'—'}</b></div><div><span class="sub">Utilizado</span><b class="num">${fmt(u.used)}</b></div><div><span class="sub">Disponível</span><b class="num ${u.avail<0?'neg':'pos'}">${c.limit?fmt(u.avail):'—'}</b></div></div>
      <div class="sub" style="margin:6px 0 12px">Utilizado = tudo que ainda não foi pago, incluindo parcelas futuras. Limite do cartão não é saldo bancário.</div>
      <div class="flbl">Faturas</div>
      <div class="items">${u.invs.filter(x=>x.total>0||x.paid>0).sort((a,b)=>b.inv.localeCompare(a.inv)).slice(0,18).map(x=>`<div class="item clickable${x.inv===inv?' cur':''}" data-invsel="${x.inv}"><div class="mid"><div class="t1">${esc(ymLabel(x.inv))}</div><div class="t2">${{paga:'<span class="badge ok">✓ Paga</span>',atrasada:'<span class="badge bad">! Atrasada</span>',parcial:'<span class="badge warn">Parcial</span>',fechada:'<span class="badge warn">Fechada</span>',aberta:'<span class="badge soon">Aberta</span>'}[x.status]}<span>vence ${dm(x.due)}</span></div></div><div class="amt num">${fmt(x.total)}${x.open>0&&x.paid>0?`<small>falta ${fmt(x.open)}</small>`:''}</div></div>`).join('') || '<div class="empty">Sem faturas ainda.</div>'}</div>
      <div class="sub" style="margin-top:8px">Use as setas do mês no topo para navegar entre as faturas.</div>
    </div></div>`;
  const arch = state.cards.filter(x=>x.arch);
  if(arch.length) h += `<div class="sub mt">Arquivados: ${arch.map(x=>`<button class="link" data-unarch="${x.id}">${esc(x.name)}</button>`).join(' ')}</div>`;
  const el=$('#content'); el.innerHTML=h;
  el.querySelectorAll('[data-csel]').forEach(b=>b.onclick=()=>{ ui.cardSel=b.dataset.csel; const cc=cardById(ui.cardSel); ui.ym=invoiceOf(cc, todayISO()); render(); });
  $('#newCard').onclick=()=>editCard();
  $('#editCard').onclick=()=>editCard(c);
  if($('#payInv')) $('#payInv').onclick=()=>payInvoice(c.id, inv);
  $('#newPurchase').onclick=()=>openSheet(null,{type:'despesa', pay:'credito', cardId:c.id, date:todayISO()});
  el.querySelectorAll('[data-invsel]').forEach(b=>b.onclick=()=>{ ui.ym=b.dataset.invsel; render(); });
  el.querySelectorAll('[data-delpay]').forEach(b=>b.onclick=async()=>{ const p=state.payments.find(x=>x.id===b.dataset.delpay); if(!p) return;
    if(!await askConfirm('Excluir pagamento', `Excluir o pagamento de ${fmt(p.value)} feito em ${dmy(p.date)}? A fatura volta a ficar em aberto nesse valor.`, 'Excluir', true)) return;
    state.payments=state.payments.filter(x=>x.id!==p.id); save(); render(); toast('Pagamento excluído', ()=>{ state.payments.push(p); save(); render(); }); });
  el.querySelectorAll('[data-unarch]').forEach(b=>b.onclick=()=>{ const x=cardById(b.dataset.unarch); x.arch=false; save(); render(); toast('Cartão reativado'); });
  bindItems(el);
}

/* ================= CONTAS BANCÁRIAS ================= */
async function editAccount(acc){
  const r = await formDialog({title: acc ? `Editar ${acc.name}` : 'Nova conta', danger: acc ? 'Excluir' : null, fields:[
    {id:'name', label:'Nome da conta', value:acc?acc.name:'', placeholder:'ex.: Conta Itaú, Carteira'},
    {id:'inst', label:'Instituição', value:acc?acc.inst:'', placeholder:'ex.: Itaú'},
    {id:'type', label:'Tipo de conta', type:'select', value:acc?acc.type:'corrente', options:ACC_TYPES},
    {id:'initial', label:'Saldo inicial (R$)', type:'money', value:acc?acc.initial:'', hint:'Quanto havia na conta antes dos lançamentos do app.'},
    {id:'color', label:'Cor', type:'color', value:acc?acc.color:PALETTE[(state.accounts.length+2)%PALETTE.length]},
  ], validate:o=> o._danger||o.name ? '' : 'Informe o nome da conta'});
  if(!r) return;
  if(r._danger){
    const used = state.entries.filter(e=>e.accId===acc.id).length + state.payments.filter(p=>p.accId===acc.id).length;
    if(used){ if(!await askConfirm('Arquivar conta', `Esta conta tem ${used} movimentação(ões). Ela será ARQUIVADA (o histórico continua).`, 'Arquivar')) return; acc.arch=true; save(); render(); toast('Conta arquivada'); return; }
    if(!await askConfirm('Excluir conta', `Excluir a conta ${acc.name}?`, 'Excluir', true)) return;
    state.accounts = state.accounts.filter(a=>a.id!==acc.id); save(); render(); toast('Conta excluída'); return;
  }
  const v = r.initial; // pode ser negativo (ex.: cheque especial): aceita "-100"
  const data = {name:r.name, inst:r.inst, type:r.type, initial:r2(isFinite(v)?v:0), color:r.color||PALETTE[2]};
  if(acc) Object.assign(acc, data); else state.accounts.push({id:uid(), ...data, arch:false});
  save(); render(); toast(acc?'Conta atualizada':'Conta cadastrada', 'ok');
}
function renderBancos(){
  const b = balances(), accs = b.list.filter(x=>!x.acc.arch);
  let h = `<div class="card"><div class="sumrow"><div><div class="sub">Saldo disponível hoje</div><div class="bigv num ${b.total<0?'neg':''}">${fmt(b.total)}</div></div>
    <button class="btn sm primary" id="newAcc">${icon('plus')}Nova conta</button></div>
    <div class="sub" style="margin-top:6px">Soma do saldo inicial com tudo que foi efetivamente recebido e pago (contas de investimento ficam de fora). Compras no crédito só saem do saldo quando a fatura é paga.</div></div>`;
  if(!accs.length) h += `<div class="empty">Nenhuma conta cadastrada.<br>Cadastre suas contas com o saldo inicial para acompanhar o saldo real.</div>`;
  else h += `<div class="acclist mt">${accs.map(x=>`<button class="card accc${ui.accSel===x.acc.id?' sel':''}" data-asel="${x.acc.id}" style="--cc:${x.acc.color}">
      <div class="acc-h"><span class="av" style="background:color-mix(in srgb,${x.acc.color} 20%,transparent);color:${x.acc.color}">${icon(x.acc.type==='investimento'?'chart':x.acc.type==='carteira'?'wallet':'bank')}</span>
        <div class="mid"><b>${esc(x.acc.name)}</b><span class="sub">${esc(accTypeLabel(x.acc.type))}${x.acc.inst?' · '+esc(x.acc.inst):''}</span></div>${icon('edit','i aedit')}</div>
      <div class="bigv num ${x.bal<0?'neg':''}">${fmt(x.bal)}</div>
      <div class="acc-io num"><span class="pos">+ ${fmt(x.inn)}</span><span class="neg">− ${fmt(x.out)}</span><span class="sub">inicial ${fmt(x.initial)}</span></div></button>`).join('')}</div>`;
  if(b.none.inn || b.none.out) h += `<div class="card mt"><div class="sumrow"><div><b>Sem conta informada</b><div class="sub">Movimentações realizadas sem conta escolhida (entram no saldo disponível).</div></div><div class="num ${b.none.bal<0?'neg':''}" style="font-weight:650">${fmt(b.none.bal)}</div></div></div>`;
  // histórico da conta selecionada
  const sel = ui.accSel && accById(ui.accSel);
  if(sel){
    const flows = cashFlows().filter(f=>f.accId===sel.id).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,120);
    h += `<div class="card mt"><div class="card-h"><h2>Movimentações · ${esc(sel.name)}</h2><button class="link" id="editAcc">${icon('edit')}Editar conta</button></div>
      ${flows.length?`<div class="items">${flows.map(f=>{ if(f.kind==='fatura'){ const cd=cardById(f.ref.cardId); return `<div class="item">${cardAvatar(cd)}<div class="mid"><div class="t1">Pagamento de fatura <small>· ${cd?esc(cd.name):''} ${mesCurto(f.ref.inv)}</small></div><div class="t2">${dmy(f.date)}</div></div><div class="amt num">− ${fmt(-f.value)}</div></div>`; } return itemRow(f.ref,{showDate:true}); }).join('')}</div>`:`<div class="empty">Nenhuma movimentação realizada nesta conta.</div>`}</div>`;
  }
  const arch = state.accounts.filter(a=>a.arch);
  if(arch.length) h += `<div class="sub mt">Arquivadas: ${arch.map(x=>`<button class="link" data-unarch="${x.id}">${esc(x.name)}</button>`).join(' ')}</div>`;
  const el=$('#content'); el.innerHTML=h;
  $('#newAcc').onclick=()=>editAccount();
  el.querySelectorAll('[data-asel]').forEach(b=>b.onclick=e=>{ if(e.target.closest('.aedit')){ editAccount(accById(b.dataset.asel)); return; } ui.accSel = ui.accSel===b.dataset.asel ? null : b.dataset.asel; renderBancos(); });
  if($('#editAcc')) $('#editAcc').onclick=()=>editAccount(sel);
  el.querySelectorAll('[data-unarch]').forEach(b=>b.onclick=()=>{ const x=accById(b.dataset.unarch); x.arch=false; save(); render(); });
  bindItems(el);
}

/* ================= CALENDÁRIO ================= */
function dayItems(iso){
  const ents = state.entries.filter(e=>e.date===iso);
  const invs = openInvoices().filter(i=>i.due===iso && (i.total>0||i.paid>0));
  return {ents, invs};
}
function dayState(x, td){
  if(x.inv) return x.status==='paga' ? 'ok' : x.status==='atrasada' ? 'late' : 'pend';
  if(isPaid(x)) return 'ok';
  if(isCredit(x)) return 'card';
  return x.date<td ? 'late' : 'pend';
}
function renderCalendario(){
  const ym = ui.ym, td = todayISO(), first = new Date(+ym.slice(0,4), +ym.slice(5)-1, 1).getDay(), nd = lastDayOf(ym);
  if(!ui.calDay || !ui.calDay.startsWith(ym)) ui.calDay = td.startsWith(ym) ? td : ym+'-01';
  let cells = '';
  for(let i=0;i<first;i++) cells += `<div class="cday empty-d"></div>`;
  for(let d=1; d<=nd; d++){
    const iso = `${ym}-${pad(d)}`, {ents, invs} = dayItems(iso);
    const inc = ents.filter(e=>isIncome(e)).reduce((a,e)=>a+e.value,0), out = ents.filter(e=>!isIncome(e)&&!isCredit(e)).reduce((a,e)=>a+e.value,0) + invs.reduce((a,i)=>a+i.total,0);
    const marks = [...ents.map(e=>({k:isIncome(e)?'inc':isCredit(e)?'cred':'exp', s:dayState(e,td)})), ...invs.map(i=>({k:'inv', s:dayState({inv:true,...i},td), c:(cardById(i.cardId)||{}).color}))];
    const late = marks.some(m=>m.s==='late');
    cells += `<button class="cday${iso===td?' today':''}${iso===ui.calDay?' sel':''}${late?' haslate':''}" data-day="${iso}">
      <span class="dn">${d}</span>
      <span class="dots">${marks.slice(0,6).map(m=>`<i class="dt ${m.k} ${m.s}" ${m.c?`style="--dc:${m.c}"`:''}></i>`).join('')}${marks.length>6?'<i class="more">+</i>':''}</span>
      ${inc||out?`<span class="dv num">${inc?`<em class="pos">+${fmtK(inc)}</em>`:''}${out?`<em>−${fmtK(out)}</em>`:''}</span>`:''}
    </button>`;
  }
  const sel = ui.calDay, {ents, invs} = dayItems(sel);
  let h = `<div class="card cal">
    <div class="calgrid">${DOW.map(d=>`<div class="cdh">${d}</div>`).join('')}${cells}</div>
    <div class="legend callegend"><span><i class="dt inc ok"></i>Receita</span><span><i class="dt exp ok"></i>Despesa</span><span><i class="dt inv ok"></i>Fatura</span><span><i class="dt cred ok"></i>Compra no crédito</span>
      <span><i class="dt exp pend"></i>Pendente</span><span><i class="dt exp ok"></i>Pago/recebido</span><span><i class="dt exp late"></i>Atrasado</span></div>
  </div>
  <div class="daylbl">${dateLabel(sel)}</div>
  ${ents.length||invs.length ? `<div class="items">${invs.map(i=>invRow(i)).join('')}${ents.map(e=>itemRow(e,{withCheck:true})).join('')}</div>` : `<div class="items"><div class="empty">Nada neste dia.</div></div>`}
  <div class="actions" style="margin-top:12px"><button class="btn sm" id="calNew">${icon('plus')}Lançar neste dia</button></div>`;
  const el=$('#content'); el.innerHTML=h;
  el.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{ ui.calDay=b.dataset.day; renderCalendario(); });
  $('#calNew').onclick=()=>openSheet(null,{date:sel});
  bindItems(el);
}

/* ================= ORÇAMENTO ================= */
function budgetRowHtml(r){
  const cls = r.pct>=100 ? 'bad' : r.pct>=80 ? 'warn' : 'ok';
  return `<div class="brow" data-bcat="${r.c.id}" role="button" tabindex="0">
    ${avatar(r.c)}<div class="mid"><div class="r1"><b>${esc(r.c.name)}</b><span class="num">${fmt(r.used)} <span class="sub">de ${fmt(r.plan)}</span></span></div>
    <div class="progress"><div class="${cls}" style="width:${Math.min(100,r.pct).toFixed(1)}%"></div></div>
    <div class="r1 sub"><span>${r.pct>=100?`<span class="neg">${icon('alert','i ib')} Estourou em ${fmt(-r.avail)}</span>`:r.pct>=80?`<span class="warnc">${icon('alert','i ib')} ${r.pct.toFixed(0)}% usado</span>`:`${r.pct.toFixed(0)}% usado`}</span><span>${r.avail>=0?`Disponível ${fmt(r.avail)}`:''}</span></div></div></div>`;
}
async function editBudget(catId){
  const c = catById(catId), cur = budgetOf(catId);
  const r = await formDialog({title:`Orçamento mensal · ${c.name}`, danger: cur ? 'Remover orçamento' : null, fields:[
    {id:'limit', label:'Limite por mês (R$)', type:'money', value:cur||'', hint:'Vale para todos os meses. Alertas em 80% e 100%.'}],
    validate:o=> o._danger || o.limit>0 ? '' : 'Informe um valor maior que zero'});
  if(!r) return;
  state.budgets = state.budgets.filter(b=>b.id!==catId);
  if(!r._danger) state.budgets.push({id:catId, limit:r2(r.limit)});
  save(); render(); toast(r._danger?'Orçamento removido':'Orçamento salvo', 'ok');
}
function renderOrcamento(){
  const of = ui.f.budOwner||'';
  const rows = budgetRows(ui.ym, of?{owner:of}:{}), withB = rows.filter(r=>r.plan>0), noB = rows.filter(r=>!r.plan);
  const plan = r2(withB.reduce((a,r)=>a+r.plan,0)), used = r2(withB.reduce((a,r)=>a+r.used,0)), pct = plan ? used/plan*100 : 0;
  const over = withB.filter(r=>r.pct>=100).length, warn = withB.filter(r=>r.pct>=80 && r.pct<100).length;
  let h = `<div class="card"><div class="sumrow"><div><div class="sub">Orçamento de ${esc(ymLabel(ui.ym))}</div><div class="bigv num">${fmt(used)} <span class="sub">de ${fmt(plan)} planejado</span></div></div>
      <div class="sub">${over?`<span class="neg">${over} estourado(s)</span>`:''}${over&&warn?' · ':''}${warn?`<span class="warnc">${warn} acima de 80%</span>`:''}</div></div>
    ${plan?`<div class="progress"><div class="${pct>=100?'bad':pct>=80?'warn':'ok'}" style="width:${Math.min(100,pct).toFixed(1)}%"></div></div><div class="sub">Disponível ${fmt(plan-used)} · ${pct.toFixed(0)}% usado</div>`:'<div class="sub">Defina limites mensais por categoria de despesa. O valor usado considera tudo do mês (pago ou não).</div>'}
    <div class="ofilter">${ownerFilterHtml(of)}</div></div>`;
  h += withB.length ? `<div class="card mt"><h2>Com orçamento</h2>${withB.sort((a,b)=>b.pct-a.pct).map(budgetRowHtml).join('')}</div>` : '';
  h += `<div class="card mt"><h2>Sem orçamento <span class="sub">— toque para definir</span></h2><div class="items">${noB.map(r=>`<div class="item clickable" data-bcat="${r.c.id}">${avatar(r.c)}<div class="mid"><div class="t1">${esc(r.c.name)}</div><div class="t2">${GROUPS[r.c.group].short}${r.used?` · gasto no mês ${fmt(r.used)}`:''}</div></div><span class="link">Definir</span></div>`).join('')}</div></div>`;
  const el=$('#content'); el.innerHTML=h;
  el.querySelectorAll('[data-bcat]').forEach(b=>b.onclick=()=>editBudget(b.dataset.bcat));
  el.querySelectorAll('[data-ofilter] [data-v]').forEach(b=>b.onclick=()=>{ ui.f.budOwner=b.dataset.v; saveFilters(); renderOrcamento(); });
}

/* ================= METAS ================= */
async function editGoal(g){
  const r = await formDialog({title: g ? `Editar meta` : 'Nova meta', danger: g ? 'Excluir meta' : null, fields:[
    {id:'name', label:'Nome', value:g?g.name:'', placeholder:'ex.: Reserva de emergência, Viagem'},
    {id:'target', label:'Valor desejado (R$)', type:'money', value:g?g.target:''},
    {id:'deadline', label:'Prazo (opcional)', type:'date', value:g?g.deadline:''},
    ...(g?[]:[{id:'initial', label:'Valor que já tem guardado (opcional)', type:'money', value:''}]),
    {id:'color', label:'Cor', type:'color', value:g?g.color:PALETTE[state.goals.length%PALETTE.length]},
  ], validate:o=> o._danger ? '' : !o.name ? 'Informe o nome' : !(o.target>0) ? 'Informe o valor desejado' : ''});
  if(!r) return;
  if(r._danger){ if(!await askConfirm('Excluir meta', `Excluir a meta "${g.name}" e as contribuições registradas nela?`, 'Excluir', true)) return;
    state.goals = state.goals.filter(x=>x.id!==g.id); save(); render(); toast('Meta excluída', ()=>{ state.goals.push(g); save(); render(); }); return; }
  if(g){ Object.assign(g, {name:r.name, target:r2(r.target), deadline:r.deadline, color:r.color}); }
  else { const n = {id:uid(), name:r.name, target:r2(r.target), deadline:r.deadline, color:r.color||PALETTE[0], contribs:[]};
    if(r.initial>0) n.contribs.push({id:uid(), date:todayISO(), value:r2(r.initial), note:'Valor inicial'}); state.goals.push(n); }
  save(); render(); toast('Meta salva', 'ok');
}
async function addContrib(g){
  const r = await formDialog({title:`Contribuir · ${g.name}`, fields:[
    {id:'value', label:'Valor (R$)', type:'money', value:'', hint:'Use valor negativo (ex.: -100) para registrar uma retirada.'},
    {id:'date', label:'Data', type:'date', value:todayISO()},
    {id:'note', label:'Observação (opcional)', value:''}], validate:o=> o.value && isFinite(o.value) ? '' : 'Informe o valor'});
  if(!r) return;
  g.contribs.push({id:uid(), date:r.date||todayISO(), value:r2(r.value), note:r.note}); save(); render();
  toast(`Contribuição de ${fmt(r.value)} registrada`, 'ok');
}
function renderMetas(){
  let h = `<div class="actions" style="margin-bottom:14px"><button class="btn primary sm" id="newGoal">${icon('plus')}Nova meta</button></div>`;
  if(!state.goals.length) h += `<div class="empty">Nenhuma meta ainda.<br>Crie objetivos como reserva de emergência, viagem ou quitar um financiamento.</div>`;
  h += `<div class="goalgrid">${state.goals.map(g=>{ const x = goalInfo(g), open = ui.goalOpen===g.id;
    return `<div class="card goal" style="--gc:${g.color}">
      <div class="card-h"><h2><i class="sw" style="background:${g.color}"></i>${esc(g.name)}</h2><button class="iconbtn" data-gedit="${g.id}" aria-label="Editar meta">${icon('edit')}</button></div>
      <div class="bigv num">${fmt(x.acc)} <span class="sub">de ${fmt(g.target)}</span></div>
      <div class="progress"><div style="width:${x.pct.toFixed(1)}%;background:${g.color}"></div></div>
      <div class="r1 sub"><span>${x.pct.toFixed(0)}% concluído</span><span>${x.rem>0?`Faltam ${fmt(x.rem)}`:'<span class="pos">Meta atingida ✓</span>'}</span></div>
      ${g.deadline?`<div class="sub" style="margin-top:6px">Prazo ${dmy(g.deadline)}${x.rem>0?` · guardar ${fmt(x.perMonth)} por mês (${x.months} ${x.months===1?'mês':'meses'})`:''}</div>`:''}
      <div class="actions" style="margin-top:12px"><button class="btn sm primary" data-gadd="${g.id}">${icon('plus')}Contribuir</button><button class="btn sm" data-gtog="${g.id}">${open?'Esconder':'Contribuições'} (${g.contribs.length})</button></div>
      ${open?`<div class="items" style="margin-top:10px">${[...g.contribs].sort((a,b)=>b.date.localeCompare(a.date)).map(c=>`<div class="item"><div class="mid"><div class="t1 num">${fmt(c.value)}</div><div class="t2">${dmy(c.date)}${c.note?' · '+esc(c.note):''}</div></div><button class="iconbtn" data-cdel="${g.id}|${c.id}" aria-label="Excluir contribuição">${icon('trash')}</button></div>`).join('')||'<div class="empty">Nenhuma contribuição.</div>'}</div>`:''}
    </div>`; }).join('')}</div>`;
  const el=$('#content'); el.innerHTML=h;
  $('#newGoal').onclick=()=>editGoal();
  const G = id => state.goals.find(x=>x.id===id);
  el.querySelectorAll('[data-gedit]').forEach(b=>b.onclick=()=>editGoal(G(b.dataset.gedit)));
  el.querySelectorAll('[data-gadd]').forEach(b=>b.onclick=()=>addContrib(G(b.dataset.gadd)));
  el.querySelectorAll('[data-gtog]').forEach(b=>b.onclick=()=>{ ui.goalOpen = ui.goalOpen===b.dataset.gtog ? null : b.dataset.gtog; renderMetas(); });
  el.querySelectorAll('[data-cdel]').forEach(b=>b.onclick=async()=>{ const [gid,cid]=b.dataset.cdel.split('|'); const g=G(gid); const c=g.contribs.find(x=>x.id===cid);
    if(!await askConfirm('Excluir contribuição', `Excluir ${fmt(c.value)} de ${dmy(c.date)}?`, 'Excluir', true)) return;
    g.contribs=g.contribs.filter(x=>x.id!==cid); save(); render(); });
}

/* ================= RECORRÊNCIAS ================= */
const recNext = r => { const td=todayISO(); const ds = recDates(r, lastDayISO(ymAdd(curYM(),24))).filter(d=>d>=td && !r.skip.includes(d)); return ds[0]||''; };
function futureRecEntries(r){ const td=todayISO(); return state.entries.filter(e=>e.recId===r.id && e.date>=td && !isPaid(e)); }
async function editRecurrence(id){
  const r = state.recs.find(x=>x.id===id); if(!r) return;
  const catOpts = []; for(const g of GORDER) for(const c of state.categories.filter(c=>c.group===g)){ catOpts.push([c.id, `${GROUPS[g].short} · ${c.name}`]); for(const s of c.subs) catOpts.push([c.id+'|'+s.id, `${c.name} › ${s.name}`]); }
  const res = await formDialog({title:'Editar recorrência', danger:'Excluir recorrência', ok:'Salvar', fields:[
    {id:'desc', label:'Descrição', value:r.desc},
    {id:'cat', label:'Categoria', type:'select', value:r.subId?r.catId+'|'+r.subId:r.catId, options:catOpts},
    {id:'value', label:'Valor (R$)', type:'money', value:r.value},
    {id:'variable', label:'Valor', type:'select', value:r.variable?'1':'', options:[['','Fixo'],['1','Varia (estimado)']]},
    {id:'freq', label:'Frequência', type:'select', value:r.freq, options:FREQS},
    {id:'start', label:'Data inicial', type:'date', value:r.start},
    {id:'end', label:'Data final (opcional)', type:'date', value:r.end},
    {id:'owner', label:'Responsável', type:'select', value:r.owner, options:[['','—'], ...state.owners.map(o=>[o.id,o.name])]},
    {id:'pay', label:'Forma de pagamento', type:'select', value:r.pay, options:[['','—'], ...PAY]},
    {id:'cardId', label:'Cartão (se crédito)', type:'select', value:r.cardId, options:[['','—'], ...state.cards.map(c=>[c.id,c.name])]},
    {id:'accId', label:'Conta', type:'select', value:r.accId, options:[['','—'], ...state.accounts.map(a=>[a.id,a.name])]},
  ], validate:o=> o._danger ? '' : !(o.value>0) ? 'Informe o valor' : !o.start ? 'Informe a data inicial' : (o.pay==='credito' && !o.cardId) ? 'Escolha o cartão' : ''});
  if(!res) return;
  const fut = futureRecEntries(r);
  if(res._danger){
    const ch = await dialog({title:'Excluir recorrência', msg:`"${r.desc||(catById(r.catId)||{}).name}" — ${fut.length} lançamento(s) futuro(s) não pago(s). Os já pagos ou passados continuam no histórico.`,
      buttons:[{label:'Cancelar',value:null},{label:'Excluir e apagar futuros',value:'del',primary:true,danger:true}]});
    if(!ch) return;
    const ids = new Set(fut.map(e=>e.id)); state.entries = state.entries.filter(e=>!ids.has(e.id)); state.recs = state.recs.filter(x=>x.id!==r.id);
    for(const e of state.entries) if(e.recId===r.id) delete e.recId;
    save(); render(); toast('Recorrência excluída'); return;
  }
  const [catId, subId=''] = res.cat.split('|');
  const timing = res.freq!==r.freq || res.start!==r.start || res.end!==r.end;
  Object.assign(r, {desc:res.desc, catId, subId, value:r2(res.value), variable:!!res.variable, freq:res.freq, start:res.start, end:res.end, owner:res.owner, pay:res.pay, cardId:res.pay==='credito'?res.cardId:'', accId:res.pay==='credito'?'':res.accId});
  // atualiza os lançamentos futuros ainda não pagos (os pagos nunca mudam)
  const ids = new Set(fut.map(e=>e.id));
  if(timing){ state.entries = state.entries.filter(e=>!ids.has(e.id)); }
  else for(const e of fut){ const n = entryFromRec(r, e.date, e.id); const upd = e.upd; for(const k of Object.keys(e)) delete e[k]; Object.assign(e, n); if(upd) e.upd = upd; }
  ensureRecurrences(maxYM(ymAdd(curYM(),2), ui.ym));
  save(); render(); toast(`Recorrência atualizada · ${fut.length} lançamento(s) futuro(s) ajustado(s)`, 'ok');
}
function renderRecorrencias(){
  let h = `<div class="actions" style="margin-bottom:14px"><button class="btn primary sm" id="newRec">${icon('plus')}Nova recorrência</button></div>
    <div class="sub" style="margin-bottom:12px">Lançamentos recorrentes (salário, condomínio, internet, assinaturas…) são criados automaticamente até 12 meses à frente, sem duplicar entre aparelhos.</div>`;
  if(!state.recs.length) h += `<div class="empty">Nenhuma recorrência.<br>Ao criar um lançamento, ative “Repetir automaticamente”.</div>`;
  else h += `<div class="items">${state.recs.map(r=>{ const c=catById(r.catId), nx=recNext(r), cd=cardById(r.cardId);
    return `<div class="item clickable${r.active?'':' off'}" data-redit="${r.id}">${c?avatar(c):''}
      <div class="mid"><div class="t1">${esc(r.desc||(c?c.name:'Recorrência'))}${r.desc&&c?` <small>· ${esc(c.name)}</small>`:''}</div>
        <div class="t2"><span class="badge ${r.active?'soon':'warn'}">${r.active?freqLabel(r.freq):'Pausada'}</span><span>${nx&&r.active?`próximo ${dm(nx)}`:''}${r.end?` · até ${dmy(r.end)}`:''}${r.owner?' · '+esc(ownerName(r.owner)):''}${r.pay?' · '+(r.pay==='credito'&&cd?esc(cd.name):payLabel(r.pay)):''}${r.variable?' · valor varia':''}</span></div></div>
      <div class="amt num ${c&&c.group==='receita'?'pos':''}">${fmt(r.value)}</div>
      <button class="iconbtn" data-rtog="${r.id}" title="${r.active?'Pausar':'Retomar'}" aria-label="${r.active?'Pausar':'Retomar'}">${icon(r.active?'x':'repeat')}</button></div>`; }).join('')}</div>`;
  const el=$('#content'); el.innerHTML=h;
  $('#newRec').onclick=()=>{ openSheet(null,{}); F.rec.on=true; renderSheet(); };
  el.querySelectorAll('[data-redit]').forEach(b=>b.onclick=()=>editRecurrence(b.dataset.redit));
  el.querySelectorAll('[data-rtog]').forEach(b=>b.onclick=async ev=>{ ev.stopPropagation(); const r=state.recs.find(x=>x.id===b.dataset.rtog);
    if(r.active){ const fut=futureRecEntries(r); if(!await askConfirm('Pausar recorrência', `Pausar e remover ${fut.length} lançamento(s) futuro(s) ainda não pago(s)? Você pode retomar depois.`, 'Pausar')) return;
      const ids=new Set(fut.map(e=>e.id)); state.entries=state.entries.filter(e=>!ids.has(e.id)); r.active=false; for(const e of fut) r.skip=r.skip.filter(d=>d!==e.date); }
    else r.active=true;
    save(); render(); toast(r.active?'Recorrência retomada':'Recorrência pausada'); });
}
