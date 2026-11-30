'use strict';
/* =====================================================================
   ui.js — navegação, diálogos, avisos, gráficos e componentes reutilizáveis
   ===================================================================== */
// [título, ícone, título curto (celular), mostra seletor de mês?]
const SCREENS = {
  home:['Início','home','Início',1], contas:['Contas a pagar','bills','Contas',1], extrato:['Extrato','list','Extrato',1],
  calendario:['Calendário','cal','Calendário',1], parcelas:['Parcelas','layers','Parcelas',0], cartoes:['Cartões de crédito','card','Cartões',1],
  bancos:['Contas bancárias','bank','Bancos',0], orcamento:['Orçamento','budget','Orçamento',1], metas:['Metas','target','Metas',0],
  recorrencias:['Recorrências','repeat','Recorrências',0], relatorios:['Relatórios','chart','Relatórios',1], ajustes:['Ajustes','cog','Ajustes',0],
};
const NAV_GROUPS = [
  ['', ['home','contas','extrato','calendario']],
  ['Cartões e contas', ['cartoes','parcelas','bancos']],
  ['Planejamento', ['orcamento','metas','recorrencias']],
  ['', ['relatorios','ajustes']],
];
const ui = { screen:'home', ym:curYM(), lastDate:null, openParc:new Set(), showDone:false,
  f: Object.assign({q:'', type:'', cat:'', owner:'', acc:'', card:'', status:'', from:'', to:'', period:'mes'}, lsGet(P+'filtros')||{}),
  rep:'mensal', repOwner:'', calDay:null, cardSel:null };
const saveFilters = () => lsSet(P+'filtros', ui.f);
function go(s){ ui.screen=s; closeMore(); render(); window.scrollTo(0,0); }
$('#prevM').onclick = () => { ui.ym=ymAdd(ui.ym,-1); render(); };
$('#nextM').onclick = () => { ui.ym=ymAdd(ui.ym,1); render(); };
$('#mlbl').onclick = () => openMonthPicker();
$('#filestat').onclick = () => { if(REMOTE){ pull(true); go('ajustes'); return; } if(fileHandle && !fileReady) reconnectFile(); else go('ajustes'); };
$('#syncdot').onclick = () => { if(SYNC.status==='error'||SYNC.status==='offline') push(); else pull(true); toast(SYNC.status==='ok'?'Atualizando da planilha…':'Tentando enviar de novo…'); };

function renderNav(){
  const od = overdueAll().length, nc = conflicts.length;
  const badge = k => (k==='contas'&&od) ? `<span class="cnt">${od}</span>` : (k==='ajustes'&&nc) ? `<span class="cnt warn">${nc}</span>` : '';
  $('#sidenav').innerHTML = NAV_GROUPS.map(([t,keys])=>(t?`<div class="navt">${t}</div>`:'<div class="navsep"></div>') +
    keys.map(k=>`<button class="navi" data-go="${k}" aria-current="${ui.screen===k}">${icon(SCREENS[k][1])}${SCREENS[k][0]}${badge(k)}</button>`).join('')).join('');
  const tb = k => `<button data-go="${k}" aria-current="${ui.screen===k}">${icon(SCREENS[k][1])}${SCREENS[k][2]}${badge(k)}</button>`;
  const inMore = !['home','extrato','contas'].includes(ui.screen);
  $('#tabbar').innerHTML = tb('home')+tb('extrato')+`<button class="fab" data-new aria-label="Novo lançamento">${icon('plus')}</button>`+tb('contas')
    + `<button data-more aria-current="${inMore}">${icon('grid')}Mais${(nc)?`<span class="cnt warn">${nc}</span>`:''}</button>`;
  document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
  document.querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>openSheet());
  $('#tabbar [data-more]').onclick = openMore;
}
/* menu "Mais" (celular) */
function openMore(){
  const el = $('#more');
  const keys = ['calendario','parcelas','cartoes','bancos','orcamento','metas','recorrencias','relatorios','ajustes'];
  el.innerHTML = `<div class="sheet-bg" id="morebg"><div class="sheet moresheet" role="dialog" aria-label="Mais opções">
    <div class="hd"><h3>Mais</h3><button type="button" class="xbtn" id="morex" aria-label="Fechar">${icon('x')}</button></div>
    <div class="moregrid">${keys.map(k=>`<button data-go="${k}" aria-current="${ui.screen===k}">${icon(SCREENS[k][1])}<span>${SCREENS[k][2]}</span>${k==='ajustes'&&conflicts.length?`<i class="cnt warn">${conflicts.length}</i>`:''}</button>`).join('')}</div>
    <button class="filestat" id="morestat"></button></div></div>`;
  el.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
  $('#morebg').onclick = e => { if(e.target.id==='morebg') closeMore(); };
  $('#morex').onclick = closeMore;
  $('#morestat').innerHTML = $('#filestat').innerHTML; $('#morestat').onclick = () => go('ajustes');
}
function closeMore(){ $('#more').innerHTML=''; }

function render(){
  if(ensureRecurrences(maxYM(ymAdd(curYM(),2), ui.ym))) save();
  renderNav();
  const [tl,,ts,showM] = SCREENS[ui.screen];
  $('#title').innerHTML = `<span class="tl">${tl}</span><span class="ts">${ts}</span>`;
  const [yy,mm] = ui.ym.split('-');
  $('#mlbl').innerHTML = `<span class="ml-l">${ymLabel(ui.ym)}</span><span class="ml-s">${MES[+mm-1]}/${yy.slice(2)}</span>`;
  $('#mlbl').setAttribute('aria-label', 'Mês: '+ymLabel(ui.ym));
  document.querySelector('.monthpill').hidden = !showM;
  ({home:renderHome, contas:renderContas, extrato:renderExtrato, calendario:renderCalendario, parcelas:renderParcelas, cartoes:renderCartoes,
    bancos:renderBancos, orcamento:renderOrcamento, metas:renderMetas, recorrencias:renderRecorrencias, relatorios:renderRelatorios, ajustes:renderAjustes})[ui.screen]();
  renderFileStatus();
}

