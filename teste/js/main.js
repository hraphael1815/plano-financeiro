'use strict';
/* main.js — inicialização */
if(IS_TEST){ $('#testpill').hidden = false; document.title = 'TESTE · Plano Financeiro'; }
loadLocal();

/* atalhos de teclado: N = novo lançamento · / = buscar no extrato */
document.addEventListener('keydown', e => {
  if(F || $('#dlg').innerHTML || $('#more').innerHTML || e.target.matches('input,select,textarea')) return;
  if(e.key==='n' || e.key==='+'){ e.preventDefault(); openSheet(); }
  if(e.key==='/'){ e.preventDefault(); go('extrato'); setTimeout(()=>{ const q=$('#fq'); if(q) q.focus(); }, 30); }
});

/* app instalável (o service worker só existe no app oficial) */
if('serviceWorker' in navigator && location.protocol.startsWith('http') && !IS_TEST){
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}

render();
if(REMOTE) initRemote(); else initFile();
