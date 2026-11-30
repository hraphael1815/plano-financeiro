'use strict';
/* =====================================================================
   screens-main.js — Início, Contas a pagar, Extrato e Parcelas
   ===================================================================== */

/* ================= INÍCIO ================= */
function renderHome(){
  const t = totals(ui.ym), p = totals(ymAdd(ui.ym,-1)), bal = balances(), td = todayISO();
  let h = '';
  if(!REMOTE && location.protocol.startsWith('http')) h += `<div class="banner"><span>Este aparelho ainda não está ligado à planilha do Google.</span><button class="btn sm primary" data-go2="ajustes">Conectar à planilha</button></div>`;
  if(conflicts.length) h += `<div class="banner warn"><span>${icon('alert')} ${conflicts.length} alteração(ões) em conflito com outro aparelho precisam da sua decisão.</span><button class="btn sm" data-go2="ajustes">Resolver</button></div>`;
  if(!state.entries.length) h += `<div class="banner"><span>Nenhum lançamento ainda.</span><button class="btn sm primary" data-new>${icon('plus')}Primeiro lançamento</button><button class="btn sm" id="bEx2">Carregar exemplo</button></div>`;

  // resultado previsto x realizado x saldo disponível
  h += `<div class="hero3">
    <div class="hcell"><div class="lbl">Resultado previsto · ${esc(ymLabel(ui.ym))}</div>
      <div class="big num ${t.saldo<0?'neg':t.saldo>0?'pos':''}">${fmt(t.saldo)}</div>
      <div class="hint">Tudo do mês, pago ou não${(p.receita||p.despesas)?` · mês anterior ${fmt(p.saldo)}`:''}</div></div>
    <div class="hcell"><div class="lbl">Resultado realizado</div>
      <div class="mid-v num ${t.real.saldo<0?'neg':''}">${fmt(t.real.saldo)}</div>
      <div class="hint">Só o que já foi recebido e pago</div></div>
    <button class="hcell hbtn" data-go2="bancos"><div class="lbl">Saldo disponível hoje ${icon('chev','i hchev')}</div>
      <div class="mid-v num ${bal.total<0?'neg':''}">${fmt(bal.total)}</div>
      <div class="hint">${state.accounts.length?`${state.accounts.filter(a=>!a.arch).length} conta(s)`:'Cadastre suas contas e saldos iniciais'}</div></button>
  </div>`;

  // receitas, despesas, economias, contas pendentes
  const pendN = entriesOf(ui.ym).filter(e=>isExpense(e)&&!isCredit(e)&&!e.paid).length + openInvoices().filter(i=>i.inv===ui.ym&&i.open>0).length;
  const late = overdueAll().length, more = `<span class="kmore">${icon('chev')}</span>`;
  h += `<div class="grid g-kpi mt">
    <button class="card kpi kpib" data-pie="receita" title="Ver receitas por categoria"><div class="lbl">${sw('receita')}<span>Receitas</span>${more}</div>
      <div class="val num">${fmt(t.receita)}</div><div class="meta">recebido ${fmt(t.real.receita)}</div></button>
    <div class="card kpi"><div class="lbl"><i class="sw" style="background:var(--bad)"></i><span>Despesas</span></div>
      <div class="val num">${fmt(t.despesas)}</div>${delta(t.despesas,p.despesas,false)}
      <div class="ksplit"><button data-pie="fixa" title="Ver despesas fixas por categoria">${sw('fixa')}<span class="kl">Fixas</span><b class="num">${fmt(t.fixa)}</b></button>
        <button data-pie="variavel" title="Ver despesas variáveis por categoria">${sw('variavel')}<span class="kl">Variáveis</span><b class="num">${fmt(t.variavel)}</b></button></div></div>
    <button class="card kpi kpib" data-pie="economia" title="Ver economias por categoria"><div class="lbl">${sw('economia')}<span>Economias</span>${more}</div>
      <div class="val num">${fmt(t.economia)}</div><div class="meta">realizado ${fmt(t.real.economia)}</div></button>
    <button class="card kpi kpib" data-go2="contas" title="Abrir contas a pagar"><div class="lbl"><i class="sw" style="background:var(--warn)"></i><span>Contas pendentes</span>${more}</div>
      <div class="val num ${t.aPagar?'':'pos'}">${t.aPagar?fmt(t.aPagar):'Tudo pago'}</div>
      <div class="meta">${pendN?`${pendN} a pagar no mês`:'Nada pendente no mês'}${late?` · <span class="neg">${late} atrasada${late>1?'s':''}</span>`:''}</div></button>
  </div>`;

  // próximos vencimentos + despesas por categoria
  const ups = [
    ...state.entries.filter(e=>isExpense(e)&&!isCredit(e)&&!e.paid&&(e.date<td||e.date.startsWith(ui.ym))).map(e=>({d:e.date, html:itemRow(e,{withCheck:true,showDate:true})})),
    ...openInvoices().filter(i=>i.open>0 && (i.status==='atrasada'||i.inv===ui.ym)).map(i=>({d:i.due, html:invRow(i)})),
  ].sort((a,b)=>a.d.localeCompare(b.d)).slice(0,6);
  h += `<div class="grid g-2 mt">
    <div class="card"><div class="card-h"><h2>Próximos vencimentos</h2><button class="link" data-go2="contas">Ver todas${icon('chev')}</button></div>
      ${ups.length?`<div class="items">${ups.map(x=>x.html).join('')}</div>`:`<div class="empty">Nenhuma conta pendente.</div>`}</div>
    <div class="card"><div class="card-h"><h2>Despesas por categoria</h2></div>${catBars(t)}</div>
  </div>`;
  // comparativo e evolução
  const yms = lastMonths(6);
  h += `<div class="grid g-2 mt">
    <div class="card"><div class="card-h"><h2>Receitas × despesas</h2><span class="sub">últimos 6 meses</span></div>
      <div class="legend" style="margin-bottom:8px"><span>${sw('receita')}Receitas</span><span>${sw('fixa')}Fixas</span><span>${sw('variavel')}Variáveis</span><span>${sw('economia')}Economias</span></div>
      ${seriesBars(yms)}</div>
    <div class="card"><div class="card-h"><h2>Evolução financeira</h2><span class="sub">saldo acumulado previsto</span></div>
      ${seriesLine(lastMonths(12).map(ym=>({ym, v:accUntil(ym), label:ymLabel(ym), short:MES[+ym.slice(5)-1]})), 'var(--c-receita)', 'Saldo acumulado')}</div>
  </div>`;
  // alertas de orçamento
  const bAlerts = budgetRows(ui.ym).filter(r=>r.plan>0 && r.pct>=80).sort((a,b)=>b.pct-a.pct);
  if(bAlerts.length) h += `<div class="card mt"><div class="card-h"><h2>${icon('budget','i hicon')}Orçamento em alerta</h2><button class="link" data-go2="orcamento">Ver orçamento${icon('chev')}</button></div>
    ${bAlerts.slice(0,4).map(budgetRowHtml).join('')}</div>`;
  h += tipsCard();
  h += `<button class="card mt replink" data-go2="relatorios">${icon('chart')}<div><b>Relatórios</b><span>Comparativos, categorias, responsáveis, cartões, orçamento e resumo anual</span></div>${icon('chev','i tchev')}</button>`;

  const el = $('#content'); el.innerHTML = h;
  el.querySelectorAll('[data-go2]').forEach(n=>n.onclick=()=>go(n.dataset.go2));
  el.querySelectorAll('[data-pie]').forEach(n=>n.onclick=()=>showPie(n.dataset.pie));
  el.querySelectorAll('[data-tipgo]').forEach(n=>n.onclick=()=>go(n.dataset.tipgo));
  el.querySelectorAll('[data-new]').forEach(n=>n.onclick=()=>openSheet());
  el.querySelectorAll('[data-ym]').forEach(n=>n.onclick=()=>{ ui.ym=n.dataset.ym; render(); });
  if($('#bEx2')) $('#bEx2').onclick = loadExample;
  bindItems(el);
}

