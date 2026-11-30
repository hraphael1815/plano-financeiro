'use strict';
/* =====================================================================
   model.js — estrutura dos dados (versão 3), migração e cálculos
   ---------------------------------------------------------------------
   Lançamento (entry):
     id, date (AAAA-MM-DD: vencimento / data da compra), value, catId, subId?, desc,
     paid (pago/recebido — para compras no crédito vale o pagamento da FATURA),
     parc? {g,i,n}, owner (responsável), pay (forma de pagamento), cardId?, inv? (fatura AAAA-MM),
     accId? (conta bancária), recId? (recorrência), est? (valor estimado), upd? (versão no servidor)
   Coleções: categories, cards, accounts, payments (pagamentos de fatura), budgets, goals, recs, owners, meta
   ===================================================================== */
const GROUPS = {
  receita:  {label:'Receitas',           short:'Receita',  color:'var(--c-receita)'},
  fixa:     {label:'Despesas Fixas',     short:'Fixa',     color:'var(--c-fixa)'},
  variavel: {label:'Despesas Variáveis', short:'Variável', color:'var(--c-variavel)'},
  economia: {label:'Economias',          short:'Economia', color:'var(--c-economia)'},
};
const GORDER = ['receita','fixa','variavel','economia'];
const TYPES = {despesa:['fixa','variavel'], receita:['receita'], economia:['economia']};
const typeOfGroup = g => g==='receita'?'receita':g==='economia'?'economia':'despesa';
const LS_KEY = REMOTE ? P+'remote.v1' : P+'v1';
const PAY = [['pix','Pix'],['debito','Débito'],['credito','Crédito'],['dinheiro','Dinheiro'],['transferencia','Transferência'],['outros','Outros']];
const payLabel = k => (PAY.find(p=>p[0]===k)||['',''])[1];
const ACC_TYPES = [['corrente','Conta corrente'],['poupanca','Poupança'],['carteira','Carteira / dinheiro'],['investimento','Investimento'],['outra','Outra']];
const accTypeLabel = k => (ACC_TYPES.find(a=>a[0]===k)||['','Conta'])[1];
const FREQS = [['mensal','Mensal'],['semanal','Semanal'],['quinzenal','Quinzenal'],['anual','Anual']];
const freqLabel = k => (FREQS.find(f=>f[0]===k)||['',''])[1];
const PALETTE = ['#75B5F5','#C3A6F2','#55C99A','#EAB96A','#F08080','#7FD6E0','#F2A6C8','#AABAC5'];
const COLLS = ['categories','cards','accounts','payments','budgets','goals','recs','owners','meta'];
const HIST_CAT = 'Fatura de cartão (histórico)';

function defaultCategories(){
  const c = (group,list) => list.map(x=>{ const [name,subs=[]] = Array.isArray(x)?x:[x]; return {id:uid(),name,group,subs:subs.map(s=>({id:uid(),name:s}))}; });
  return [
    ...c('receita',['Salário','PLR','Outras receitas']),
    ...c('fixa',['Financiamento','Condomínio','Internet',['Assinaturas',['Netflix']],'Empréstimo','Moto']),
    ...c('variavel',['Mercado','Água','Luz','Transporte','Saúde','Lazer','Vestuário','Celular','Itens Casa','Outros']),
    ...c('economia',['Investimentos','Reserva financeira']),
  ];
}
const defaultOwners = () => [{id:'raphael',name:'Raphael'},{id:'esposa',name:'Esposa'},{id:'conjunto',name:'Conjunto'}];
const defaultState = () => ({version:3, categories:defaultCategories(), entries:[], cards:[], accounts:[], payments:[], budgets:[], goals:[], recs:[], owners:defaultOwners(), meta:[{id:'v3'}]});

