'use strict';
/* reports.js — relatórios e exportação */
/* "Para onde foi a receita" (mesmo cálculo de antes; agora em Relatórios) */
function compCard(t){
  const base = Math.max(t.receita, t.despesas+t.economia), sobra = Math.max(0, t.saldo);
  const segs = [['fixa',t.fixa],['variavel',t.variavel],['economia',t.economia]].filter(s=>s[1]>0);
  const pct = v => base?(v/base*100).toFixed(0)+'%':'0%';
  let h = `<div class="card"><h2>Para onde foi a receita · <span class="sub">${esc(ymLabel(ui.ym))}</span></h2>`;
  if(base>0){
    h += `<div class="comp">` + segs.map(([g,v])=>`<div style="flex:${v};background:${GROUPS[g].color}" ${tipAttr({t:GROUPS[g].label,rows:[['Valor',fmt(v)],['% da receita',t.receita?(v/t.receita*100).toFixed(1)+'%':'—']]})}></div>`).join('')
      + (sobra>0?`<div style="flex:${sobra};background:var(--c-sobra)" ${tipAttr({t:'Sobra',rows:[['Valor',fmt(sobra)]]})}></div>`:'') + `</div>`;
    h += `<div class="legend">` + segs.map(([g,v])=>`<span>${sw(g)}${GROUPS[g].label} <b class="num">${fmt(v)}</b> · ${pct(v)}</span>`).join('')
      + (sobra>0?`<span><i class="sw" style="background:var(--c-sobra)"></i>Sobra <b class="num">${fmt(sobra)}</b> · ${pct(sobra)}</span>`:'')
      + (t.saldo<0?`<span class="neg">▼ Gastos passaram a receita em ${fmt(-t.saldo)}</span>`:'') + `</div>`;
  } else h += `<div class="empty">Sem lançamentos em ${esc(ymLabel(ui.ym))}.</div>`;
  return h + `</div>`;
}