/* dicas: regras simples sobre os seus números */
function buildTips(){
  const tips = [], ym = ui.ym, t = totals(ym), td = todayISO();
  const prevs = [1,2,3].map(i=>totals(ymAdd(ym,-i))).filter(x=>x.receita||x.despesas);
  const od = overdueAll();
  if(od.length) tips.push({k:'warn', go:'contas', txt:`Você tem <b>${od.length} conta${od.length>1?'s':''} atrasada${od.length>1?'s':''}</b> somando <b>${fmt(od.reduce((a,x)=>a+(x.inv?x.open:x.value),0))}</b>. Pagar em dia evita multa e juros.`});
  const groups = parcGroups().filter(g=>!g.done).sort((a,b)=>b.remaining-a.remaining);
  if(t.receita>0 && t.saldo>0 && groups.length){
    const g = groups.find(g=>g.value<=t.saldo);
    if(g){ const n = Math.min(Math.floor(t.saldo/g.value), g.n-g.paidN);
      tips.push({k:'idea', go:'parcelas', txt:`Sobram <b>${fmt(t.saldo)}</b> em ${esc(ymLabel(ym))}. Com isso você consegue abater <b>${n} parcela${n>1?'s':''}</b> de <b>${esc(g.desc||g.cat.name)}</b> (${fmt(g.value)} cada).`}); }
  }
  const varCats = state.categories.filter(c=>c.group==='variavel').map(c=>({c, v:t.byCat[c.id]||0})).filter(x=>x.v>0).sort((a,b)=>b.v-a.v);
  if(varCats.length && groups.length){
    const top = varCats[0], save20 = r2(top.v*0.2), g = groups[0];
    if(save20>=10){
      if(save20>=g.value){ const n=Math.min(Math.floor(save20/g.value), g.n-g.paidN);
        tips.push({k:'idea', go:'parcelas', txt:`Se você economizar 20% em <b>${esc(top.c.name)}</b> (${fmt(save20)}), consegue abater <b>${n} parcela${n>1?'s':''}</b> de <b>${esc(g.desc||g.cat.name)}</b>.`}); }
      else { const m=Math.ceil(g.value/save20);
        tips.push({k:'idea', go:'parcelas', txt:`Economizando 20% em <b>${esc(top.c.name)}</b> (${fmt(save20)} por mês), em <b>${m} meses</b> você junta uma parcela de <b>${esc(g.desc||g.cat.name)}</b> (${fmt(g.value)}).`}); }
    }
  }
  if(prevs.length){
    let worst=null;
    for(const c of state.categories.filter(c=>c.group==='variavel')){
      const cur=t.byCat[c.id]||0, avg=prevs.reduce((a,x)=>a+(x.byCat[c.id]||0),0)/prevs.length;
      if(avg>0 && cur-avg>50 && cur>avg*1.2 && (!worst || cur-avg>worst.d)) worst={c,cur,avg,d:cur-avg};
    }
    if(worst) tips.push({k:'warn', txt:`<b>${esc(worst.c.name)}</b> está em ${fmt(worst.cur)} este mês, <b>${fmt(worst.d)} acima</b> da sua média dos últimos ${prevs.length} ${prevs.length>1?'meses':'mês'} (${fmt(worst.avg)}).`});
  }
  const soon = groups.filter(g=>{ const m=dayDiff(td,g.lastDate); return m>=0 && m<=62; }).sort((a,b)=>a.lastDate.localeCompare(b.lastDate))[0];
  if(soon) tips.push({k:'good', go:'parcelas', txt:`<b>${esc(soon.desc||soon.cat.name)}</b> termina em ${mesCurto(soon.lastDate)}: a partir daí sobram <b>${fmt(soon.value)} por mês</b>.`});
  if(t.receita>0){
    const fx = t.fixa/t.receita;
    if(fx>0.6) tips.push({k:'warn', txt:`As despesas fixas estão levando <b>${(fx*100).toFixed(0)}% da receita</b>. Rever contratos (internet, assinaturas) libera dinheiro todo mês.`});
    const sr = t.economia/t.receita;
    if(t.saldo<0) tips.push({k:'warn', txt:`Os gastos previstos passam a receita em <b>${fmt(-t.saldo)}</b> este mês.${varCats[0]?` A maior despesa variável é <b>${esc(varCats[0].c.name)} (${fmt(varCats[0].v)})</b>.`:''}`});
    else if(sr<0.1) tips.push({k:'idea', go:'metas', txt:`Você reservou <b>${(sr*100).toFixed(0)}%</b> da receita este mês. Separar pelo menos 10% (${fmt(t.receita*0.1)}) logo que o salário cai ajuda a criar uma reserva.`});
    else tips.push({k:'good', txt:`Você reservou <b>${(sr*100).toFixed(0)}% da receita</b> este mês (${fmt(t.economia)}). Ótimo ritmo!`});
  }
  const order = {warn:0, idea:1, good:2};
  return tips.sort((a,b)=>order[a.k]-order[b.k]).slice(0,4);
}
function tipsCard(){
  const tips = buildTips(); if(!tips.length) return '';
  const ic = {warn:['var(--warn)','!'], idea:['var(--accent)','→'], good:['var(--good)','✓']};
  return `<div class="card mt tips"><h2>${icon('spark')}Dicas para você</h2>
    ${tips.map(x=>`<div class="tip${x.go?' go':''}" ${x.go?`data-tipgo="${x.go}" role="button" tabindex="0"`:''}><span class="tico" style="color:${ic[x.k][0]};border-color:${ic[x.k][0]}">${ic[x.k][1]}</span><div>${x.txt}</div>${x.go?icon('chev','i tchev'):''}</div>`).join('')}</div>`;
}