/* ---------- normalização (aceita dados das versões 1, 2 e 3) ---------- */
const num = v => { const n = +v; return isFinite(n) ? n : 0; };
const str = v => v==null ? '' : String(v);
const keepUpd = (o, src) => { if(src && src.upd) o.upd = +src.upd; return o; };
function normalize(d, opts={}){
  if(!d || !Array.isArray(d.categories) || !Array.isArray(d.entries)) throw new Error('Arquivo não reconhecido');
  const fromVersion = +d.version || 1;
  const out = {version:3};
  out.categories = d.categories.filter(c=>c&&c.id&&GROUPS[c.group]).map(c=>keepUpd({id:str(c.id), name:str(c.name)||'Sem nome', group:c.group,
    subs:Array.isArray(c.subs)?c.subs.filter(s=>s&&s.id).map(s=>({id:str(s.id),name:str(s.name)})):[]}, c));
  const arr = k => Array.isArray(d[k]) ? d[k].filter(x=>x&&x.id) : [];
  out.cards = arr('cards').map(c=>keepUpd({id:str(c.id), name:str(c.name)||'Cartão', inst:str(c.inst), limit:num(c.limit), close:Math.min(31,Math.max(1,num(c.close)||1)), due:Math.min(31,Math.max(1,num(c.due)||10)), color:str(c.color)||PALETTE[0], arch:!!c.arch}, c));
  out.accounts = arr('accounts').map(a=>keepUpd({id:str(a.id), name:str(a.name)||'Conta', inst:str(a.inst), type:str(a.type)||'corrente', initial:num(a.initial), color:str(a.color)||PALETTE[2], arch:!!a.arch}, a));
  out.payments = arr('payments').map(p=>keepUpd({id:str(p.id), cardId:str(p.cardId), inv:str(p.inv), value:r2(p.value), date:str(p.date), accId:str(p.accId)}, p));
  out.budgets = arr('budgets').map(b=>keepUpd({id:str(b.id), limit:r2(b.limit)}, b));
  out.goals = arr('goals').map(g=>keepUpd({id:str(g.id), name:str(g.name)||'Meta', target:r2(g.target), deadline:str(g.deadline), color:str(g.color)||PALETTE[0],
    contribs:Array.isArray(g.contribs)?g.contribs.filter(c=>c&&c.id).map(c=>({id:str(c.id), date:str(c.date), value:r2(c.value), note:str(c.note)})):[]}, g));
  out.recs = arr('recs').map(r=>keepUpd({id:str(r.id), desc:str(r.desc), catId:str(r.catId), subId:str(r.subId), value:r2(r.value), owner:str(r.owner), pay:str(r.pay),
    cardId:str(r.cardId), accId:str(r.accId), freq:str(r.freq)||'mensal', start:str(r.start), end:str(r.end), variable:!!r.variable, active:r.active!==false,
    skip:Array.isArray(r.skip)?r.skip.map(str):[]}, r));
  out.owners = arr('owners').map(o=>keepUpd({id:str(o.id), name:str(o.name)||'Pessoa'}, o));
  if(!out.owners.length) out.owners = defaultOwners();
  out.meta = arr('meta').map(m=>keepUpd({id:str(m.id), at:str(m.at)}, m));
  const ids = new Set(out.categories.map(c=>c.id));
  out.entries = d.entries.filter(e=>e&&ids.has(str(e.catId))&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)).map(e=>{
    const c = out.categories.find(c=>c.id===str(e.catId));
    const o = {id:str(e.id||uid()), date:e.date, value:r2(e.value), catId:str(e.catId), desc:str(e.desc),
      paid: fromVersion<2 ? true : e.paid!==false && e.paid!=='' && e.paid!==0};
    if(e.subId && c.subs.some(s=>s.id===str(e.subId))) o.subId = str(e.subId);
    if(e.parc && e.parc.g) o.parc = {g:str(e.parc.g), i:+e.parc.i, n:+e.parc.n};
    if(e.owner) o.owner = str(e.owner);
    if(e.pay) o.pay = str(e.pay);
    if(e.cardId) o.cardId = str(e.cardId);
    if(e.inv) o.inv = str(e.inv);
    if(e.accId) o.accId = str(e.accId);
    if(e.recId) o.recId = str(e.recId);
    if(e.est) o.est = true;
    return keepUpd(o, e);
  });
  if(opts.migrate!==false && !out.meta.some(m=>m.id==='v3')) migrateToV3(out);
  return out;
}