/* avisos rápidos: toast(msg) · toast(msg, desfazerFn) · toast(msg, 'error'|'warn'|'ok') */
let toastTimer;
function toast(msg, opt){
  const t=$('#toast'), undo = typeof opt==='function' ? opt : null, kind = typeof opt==='string' ? opt : '';
  t.className = kind; t.innerHTML = `${kind==='error'?icon('alert'):kind==='warn'?icon('alert'):''}<span>${esc(msg)}</span>` + (undo?'<button>Desfazer</button>':'');
  t.style.display='flex'; clearTimeout(toastTimer);
  if(undo) t.querySelector('button').onclick = () => { undo(); t.style.display='none'; };
  toastTimer = setTimeout(()=>t.style.display='none', undo?6000: kind==='error'?6000:3000);
}
/* chips de escolha simples (responsável, forma de pagamento etc.) */
const chipRow = (name, opts, sel, extra='') => `<div class="chips pick" data-chips="${name}">${opts.map(([v,l,c])=>`<button type="button" class="chip" data-v="${esc(v)}" aria-pressed="${v===sel}">${c?`<i class="sw" style="background:${c}"></i>`:''}${esc(l)}</button>`).join('')}${extra}</div>`;
const ownerOpts = (withAll) => [...(withAll?[['','Todos']]:[]), ...state.owners.map(o=>[o.id,o.name])];
/* seletor de responsável usado em filtros */
function ownerFilterHtml(cur, attr='data-ofilter'){ return `<div class="chips" ${attr}>${ownerOpts(true).map(([v,l])=>`<button class="chip" data-v="${v}" aria-pressed="${v===cur}">${esc(l)}</button>`).join('')}</div>`; }

/* ---------- seletor de mês ---------- */
function openMonthPicker(){
  let y = +ui.ym.slice(0,4);
  const el = $('#mpop'), close = () => { el.innerHTML=''; };
  const draw = () => {
    el.innerHTML = `<div class="mp-bg"></div><div class="mp" role="dialog" aria-label="Escolher mês">
      <div class="mp-h"><button data-y="-1" aria-label="Ano anterior">‹</button><b>${y}</b><button data-y="1" aria-label="Próximo ano">›</button></div>
      <div class="mp-g">${MES.map((m,i)=>{ const ym=`${y}-${pad(i+1)}`; return `<button data-m="${ym}" class="${ym===ui.ym?'on':''} ${ym===curYM()?'now':''}">${m}</button>`; }).join('')}</div>
      <button class="btn sm" data-today>Ir para o mês atual</button></div>`;
    el.querySelector('.mp-bg').onclick = close;
    el.querySelectorAll('[data-y]').forEach(b=>b.onclick=()=>{ y+=+b.dataset.y; draw(); });
    el.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{ ui.ym=b.dataset.m; close(); render(); });
    el.querySelector('[data-today]').onclick = () => { ui.ym=curYM(); close(); render(); };
  };
  draw();
}


/* ---------- diálogos e dica flutuante ---------- */
function dialog({title, msg='', input=null, buttons}){
  return new Promise(resolve => {
    const el = $('#dlg');
    el.innerHTML = `<div class="dlg-bg"><form class="dlg" autocomplete="off"><h3>${esc(title)}</h3>${msg?`<p>${esc(msg)}</p>`:''}
      ${input?`<input class="in" id="dlgin" value="${esc(input.value||'')}" placeholder="${esc(input.placeholder||'')}">`:''}
      <div class="dlg-btns">${buttons.map((b,i)=>`<button type="button" class="btn${b.primary?' primary':''}${b.danger?' danger':''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></form></div>`;
    const done = v => { el.innerHTML=''; resolve(v); };
    const pick = bt => { if(bt.value===null) return done(null); const v = input ? $('#dlgin').value.trim() : '';
      if(input && !v){ $('#dlgin').focus(); return; } done({btn:bt.value, value:v}); };
    el.querySelector('.dlg-bg').onclick = e => { if(e.target.classList.contains('dlg-bg')) done(null); };
    el.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>pick(buttons[+b.dataset.i]));
    const form = el.querySelector('form');
    form.onsubmit = e => { e.preventDefault(); const p=buttons.find(b=>b.primary); if(p) pick(p); };
    form.onkeydown = e => { if(e.key==='Escape'){ e.stopPropagation(); done(null); } };
    setTimeout(()=>{ const i=$('#dlgin'); (i||el.querySelector('.btn.primary')||el.querySelector('.btn')).focus(); }, 30);
  });
}
const askText = async (title, placeholder='', msg='') => { const r = await dialog({title, msg, input:{placeholder}, buttons:[{label:'Cancelar',value:null},{label:'OK',value:'ok',primary:true}]}); return r ? r.value : null; };
const askConfirm = async (title, msg, ok='Confirmar', danger=false) => !!(await dialog({title, msg, buttons:[{label:'Cancelar',value:null},{label:ok,value:'ok',primary:true,danger}]}));

const tip = $('#tip');
document.addEventListener('mousemove', e => {
  const el = e.target.closest && e.target.closest('[data-tip]');
  if(!el){ tip.style.display='none'; return; }
  const d = JSON.parse(el.dataset.tip);
  tip.innerHTML = `<div class="tt">${esc(d.t)}</div>` + d.rows.map(r=>`<div class="r"><span>${r[2]?`<i class="sw" style="background:${r[2]}"></i>`:''}${esc(r[0])}</span><span>${esc(r[1])}</span></div>`).join('');
  tip.style.display='block';
  const w=tip.offsetWidth,h=tip.offsetHeight; let x=e.clientX+14,y=e.clientY+14;
  if(x+w>innerWidth-8) x=e.clientX-w-14; if(y+h>innerHeight-8) y=e.clientY-h-14;
  tip.style.left=x+'px'; tip.style.top=y+'px';
});
const tipAttr = obj => `data-tip="${esc(JSON.stringify(obj))}"`;

