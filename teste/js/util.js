'use strict';
/* util.js — configuração do aparelho, formatação, datas e ícones */
/* ================= configuração da planilha =================
   Link de configuração: <endereço do app>#cfg=<base64 {"url":..,"key":..}>
   A chave nunca fica no código publicado — só neste aparelho. */
// Versão de teste: mesmo código, publicado em /teste/, com dados e conexão separados do app oficial
const IS_TEST = /\/teste\//.test(location.pathname);
const P = IS_TEST ? 'planfin.test.' : 'planfin.';
const CFG_KEY = P + 'cfg';
(function readCfgFromHash(){
  const m = location.hash.match(/^#cfg=(.+)$/);
  if(!m) return;
  try { const c = JSON.parse(atob(decodeURIComponent(m[1]))); if(c.url && c.key) localStorage.setItem(CFG_KEY, JSON.stringify({url:c.url,key:c.key})); } catch(e){}
  history.replaceState(null, '', location.pathname + location.search);
})();
let CFG = null;
try { CFG = JSON.parse(localStorage.getItem(CFG_KEY)||'null'); } catch(e){}
const REMOTE = !!(CFG && CFG.url && CFG.key);


const MES = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const MESL = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const DOW = ['dom','seg','ter','qua','qui','sex','sáb'];

const uid = () => Math.random().toString(36).slice(2,9) + Date.now().toString(36).slice(-5);
const pad = n => String(n).padStart(2,'0');
const todayISO = () => { const d=new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const curYM = () => todayISO().slice(0,7);
const brl = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const fmt = v => brl.format(v||0);
const fmtK = v => { const a=Math.abs(v); return a>=1000 ? (v/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mil' : Math.round(v).toLocaleString('pt-BR'); };
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = s => document.querySelector(s);
const ymAdd = (ym,n) => { let [y,m]=ym.split('-').map(Number); m+=n; while(m<1){m+=12;y--} while(m>12){m-=12;y++} return `${y}-${pad(m)}`; };
const ymLabel = ym => { const [y,m]=ym.split('-').map(Number); return `${MESL[m-1]} ${y}`; };
const dayDiff = (a,b) => { const p=s=>{const[y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)}; return Math.round((p(b)-p(a))/864e5); };
const dateLabel = iso => { const [y,m,d]=iso.split('-').map(Number); const w=DOW[new Date(y,m-1,d).getDay()]; return `${w}, ${d} de ${MESL[m-1]}`; };
const lastDayOf = ym => new Date(+ym.slice(0,4), +ym.slice(5), 0).getDate();
function parseValor(s){
  s = String(s).trim().replace(/[R$\s]/g,'');
  if(!s) return NaN;
  if(s.includes(',')) s = s.replace(/\./g,'').replace(',','.');          // 1.234,56
  else if(/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g,'');        // 1.000 ou 12.500 = milhar
  return Math.round(parseFloat(s)*100)/100;
}
const ICON = {
  home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  bills:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  cog:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>', x:'<path d="M6 6l12 12M18 6L6 18"/>',
  layers:'<rect x="3" y="4" width="18" height="5" rx="1.5"/><rect x="3" y="10.5" width="18" height="5" rx="1.5"/><rect x="3" y="17" width="12" height="3.5" rx="1.5"/>',
  chev:'<path d="M6 9l6 6 6-6"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
};
const icon = (k,cls='i') => `<svg class="${cls}" viewBox="0 0 24 24">${ICON[k]}</svg>`;

const CI = {
  card:'<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
  bank:'<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  house:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10M10 20v-6h4v6"/>',
  building:'<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
  wifi:'<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
  moto:'<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5l4-7h5l4 7M14.5 9.5L13 6.5h-3"/>',
  car:'<path d="M5 16v-5l2-5h10l2 5v5M5 16h14M5 16v2.5M19 16v2.5M4 11h16"/><circle cx="8" cy="13.5" r=".8"/><circle cx="16" cy="13.5" r=".8"/>',
  fuel:'<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 2v7a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
  tv:'<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M10.5 9l4 2-4 2z"/>',
  phone:'<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  drop:'<path d="M12 3c3.5 4.5 6 8 6 11a6 6 0 0 1-12 0c0-3 2.5-6.5 6-11z"/>',
  flame:'<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 1 1.5 2 2 2 2 .5-2.5 0-4.5 1-7z"/>',
  cart:'<circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/><path d="M3 4h2.5l2.2 11h10.8l2-8H6.6"/>',
  food:'<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 1-3 3.5-3 7h3v11"/>',
  health:'<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/><path d="M8 12h2l1-2 2 4 1-2h2"/>',
  gym:'<path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12"/>',
  shirt:'<path d="M8 3L3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
  sofa:'<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2zM5 18v2M19 18v2"/>',
  game:'<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4M15.5 11.5h.01M18 13.5h.01"/>',
  plane:'<path d="M10 14L3 11l1.5-1.5 7 1L16 5a2 2 0 0 1 3 3l-5.5 4.5 1 7L13 21l-3-7z"/>',
  gift:'<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13M12 8c-2-4-6-4-6-1.5S10 8 12 8c2 0 6 1 6-1.5S14 4 12 8"/>',
  paw:'<circle cx="5.5" cy="10" r="2"/><circle cx="9" cy="5.5" r="2"/><circle cx="15" cy="5.5" r="2"/><circle cx="18.5" cy="10" r="2"/><path d="M12 12c-3 0-5.5 3.5-5.5 6 0 1.5 1.2 2.5 2.8 2.5 1.2 0 1.8-.5 2.7-.5s1.5.5 2.7.5c1.6 0 2.8-1 2.8-2.5 0-2.5-2.5-6-5.5-6z"/>',
  book:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7"/>',
  receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  award:'<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 21l5-3 5 3-1.5-7"/>',
  coins:'<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v4c0 1.7 2.7 3 6 3s6-1.3 6-3V7M9 14v3c0 1.7 2.7 3 6 3s6-1.3 6-3v-4c0-1.6-2.4-2.9-5.5-3"/>',
  trend:'<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  piggy:'<path d="M5 11a7 6 0 0 1 13-2h2v4l-2 1v3h-3v-2h-5v2H7v-3a6 6 0 0 1-2-3z"/><path d="M15 9.5h.01M3 9c0 1.5 1 2 2 2"/>',
  dots:'<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  tag:'<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
};
const CI_RULES = [
  [/cartao|credito|fatura/,'card'], [/itens casa|moveis|decora|utensil|eletrodom/,'sofa'],
  [/aluguel|financiamento|imovel|moradia|casa/,'house'], [/condominio|predio/,'building'],
  [/emprest|divida|banco|juros|consignado/,'bank'], [/internet|wifi|fibra/,'wifi'], [/moto/,'moto'],
  [/combust|gasolina|posto|etanol/,'fuel'], [/carro|uber|transporte|onibus|metro|estaciona|pedagio/,'car'],
  [/assinatura|netflix|spotify|streaming|\btv\b|disney|prime/,'tv'], [/celular|telefone|\btim\b|vivo|claro/,'phone'],
  [/\bluz\b|energia|eletric/,'bolt'], [/agua|saneamento/,'drop'], [/\bgas\b/,'flame'],
  [/mercado|supermerc|feira|hortifruti/,'cart'], [/restaurante|lanche|ifood|aliment|comida|padaria/,'food'],
  [/saude|farmacia|remedio|medic|dentista|plano/,'health'], [/academia|esporte|treino/,'gym'],
  [/vestu|roupa|calcad|sapato/,'shirt'], [/lazer|diversao|cinema|jogo|passeio|bar\b/,'game'],
  [/viage|ferias|passage|hotel/,'plane'], [/presente/,'gift'], [/\bpet\b|cachorro|gato|veterin|racao/,'paw'],
  [/educa|escola|curso|faculdade|livro/,'book'], [/imposto|iptu|ipva|taxa|tribut/,'receipt'],
  [/salario|holerite|pagamento/,'briefcase'], [/\bpl\b|\bplr\b|bonus|participacao|13/,'award'],
  [/invest|acoes|tesouro|\bcdb\b|fundo|cripto/,'trend'], [/previd|aposent|reserva|poupanca/,'piggy'],
  [/receita|renda|freela|venda|extra/,'coins'], [/outro/,'dots'],
];
const _ciCache = {};
function catIconKey(c){
  const k = c.group+'|'+c.name; if(_ciCache[k]) return _ciCache[k];
  const n = c.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
  const hit = CI_RULES.find(([re])=>re.test(n));
  return _ciCache[k] = hit ? hit[1] : ({receita:'coins', economia:'piggy'}[c.group] || 'tag');
}
function avatar(c){ return `<span class="av" style="background:color-mix(in srgb,${GROUPS[c.group].color} 20%,transparent);color:${GROUPS[c.group].color}" title="${esc(c.name)}"><svg class="i" viewBox="0 0 24 24">${CI[catIconKey(c)]}</svg></span>`; }

/* ícones adicionais dos novos módulos */
Object.assign(ICON, {
  card:'<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
  bank:'<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M8 14h2M12 14h2M16 14h.01M8 17h2"/>',
  target:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  budget:'<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  repeat:'<path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4"/>',
  more:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  grid:'<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  filter:'<path d="M3 5h18l-7 8v6l-4-2v-4z"/>',
  download:'<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  wallet:'<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14.5" r="1.2"/>',
  alert:'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  sync:'<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M4 3v5h5M20 21v-5h-5"/>',
  cloudoff:'<path d="M3 3l18 18M7.5 7.6A5.5 5.5 0 0 0 6.5 18H17M20.4 16.3A4 4 0 0 0 17.5 10a5.5 5.5 0 0 0-7.1-4.4"/>',
});
Object.assign(CI, { wallet: ICON.wallet, target: ICON.target });

/* números e datas */
function niceStep(raw){ const p=Math.pow(10,Math.floor(Math.log10(raw))); for(const m of [1,2,2.5,5,10]) if(m*p>=raw) return m*p; return 10*p; }
const mesCurto = iso => { const [y,m]=iso.split('-'); return `${MES[+m-1]}/${y.slice(2)}`; };
const dmy = iso => iso ? iso.split('-').reverse().join('/') : '';
const dm = iso => iso ? `${iso.slice(8)}/${iso.slice(5,7)}` : '';
const r2 = v => Math.round((+v||0)*100)/100;
const clampDay = (ym, d) => `${ym}-${pad(Math.min(Math.max(1,+d||1), lastDayOf(ym)))}`;
const addDays = (iso, n) => { const [y,m,d]=iso.split('-').map(Number); const t=new Date(Date.UTC(y,m-1,d+n)); return t.toISOString().slice(0,10); };
/* parcelas: divide o total em n partes, centavos que sobram vão nas primeiras */
function splitParcelas(total, n){
  const cents = Math.round(total*100), base = Math.floor(cents/n), extra = cents - base*n;
  return Array.from({length:n}, (_,i)=> (base + (i<extra?1:0))/100);
}
/* armazenamento local seguro (nunca quebra o app) */
const lsGet = (k, def=null) => { try { const v = localStorage.getItem(k); return v==null ? def : JSON.parse(v); } catch(e){ return def; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e){ return false; } };
/* identificação deste aparelho (usada na sincronização) */
const DEVICE = (()=>{ let d = lsGet(P+'device'); if(!d){ d = 'd'+uid(); lsSet(P+'device', d); } return d; })();
/* CSV compatível com Excel em português (separador ; e BOM) */
function downloadCSV(name, rows){
  const cell = v => { if(typeof v==='number') return String(v).replace('.',','); const s=String(v??''); return /[;"\n]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s; };
  const csv = '﻿' + rows.map(r=>r.map(cell).join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.download = name.replace(/[^\w.-]+/g,'-') + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1500);
}