/* ---------- migração para a v3: "Cartão" deixa de ser categoria ----------
   Cada subitem de Cartão vira um cartão cadastrado; as faturas antigas viram compras no crédito
   da categoria "Fatura de cartão (histórico)", ligadas ao cartão e à fatura do mesmo mês.
   Faturas que estavam pagas ganham um pagamento de fatura (assim nada é contado duas vezes). */
function migrateToV3(s){
  const norm = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
  const cardCat = s.categories.find(c=>c.group!=='receita' && norm(c.name)==='cartao');
  if(cardCat){
    const olds = s.entries.filter(e=>e.catId===cardCat.id);
    if(olds.length){
      let hist = s.categories.find(c=>c.name===HIST_CAT);
      if(!hist){ hist = {id:uid(), name:HIST_CAT, group:cardCat.group==='variavel'?'variavel':'fixa', subs:[]}; s.categories.push(hist); }
      const cardFor = {};
      const getCard = (subId) => {
        const k = subId || '_';
        if(cardFor[k]) return cardFor[k];
        const sub = cardCat.subs.find(x=>x.id===subId);
        const name = sub ? sub.name : 'Cartão';
        let card = s.cards.find(c=>c.name===name);
        if(!card){
          const day = +((olds.find(e=>(e.subId||'_')===k)||{}).date||'2000-01-10').slice(8) || 10;
          card = {id:uid(), name, inst:name, limit:0, due:day, close:day>7 ? day-7 : day+21, color:PALETTE[s.cards.length%PALETTE.length], arch:false};
          s.cards.push(card);
        }
        return cardFor[k] = card;
      };
      const paidInv = {};
      for(const e of olds){
        const card = getCard(e.subId);
        e.catId = hist.id; delete e.subId; e.pay = 'credito'; e.cardId = card.id; e.inv = e.date.slice(0,7);
        if(e.paid){ const k = card.id+'|'+e.inv; paidInv[k] = paidInv[k] || {cardId:card.id, inv:e.inv, value:0, date:e.date}; paidInv[k].value = r2(paidInv[k].value + e.value); }
      }
      for(const p of Object.values(paidInv)) s.payments.push({id:uid(), cardId:p.cardId, inv:p.inv, value:p.value, date:p.date, accId:''});
    } else {
      // sem lançamentos: os subitens viram cartões e a categoria some
      for(const sub of cardCat.subs) if(!s.cards.some(c=>c.name===sub.name)) s.cards.push({id:uid(), name:sub.name, inst:sub.name, limit:0, close:3, due:10, color:PALETTE[s.cards.length%PALETTE.length], arch:false});
    }
    s.categories = s.categories.filter(c=>c!==cardCat);
  }
  s.meta.push({id:'v3', at:new Date().toISOString()});
}

/* ---------- consultas básicas ---------- */
let state;                     // dados em memória
let DATA_VER = 0;              // muda a cada alteração (invalida os cálculos guardados)
const bump = () => { DATA_VER++; };
const catById = id => state.categories.find(c=>c.id===id);
const cardById = id => state.cards.find(c=>c.id===id);
const accById = id => state.accounts.find(a=>a.id===id);
const ownerName = id => (state.owners.find(o=>o.id===id)||{}).name || '';
const subName = e => { const c=catById(e.catId); const s=c&&e.subId&&c.subs.find(s=>s.id===e.subId); return s?s.name:''; };
const groupOf = e => (catById(e.catId)||{}).group || 'variavel';
const isExpense = e => { const g=groupOf(e); return g==='fixa'||g==='variavel'; };
const isIncome = e => groupOf(e)==='receita';
const isCredit = e => e.pay==='credito' && !!e.cardId;
const entriesOf = ym => state.entries.filter(e=>e.date.startsWith(ym));

/* ---------- cartões e faturas ----------
   Fatura identificada pelo mês de VENCIMENTO (AAAA-MM).
   Compra antes do dia de fechamento entra na fatura que fecha naquele mês; no dia do fechamento ou depois, na seguinte. */