/* ---------- variação e marcadores ---------- */
function delta(cur, prev, upIsGood){
  if(!prev) return '<div class="meta">&nbsp;</div>';
  const d=(cur-prev)/Math.abs(prev)*100; if(!isFinite(d)) return '<div class="meta">&nbsp;</div>';
  const good = upIsGood ? d>=0 : d<=0;
  return `<div class="meta"><span class="${Math.abs(d)<0.5?'':good?'pos':'neg'}">${d>=0?'▲':'▼'} ${Math.abs(d).toFixed(0)}%</span> vs mês anterior</div>`;
}
const sw = g => `<i class="sw" style="background:${GROUPS[g].color}"></i>`;

/* ---------- pop-up com pizza (rosca) por categoria ---------- */
const PIE = ['#3987e5','#d95926','#199e70','#c98500','#d55181','#0ca30c','#9085e9','#e66767']; // paleta categórica validada (modo escuro)
const PIE_OTHER = '#5B6D7A';
function showPie(g){
  const t = totals(ui.ym), p = totals(ymAdd(ui.ym,-1)), total = t[g];
  const upGood = g==='receita' || g==='economia';
  // fatias por categoria (cor estável pela ordem da categoria no grupo)
  let rows = state.categories.filter(c=>c.group===g).map((c,idx)=>({c, idx, v:t.byCat[c.id]||0, pv:p.byCat[c.id]||0,
      subs:c.subs.map(s=>({n:s.name, v:t.bySub[c.id+'|'+s.id]||0})).filter(s=>s.v>0)})).filter(r=>r.v>0);
  rows.sort((a,b)=>b.v-a.v);
  let other = null;
  if(rows.length>8){ const rest=rows.slice(7); rows=rows.slice(0,7); other={v:rest.reduce((a,r)=>a+r.v,0), pv:rest.reduce((a,r)=>a+r.pv,0), names:rest.map(r=>r.c.name)}; }
  const byOrder = [...rows].sort((a,b)=>a.idx-b.idx); byOrder.forEach((r,i)=>r.color=PIE[i%PIE.length]);
  const slices = [...rows.map(r=>({label:r.c.name, v:r.v, color:r.color})), ...(other?[{label:'Outras', v:other.v, color:PIE_OTHER}]:[])];
  const S=220, cx=S/2, cy=S/2, R=100, r=64;
  const pt = (rad,a) => [cx+rad*Math.sin(a), cy-rad*Math.cos(a)];
  const arc = (a0,a1) => { const L=a1-a0>Math.PI?1:0, [x0,y0]=pt(R,a0), [x1,y1]=pt(R,a1), [x2,y2]=pt(r,a1), [x3,y3]=pt(r,a0);
    return `M${x0},${y0}A${R},${R} 0 ${L} 1 ${x1},${y1}L${x2},${y2}A${r},${r} 0 ${L} 0 ${x3},${y3}Z`; };
  let a = 0, svg = '';
  for(const s of slices){ const a1 = a + (s.v/total)*Math.PI*2 - (slices.length===1?1e-4:0);
    svg += `<path d="${arc(a,a1)}" fill="${s.color}" stroke="var(--surface)" stroke-width="2" ${tipAttr({t:s.label,rows:[['Valor',fmt(s.v)],['% do total',(s.v/total*100).toFixed(1)+'%']]})}/>`; a = a1; }
  const dl = (cur,prev) => { if(!prev) return cur?'<span class="sub">novo</span>':''; const d=(cur-prev)/prev*100; if(Math.abs(d)<0.5) return '<span class="sub">=</span>';
    return `<span class="${(d>0)===upGood?'pos':'neg'}">${d>0?'▲':'▼'} ${Math.abs(d).toFixed(0)}%</span>`; };
  const leg = r => `<div class="prw"><i class="sw" style="background:${r.color}"></i><div class="pn">${esc(r.c.name)}${r.subs.length>1||(r.subs.length===1&&r.c.subs.length)?`<small>${r.subs.map(s=>`${esc(s.n)} ${fmt(s.v)}`).join(' · ')}</small>`:''}</div>
    <div class="pv num">${fmt(r.v)}<small>${(r.v/total*100).toFixed(0)}% · ${dl(r.v,r.pv)}</small></div></div>`;
  const body = total>0 ? `<div class="piewrap"><svg viewBox="0 0 ${S} ${S}" class="pie" role="img" aria-label="${GROUPS[g].label} por categoria">${svg}
        <text x="${cx}" y="${cy-4}" text-anchor="middle" class="pt1">${esc(fmt(total))}</text><text x="${cx}" y="${cy+16}" text-anchor="middle" class="pt2">${esc(ymLabel(ui.ym))}</text></svg></div>
      <div class="pdelta">${p[g]?`Mês anterior: ${fmt(p[g])} · ${dl(total,p[g])}`:'Sem dados no mês anterior'}</div>
      <div class="plegend">${rows.map(leg).join('')}${other?`<div class="prw"><i class="sw" style="background:${PIE_OTHER}"></i><div class="pn">Outras<small>${esc(other.names.join(', '))}</small></div><div class="pv num">${fmt(other.v)}<small>${(other.v/total*100).toFixed(0)}% · ${dl(other.v,other.pv)}</small></div></div>`:''}</div>`
    : `<div class="empty">Nada em ${esc(GROUPS[g].label.toLowerCase())} em ${esc(ymLabel(ui.ym))}.</div>`;
  const el = $('#dlg');
  el.innerHTML = `<div class="dlg-bg"><div class="dlg piedlg" role="dialog" aria-label="${esc(GROUPS[g].label)}">
      <div class="hd" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px"><h3 style="display:flex;align-items:center;gap:8px;margin:0">${sw(g)}${GROUPS[g].label}</h3><button type="button" class="xbtn" id="piex" aria-label="Fechar">${icon('x')}</button></div>
      ${body}</div></div>`;
  const close = () => { el.innerHTML=''; tip.style.display='none'; };
  el.querySelector('.dlg-bg').onclick = e => { if(e.target.classList.contains('dlg-bg')) close(); };
  $('#piex').onclick = close; $('#piex').focus();
  el.querySelector('.piedlg').onkeydown = e => { if(e.key==='Escape') close(); };
}