/* ================= RELATÓRIOS ================= */
const REP_TABS = [['mensal','Mês a mês'],['categorias','Categorias'],['responsaveis','Responsáveis'],['saldo','Evolução do saldo'],['cartoes','Cartões'],['parcelas','Parcelas futuras'],['orcamento','Orçamento × realizado'],['anual','Resumo anual']];
function renderRelatorios(){
  const tab = ui.rep, of = ui.repOwner, f = of?{owner:of}:{}, yms = lastMonths(12);
  let h = `<div class="tabs" role="tablist">${REP_TABS.map(([k,l])=>`<button role="tab" data-rtab="${k}" aria-selected="${tab===k}">${l}</button>`).join('')}</div>`;
  const ownerBar = ['mensal','categorias','orcamento'].includes(tab) ? `<div class="ofilter" style="margin:0 0 12px">${ownerFilterHtml(of,'data-rowner')}</div>` : '';
  let csv = null;   // [nome, linhas]
  h += ownerBar;
  if(tab==='mensal'){
    const rows = yms.map(ym=>({ym, t:totals(ym,f)}));
    h += of ? '' : compCard(totals(ui.ym));
    h += `<div class="card mt"><h2>Receitas e despesas por mês <span class="sub">— 12 meses até ${esc(ymLabel(ui.ym))}</span></h2>
      <div class="legend" style="margin-bottom:10px"><span>${sw('receita')}Receitas</span><span>${sw('fixa')}Fixas</span><span>${sw('variavel')}Variáveis</span><span>${sw('economia')}Economias</span></div>${seriesBars(yms,f)}</div>`;
    const last6 = rows.slice(-6);
    h += `<div class="card mt"><h2>Comparativo entre meses</h2><div class="tablewrap"><table class="yr cmp"><thead><tr><th></th>${last6.map(r=>`<th data-ym="${r.ym}" class="${r.ym===ui.ym?'selm':''}">${mesCurto(r.ym+'-01')}</th>`).join('')}</tr></thead><tbody>
      ${[['Receitas','receita'],['Despesas fixas','fixa'],['Despesas variáveis','variavel'],['Economias','economia']].map(([l,k])=>`<tr><td>${l}</td>${last6.map(r=>`<td class="${r.ym===ui.ym?'selm':''}">${fmt(r.t[k]).replace('R$ ','')}</td>`).join('')}</tr>`).join('')}
      <tr class="tot"><td>Resultado previsto</td>${last6.map(r=>`<td class="${r.ym===ui.ym?'selm ':''}${r.t.saldo<0?'neg':''}">${fmt(r.t.saldo).replace('R$ ','')}</td>`).join('')}</tr>
      <tr><td>Resultado realizado</td>${last6.map(r=>`<td class="${r.ym===ui.ym?'selm ':''}${r.t.real.saldo<0?'neg':''}">${fmt(r.t.real.saldo).replace('R$ ','')}</td>`).join('')}</tr>
      <tr><td>Despesas vs mês anterior</td>${last6.map((r,i)=>{ const prev = i? last6[i-1].t.despesas : totals(ymAdd(r.ym,-1),f).despesas; const d = prev? (r.t.despesas-prev)/prev*100 : 0; return `<td class="${r.ym===ui.ym?'selm ':''}${d>0.5?'neg':d<-0.5?'pos':''}">${prev?(d>0?'▲ ':'▼ ')+Math.abs(d).toFixed(0)+'%':'—'}</td>`; }).join('')}</tr>
      </tbody></table></div></div>`;
    csv = ['receitas-despesas-por-mes', [['Mês','Receitas','Despesas fixas','Despesas variáveis','Economias','Resultado previsto','Resultado realizado'], ...rows.map(r=>[ymLabel(r.ym), r.t.receita, r.t.fixa, r.t.variavel, r.t.economia, r.t.saldo, r.t.real.saldo])]];
  }
  else if(tab==='categorias'){
    const t = totals(ui.ym,f);
    const rowsFor = tt => { const out=[]; for(const c of state.categories) if(c.group==='fixa'||c.group==='variavel') if(tt.byCat[c.id]) out.push({label:c.name, v:r2(tt.byCat[c.id]), color:GROUPS[c.group].color, c}); return out; };
    const year = {byCat:{}}; for(const ym of yms){ const tt = totals(ym,f); for(const k in tt.byCat) year.byCat[k]=(year.byCat[k]||0)+tt.byCat[k]; }
    h += `<div class="grid g-2"><div class="card"><div class="card-h"><h2>Despesas por categoria · ${esc(ymLabel(ui.ym))}</h2>${t.despesas?`<button class="link" data-pie="fixa">Fixas${icon('chev')}</button><button class="link" data-pie="variavel">Variáveis${icon('chev')}</button>`:''}</div>${hbars(rowsFor(t))}</div>
      <div class="card"><h2>Despesas por categoria · 12 meses</h2>${hbars(rowsFor(year))}</div></div>`;
    const all = rowsFor(year).sort((a,b)=>b.v-a.v);
    csv = ['despesas-por-categoria', [['Categoria','Grupo',ymLabel(ui.ym),'Últimos 12 meses','Média mensal'], ...all.map(r=>[r.label, GROUPS[r.c.group].short, r2(t.byCat[r.c.id]||0), r.v, r2(r.v/12)])]];
  }
  else if(tab==='responsaveis'){
    const by = (yList) => state.owners.map(o=>({o, v:r2(yList.reduce((a,ym)=>a+entriesOf(ym).filter(e=>isExpense(e)&&(e.owner||'')===o.id).reduce((s,e)=>s+e.value,0),0)),
      inc:r2(yList.reduce((a,ym)=>a+entriesOf(ym).filter(e=>isIncome(e)&&(e.owner||'')===o.id).reduce((s,e)=>s+e.value,0),0))}));
    const none = (yList) => r2(yList.reduce((a,ym)=>a+entriesOf(ym).filter(e=>isExpense(e)&&!e.owner).reduce((s,e)=>s+e.value,0),0));
    const m = by([ui.ym]), y = by(yms);
    const bars = (list, nn) => hbars([...list.map((x,i)=>({label:x.o.name, v:x.v, color:PALETTE[i%PALETTE.length]})), ...(nn?[{label:'Sem responsável', v:nn, color:'var(--muted)'}]:[])]);
    h += `<div class="grid g-2"><div class="card"><h2>Despesas por responsável · ${esc(ymLabel(ui.ym))}</h2>${bars(m, none([ui.ym]))}</div><div class="card"><h2>Despesas por responsável · 12 meses</h2>${bars(y, none(yms))}</div></div>
      <div class="card mt"><h2>Receitas por responsável · 12 meses</h2>${hbars(y.map((x,i)=>({label:x.o.name, v:x.inc, color:'var(--c-receita)'})))}</div>`;
    csv = ['por-responsavel', [['Responsável', 'Despesas '+ymLabel(ui.ym), 'Despesas 12 meses', 'Receitas 12 meses'], ...state.owners.map((o,i)=>[o.name, m[i].v, y[i].v, y[i].inc])]];
  }
  else if(tab==='saldo'){
    const pts = yms.map(ym=>({ym, label:ymLabel(ym), short:MES[+ym.slice(5)-1], v:balances(ym<curYM() ? lastDayISO(ym) : todayISO()).total}));
    const acc = yms.map(ym=>({ym, label:ymLabel(ym), short:MES[+ym.slice(5)-1], v:accUntil(ym)}));
    h += `<div class="grid g-2"><div class="card"><h2>Saldo disponível (realizado) <span class="sub">— fim de cada mês</span></h2>${seriesLine(pts.filter(p=>p.ym<=curYM()),'var(--accent)','Saldo disponível')}</div>
      <div class="card"><h2>Saldo acumulado previsto</h2>${seriesLine(acc,'var(--c-receita)','Saldo acumulado')}</div></div>`;
    csv = ['evolucao-do-saldo', [['Mês','Saldo disponível (realizado)','Saldo acumulado previsto'], ...yms.map((ym,i)=>[ymLabel(ym), ym<=curYM()?pts[i].v:'', acc[i].v])]];
  }
  else if(tab==='cartoes'){
    const cards = state.cards;
    if(!cards.length) h += `<div class="empty">Nenhum cartão cadastrado.</div>`;
    else {
      const mt = cards.map(c=>({c, v:r2(state.entries.filter(e=>e.cardId===c.id && e.inv===ui.ym).reduce((a,e)=>a+e.value,0))}));
      h += `<div class="grid g-2"><div class="card"><h2>Gastos por cartão · fatura de ${esc(ymLabel(ui.ym))}</h2>${hbars(mt.map(x=>({label:x.c.name, v:x.v, color:x.c.color})))}</div>
        <div class="card"><h2>Por fatura · 12 meses</h2><div class="tablewrap"><table class="yr"><thead><tr><th>Fatura</th>${cards.map(c=>`<th>${esc(c.name)}</th>`).join('')}<th>Total</th></tr></thead><tbody>
        ${yms.map(ym=>{ const vs = cards.map(c=>invInfo(c.id, ym).total); return `<tr><td>${mesCurto(ym+'-01')}</td>${vs.map(v=>`<td class="${v?'':'z'}">${v?fmt(v).replace('R$ ',''):'–'}</td>`).join('')}<td>${fmt(vs.reduce((a,b)=>a+b,0)).replace('R$ ','')}</td></tr>`; }).join('')}
        </tbody></table></div></div></div>`;
      csv = ['gastos-por-cartao', [['Fatura', ...cards.map(c=>c.name), 'Total'], ...yms.map(ym=>{ const vs = cards.map(c=>invInfo(c.id, ym).total); return [ymLabel(ym), ...vs, r2(vs.reduce((a,b)=>a+b,0))]; })]];
    }
  }
  else if(tab==='parcelas'){
    const comm = committedMonths(12), gs = parcGroups().filter(g=>!g.done);
    h += `<div class="card"><h2>Parcelas futuras · próximos 12 meses</h2>${hbars(comm.map(c=>({label:ymLabel(c.ym), v:c.v, color:'var(--c-fixa)'})).map((r,i)=>({...r, v:r.v})).sort(()=>0))}</div>
      <div class="card mt"><h2>Compras parceladas em andamento</h2><div class="items">${gs.map(g=>`<div class="item">${avatar(g.cat)}<div class="mid"><div class="t1">${esc(g.desc||g.cat.name)}</div><div class="t2">${g.paidN}/${g.n} pagas · termina ${mesCurto(g.lastDate)}${g.cardId&&cardById(g.cardId)?' · '+esc(cardById(g.cardId).name):''}</div></div><div class="amt num">${fmt(g.remaining)}<small>${fmt(g.value)}/mês</small></div></div>`).join('')||'<div class="empty">Nenhuma.</div>'}</div></div>`;
    csv = ['parcelas-futuras', [['Mês','Valor comprometido'], ...comm.map(c=>[ymLabel(c.ym), c.v]), [], ['Compra','Categoria','Pagas','Total de parcelas','Valor da parcela','Falta pagar','Termina','Cartão'], ...gs.map(g=>[g.desc, g.cat.name, g.paidN, g.n, g.value, g.remaining, mesCurto(g.lastDate), (cardById(g.cardId)||{}).name||''])]];
  }
  else if(tab==='orcamento'){
    const rows = budgetRows(ui.ym, f).filter(r=>r.plan>0);
    const six = lastMonths(6).map(ym=>{ const rs = budgetRows(ym,f).filter(r=>r.plan>0); return {ym, plan:r2(rs.reduce((a,r)=>a+r.plan,0)), used:r2(rs.reduce((a,r)=>a+r.used,0))}; });
    h += rows.length ? `<div class="card"><h2>Planejado × realizado · ${esc(ymLabel(ui.ym))}</h2>${rows.sort((a,b)=>b.pct-a.pct).map(budgetRowHtml).join('')}</div>
      <div class="card mt"><h2>Últimos 6 meses</h2><div class="tablewrap"><table class="yr"><thead><tr><th>Mês</th><th>Planejado</th><th>Realizado</th><th>Diferença</th><th>%</th></tr></thead><tbody>
      ${six.map(x=>`<tr><td>${mesCurto(x.ym+'-01')}</td><td>${fmt(x.plan).replace('R$ ','')}</td><td>${fmt(x.used).replace('R$ ','')}</td><td class="${x.used>x.plan?'neg':'pos'}">${fmt(x.plan-x.used).replace('R$ ','')}</td><td>${x.plan?(x.used/x.plan*100).toFixed(0)+'%':'—'}</td></tr>`).join('')}</tbody></table></div></div>`
      : `<div class="empty">Nenhum orçamento definido.<br><button class="btn sm" data-go3="orcamento">Definir orçamento</button></div>`;
    csv = ['orcamento-x-realizado', [['Categoria','Planejado','Realizado','Disponível','% usado'], ...rows.map(r=>[r.c.name, r.plan, r.used, r.avail, r2(r.pct)])]];
  }
  else if(tab==='anual'){
    const year = ui.ym.slice(0,4);
    h += `<div class="card"><h2>Resumo anual ${year} <span class="sub">— toque num mês para selecioná-lo</span></h2><div class="tablewrap">${yearTable(year)}</div></div>`;
    const yms12 = MES.map((_,i)=>`${year}-${pad(i+1)}`), ts = yms12.map(ym=>totals(ym));
    const out = [['', ...MES, 'Total']];
    for(const g of GORDER){ out.push([GROUPS[g].label, ...ts.map(t=>t[g]), r2(ts.reduce((a,t)=>a+t[g],0))]);
      for(const c of state.categories.filter(c=>c.group===g)){ const vs = ts.map(t=>r2(t.byCat[c.id]||0)); if(vs.some(Boolean)) out.push(['  '+c.name, ...vs, r2(vs.reduce((a,b)=>a+b,0))]); } }
    out.push(['Resultado', ...ts.map(t=>t.saldo), r2(ts.reduce((a,t)=>a+t.saldo,0))]);
    csv = ['resumo-anual-'+year, out];
  }
  if(csv) h += `<div class="actions mt"><button class="btn sm" id="repcsv">${icon('download')}Exportar CSV (Excel)</button><button class="btn sm" id="repall">${icon('download')}Exportar todos os lançamentos</button></div>`;
  const el=$('#content'); el.innerHTML=h;
  el.querySelectorAll('[data-rtab]').forEach(b=>b.onclick=()=>{ ui.rep=b.dataset.rtab; renderRelatorios(); });
  el.querySelectorAll('[data-rowner] [data-v]').forEach(b=>b.onclick=()=>{ ui.repOwner=b.dataset.v; renderRelatorios(); });
  el.querySelectorAll('[data-ym]').forEach(n=>n.onclick=()=>{ ui.ym=n.dataset.ym; render(); });
  el.querySelectorAll('[data-pie]').forEach(n=>n.onclick=()=>showPie(n.dataset.pie));
  el.querySelectorAll('[data-go3]').forEach(n=>n.onclick=()=>go(n.dataset.go3));
  if(csv){ $('#repcsv').onclick=()=>{ downloadCSV(csv[0]+'-'+ui.ym, csv[1]); toast('CSV exportado', 'ok'); }; $('#repall').onclick=()=>exportEntriesCSV(state.entries, 'todos-os-lancamentos'); }
}