function invoiceOf(card, dateISO){
  const d = +dateISO.slice(8), ym = dateISO.slice(0,7);
  const closeYM = d < card.close ? ym : ymAdd(ym,1);
  return card.due > card.close ? closeYM : ymAdd(closeYM,1);
}
const invDue = (card, inv) => clampDay(inv, card.due);
const invClose = (card, inv) => clampDay(card.due > card.close ? inv : ymAdd(inv,-1), card.close);
let _memo = {ver:-1};
function memo(){
  if(_memo.ver===DATA_VER) return _memo;
  const inv = {};                                   // "cardId|AAAA-MM" -> {total, paid}
  for(const e of state.entries) if(isCredit(e) && e.inv){ const k=e.cardId+'|'+e.inv; (inv[k]=inv[k]||{total:0,paid:0}).total += e.value; }
  for(const p of state.payments){ const k=p.cardId+'|'+p.inv; (inv[k]=inv[k]||{total:0,paid:0}).paid += p.value; }
  for(const k in inv){ inv[k].total=r2(inv[k].total); inv[k].paid=r2(inv[k].paid); }
  return _memo = {ver:DATA_VER, inv};
}
function invInfo(cardId, inv){
  const m = memo().inv[cardId+'|'+inv] || {total:0, paid:0};
  const card = cardById(cardId), td = todayISO();
  const open = r2(Math.max(0, m.total - m.paid));
  const due = card ? invDue(card, inv) : inv+'-10', close = card ? invClose(card, inv) : inv+'-01';
  let status;
  if(m.total>0 && open<=0.004) status = 'paga';
  else if(td > due && open>0) status = 'atrasada';
  else if(td >= close) status = m.paid>0 ? 'parcial' : 'fechada';
  else status = m.paid>0 ? 'parcial' : 'aberta';
  return {cardId, inv, total:m.total, paid:m.paid, open, due, close, status};
}
const invFullyPaid = (cardId, inv) => { const m = memo().inv[cardId+'|'+inv]; return !!m && m.total>0 && m.paid >= m.total - 0.004; };
/* "pago" de verdade: compra no crédito só conta como paga quando a fatura foi quitada */
const isPaid = e => isCredit(e) ? invFullyPaid(e.cardId, e.inv) : !!e.paid;
/* faturas de um cartão que têm compras ou pagamentos */
function cardInvoices(cardId){
  const set = new Set();
  for(const e of state.entries) if(isCredit(e) && e.cardId===cardId && e.inv) set.add(e.inv);
  for(const p of state.payments) if(p.cardId===cardId) set.add(p.inv);
  return [...set].sort().map(inv=>invInfo(cardId, inv));
}
/* limite usado = tudo que ainda não foi pago nas faturas (inclui parcelas futuras) */
function cardUsage(card){
  const invs = cardInvoices(card.id);
  const used = r2(invs.reduce((a,i)=>a+i.open, 0));
  return {used, avail: r2((card.limit||0) - used), invs};
}
/* faturas em aberto (para contas a pagar / calendário) */
function openInvoices(){
  const out = [];
  for(const c of state.cards) for(const i of cardInvoices(c.id)) if(i.total>0 || i.paid>0) out.push(i);
  return out;
}

/* ---------- totais do mês ----------
   previsto  = tudo que tem data no mês (pago ou não)
   realizado = só o que já foi efetivamente recebido/pago (compra no crédito: quando a fatura foi quitada) */
function totals(ym, f={}){
  const t = {receita:0,fixa:0,variavel:0,economia:0,byCat:{},bySub:{},aPagar:0,pago:0,aReceber:0,
    real:{receita:0,fixa:0,variavel:0,economia:0}};
  for(const e of entriesOf(ym)){
    if(f.owner && (e.owner||'')!==f.owner) continue;
    const c=catById(e.catId); if(!c) continue;
    t[c.group]+=e.value; t.byCat[c.id]=(t.byCat[c.id]||0)+e.value;
    const k=c.id+'|'+(e.subId||''); t.bySub[k]=(t.bySub[k]||0)+e.value;
    const ok = isPaid(e);
    if(ok) t.real[c.group]+=e.value;
    if((c.group==='fixa'||c.group==='variavel') && !isCredit(e)){ if(ok) t.pago+=e.value; else t.aPagar+=e.value; }
    if(c.group==='receita' && !ok) t.aReceber+=e.value;
  }
  // faturas de cartão que vencem no mês entram em "contas a pagar"
  if(!f.owner) for(const i of openInvoices()) if(i.inv===ym){ t.aPagar+=i.open; t.pago+=Math.min(i.paid,i.total); }
  for(const k of ['receita','fixa','variavel','economia']){ t[k]=r2(t[k]); t.real[k]=r2(t.real[k]); }
  t.despesas = r2(t.fixa + t.variavel);
  t.saldo = r2(t.receita - t.despesas - t.economia);
  t.real.despesas = r2(t.real.fixa + t.real.variavel);
  t.real.saldo = r2(t.real.receita - t.real.despesas - t.real.economia);
  t.aPagar = r2(t.aPagar); t.pago = r2(t.pago); t.aReceber = r2(t.aReceber);
  return t;
}
function accUntil(ym){ let s=0; for(const e of state.entries){ if(e.date.slice(0,7)<=ym){ s += groupOf(e)==='receita' ? e.value : -e.value; } } return r2(s); }