function catBars(t){
  const rows=[];
  for(const c of state.categories){ if(c.group!=='fixa'&&c.group!=='variavel') continue;
    for(const k in t.bySub){ const [cid,sid]=k.split('|'); if(cid!==c.id) continue; const s=sid&&c.subs.find(s=>s.id===sid);
      rows.push({c, sub:s?s.name:'', v:t.bySub[k]}); } }
  rows.sort((a,b)=>b.v-a.v);
  if(!rows.length) return `<div class="empty">Nenhuma despesa neste mês.</div>`;
  const max = rows[0].v;
  return `<div class="legend" style="margin-bottom:8px"><span>${sw('fixa')}Fixa</span><span>${sw('variavel')}Variável</span></div>`
    + rows.map(({c,sub,v})=>`<div class="hbar" ${tipAttr({t:c.name+(sub?' · '+sub:''),rows:[['Grupo',GROUPS[c.group].short,GROUPS[c.group].color],['Valor',fmt(v)],['% das despesas',(v/t.despesas*100).toFixed(1)+'%']]})}>
      <span class="l">${esc(c.name)}${sub?` <small>· ${esc(sub)}</small>`:''}</span><div class="t"><div class="f" style="width:${(v/max*100).toFixed(2)}%;background:${GROUPS[c.group].color}"></div></div><span class="v">${fmt(v)}</span></div>`).join('');
}
function barPath(x,y,w,h,round){
  if(h<=0) return '';
  const r = round ? Math.min(4,h,w/2) : 0;
  return `M${x},${y+h}V${y+r}${r?`Q${x},${y} ${x+r},${y}`:''}H${x+w-r}${r?`Q${x+w},${y} ${x+w},${y+r}`:''}V${y+h}Z`;
}
function monthlyChart(year){
  const ms = MES.map((_,i)=>totals(`${year}-${pad(i+1)}`));
  const W=560,H=250,m={l:50,r:6,t:10,b:26}, iw=W-m.l-m.r, ih=H-m.t-m.b;
  const peak = Math.max(...ms.map(t=>Math.max(t.receita,t.despesas+t.economia)));
  if(!peak) return `<div class="empty">Sem lançamentos em ${year}.</div>`;
  const step = niceStep(peak/4), max = step*Math.ceil(peak/step), y = v => m.t+ih-(v/max)*ih;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Receitas e despesas por mês em ${year}">`;
  for(let v=0; v<=max+1e-9; v+=step) s+=`<line class="${v?'gridl':'base'}" x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l-8}" y="${y(v)+4}" text-anchor="end">${fmtK(v)}</text>`;
  const gw = iw/12, bw = Math.min(14,(gw-6)/2);
  ms.forEach((t,i)=>{
    const ym=`${year}-${pad(i+1)}`, gx=m.l+i*gw, cx=gx+gw/2;
    s += `<rect class="hit${ym===ui.ym?' sel':''}" data-ym="${ym}" x="${gx}" y="${m.t}" width="${gw}" height="${ih}" rx="4" ${tipAttr({t:MESL[i]+' '+year,rows:[['Receitas',fmt(t.receita),GROUPS.receita.color],['Fixas',fmt(t.fixa),GROUPS.fixa.color],['Variáveis',fmt(t.variavel),GROUPS.variavel.color],['Economias',fmt(t.economia),GROUPS.economia.color],['Saldo',fmt(t.saldo)]]})}/>`;
    s += `<path d="${barPath(cx-bw-1,y(t.receita),bw,ih+m.t-y(t.receita),true)}" fill="${GROUPS.receita.color}" pointer-events="none"/>`;
    const parts=[['fixa',t.fixa],['variavel',t.variavel],['economia',t.economia]].filter(p=>p[1]>0);
    let acc=0;
    parts.forEach(([g,v],k)=>{ const top=y(acc+v), bot=y(acc)-(k?2:0);
      s += `<path d="${barPath(cx+1,top,bw,bot-top,k===parts.length-1)}" fill="${GROUPS[g].color}" pointer-events="none"/>`; acc+=v; });
    s += `<text x="${cx}" y="${H-8}" text-anchor="middle" style="${ym===ui.ym?'fill:var(--ink);font-weight:600':''}">${MES[i]}</text>`;
  });
  return s + `</svg>`;
}
function accChart(year){
  if(!state.entries.length) return `<div class="empty">Sem dados ainda.</div>`;
  const cy = curYM().slice(0,4);
  const lastData = state.entries.reduce((a,e)=>e.date.slice(0,4)===year&&e.date.slice(0,7)>a?e.date.slice(0,7):a,'');
  let n = year<cy?12 : year===cy? Number(curYM().slice(5)) : 0;
  if(lastData) n = Math.max(n, Number(lastData.slice(5)));
  if(ui.ym.slice(0,4)===year) n = Math.max(n, Number(ui.ym.slice(5)));
  const vals = Array.from({length:n},(_,i)=>accUntil(`${year}-${pad(i+1)}`));
  const W=560,H=250,m={l:50,r:10,t:22,b:26}, iw=W-m.l-m.r, ih=H-m.t-m.b;
  let lo=Math.min(0,...vals), hi=Math.max(0,...vals); if(hi===lo) hi=lo+100;
  const step=niceStep((hi-lo)/4); lo=Math.floor(lo/step)*step; hi=Math.ceil(hi/step)*step;
  const y=v=>m.t+ih-(v-lo)/(hi-lo)*ih, gw=iw/12, x=i=>m.l+i*gw+gw/2;
  let s=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo acumulado em ${year}">`;
  for(let v=lo; v<=hi+1e-9; v+=step) s+=`<line class="${Math.abs(v)<1e-9?'base':'gridl'}" x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l-8}" y="${y(v)+4}" text-anchor="end">${fmtK(v)}</text>`;
  MES.forEach((mm,i)=>{ const ym=`${year}-${pad(i+1)}`;
    s+=`<rect class="hit${ym===ui.ym?' sel':''}" data-ym="${ym}" x="${m.l+i*gw}" y="${m.t}" width="${gw}" height="${ih}" rx="4" ${i<n?tipAttr({t:MESL[i]+' '+year,rows:[['Saldo acumulado',fmt(vals[i])],['Saldo do mês',fmt(totals(ym).saldo)]]}):''}/>`;
    s+=`<text x="${x(i)}" y="${H-8}" text-anchor="middle" style="${ym===ui.ym?'fill:var(--ink);font-weight:600':''}">${mm}</text>`; });
  if(n){
    s+=`<path d="${vals.map((v,i)=>(i?'L':'M')+x(i)+','+y(v)).join('')}" fill="none" stroke="var(--c-receita)" stroke-width="2" stroke-linejoin="round" pointer-events="none"/>`;
    vals.forEach((v,i)=>{ s+=`<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="var(--c-receita)" stroke="var(--surface)" stroke-width="2" pointer-events="none"/>`; });
    const li=n-1; s+=`<text x="${Math.min(x(li),W-40)}" y="${y(vals[li])-10}" text-anchor="middle" style="fill:var(--ink);font-weight:600">${fmt(vals[li])}</text>`;
  }
  return s+`</svg>`;
}
function yearTable(year){
  const yms = MES.map((_,i)=>`${year}-${pad(i+1)}`), ts = yms.map(totals);
  const cell = (v,ym) => `<td class="${ym===ui.ym?'selm':''}${!v?' z':''}">${v?fmt(v).replace('R$ ',''):'–'}</td>`;
  let h = `<table class="yr"><thead><tr><th>${year}</th>${yms.map((ym,i)=>`<th data-ym="${ym}" class="${ym===ui.ym?'selm':''}">${MES[i]}</th>`).join('')}<th>Total</th></tr></thead><tbody>`;
  for(const g of GORDER){
    h += `<tr class="grp"><td><span>${sw(g)}${GROUPS[g].label}</span></td>${ts.map((t,i)=>cell(t[g],yms[i])).join('')}${cell(ts.reduce((a,t)=>a+t[g],0),'')}</tr>`;
    for(const c of state.categories.filter(c=>c.group===g)){
      const vs = ts.map(t=>t.byCat[c.id]||0), ct = vs.reduce((a,b)=>a+b,0); if(!ct) continue;
      h += `<tr class="cat"><td>${esc(c.name)}</td>${vs.map((v,i)=>cell(v,yms[i])).join('')}${cell(ct,'')}</tr>`;
      for(const s of c.subs){ const sv=ts.map(t=>t.bySub[c.id+'|'+s.id]||0), st=sv.reduce((a,b)=>a+b,0); if(!st) continue;
        h += `<tr class="sub"><td>${esc(s.name)}</td>${sv.map((v,i)=>cell(v,yms[i])).join('')}${cell(st,'')}</tr>`; }
    }
  }
  const sal = ts.map(t=>t.saldo);
  const sc = (v,ym) => `<td class="${ym===ui.ym?'selm ':''}${v<0?'neg':''}">${v?fmt(v).replace('R$ ',''):'–'}</td>`;
  h += `<tr class="tot"><td>Fluxo de caixa</td>${sal.map((v,i)=>sc(v,yms[i])).join('')}${sc(sal.reduce((a,b)=>a+b,0),'')}</tr>`;
  h += `<tr class="tot"><td>Fluxo acumulado</td>${yms.map(ym=>sc(accUntil(ym),ym)).join('')}<td></td></tr>`;
  return h + `</tbody></table>`;
}


