import { $, html, raw, esc, todayISO, toast } from '../ui.js';
import { perfilActivo } from '../session.js';
import { habitRows, habitPrefix, habitLogId, habitSummary, secureChatURL } from '../habits.js';

let generation=0, frame=null, data={configs:[],logs:[]}, busy=new Set();
const profileId=()=>perfilActivo()?.id;
const sourceLabel=r=>r.source==='chat'?'Chat':'AS Home';
const fmtDate=date=>new Date(date+'T12:00:00Z').toLocaleDateString('es-CO',{day:'numeric',month:'short',timeZone:'America/Bogota'});
const completion=(s)=>s.current?'HECHO HOY':s.rest?'DESCANSO':'PENDIENTE HOY';
const historyRow=r=>html`<li><span><b>${fmtDate(r.date)}</b> · ${r.kind|| (r.key==='reader'?'Lectura':'Práctica')}${r.page?' · pág. '+r.page:''}</span><small>${r.minutes} min · ${sourceLabel(r)}</small></li>`;

function readerFields(s) {
  const b=s.book||{};
  return html`<label>Libro<input name="book" type="text" value="${b.finished?'':b.book||''}" maxlength="180" required></label>
  <div class="hab-book-fields"><label>Página actual<input name="page" type="number" min="1" max="100000" value="${b.finished?'':b.page||''}" required></label>
  <label>Total de páginas<input name="pages" type="number" min="1" max="100000" value="${b.finished?'':b.pages||''}" required></label></div>`;
}
function card(c,today) {
 const s=habitSummary(c,data.logs,today), isGym=c.type==='calendar', isReader=c.key==='reader', isMed=c.key==='meditation';
 const goal=Math.max(1,c.milestone||30,isGym?0:Math.ceil(s.day/15)*15);
 const progress=Math.min(100,100*s.day/goal);
 const chat=secureChatURL(c.chatUrl);
 const label=isGym?'DÍA DEL RETO':'DÍAS CUMPLIDOS';
 const extra=isGym?html`<b>${s.history.length} entrenamientos con fecha</b><span>${s.routine==='Descanso'?'Día de descanso':s.routine||'Entrenamiento'} · ${s.target} min</span>`:
 isReader&&s.book?html`<b>${s.book.book}</b><span>Pág. ${s.book.page}/${s.book.pages} · ${s.booksFinished} libro${s.booksFinished===1?'':'s'} terminado${s.booksFinished===1?'':'s'}</span><div class="hab-book-progress"><i style="width:${Math.min(100,100*s.book.page/s.book.pages)}%"></i></div>`:
 isMed?html`<b>${s.medSessions} sesiones de meditación</b><span>${s.medMinutes} min en meditación · ${s.total-s.medSessions} sesiones previas de afirmaciones</span>`:
 html`<b>${s.minutes} min de práctica registrados</b><span>Próximo objetivo: ${s.nextTarget} min</span>`;
 return html`<article class="hab-card" data-habit="${c.key}" data-done="${String(!!s.current)}">
   <header><span class="hab-icon">${c.icon}</span><div><h2>${c.title}</h2><p>${c.description}</p></div><span class="hab-badge">${completion(s)}</span></header>
   <div class="hab-count"><div><small>${label}</small><strong>${s.day}<span> / ${goal}</span></strong></div><div class="hab-target"><small>META DE HOY</small><b>${s.rest?'Descanso':s.target+' min'}</b></div></div>
   <div class="hab-meter" role="progressbar" aria-label="Avance de ${c.title}" aria-valuenow="${Math.round(progress)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${progress}%"></i></div>
   <div class="hab-detail">${raw(extra)}</div>
   ${raw(s.current?html`<div class="hab-done">✓ Registrado hoy · ${s.current.minutes} min · ${sourceLabel(s.current)}</div>`:
    s.rest?'<div class="hab-rest">Hoy toca descansar. No se marca como entrenamiento perdido.</div>':
    html`<form class="hab-form" data-key="${c.key}"><label>Minutos realizados<input name="minutes" type="number" min="1" max="1440" value="${s.target}" required></label>
    ${raw(isReader?readerFields(s):'')}
    <button class="hab-primary" type="submit" ${busy.has(c.key)?'disabled':''}>✓ Marcar hecho hoy</button></form>`)}
   ${raw(chat?html`<a class="hab-chat" href="${chat}" target="_blank" rel="noopener noreferrer">Abrir chat original ↗</a>`:'')}
   <details class="hab-history"><summary>Historial confirmado · ${s.history.length} registros</summary><ul>${raw(s.history.slice().reverse().map(historyRow).join(''))}</ul><p>${c.note||''}</p></details>
 </article>`;
}
function paint(){
 if(!frame?.isConnected)return;
 const today=todayISO(), configs=data.configs;
 if(!configs.length){frame.innerHTML='<p class="hab-empty">No hay hábitos cargados todavía. Vuelve a intentarlo.</p><button class="hab-primary" data-retry>Recargar</button>';return;}
 const summaries=configs.map(c=>habitSummary(c,data.logs,today));
 const due=summaries.filter(s=>!s.rest).length,done=summaries.filter(s=>s.current).length;
 frame.innerHTML=html`<header class="hab-head"><div><span>DISCIPLINA / UN DÍA A LA VEZ</span><h1>Mis hábitos</h1><p>Tu progreso real, sin inventar días ni reiniciar tus contadores.</p></div><div class="hab-today"><strong>${done}/${due}</strong><small>HOY · ${fmtDate(today)}</small></div></header>
 <div class="hab-grid">${raw(configs.map(c=>card(c,today)).join(''))}</div><p class="hab-foot">Los registros están en tu perfil privado. Los chats originales siguen intactos.</p>`;
}
async function load(gen= generation){
 const id=profileId(); if(!id||!frame?.isConnected)return;
 try{
   const {sb}=await import('../supabase.js');
   const rows=[];
   // Multiple pages preserve the full confirmed history beyond the API's default limit.
   for(let offset=0;;offset+=500){
     const {data:chunk,error}=await sb.from('suite_data').select('id,payload,updated_at').like('id',habitPrefix(id)+'%').order('id').range(offset,offset+499);
     if(error)throw error;rows.push(...(chunk||[]));if(!chunk||chunk.length<500)break;
   }
   if(gen!==generation||!frame?.isConnected)return;
   data=habitRows(rows);paint();
 }catch{
   if(gen!==generation||!frame?.isConnected)return;
   frame.innerHTML='<p class="hab-empty">No se pudo sincronizar el historial. No se modificó ningún registro.</p><button class="hab-primary" data-retry>Reintentar</button>';
 }
}
async function mark(form){
 const key=form.dataset.key,c=data.configs.find(c=>c.key===key),today=todayISO(),id=profileId();
 if(!c||!id||busy.has(key))return;
 const s=habitSummary(c,data.logs,today);if(s.current||s.rest)return;
 const values=new FormData(form),min=Number(values.get('minutes'));
 if(!Number.isInteger(min)||min<1||min>1440)return toast('Introduce minutos válidos','err');
 const payload={key,date:today,minutes:min,source:'app',kind:c.key==='gym'?s.routine||'Entrenamiento':c.key==='meditation'?'Meditación':c.key==='music'?'Práctica':'Lectura'};
 if(c.key==='reader'){
   const book=String(values.get('book')||'').trim(),page=Number(values.get('page')),pages=Number(values.get('pages'));
   if(!book||!Number.isInteger(page)||!Number.isInteger(pages)||page<1||page>pages)return toast('Revisa el título y las páginas','err');
   if(book===s.book?.book&&page<s.book.page)return toast('La página debe conservar el avance anterior.','err');
   Object.assign(payload,{book,page,pages,finished:page===pages});
 }
 busy.add(key);form.querySelector('button').disabled=true;
 try{
   const {sb}=await import('../supabase.js');
   // One row per habit and date: a chat or another device cannot double-count the day.
   const {error}=await sb.from('suite_data').upsert({id:habitLogId(id,key,today),payload,updated_at:new Date().toISOString()},{onConflict:'id',ignoreDuplicates:true});
   if(error)throw error;
   toast('¡Hábito cumplido!');await load();
 }catch{toast('No se pudo guardar; vuelve a intentar.','err');}
 finally{busy.delete(key);form.querySelector('button').disabled=false;}
}
export async function render(root){
 const gen=++generation;
 data={configs:[],logs:[]};
 root.innerHTML='<section class="view hab-view"><p class="hab-empty">Cargando hábitos confirmados…</p></section>';
 frame=$('.hab-view',root);
 frame.addEventListener('submit',e=>{if(e.target.matches('.hab-form')){e.preventDefault();mark(e.target);}});
 frame.addEventListener('click',e=>{if(e.target.closest('[data-retry]'))load();});
 await load(gen);
}
export function destroy(){++generation;frame=null;data={configs:[],logs:[]};}