/* ================= CONTAS A PAGAR ================= */
function renderContas(){
  const td = todayISO(), ym = ui.ym, of = ui.f.contasOwner || '';
  const okOwner = e => !of || (e.owner||'')===of;
  const ents = state.entries.filter(e=>isExpense(e) && !isCredit(e) && okOwner(e));
  const invs = of ? [] : openInvoices().filter(i=>i.total>0||i.paid>0);
  const row = (d, html) => ({d, html});
  const oldLate = [...ents.filter(e=>!e.paid && e.date.slice(0,7)<ym).map(e=>row(e.date,itemRow(e,{withCheck:true,showDate:true}))),
                   ...invs.filter(i=>i.inv<ym && i.open>0).map(i=>row(i.due,invRow(i)))];
  const month = [...ents.filter(e=>e.date.startsWith(ym)).map(e=>({paid:e.paid, d:e.date, html:itemRow(e,{withCheck:true,showDate:true})})),
                 ...invs.filter(i=>i.inv===ym).map(i=>({paid:i.status==='paga', d:i.due, html:invRow(i)}))];
  const late = month.filter(x=>!x.paid && x.d<td), pending = month.filter(x=>!x.paid && x.d>=td), paid = month.filter(x=>x.paid);
  const rec = state.entries.filter(e=>isIncome(e) && !e.paid && e.date.startsWith(ym) && okOwner(e)).sort((a,b)=>a.date.localeCompare(b.date));
  const t = totals(ym, of?{owner:of}:{}), total = r2(t.aPagar + t.pago);
  const prevFix = entriesOf(ymAdd(ym,-1)).filter(e=>groupOf(e)==='fixa' && !e.parc && !e.recId && !isCredit(e)).length;
  const sec = (title, list) => list.length ? `<div class="daylbl">${title} · ${list.length}</div><div class="items">${list.sort((a,b)=>a.d.localeCompare(b.d)).map(x=>x.html).join('')}</div>` : '';
  let h = `<div class="card"><div class="sumrow">
      <div><div class="sub">Contas de ${esc(ymLabel(ym))}</div><div class="bigv num">${fmt(t.aPagar)} <span class="sub">a pagar</span></div></div>
      <div class="sub num">Pago ${fmt(t.pago)} de ${fmt(total)}</div></div>
    <div class="progress"><div style="width:${total?(t.pago/total*100).toFixed(1):0}%"></div></div>
    <div class="actions" style="margin-top:12px"><button class="btn sm" data-new>${icon('plus')}Nova conta</button>
      <button class="btn sm" id="copyFix" ${prevFix?'':'disabled'} title="Copia as despesas fixas avulsas do mês anterior, como não pagas">Trazer fixas do mês anterior${prevFix?` (${prevFix})`:''}</button></div>
    <div class="ofilter">${ownerFilterHtml(of)}</div>
  </div>`;
  h += sec('Atrasadas de meses anteriores', oldLate) + sec('Atrasadas', late) + sec(ym<td.slice(0,7)?'Não pagas':'A vencer', pending) + sec('Pagas', paid);
  if(rec.length) h += `<div class="daylbl">A receber · ${fmt(rec.reduce((a,e)=>a+e.value,0))}</div><div class="items">${rec.map(e=>itemRow(e,{withCheck:true,showDate:true})).join('')}</div>`;
  if(!month.length && !oldLate.length && !rec.length) h += `<div class="empty">Nenhuma conta em ${esc(ymLabel(ym))}.<br>Use “Nova conta” ou traga as fixas do mês anterior.</div>`;
  const el = $('#content'); el.innerHTML = h;
  bindItems(el);
  el.querySelectorAll('[data-new]').forEach(n=>n.onclick=()=>openSheet(null,{type:'despesa',paid:false}));
  el.querySelectorAll('[data-ofilter] [data-v]').forEach(b=>b.onclick=()=>{ ui.f.contasOwner=b.dataset.v; saveFilters(); renderContas(); });
  $('#copyFix').onclick = copyFixed;
}
function copyFixed(){
  const prev = ymAdd(ui.ym,-1);
  const key = e => e.catId+'|'+(e.subId||'');
  const existing = new Set(entriesOf(ui.ym).map(key));
  const toCopy = entriesOf(prev).filter(e=>groupOf(e)==='fixa' && !e.parc && !e.recId && !isCredit(e) && !existing.has(key(e)));
  if(!toCopy.length){ toast('As fixas do mês anterior já estão neste mês'); return; }
  const added = toCopy.map(e=>{ const a={...JSON.parse(JSON.stringify(e)), id:uid(), paid:false, date:clampDay(ui.ym, +e.date.slice(8))}; delete a.upd; return a; });
  state.entries.push(...added); save(); render();
  toast(`${added.length} contas fixas trazidas — ajuste os valores que mudaram`, ()=>{ const ids=new Set(added.map(a=>a.id)); state.entries=state.entries.filter(e=>!ids.has(e.id)); save(); render(); });
}