/* ---------- contas bancárias e saldo disponível ----------
   Só movimentações REALIZADAS mexem no saldo. Compras no crédito não mexem: quem mexe é o pagamento da fatura. */
function cashFlows(until=todayISO()){
  const flows = [];   // {date, accId, value(+/-), kind, ref}
  for(const e of state.entries){
    if(e.date>until || isCredit(e) || !e.paid) continue;
    const g = groupOf(e);
    flows.push({date:e.date, accId:e.accId||'', value: g==='receita' ? e.value : -e.value, kind:g, ref:e});
  }
  for(const p of state.payments) if(p.date<=until) flows.push({date:p.date, accId:p.accId||'', value:-p.value, kind:'fatura', ref:p});
  return flows;
}
function balances(until=todayISO()){
  const flows = cashFlows(until), by = {};
  for(const a of state.accounts) by[a.id] = {acc:a, initial:a.initial||0, inn:0, out:0, bal:a.initial||0};
  let none = {inn:0, out:0, bal:0};
  for(const f of flows){
    const b = by[f.accId] || none;
    if(f.value>=0) b.inn+=f.value; else b.out-=f.value;
    b.bal+=f.value;
  }
  const list = Object.values(by).map(b=>({...b, inn:r2(b.inn), out:r2(b.out), bal:r2(b.bal)}));
  none = {inn:r2(none.inn), out:r2(none.out), bal:r2(none.bal)};
  const total = r2(list.filter(b=>b.acc.type!=='investimento').reduce((a,b)=>a+b.bal,0) + none.bal);
  return {list, none, total};
}

/* ---------- vencimentos e atrasos ---------- */
function overdueAll(){
  const td = todayISO();
  const ents = state.entries.filter(e=>isExpense(e) && !isCredit(e) && !e.paid && e.date<td);
  const invs = openInvoices().filter(i=>i.status==='atrasada');
  return [...ents, ...invs.map(i=>({inv:true, ...i}))];
}

/* ---------- parcelamentos ---------- */
function parcGroups(){
  const map = new Map();
  for(const e of state.entries){ if(!e.parc) continue; let g=map.get(e.parc.g); if(!g){ g={g:e.parc.g, items:[]}; map.set(e.parc.g,g); } g.items.push(e); }
  const td = todayISO();
  return [...map.values()].filter(g=>catById(g.items[0].catId)).map(g=>{
    g.items.sort((a,b)=>a.parc.i-b.parc.i);
    const first = g.items[0];
    g.n = first.parc.n; g.before = first.parc.i - 1;
    g.cat = catById(first.catId); g.sub = subName(first);
    g.desc = (g.items.find(e=>e.desc)||{}).desc || '';
    g.value = first.value; g.cardId = first.cardId||''; g.owner = first.owner||'';
    const unpaid = g.items.filter(e=>!isPaid(e));
    g.paidN = g.before + g.items.filter(e=>isPaid(e)).length;
    g.total = r2(g.items.reduce((a,e)=>a+e.value,0) + g.before*first.value);
    g.remaining = r2(unpaid.reduce((a,e)=>a+e.value,0));
    g.next = unpaid[0] || null;
    g.lastDate = g.items[g.items.length-1].date; g.firstDate = first.date;
    g.late = unpaid.filter(e=>(isCredit(e)? invInfo(e.cardId,e.inv).status==='atrasada' : e.date<td)).length;
    g.done = !unpaid.length;
    return g;
  });
}
/* valor comprometido com parcelas nos próximos n meses */
function committedMonths(n=6){
  const out = [], ym0 = curYM();
  for(let k=0;k<n;k++){
    const ym = ymAdd(ym0,k);
    const v = state.entries.filter(e=>e.parc && !isPaid(e) && (isCredit(e) ? e.inv===ym : e.date.startsWith(ym))).reduce((a,e)=>a+e.value,0);
    out.push({ym, v:r2(v)});
  }
  return out;
}