/* ---------- seletor de categoria (abre por cima do lançamento) ---------- */
let PK = null;
function openPicker(){ PK = {open: F.catId || null, q:''}; renderPicker(true); }
function closePicker(){ PK = null; $('#picker').innerHTML = ''; }
function pickCategory(cid, sid){ F.catId = cid; F.subId = sid || ''; closePicker(); renderSheet(); }
function renderPicker(focus){
  const groups = TYPES[F.type], q = PK.q.trim().toLowerCase();
  const oldList = document.querySelector('.picker .pl'), keepScroll = oldList ? oldList.scrollTop : 0;
  let h = '';
  for(const g of groups){
    let rows = '';
    for(const c of state.categories.filter(c=>c.group===g)){
      const nameHit = !q || c.name.toLowerCase().includes(q);
      const subs = q && !nameHit ? c.subs.filter(s=>s.name.toLowerCase().includes(q)) : c.subs;
      if(!nameHit && !subs.length) continue;
      const open = c.subs.length && (PK.open===c.id || (q && subs.length));
      const sel = c.id===F.catId;
      rows += `<button type="button" class="prow${sel?' sel':''}${open?' open':''}" data-pc="${c.id}">${avatar(c)}<span class="nm">${esc(c.name)}</span>${c.subs.length?`<span class="cnt2">${c.subs.length}</span>${icon('chev','i chev')}`:(sel?icon('check','i ok'):'')}</button>`;
      if(open) rows += subs.map(s=>{ const on = sel && s.id===F.subId;
          return `<button type="button" class="prow subr${on?' sel':''}" data-ps="${c.id}|${s.id}"><i class="dt" style="background:${GROUPS[c.group].color}"></i><span class="nm">${esc(s.name)}</span>${on?icon('check','i ok'):''}</button>`; }).join('')
        + (q ? '' : `<button type="button" class="prow subr addr" data-padds="${c.id}">+ Novo item em ${esc(c.name)}</button>`);
    }
    if(rows) h += (groups.length>1 ? `<div class="gl">${sw(g)}${GROUPS[g].label}</div>` : '') + rows;
  }
  if(!h) h = `<div class="empty">Nada encontrado para “${esc(PK.q)}”.</div>`;
  h += `<button type="button" class="prow addr" data-paddc style="margin-top:8px">${icon('plus')}Nova categoria${q?` “${esc(PK.q.trim())}”`:''}</button>`;
  $('#picker').innerHTML = `<div class="picker-bg" id="pkbg"><div class="picker" role="dialog" aria-label="Escolher categoria">
    <div class="ph"><button type="button" class="xbtn" id="pkx" aria-label="Voltar"><svg class="i" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button><h3>Categoria</h3></div>
    <label class="search">${icon('search')}<input id="pkq" placeholder="Buscar categoria ou cartão" value="${esc(PK.q)}"></label>
    <div class="pl">${h}</div></div></div>`;
  const list = document.querySelector('.picker .pl'); list.scrollTop = keepScroll;
  $('#pkbg').onclick = e => { if(e.target.id==='pkbg') closePicker(); };
  $('#pkx').onclick = closePicker;
  document.querySelector('.picker').onkeydown = e => { if(e.key==='Escape'){ e.stopPropagation(); closePicker(); } };
  $('#pkq').oninput = e => { PK.q = e.target.value; const p = e.target.selectionStart; renderPicker(); const n=$('#pkq'); n.focus(); n.setSelectionRange(p,p); };
  list.querySelectorAll('[data-pc]').forEach(b=>b.onclick=()=>{ const c = catById(b.dataset.pc);
    if(c.subs.length){ PK.open = PK.open===c.id ? null : c.id; renderPicker(); } else pickCategory(c.id, ''); });
  list.querySelectorAll('[data-ps]').forEach(b=>b.onclick=()=>{ const [cid,sid] = b.dataset.ps.split('|'); pickCategory(cid, sid); });
  list.querySelectorAll('[data-padds]').forEach(b=>b.onclick=async()=>{ const c0 = catById(b.dataset.padds);
    const name = await askText(`Novo item em ${c0.name}`, c0.name==='Cartão'?'ex.: Itaú, Inter…':'Nome'); const c = catById(b.dataset.padds);
    if(!name || !c || !PK) return; const s = {id:uid(), name}; c.subs.push(s); save(); pickCategory(c.id, s.id); });
  list.querySelector('[data-paddc]').onclick = async () => {
    const r = await dialog({title:'Nova categoria', msg: F.type==='despesa'?'Digite o nome e escolha se é uma despesa fixa ou variável.':'', input:{placeholder:'Nome da categoria', value:PK.q.trim()},
      buttons: F.type==='despesa' ? [{label:'Cancelar',value:null},{label:'Variável',value:'variavel'},{label:'Fixa',value:'fixa',primary:true}]
                                  : [{label:'Cancelar',value:null},{label:'Criar',value:TYPES[F.type][0],primary:true}]});
    if(!r || !F || !PK) return;
    const c = {id:uid(), name:r.value, group:r.btn, subs:[]}; state.categories.push(c); save(); pickCategory(c.id, ''); };
  if(focus && matchMedia('(min-width:821px)').matches) setTimeout(()=>{ const n=$('#pkq'); if(n) n.focus(); }, 30);
}