/* ================= EXTRATO (com filtros) ================= */
function periodRange(){
  const f = ui.f;
  if(f.period==='custom' && f.from && f.to) return [f.from, f.to];
  if(f.period==='ano') return [ui.ym.slice(0,4)+'-01-01', ui.ym.slice(0,4)+'-12-31'];
  return [ui.ym+'-01', lastDayISO(ui.ym)];
}
function statusOf(e){
  if(isPaid(e)) return 'pago';
  if(isCredit(e)) return invInfo(e.cardId, e.inv).status==='atrasada' ? 'atrasado' : 'pendente';
  return e.date < todayISO() ? 'atrasado' : 'pendente';
}
function filteredEntries(f=ui.f){
  const [a,b] = periodRange(), q = (f.q||'').trim().toLowerCase();
  return state.entries.filter(e=>{
    if(e.date<a || e.date>b) return false;
    if(f.type && typeOfGroup(groupOf(e))!==f.type) return false;
    if(f.cat){ const [c,s] = f.cat.split('|'); if(e.catId!==c) return false; if(s && e.subId!==s) return false; }
    if(f.owner && (e.owner||'')!==f.owner) return false;
    if(f.acc && (e.accId||'')!==f.acc) return false;
    if(f.card && (e.cardId||'')!==f.card) return false;
    if(f.pay && (e.pay||'')!==f.pay) return false;
    if(f.status && statusOf(e)!==f.status) return false;
    if(q){ const c=catById(e.catId); const hay = [e.desc, c&&c.name, subName(e), ownerName(e.owner), (cardById(e.cardId)||{}).name, (accById(e.accId)||{}).name, String(e.value).replace('.',',')].join(' ').toLowerCase(); if(!hay.includes(q)) return false; }
    return true;
  }).sort((x,y)=>y.date.localeCompare(x.date));
}
const activeFilters = () => ['cat','owner','acc','card','pay','status'].filter(k=>ui.f[k]).length + (ui.f.period!=='mes'?1:0);
function renderExtrato(){
  const f = ui.f, list = filteredEntries();
  const sum = {receita:0, despesa:0, economia:0};
  for(const e of list) sum[typeOfGroup(groupOf(e))] += e.value;
  const res = r2(sum.receita - sum.despesa - sum.economia), [a,b] = periodRange();
  const chip = (v,l) => `<button class="chip" data-fg="${v}" aria-pressed="${f.type===v}">${l}</button>`;
  const catOpts = [['','Todas as categorias']]; for(const g of GORDER) for(const c of state.categories.filter(c=>c.group===g)){ catOpts.push([c.id, `${GROUPS[g].short} · ${c.name}`]); for(const s of c.subs) catOpts.push([c.id+'|'+s.id, `    ${c.name} › ${s.name}`]); }
  const sel = (id, opts, v) => `<select class="in" id="${id}">${opts.map(([k,l])=>`<option value="${esc(k)}"${k===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
  const nf = activeFilters();
  let h = `<div class="toolbar">
    <label class="search">${icon('search')}<input id="fq" placeholder="Buscar descrição, categoria, valor…" value="${esc(f.q)}"></label>
    <button class="btn${nf?' on':''}" id="ftog">${icon('filter')}Filtros${nf?` (${nf})`:''}</button>
    <div class="chips">${chip('','Tudo')}${chip('despesa','Despesas')}${chip('receita','Receitas')}${chip('economia','Economias')}</div></div>
  <div class="card fpanel" id="fpanel" ${ui.fOpen?'':'hidden'}>
    <div class="fgrid">
      <label class="field">Período${sel('fper',[['mes','Mês selecionado'],['ano','Ano inteiro'],['custom','Personalizado']], f.period)}</label>
      ${f.period==='custom'?`<label class="field">De<input class="in" type="date" id="ffrom" value="${f.from||a}"></label><label class="field">Até<input class="in" type="date" id="fto" value="${f.to||b}"></label>`:''}
      <label class="field">Categoria / subcategoria${sel('fcat', catOpts, f.cat)}</label>
      <label class="field">Responsável${sel('fown', ownerOpts(true), f.owner)}</label>
      <label class="field">Conta${sel('facc', [['','Todas'], ...state.accounts.map(x=>[x.id,x.name])], f.acc)}</label>
      <label class="field">Cartão${sel('fcard', [['','Todos'], ...state.cards.map(x=>[x.id,x.name])], f.card)}</label>
      <label class="field">Forma de pagamento${sel('fpay', [['','Todas'], ...PAY], f.pay||'')}</label>
      <label class="field">Situação${sel('fst', [['','Todas'],['pago','Pago / recebido'],['pendente','Pendente'],['atrasado','Atrasado']], f.status)}</label>
    </div>
    <div class="actions" style="margin-top:12px"><button class="btn sm" id="fclear">Limpar filtros</button><button class="btn sm" id="fcsv">${icon('download')}Exportar CSV (Excel)</button></div>
  </div>`;
  h += `<div class="legend sumline"><span class="sub">${a===b?dmy(a):`${dmy(a)} a ${dmy(b)}`} · ${list.length} lançamento${list.length===1?'':'s'}</span>
    <span>Receitas <b class="num pos">${fmt(sum.receita)}</b></span><span>Despesas <b class="num">${fmt(sum.despesa)}</b></span><span>Economias <b class="num">${fmt(sum.economia)}</b></span><span>Resultado <b class="num ${res<0?'neg':''}">${fmt(res)}</b></span></div>`;
  if(!list.length) h += `<div class="items"><div class="empty">${f.q||nf||f.type?'Nada encontrado com esses filtros.':'Nenhum lançamento neste período. Toque em + para adicionar.'}</div></div>`;
  let cur='';
  for(const e of list.slice(0, 400)){
    if(e.date!==cur){ if(cur) h+='</div>'; cur=e.date; h+=`<div class="daylbl">${dateLabel(e.date)}</div><div class="items">`; }
    h += itemRow(e);
  }
  if(cur) h+='</div>';
  if(list.length>400) h += `<div class="empty">Mostrando os 400 mais recentes. Use os filtros ou exporte o CSV para ver tudo.</div>`;
  const el = $('#content'); el.innerHTML = h;
  bindItems(el);
  const upd = (k, v) => { ui.f[k]=v; saveFilters(); renderExtrato(); };
  el.querySelectorAll('[data-fg]').forEach(b=>b.onclick=()=>upd('type', b.dataset.fg));
  $('#fq').oninput = e => { ui.f.q=e.target.value; saveFilters(); const p=e.target.selectionStart; renderExtrato(); const n=$('#fq'); n.focus(); n.setSelectionRange(p,p); };
  $('#ftog').onclick = () => { ui.fOpen=!ui.fOpen; renderExtrato(); };
  const on = (id,k) => { const n=$('#'+id); if(n) n.onchange = () => upd(k, n.value); };
  on('fper','period'); on('ffrom','from'); on('fto','to'); on('fcat','cat'); on('fown','owner'); on('facc','acc'); on('fcard','card'); on('fpay','pay'); on('fst','status');
  $('#fclear').onclick = () => { Object.assign(ui.f, {type:'', cat:'', owner:'', acc:'', card:'', pay:'', status:'', period:'mes', from:'', to:'', q:''}); saveFilters(); renderExtrato(); };
  $('#fcsv').onclick = () => exportEntriesCSV(list, `extrato-${a}-a-${b}`);
}
function exportEntriesCSV(list, name){
  const rows = [['Data','Tipo','Categoria','Subcategoria','Descrição','Valor','Situação','Responsável','Forma de pagamento','Cartão','Fatura','Conta','Parcela','Recorrente']];
  for(const e of [...list].sort((a,b)=>a.date.localeCompare(b.date))){
    const c = catById(e.catId);
    rows.push([dmy(e.date), c?GROUPS[c.group].short:'', c?c.name:'', subName(e), e.desc, isIncome(e)?e.value:-e.value,
      {pago:isIncome(e)?'Recebido':'Pago', pendente:'Pendente', atrasado:'Atrasado'}[statusOf(e)], ownerName(e.owner), payLabel(e.pay),
      (cardById(e.cardId)||{}).name||'', e.inv?mesCurto(e.inv):'', (accById(e.accId)||{}).name||'', e.parc?`${e.parc.i}/${e.parc.n}`:'', e.recId?'sim':'']);
  }
  downloadCSV(name, rows); toast('CSV exportado', 'ok');
}

/* ================= PARCELAS ================= */
function renderParcelas(){
  const gs = parcGroups();
  const active = gs.filter(g=>!g.done).sort((a,b)=>a.next.date.localeCompare(b.next.date));
  const done = gs.filter(g=>g.done).sort((a,b)=>b.lastDate.localeCompare(a.lastDate));
  const remaining = r2(active.reduce((a,g)=>a+g.remaining,0));
  const lastEnd = active.reduce((a,g)=>g.lastDate>a?g.lastDate:a,'');
  const comm = committedMonths(6), maxC = Math.max(1,...comm.map(c=>c.v));
  let h = `<div class="card"><div class="psum">
      <div><div class="lbl">Falta pagar (todas)</div><div class="v num">${fmt(remaining)}</div></div>
      <div><div class="lbl">Compras ativas</div><div class="v num">${active.length}</div></div>
      ${lastEnd?`<div><div class="lbl">Tudo quitado em</div><div class="v">${mesCurto(lastEnd)}</div></div>`:''}
    </div>
    ${active.length?`<div class="flbl" style="margin-top:16px">Comprometido com parcelas nos próximos meses</div>
    <div class="commit">${comm.map(c=>`<div class="cm" ${tipAttr({t:ymLabel(c.ym),rows:[['Parcelas',fmt(c.v)]]})}><div class="cmb"><div style="height:${(c.v/maxC*100).toFixed(1)}%"></div></div><b class="num">${fmtK(c.v)}</b><span>${mesCurto(c.ym+'-01')}</span></div>`).join('')}</div>`:''}
    <div class="actions" style="margin-top:12px"><button class="btn sm" id="newParc">${icon('plus')}Nova compra parcelada</button></div></div>`;
  if(!gs.length) h += `<div class="empty">Nenhuma compra parcelada ainda.<br>Ao lançar uma despesa, preencha <b>Parcelas</b> (ex.: 10) e ela aparece aqui.</div>`;
  const card = g => {
    const open = ui.openParc.has(g.g), pct = g.paidN/g.n*100, cd = cardById(g.cardId);
    return `<div class="pcard${open?' open':''}${g.done?' done':''}">
      <div class="ph" data-pg="${g.g}" role="button" tabindex="0" aria-expanded="${open}">
        ${avatar(g.cat)}
        <div class="mid">
          <div class="r1"><div class="t1">${esc(g.desc||g.cat.name)}${g.desc?` <small>· ${esc(g.cat.name)}${g.sub?' · '+esc(g.sub):''}</small>`:(g.sub?` <small>· ${esc(g.sub)}</small>`:'')}</div>
            <div class="amt num">${fmt(g.value)}<small>por mês</small></div></div>
          <div class="progress"><div style="width:${pct.toFixed(1)}%"></div></div>
          <div class="pl num"><span><b>${g.paidN} de ${g.n}</b> pagas · ${pct.toFixed(0)}%</span><span>${g.done?'Quitado ✓':'Falta '+fmt(g.remaining)}</span></div>
          <div class="t2">${g.done?`<span>Terminou em ${mesCurto(g.lastDate)}</span>`:`${dueBadge(g.next)}<span>Atual: ${g.next.parc.i}ª de ${g.n} · ${dm(g.next.date)}</span><span>Termina em ${mesCurto(g.lastDate)}</span>`}${cd?`<span class="tag" style="--tc:${cd.color}">${icon('card')}${esc(cd.name)}</span>`:''}${g.owner?`<span>${esc(ownerName(g.owner))}</span>`:''}<span>Total ${fmt(g.total)}</span></div>
        </div>
        <div class="pacts"><button class="pedit" data-pedit="${g.g}" title="Editar compra" aria-label="Editar compra">${icon('edit')}</button>${icon('chev','i chev')}</div>
      </div>
      ${open?`<div class="items">${g.before?`<div class="item"><span class="sub">Parcelas 1 a ${g.before} pagas antes de usar o app</span></div>`:''}${g.items.map(e=>itemRow(e,{withCheck:true,showDate:true})).join('')}</div>`:''}
    </div>`;
  };
  if(active.length) h += `<div class="daylbl">Em andamento · ${active.length}</div>` + active.map(card).join('');
  if(done.length) h += `<div class="daylbl" style="display:flex;justify-content:space-between;align-items:center">Quitadas · ${done.length}<button class="btn sm" id="togDone">${ui.showDone?'Esconder':'Mostrar'}</button></div>` + (ui.showDone?done.map(card).join(''):'');
  const el = $('#content'); el.innerHTML = h;
  el.querySelectorAll('[data-pg]').forEach(b=>{ const tog=()=>{ const k=b.dataset.pg; ui.openParc.has(k)?ui.openParc.delete(k):ui.openParc.add(k); renderParcelas(); };
    b.onclick=tog; b.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); tog(); } }; });
  el.querySelectorAll('[data-pedit]').forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); openGroupEdit(b.dataset.pedit); });
  bindItems(el);
  $('#newParc').onclick = () => openSheet(null,{type:'despesa', parcelas:2});
  if($('#togDone')) $('#togDone').onclick = () => { ui.showDone=!ui.showDone; renderParcelas(); };
}