/* ---------- recorrências ----------
   Os lançamentos gerados têm id fixo (r_<recorrência>_<data>): se dois aparelhos gerarem o mesmo,
   a planilha recebe um só — sem duplicar. Excluir um lançamento gerado grava a data em "skip". */
function recDates(r, untilISO){
  const out = []; if(!r.start) return out;
  const end = r.end && r.end < untilISO ? r.end : untilISO;
  if(r.freq==='semanal' || r.freq==='quinzenal'){
    const step = r.freq==='semanal' ? 7 : 14;
    for(let d=r.start, i=0; d<=end && i<600; d=addDays(d,step), i++) out.push(d);
  } else {
    const step = r.freq==='anual' ? 12 : 1, day = +r.start.slice(8);
    for(let ym=r.start.slice(0,7), i=0; i<400; ym=ymAdd(ym,step), i++){ const d = clampDay(ym, day); if(d>end) break; if(d>=r.start) out.push(d); }
  }
  return out;
}
const recEntryId = (r, d) => `r_${r.id}_${d.replace(/-/g,'')}`;
function ensureRecurrences(untilYM){
  if(!state.recs.length) return 0;
  const lim = ymAdd(curYM(), 12);
  const until = lastDayISO(untilYM > lim ? lim : untilYM);
  const have = new Set(state.entries.map(e=>e.id));
  let n = 0;
  for(const r of state.recs){
    if(!r.active || !catById(r.catId)) continue;
    for(const d of recDates(r, until)){
      const id = recEntryId(r, d);
      if(have.has(id) || r.skip.includes(d)) continue;
      state.entries.push(entryFromRec(r, d, id)); have.add(id); n++;
    }
  }
  if(n) bump();
  return n;
}
const lastDayISO = ym => `${ym}-${pad(lastDayOf(ym))}`;
function entryFromRec(r, d, id){
  const e = {id, date:d, value:r.value, catId:r.catId, desc:r.desc, paid:false, recId:r.id};
  if(r.subId) e.subId = r.subId;
  if(r.owner) e.owner = r.owner;
  if(r.pay) e.pay = r.pay;
  if(r.pay==='credito' && r.cardId){ const c = cardById(r.cardId); if(c){ e.cardId = c.id; e.inv = invoiceOf(c, d); } }
  else if(r.accId) e.accId = r.accId;
  if(r.variable) e.est = true;
  return e;
}

/* ---------- orçamento ---------- */
const budgetOf = catId => (state.budgets.find(b=>b.id===catId)||{}).limit || 0;
function budgetRows(ym, f={}){
  const t = totals(ym, f);
  return state.categories.filter(c=>c.group==='fixa'||c.group==='variavel').map(c=>{
    const plan = budgetOf(c.id), used = r2(t.byCat[c.id]||0);
    return {c, plan, used, avail:r2(plan-used), pct: plan>0 ? used/plan*100 : 0};
  });
}

/* ---------- metas ---------- */
function goalInfo(g){
  const acc = r2(g.contribs.reduce((a,c)=>a+c.value,0));
  const rem = r2(Math.max(0, g.target - acc));
  const pct = g.target>0 ? Math.min(100, acc/g.target*100) : 0;
  let perMonth = 0, months = 0;
  if(g.deadline && rem>0){ months = Math.max(1, (+g.deadline.slice(0,4)-+curYM().slice(0,4))*12 + (+g.deadline.slice(5,7)-+curYM().slice(5,7)) + 1); perMonth = r2(rem/months); }
  return {acc, rem, pct, perMonth, months};
}