function enableCatDrag(root){
  root.querySelectorAll('[data-grip]').forEach(h=>h.onpointerdown = ev => {
    if(ev.button>0) return;
    ev.preventDefault();
    const card = h.closest('.catcard'), rect = card.getBoundingClientRect();
    const offX = ev.clientX-rect.left, offY = ev.clientY-rect.top;
    const ghost = card.cloneNode(true); ghost.classList.add('ghost'); ghost.style.width = rect.width+'px';
    ghost.style.left = rect.left+'px'; ghost.style.top = rect.top+'px'; document.body.appendChild(ghost);
    const ph = document.createElement('div'); ph.className = 'catph'; ph.style.height = rect.height+'px';
    card.after(ph); card.style.display = 'none'; document.body.classList.add('dragging');
    let lastY = ev.clientY, scrollTimer = null;
    const place = (x,y) => {
      ghost.style.left = (x-offX)+'px'; ghost.style.top = (y-offY)+'px';
      const under = document.elementFromPoint(x,y);
      const list = under && under.closest('[data-drop]'); if(!list) return;
      const cards = [...list.querySelectorAll('.catcard')].filter(c=>c!==card);
      const before = cards.find(c=>{ const r=c.getBoundingClientRect(); return y < r.top + r.height/2; });
      if(before) list.insertBefore(ph, before); else list.appendChild(ph);
    };
    const autoScroll = () => { const d = lastY<70 ? -14 : lastY>innerHeight-90 ? 14 : 0; if(d){ scrollBy(0,d); } };
    const move = e => { lastY = e.clientY; place(e.clientX, e.clientY); };
    scrollTimer = setInterval(autoScroll, 16);
    const up = () => {
      clearInterval(scrollTimer);
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      document.body.classList.remove('dragging'); ghost.remove();
      ph.replaceWith(card); card.style.display = '';
      const c = catById(card.dataset.cid); if(!c) return render();
      const oldGroup = c.group, newGroup = card.closest('[data-drop]').dataset.drop;
      const order = {}; root.querySelectorAll('[data-drop]').forEach(l=>order[l.dataset.drop] = [...l.querySelectorAll('.catcard')].map(x=>x.dataset.cid));
      const before = JSON.stringify(state.categories.map(x=>x.id+x.group));
      c.group = newGroup;
      const pick = ids => ids.map(catById).filter(Boolean);
      state.categories = [...state.categories.filter(x=>x.group==='receita'), ...pick(order.fixa), ...pick(order.variavel), ...state.categories.filter(x=>x.group==='economia')];
      if(JSON.stringify(state.categories.map(x=>x.id+x.group))===before){ render(); return; }
      save(); render();
      if(oldGroup!==newGroup) toast(`${c.name} agora é despesa ${GROUPS[newGroup].short.toLowerCase()}`, ()=>{ const k=catById(c.id); if(k){ k.group=oldGroup; save(); render(); } });
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}

/* ---------- linhas de lista ---------- */
function cardAvatar(card){ const col = card ? card.color : 'var(--muted)'; return `<span class="av" style="background:color-mix(in srgb,${col} 22%,transparent);color:${col}"><svg class="i" viewBox="0 0 24 24">${ICON.card}</svg></span>`; }
function dueBadge(e){
  const td = todayISO();
  if(isCredit(e)){ const i = invInfo(e.cardId, e.inv); return i.status==='paga' ? `<span class="badge ok">✓ Fatura paga</span>` : `<span class="badge soon">Fatura ${mesCurto(e.inv)}</span>`; }
  const g = groupOf(e);
  if(g==='receita') return e.paid ? `<span class="badge ok">✓ Recebido</span>` : e.date<td ? `<span class="badge warn">! Não recebido</span>` : `<span class="badge soon">A receber</span>`;
  if(g==='economia') return e.paid ? `<span class="badge ok">✓ Realizada</span>` : `<span class="badge soon">Prevista</span>`;
  if(e.paid) return `<span class="badge ok">✓ Pago</span>`;
  const d = dayDiff(td, e.date);
  if(d<0) return `<span class="badge bad">! Atrasada há ${-d} dia${d===-1?'':'s'}</span>`;
  if(d===0) return `<span class="badge warn">● Vence hoje</span>`;
  if(d<=7) return `<span class="badge soon">Vence em ${d} dia${d===1?'':'s'}</span>`;
  return `<span class="badge soon">A pagar</span>`;
}
function entryTags(e){
  const t = [];
  if(e.owner) t.push(esc(ownerName(e.owner)));
  if(isCredit(e)){ const c = cardById(e.cardId); t.push(`${c?esc(c.name):'Cartão'}`); }
  else if(e.pay){ t.push(payLabel(e.pay)); }
  if(e.accId && !isCredit(e)){ const a = accById(e.accId); if(a) t.push(esc(a.name)); }
  if(e.recId) t.push('↻');
  return t;
}
function itemRow(e, {withCheck=false, showDate=false}={}){
  const c = catById(e.catId); if(!c) return '';
  const sn = subName(e), inc = c.group==='receita', ok = isPaid(e);
  const parc = e.parc ? ` · ${e.parc.i}/${e.parc.n}` : '';
  const bits = [showDate ? dm(e.date) : '', e.desc ? esc(e.desc) : '', ...entryTags(e)].filter(Boolean).join(' · ');
  const canCheck = withCheck && !isCredit(e);
  return `<div class="item clickable${ok?'':' pend'}" data-edit="${e.id}">
    ${canCheck ? `<button class="check${e.paid?' on':''}" data-pay="${e.id}" aria-label="${e.paid?'Desmarcar':'Marcar como '+(inc?'recebido':'pago')}" title="${e.paid?'Clique para desfazer':(inc?'Marcar como recebido':'Marcar como pago')}">${icon('check')}</button>` : avatar(c)}
    <div class="mid"><div class="t1">${esc(c.name)}${sn?` <small>· ${esc(sn)}</small>`:''}${parc?`<small>${parc}</small>`:''}${e.est?` <small class="est">estimado</small>`:''}</div>
      <div class="t2">${dueBadge(e)}${bits?`<span>${bits}</span>`:''}</div></div>
    <div class="amt num ${inc?'pos':''}">${inc?'+ ':'− '}${fmt(e.value)}</div>
  </div>`;
}
function invRow(i, {showCheck=true}={}){
  const card = cardById(i.cardId); if(!card) return '';
  const st = {paga:'<span class="badge ok">✓ Paga</span>', atrasada:'<span class="badge bad">! Atrasada</span>', parcial:'<span class="badge warn">Parcial</span>', fechada:'<span class="badge warn">Fechada</span>', aberta:'<span class="badge soon">Aberta</span>'}[i.status];
  return `<div class="item clickable${i.status==='paga'?'':' pend'}" data-invgo="${i.cardId}|${i.inv}">
    ${showCheck && i.status!=='paga' ? `<button class="check" data-invpay="${i.cardId}|${i.inv}" aria-label="Pagar fatura" title="Registrar pagamento da fatura">${icon('check')}</button>` : cardAvatar(card)}
    <div class="mid"><div class="t1">Fatura ${esc(card.name)} <small>· ${mesCurto(i.inv)}</small></div>
      <div class="t2">${st}<span>venc. ${dm(i.due)}${i.paid>0&&i.status!=='paga'?` · pago ${fmt(i.paid)} de ${fmt(i.total)}`:''}</span></div></div>
    <div class="amt num">− ${fmt(i.status==='paga' ? i.total : i.open)}</div>
  </div>`;
}
function bindItems(root){
  root.querySelectorAll('[data-pay]').forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); const e=state.entries.find(x=>x.id===b.dataset.pay); if(!e) return;
    e.paid=!e.paid; if(e.est && e.paid) delete e.est; save(); render();
    toast(e.paid ? `${catById(e.catId).name}: marcado como ${isIncome(e)?'recebido':'pago'}` : 'Marcação desfeita', 'ok'); });
  root.querySelectorAll('[data-edit]').forEach(r=>r.onclick=()=>openSheet(r.dataset.edit));
  root.querySelectorAll('[data-invpay]').forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); const [c,i]=b.dataset.invpay.split('|'); payInvoice(c,i); });
  root.querySelectorAll('[data-invgo]').forEach(b=>b.onclick=()=>{ const [c,i]=b.dataset.invgo.split('|'); ui.cardSel=c; ui.ym=i; go('cartoes'); });
}

/* ---------- gráficos por período (vários meses) ---------- */
function seriesBars(yms, f={}){
  const ms = yms.map(ym=>({ym, t:totals(ym,f)}));
  const W=560,H=230,m={l:50,r:6,t:10,b:26}, iw=W-m.l-m.r, ih=H-m.t-m.b;
  const peak = Math.max(...ms.map(x=>Math.max(x.t.receita,x.t.despesas+x.t.economia)));
  if(!peak) return `<div class="empty">Sem lançamentos no período.</div>`;
  const step = niceStep(peak/4), max = step*Math.ceil(peak/step), y = v => m.t+ih-(v/max)*ih;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Receitas e despesas por mês">`;
  for(let v=0; v<=max+1e-9; v+=step) s+=`<line class="${v?'gridl':'base'}" x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l-8}" y="${y(v)+4}" text-anchor="end">${fmtK(v)}</text>`;
  const gw = iw/ms.length, bw = Math.min(18,(gw-8)/2);
  ms.forEach(({ym,t},i)=>{
    const gx=m.l+i*gw, cx=gx+gw/2;
    s += `<rect class="hit${ym===ui.ym?' sel':''}" data-ym="${ym}" x="${gx}" y="${m.t}" width="${gw}" height="${ih}" rx="4" ${tipAttr({t:ymLabel(ym),rows:[['Receitas',fmt(t.receita),GROUPS.receita.color],['Fixas',fmt(t.fixa),GROUPS.fixa.color],['Variáveis',fmt(t.variavel),GROUPS.variavel.color],['Economias',fmt(t.economia),GROUPS.economia.color],['Resultado',fmt(t.saldo)]]})}/>`;
    s += `<path d="${barPath(cx-bw-1,y(t.receita),bw,ih+m.t-y(t.receita),true)}" fill="${GROUPS.receita.color}" pointer-events="none"/>`;
    const parts=[['fixa',t.fixa],['variavel',t.variavel],['economia',t.economia]].filter(p=>p[1]>0); let acc=0;
    parts.forEach(([g,v],k)=>{ const top=y(acc+v), bot=y(acc)-(k?2:0); s += `<path d="${barPath(cx+1,top,bw,bot-top,k===parts.length-1)}" fill="${GROUPS[g].color}" pointer-events="none"/>`; acc+=v; });
    s += `<text x="${cx}" y="${H-8}" text-anchor="middle" style="${ym===ui.ym?'fill:var(--ink);font-weight:600':''}">${MES[+ym.slice(5)-1]}</text>`;
  });
  return s + `</svg>`;
}
function seriesLine(points, color='var(--accent)', label='Saldo'){
  if(!points.length) return `<div class="empty">Sem dados.</div>`;
  const W=560,H=210,m={l:50,r:12,t:22,b:26}, iw=W-m.l-m.r, ih=H-m.t-m.b;
  const vals = points.map(p=>p.v);
  let lo=Math.min(0,...vals), hi=Math.max(0,...vals); if(hi===lo) hi=lo+100;
  const step=niceStep((hi-lo)/4); lo=Math.floor(lo/step)*step; hi=Math.ceil(hi/step)*step;
  const gw=iw/points.length, x=i=>m.l+i*gw+gw/2, y=v=>m.t+ih-(v-lo)/(hi-lo)*ih;
  let s=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">`;
  for(let v=lo; v<=hi+1e-9; v+=step) s+=`<line class="${Math.abs(v)<1e-9?'base':'gridl'}" x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l-8}" y="${y(v)+4}" text-anchor="end">${fmtK(v)}</text>`;
  points.forEach((p,i)=>{ s+=`<rect class="hit${p.ym===ui.ym?' sel':''}" ${p.ym?`data-ym="${p.ym}"`:''} x="${m.l+i*gw}" y="${m.t}" width="${gw}" height="${ih}" rx="4" ${tipAttr({t:p.label,rows:[[label,fmt(p.v)]]})}/>`;
    s+=`<text x="${x(i)}" y="${H-8}" text-anchor="middle" style="${p.ym===ui.ym?'fill:var(--ink);font-weight:600':''}">${esc(p.short||p.label)}</text>`; });
  s+=`<path d="${points.map((p,i)=>(i?'L':'M')+x(i)+','+y(p.v)).join('')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" pointer-events="none"/>`;
  points.forEach((p,i)=>{ s+=`<circle cx="${x(i)}" cy="${y(p.v)}" r="4" fill="${color}" stroke="var(--surface)" stroke-width="2" pointer-events="none"/>`; });
  const li=points.length-1; s+=`<text x="${Math.min(x(li),W-40)}" y="${y(points[li].v)-10}" text-anchor="middle" style="fill:var(--ink);font-weight:600">${fmt(points[li].v)}</text>`;
  return s+`</svg>`;
}
/* barras horizontais simples (relatórios) */
function hbars(rows, color='var(--c-fixa)'){
  rows = rows.filter(r=>r.v>0).sort((a,b)=>b.v-a.v);
  if(!rows.length) return `<div class="empty">Nada no período.</div>`;
  const max = rows[0].v, tot = rows.reduce((a,r)=>a+r.v,0);
  return rows.map(r=>`<div class="hbar" ${tipAttr({t:r.label,rows:[['Valor',fmt(r.v)],['% do total',(r.v/tot*100).toFixed(1)+'%']]})}><span class="l">${esc(r.label)}${r.sub?` <small>· ${esc(r.sub)}</small>`:''}</span><div class="t"><div class="f" style="width:${(r.v/max*100).toFixed(2)}%;background:${r.color||color}"></div></div><span class="v">${fmt(r.v)}</span></div>`).join('');
}
const lastMonths = (n, end=ui.ym) => Array.from({length:n},(_,i)=>ymAdd(end, i-n+1));
