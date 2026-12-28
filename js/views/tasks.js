// AS Suite · lista de tareas y bloc de notas.
import { Tasks, Notes, watch, unwatch, readCache, writeCache } from '../db.js';
import { $, $$, html, raw, esc, sheet, toast, todayISO, addDays } from '../ui.js';
import { perfilActivo } from '../session.js';
import { MAX_DURATION_MIN, taskBlocks, totalMinutes, totalSpent, remainingSeconds,
  spentSeconds, pomodoroPlan, pomodoroAt, formatClock, formatDuration, quadOf } from '../tasks-focus.js';

const QUADS = [
  { no: 1, title: 'Urgentes e importantes', hint: 'Hazlas primero.', color: 'var(--q1-edge)' },
  { no: 2, title: 'Importantes, no urgentes', hint: 'Reserva tiempo para lo que te acerca a tus metas.', color: 'var(--q2-edge)' },
  { no: 3, title: 'Urgentes, no importantes', hint: 'Resuélvelas sin quitar espacio a lo esencial.', color: 'var(--q3-edge)' },
  { no: 4, title: 'Ni urgentes ni importantes', hint: 'Pueden esperar.', color: 'var(--q4-edge)' },
];
let root = null, frame = null, renderGeneration = 0, focus = null, reloadTimer = null;
let state = { section: 'tasks', tasks: [], notes: [], capture: '', noteSearch: '', noteId: null, showDone: false };
const drafts = new Map();
const profileId = () => perfilActivo()?.id || 'legacy';
const cacheKey = () => 'tgModule:' + profileId();
const draftKey = () => 'tgNoteDrafts:' + profileId();
const focusKey = () => 'tgFocusPending:' + profileId();
const scoped = row => !row.profile_id || row.profile_id === profileId();
const active = () => state.tasks.filter(t => !t.archived_at);
const taskById = id => state.tasks.find(t => t.id === id);
const noteById = id => state.notes.find(n => n.id === id);
const openTasks = () => active().filter(t => t.status !== 'done');
const doneTasks = () => active().filter(t => t.status === 'done');
const taskRoute = '#/tareas/pendientes', noteRoute = '#/tareas/recordatorios';
const noteTitle = n => n?.title?.trim() || n?.body?.trim().split(/\r?\n/)[0]?.slice(0, 80) || 'Sin título';
const noteDate = value => {
  try { return new Date(value).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }); } catch { return ''; }
};
const noteDraft = id => {
  const key = id || 'new';
  if (!drafts.has(key)) {
    const original = noteById(id);
    drafts.set(key, {title: original ? noteTitle(original) : '', body: original?.body || '', dirty: false});
  }
  return drafts.get(key);
};
function saveDrafts() {
  writeCache(draftKey(), Object.fromEntries([...drafts].filter(([, draft]) => draft.dirty)));
}
function remember() { writeCache(cacheKey(), { tasks: state.tasks, notes: state.notes }); }
function putTask(t) {
  const i = state.tasks.findIndex(x => x.id === t.id);
  if (i < 0) state.tasks.unshift(t); else state.tasks[i] = t;
  remember();
}
function putNote(n) {
  const i = state.notes.findIndex(x => x.id === n.id);
  if (i < 0) state.notes.unshift(n); else state.notes[i] = n;
  remember();
}
const updateTask = async (id, patch) => {
  const result = await Tasks.update(id, patch);
  putTask(result);
  return result;
};
function pendingFocusData() {
  const p = readCache(focusKey(), {});
  return p && typeof p === 'object' && !Array.isArray(p) ? p : {};
}
// A failed connection must not discard already measured work.
function rememberFocus(id, block, seconds) {
  const all = pendingFocusData(), task = all[id] || {};
  task[block] = Math.max(Number(task[block]) || 0, seconds);
  all[id] = task; writeCache(focusKey(), all);
}
function dropSavedFocus(id, block, seconds) {
  const all = pendingFocusData();
  if (all[id] && Number(all[id][block] || 0) <= seconds) {
    delete all[id][block]; if (!Object.keys(all[id]).length) delete all[id];
    writeCache(focusKey(), all);
  }
}
function blocksFor(task) {
  const pending = pendingFocusData()[task.id] || {};
  return taskBlocks(task).map(b => ({ ...b, worked_sec: Math.max(spentSeconds(b), Number(pending[b.id]) || 0) }));
}
async function syncPending() {
  const all = pendingFocusData();
  for (const [id, pending] of Object.entries(all)) {
    if (focus) break;
    const task = taskById(id);
    if (!task || task.archived_at) continue;
    const blocks = blocksFor(task);
    try {
      await updateTask(id, {focus_blocks: blocks});
      for (const b of blocks) dropSavedFocus(id, b.id, b.worked_sec);
    } catch { /* retry when connection is available */ }
  }
}

function taskHTML(t, done = false) {
  const blocks = blocksFor(t), mins = totalMinutes(blocks), spent = totalSpent(blocks);
  const next = blocks.find(b => remainingSeconds(b) > 0);
  const progress = Math.min(100, Math.round(100 * spent / (mins * 60)));
  return html`
    <article class="tgs-task ${done ? 'is-done' : ''}" data-task="${t.id}">
      <button class="tgs-check" type="button" data-act="toggle" aria-label="${done ? 'Volver a pendiente' : 'Marcar completada'}" aria-pressed="${String(done)}">${done ? '✓' : ''}</button>
      <div class="tgs-task-info">
        <h3>${t.title}</h3>
        <div class="tgs-task-meta">
          <span>${formatDuration(mins)}${!t.classified ? ' · por definir' : ''}</span>
          ${raw(spent ? '<span>' + esc(formatDuration(Math.floor(spent / 60))) + ' de enfoque</span>' : '')}
          ${raw(blocks.length > 1 ? '<span>' + blocks.filter(b => !remainingSeconds(b)).length + '/' + blocks.length + ' bloques</span>' : '')}
        </div>
        ${raw(spent && !done ? '<div class="tgs-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + progress + '"><i style="width:' + progress + '%"></i></div>' : '')}
        ${raw(blocks.length > 1 && !done ? '<ul class="tgs-block-summary">' + blocks.map(b => '<li><span>' + (remainingSeconds(b) ? '○' : '✓') + ' ' + esc(b.title) + '</span><small>' + esc(formatDuration(Math.floor(spentSeconds(b)/60))) + ' / ' + esc(formatDuration(b.minutes)) + '</small></li>').join('') + '</ul>' : '')}
      </div>
      <div class="tgs-task-actions">
        <button class="tgs-text-btn" type="button" data-act="edit">Editar</button>
        ${raw(!done && next ? '<button class="tgs-action" type="button" data-act="focus">▶ Hacer ahora</button>' : '')}
        ${raw(!done && !next ? '<button class="tgs-action" type="button" data-act="toggle">Completar</button>' : '')}
      </div>
    </article>`;
}
function listView() {
  const open = openTasks();
  const done = doneTasks();
  return html`
    <div class="tgs-listhead">
      <div><span class="tgs-kicker">TU LISTA DE HOY Y SIEMPRE</span><h1>Mis tareas</h1></div>
      <span class="tgs-count">${open.length} pendiente${open.length === 1 ? '' : 's'}</span>
    </div>
    <form class="tgs-capture" id="tgsCapture">
      <label for="tgsCaptureInput">¿Qué tienes que hacer?</label>
      <div class="tgs-captureline"><input id="tgsCaptureInput" type="text" maxlength="500" value="${state.capture}" placeholder="Escribe una tarea rápida…" autocomplete="off" required><button type="submit" class="tgs-action">＋ Añadir</button></div>
      <small>Captura primero. Edita su duración y prioridad cuando quieras.</small>
    </form>
    <div class="tgs-matrix" aria-label="Matriz de Eisenhower">
      ${raw(QUADS.map(q => {
        const tasks = open.filter(t => quadOf(t) === q.no);
        return html`<section class="tgs-quadrant" style="--edge:${q.color}">
          <header><span class="tgs-qnum">0${q.no}</span><div><h2>${q.title}</h2><p>${q.hint}</p></div><span class="tgs-count">${tasks.length}</span></header>
          <div class="tgs-rows">${raw(tasks.length ? tasks.map(t => taskHTML(t)).join('') : '<p class="tgs-empty">Nada por hacer aquí.</p>')}</div>
        </section>`;
      }).join(''))}
    </div>
    <section class="tgs-completed">
      <button type="button" class="tgs-completed-toggle" data-act="show-done" aria-expanded="${String(state.showDone)}">${state.showDone ? '▾' : '▸'} Tareas completadas <span>${done.length}</span></button>
      ${raw(state.showDone ? '<div class="tgs-rows">' + (done.map(t => taskHTML(t, true)).join('') || '<p class="tgs-empty">Aún no hay tareas completadas.</p>') + '</div>' : '')}
    </section>`;
}
function notesView() {
  const query = state.noteSearch.trim().toLocaleLowerCase('es');
  const notes = state.notes.filter(n => n.status !== 'done')
    .filter(n => !query || (noteTitle(n) + '\n' + n.body).toLocaleLowerCase('es').includes(query))
    .sort((a, b) => Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at));
  const current = noteById(state.noteId), draft = noteDraft(state.noteId);
  return html`
    <div class="tgs-listhead"><div><span class="tgs-kicker">TU ESPACIO PARA PENSAR</span><h1>Mis notas</h1></div><button class="tgs-action" type="button" data-act="new-note">＋ Nueva nota</button></div>
    <div class="tgs-notes">
      <aside class="tgs-note-sidebar">
        <input class="tgs-note-search" id="tgsNoteSearch" type="search" value="${state.noteSearch}" placeholder="Buscar notas…" aria-label="Buscar notas">
        <div class="tgs-note-list">
          ${raw(drafts.get('new')?.dirty ? '<button class="tgs-note-link" data-act="new-note" type="button" aria-current="' + (!state.noteId) + '"><b>Borrador</b><small>Sin guardar</small></button>' : '')}
          ${raw(notes.map(n => html`<button type="button" class="tgs-note-link" data-act="open-note" data-id="${n.id}" aria-current="${String(n.id === state.noteId)}"><b>${noteTitle(n)}</b><small>${drafts.get(n.id)?.dirty ? 'Borrador · ' : ''}${noteDate(n.updated_at || n.created_at)}</small><span>${n.body.slice(0, 78)}</span></button>`).join('') || '<p class="tgs-empty">No hay notas en esta lista.</p>')}
        </div>
      </aside>
      <form class="tgs-note-editor" id="tgsNoteEditor">
        <label class="tgs-kicker" for="tgsNoteTitle">${current ? 'EDITAR NOTA' : 'NUEVA NOTA'}</label>
        <input id="tgsNoteTitle" class="tgs-note-title" type="text" maxlength="180" placeholder="Título de la nota" value="${draft.title}" required>
        <textarea id="tgsNoteBody" placeholder="Escribe aquí…" aria-label="Texto de la nota">${draft.body}</textarea>
        <footer><span class="tgs-note-state" id="tgsNoteStatus">${draft.dirty ? 'Cambios sin guardar' : current ? 'Guardada' : 'Borrador nuevo'}</span>
        ${raw(current ? '<button class="tgs-text-btn" type="button" data-act="archive-note">Archivar</button><button class="tgs-text-btn tgs-note-delete" type="button" data-act="delete-note">Eliminar</button>' : '')}<button type="submit" class="tgs-action">Guardar nota</button></footer>
      </form>
    </div>`;
}
function paint() {
  if (!frame?.isConnected) return;
  const view = $('.tgs-view', frame);
  if (!view) return;
  const focused = document.activeElement;
  const preserve = focused?.id && view.contains(focused) ? {
    id: focused.id, start: focused.selectionStart, end: focused.selectionEnd,
  } : null;
  view.innerHTML = state.section === 'notes' ? notesView() : listView();
  $$('.tgs-nav a', frame).forEach(a => a.setAttribute('aria-current', String(a.dataset.section === state.section)));
  if (preserve) {
    const input = document.getElementById(preserve.id);
    if (input) { input.focus({ preventScroll: true }); try { input.setSelectionRange(preserve.start, preserve.end); } catch {} }
  }
}
async function reload(gen = renderGeneration) {
  try {
    const [tasks, notes] = await Promise.all([Tasks.list(), Notes.list()]);
    if (gen !== renderGeneration || !frame?.isConnected) return;
    state.tasks = tasks.filter(scoped);
    state.notes = notes.filter(scoped).filter(n => n.status !== 'done');
    for (const [id, d] of drafts) if (!d.dirty) drafts.delete(id);
    if (state.noteId && !noteById(state.noteId)) state.noteId = null;
    remember(); paint();
    if (!focus) { await syncPending(); if (gen === renderGeneration) paint(); }
  } catch { /* the last synced copy remains visible */ }
}
function queueReload() {
  clearTimeout(reloadTimer);
  const gen = renderGeneration;
  reloadTimer = setTimeout(() => { if (!focus) reload(gen); }, 500);
}
function archivePrompt(type, action) {
  sheet({title: 'Archivar ' + type, body: html`<p class="sheetText">Se ocultará de esta lista y se conservará su historial.</p>`, actions: [
    {label:'Cancelar', onClick: ({close}) => close()},
    {label:'Archivar', variant:'danger', onClick: async ({close}) => { close(); await action(); }}
  ]});
}
async function toggleTask(t) {
  const done = t.status !== 'done';
  const spent = totalSpent(blocksFor(t));
  const patch = { status: done ? 'done' : 'todo', completed_at: done ? new Date().toISOString() : null };
  if (done) {
    const legacy = Number(t.timer_elapsed_sec || 0) + (t.timer_started_at ? Math.max(0, Math.floor((Date.now() - new Date(t.timer_started_at).getTime())/1000)) : 0);
    patch.actual_duration_min = spent ? Math.max(1, Math.round(spent/60)) : (legacy ? Math.max(1, Math.round(legacy/60)) : Number(t.duration_min || 30));
    patch.timer_started_at = null;
    patch.timer_elapsed_sec = legacy;
  }
  try {
    const saved = await updateTask(t.id, patch);
    if (done && t.recurrence_rule?.frequency && !state.tasks.some(x => x.recurrence_parent_id === t.id)) {
      const next = nextRecurringDate(t.due_date || t.scheduled_date || todayISO(), t.recurrence_rule.frequency);
      const clone = {...saved};
      ['id','created_at','updated_at','completed_at','archived_at'].forEach(k => delete clone[k]);
      const repeated = await Tasks.create({...clone, focus_blocks: [], status: 'todo', due_date: t.due_date ? next : null,
        scheduled_date: null, scheduled_time: null, recurrence_parent_id: t.id, timer_started_at: null,
        timer_elapsed_sec: 0, actual_duration_min: null});
      putTask(repeated);
    }
    paint(); toast(done ? '¡Tarea hecha!' : 'Tarea pendiente');
  } catch { paint(); toast('No se pudo guardar el cambio', 'err'); }
}
function nextRecurringDate(from, frequency) {
  let next = addDays(from, frequency === 'weekly' ? 7 : 1);
  if (frequency === 'weekdays') while ([0, 6].includes(new Date(next + 'T12:00:00').getDay())) next = addDays(next, 1);
  if (frequency === 'monthly') { const d = new Date(from + 'T12:00:00'); d.setMonth(d.getMonth()+1); next = d.toLocaleDateString('en-CA'); }
  return next;
}
function taskEdit(task) {
  let blocks = blocksFor(task), split = blocks.length > 1 || (blocks[0]?.id !== 'main');
  let working = false;
  const baseDuration = totalMinutes(blocks);
  const blockInputs = block => html`<div class="tgs-block-input" data-block="${block.id}">
    <input class="input" data-block-title value="${block.title}" aria-label="Nombre del bloque" placeholder="Nombre del bloque" maxlength="140">
    <label><span>Horas</span><input class="input" type="number" data-hours min="0" max="168" value="${Math.floor(block.minutes/60)}" required></label>
    <label><span>Minutos</span><input class="input" type="number" data-minutes min="0" max="59" value="${block.minutes%60}" required></label>
    <button class="tgs-text-btn" type="button" data-remove-block aria-label="Quitar bloque" ${raw(spentSeconds(block) > 0 ? 'disabled title="Conserva su progreso"' : '')}>×</button>
    ${raw(spentSeconds(block) ? '<small>Avance guardado: ' + esc(formatDuration(Math.floor(spentSeconds(block)/60))) + '</small>' : '')}
  </div>`;
  function readDuration(r) {
    return Number($('#editHours',r).value) * 60 + Number($('#editMinutes',r).value);
  }
  function syncBlocks(r) {
    if (!split) return;
    const old = new Map(blocks.map(b => [b.id,b]));
    blocks = $$('[data-block]', r).map((el,i) => ({
      id: el.dataset.block,
      title: $('[data-block-title]',el).value.trim() || 'Bloque '+ (i + 1),
      minutes: Number($('[data-hours]',el).value) * 60 + Number($('[data-minutes]',el).value),
      worked_sec: old.get(el.dataset.block)?.worked_sec || 0,
    }));
  }
  function drawBlocks(r) {
    $('#tgsSimpleDuration',r).hidden = split;
    $('#tgsSplitToggle',r).hidden = split;
    $('#tgsBlocksEditor',r).hidden = !split;
    if (split) $('#tgsBlocksList',r).innerHTML = blocks.map(blockInputs).join('');
  }
  sheet({
    title:'Editar tarea',
    body: html`<div class="tgs-edit">
      <div class="field"><label for="editTitle">Tarea</label><input class="input" id="editTitle" maxlength="500" value="${task.title}"></div>
      <div class="tgs-priority">
        <label><input id="editImportant" type="checkbox" ${raw(task.important?'checked':'')}> Importante</label>
        <label><input id="editUrgent" type="checkbox" ${raw(task.urgent?'checked':'')}> Urgente</label>
      </div>
      <div id="tgsSimpleDuration" class="tgs-duration">
        <span>Duración estimada</span>
        <div><label>Horas<input class="input" id="editHours" type="number" min="0" max="168" value="${Math.floor(baseDuration/60)}"></label><label>Minutos<input class="input" id="editMinutes" type="number" min="0" max="59" value="${baseDuration%60}"></label></div>
      </div>
      <button type="button" class="tgs-action tgs-secondary" id="tgsSplitToggle">Dividir en bloques</button>
      <div id="tgsBlocksEditor"><p class="sheetText">Divide el tiempo de esta tarea en partes. Cada bloque tiene su propia duración y progreso.</p>
        <div class="tgs-block-list" id="tgsBlocksList"></div><button type="button" class="tgs-action tgs-secondary" id="tgsAddBlock">＋ Otro bloque</button>
      </div>
    </div>`,
    onOpen: ({root:r}) => {
      drawBlocks(r);
      $('#tgsSplitToggle',r).addEventListener('click',()=>{
        const minutes = readDuration(r);
        if (!Number.isInteger(minutes) || minutes < 2 || minutes > MAX_DURATION_MIN) return toast('Elige una duración válida para dividir','err');
        const progressed = Math.ceil(spentSeconds(blocks[0])/60);
        const first = Math.max(1, progressed, Math.min(60, minutes-1));
        blocks = [{...blocks[0], title:'Bloque 1', minutes:first}, {id:crypto.randomUUID(), title:'Bloque 2', minutes:Math.max(1, minutes-first), worked_sec:0}];
        split = true; drawBlocks(r);
      });
      $('#tgsAddBlock',r).addEventListener('click',()=>{
        syncBlocks(r); blocks.push({id:crypto.randomUUID(), title:'Bloque '+(blocks.length+1), minutes:60, worked_sec:0}); drawBlocks(r);
      });
      $('#tgsBlocksList',r).addEventListener('click', e=>{
        const btn = e.target.closest('[data-remove-block]');
        if (!btn || btn.disabled) return;
        syncBlocks(r); const id = btn.closest('[data-block]').dataset.block;
        if (blocks.length <= 1) return toast('Conserva al menos un bloque','err');
        blocks=blocks.filter(b=>b.id!==id); drawBlocks(r);
      });
    },
    actions: [
      {label:'Archivar',variant:'danger',onClick:({close})=>{close();archivePrompt('tarea',async()=>{
        try { await updateTask(task.id,{archived_at:new Date().toISOString()}); paint(); toast('Tarea archivada'); }
        catch {toast('No se pudo archivar','err');}
      });}},
      {label:'Guardar',variant:'primary',onClick:async({close,root:r})=>{
        if (working) return;
        const title = $('#editTitle',r).value.trim();
        if (!title) return toast('Escribe el título','err');
        let minutes = 0;
        if (split) {
          if ($$('[data-hours], [data-minutes]', r).some(i => !i.checkValidity() || i.value === '')) return toast('Duraciones de bloque inválidas','err');
          syncBlocks(r);
          if (blocks.some(b=>!Number.isInteger(b.minutes)||b.minutes<1||b.minutes*60<spentSeconds(b))) return toast('Cada bloque debe tener un tiempo válido y conservar su avance','err');
          minutes = blocks.reduce((sum,b)=>sum+b.minutes,0);
        } else {
          if (!$('#editHours',r).checkValidity() || !$('#editMinutes',r).checkValidity() || $('#editHours',r).value === '' || $('#editMinutes',r).value === '') return toast('Duración inválida','err');
          minutes = readDuration(r);
          if (minutes * 60 < spentSeconds(blocks[0])) return toast('La duración no puede ser menor al avance ya guardado','err');
          blocks = [{...blocks[0], minutes}];
        }
        if (!Number.isInteger(minutes)||minutes<1||minutes>MAX_DURATION_MIN) return toast('Elige un tiempo entre 1 min y 7 días','err');
        working = true;
        try {
          const saved = await updateTask(task.id,{title, duration_min:minutes, urgent:$('#editUrgent',r).checked,important:$('#editImportant',r).checked,
            classified:true, focus_blocks:blocks});
          for (const b of saved.focus_blocks || []) dropSavedFocus(task.id,b.id,b.worked_sec);
          close(); paint(); toast('Tarea guardada');
        } catch {toast('No se pudo guardar','err');} finally {working=false;}
      }}
    ]
  });
}

function selectFocus(task) {
  const blocks = blocksFor(task), available = blocks.filter(b=>remainingSeconds(b)>0);
  if (!available.length) return toast('Ya cubriste la duración. Completa o edita la tarea.');
  if (blocks.length === 1 && Math.ceil(remainingSeconds(available[0])/60) <= 60) return beginFocus(task, available[0], remainingSeconds(available[0]));
  sheet({
    title:'Hacer tarea ahora',
    body:html`<p class="sheetText">${task.title}</p>
      <div class="field"><label for="focusBlock">Bloque a trabajar</label><select class="select" id="focusBlock">${raw(available.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.title)+' · '+esc(formatDuration(Math.ceil(remainingSeconds(b)/60)))+' pendientes</option>').join(''))}</select></div>
      <div class="field"><label for="focusContribution">Minutos que quieres aportar ahora</label><input class="input" id="focusContribution" type="number" min="1" max="${Math.ceil(remainingSeconds(available[0])/60)}" value="${Math.min(60, Math.ceil(remainingSeconds(available[0])/60))}"></div>
      <p class="sheetText">25 min de trabajo + 5 min de descanso. Se omite el último descanso al terminar el aporte.</p>`,
    onOpen:({root:r})=>{$('#focusBlock',r).addEventListener('change',()=>{
      const b=available.find(x=>x.id===$('#focusBlock',r).value); const mins=Math.ceil(remainingSeconds(b)/60);
      $('#focusContribution',r).max=String(mins); $('#focusContribution',r).value=String(Math.min(60,mins));
    });},
    actions:[{label:'Empezar',variant:'primary',onClick:({close,root:r})=>{
      const block=available.find(b=>b.id===$('#focusBlock',r).value); const input=$('#focusContribution',r);
      const minutes=Number(input.value);
      if (!block||!input.checkValidity()||!Number.isInteger(minutes)||minutes<1) return toast('Coloca un tiempo válido','err');
      close(); beginFocus(task,block,Math.min(minutes*60,remainingSeconds(block)));
    }}]
  });
}
const elapsedOf = (f, now = Date.now()) => f.offsetMs + (f.startedAt == null ? 0 : Math.max(0, now-f.startedAt));
function publishFocusProgress(f, {force=false}={}) {
  const p = pomodoroAt(f.plan,elapsedOf(f));
  const seconds = f.baseSec+p.workedSec;
  if (f.localSaved !== seconds) { rememberFocus(f.taskId,f.blockId,seconds); f.localSaved=seconds; }
  const now=Date.now();
  if (!force && now-f.lastFlush < 15000 && f.lastIndex===p.index) return f.saving || Promise.resolve();
  f.lastFlush=now; f.lastIndex=p.index;
  if (seconds<=f.lastSaved && !force) return f.saving || Promise.resolve();
  // Every request follows the previous one; never let an older checkpoint overwrite a newer one.
  f.saving=(f.saving||Promise.resolve()).catch(()=>{}).then(async()=>{
    const t=taskById(f.taskId)||f.task;
    const source=blocksFor(t);
    const blocks=source.map(b=>b.id===f.blockId?{...b,worked_sec:Math.max(spentSeconds(b),seconds)}:b);
    try {
      const updated=await updateTask(f.taskId,{focus_blocks:blocks,...(t.status==='done'?{}:{status:'doing'})});
      f.task=updated; f.lastSaved=Math.max(f.lastSaved,seconds);
      for (const b of blocks) dropSavedFocus(f.taskId,b.id,b.worked_sec);
      if (focus===f) $('#tgsFocusStatus', f.el).textContent='Progreso sincronizado';
    } catch {
      if (focus===f) $('#tgsFocusStatus', f.el).textContent='Sin conexión · avance guardado en este dispositivo';
    }
  });
  return f.saving;
}
function paintFocus(f) {
  if (focus!==f) return;
  const elapsed=elapsedOf(f), phase=pomodoroAt(f.plan,elapsed);
  const phaseName=phase.done?'¡Tiempo cumplido!':phase.kind==='work'?'ENFOQUE':'DESCANSO';
  f.el.dataset.phase=phase.kind;
  $('#tgsFocusPhase',f.el).textContent=phaseName;
  $('#tgsFocusClock',f.el).textContent=formatClock(phase.remainingMs);
  $('#tgsFocusStep',f.el).textContent=phase.done?'Aporte completado':('Pomodoro '+phase.workIndex+' de '+phase.workCount);
  $('#tgsFocusProgress',f.el).style.width=(100*phase.workedSec/f.targetSec)+'%';
  $('#tgsFocusWorked',f.el).textContent=formatDuration(Math.floor(phase.workedSec/60))+' / '+formatDuration(Math.ceil(f.targetSec/60))+' de enfoque';
  $('#tgsFocusPause',f.el).textContent=f.startedAt==null?'Reanudar':'Pausar';
  if (phase.done) {
    if (!f.finished) {
      f.finished=true; f.offsetMs=f.plan.reduce((s,p)=>s+p.ms,0); f.startedAt=null;
      clearInterval(f.interval);
      publishFocusProgress(f,{force:true});
    }
    $('#tgsFocusPause',f.el).hidden=true;
    $('#tgsFocusExit',f.el).textContent='Volver a tareas';
    if (blocksFor(taskById(f.taskId)||f.task).every(b=>remainingSeconds(b)===0)) $('#tgsFocusComplete',f.el).hidden=false;
  } else if (f.startedAt!==null) publishFocusProgress(f);
}
function beginFocus(task, block, targetSec) {
  if (focus || targetSec<=0) return;
  const el=document.createElement('div'); el.className='tgs-focus'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true');
  el.setAttribute('aria-label','Pomodoro de '+task.title);
  el.innerHTML=html`<div class="tgs-focus-content"><span class="tgs-focus-tag" id="tgsFocusPhase">ENFOQUE</span>
    <h2>${task.title}</h2><p>${block.title}</p><span id="tgsFocusStep">Pomodoro 1</span>
    <div class="tgs-focus-clock" id="tgsFocusClock">25:00</div>
    <div class="tgs-focus-meter"><i id="tgsFocusProgress"></i></div><span id="tgsFocusWorked"></span>
    <div class="tgs-focus-buttons"><button class="tgs-action" id="tgsFocusPause" type="button">Pausar</button><button class="tgs-action tgs-secondary" id="tgsFocusExit" type="button">Guardar avance y salir</button><button class="tgs-action" id="tgsFocusComplete" type="button" hidden>Completar tarea</button></div>
    <small id="tgsFocusStatus" role="status">Guardando tu avance…</small>
    </div>`;
  document.body.appendChild(el);
  const f={el,task,taskId:task.id,blockId:block.id,baseSec:spentSeconds(block),targetSec, plan:pomodoroPlan(targetSec),offsetMs:0,startedAt:Date.now(),lastFlush:0,lastIndex:-1,lastSaved:spentSeconds(block),finished:false,saving:null};
  focus=f;
  f.previousOverflow=document.body.style.overflow; document.body.style.overflow='hidden';
  f.pagehide=()=>{ rememberFocus(f.taskId,f.blockId,f.baseSec+pomodoroAt(f.plan,elapsedOf(f)).workedSec); };
  window.addEventListener('pagehide',f.pagehide);
  $('#tgsFocusPause',el).addEventListener('click',()=>{
    if (focus!==f||f.finished) return;
    if (f.startedAt!==null) {f.offsetMs=elapsedOf(f); f.startedAt=null;publishFocusProgress(f,{force:true});}
    else f.startedAt=Date.now();
    paintFocus(f);
  });
  $('#tgsFocusExit',el).addEventListener('click',()=>finishFocus(f));
  $('#tgsFocusComplete',el).addEventListener('click',async()=>{
    await finishFocus(f);
    const current=taskById(f.taskId)||f.task; if (current.status !== 'done') await toggleTask(current);
  });
  f.interval=setInterval(()=>paintFocus(f),200);
  paintFocus(f); $('#tgsFocusPause',el).focus();
}
async function finishFocus(f=focus) {
  if (!f || f.closing) return f?.saving;
  f.closing=true;
  f.offsetMs=elapsedOf(f);f.startedAt=null;
  clearInterval(f.interval);window.removeEventListener('pagehide',f.pagehide);
  if (focus===f) {
    focus=null;document.body.style.overflow=f.previousOverflow||'';f.el.remove();paint();
  }
  await publishFocusProgress(f,{force:true});
  if (!focus) paint();
}
export const isFocusRunning = () => !!focus;

async function addTask(form) {
  if (form.dataset.busy) return;
  const input=$('#tgsCaptureInput',form), title=input.value.trim();
  if (!title) return;
  form.dataset.busy='1'; $('button[type=submit]',form).disabled=true;
  try {
    const task=await Tasks.create({title, profile_id: perfilActivo()?.id || null, status:'todo', classified:false, urgent:false,important:false,duration_min:30});
    putTask(task); if (state.capture.trim()===title) state.capture=''; paint();
    $('#tgsCaptureInput',frame)?.focus();toast('Tarea añadida');
  } catch {toast('No se pudo guardar. Vuelve a intentar.','err');}
  finally {delete form.dataset.busy; $('button[type=submit]',form).disabled=false;}
}
async function saveNote(form) {
  if (form.dataset.busy) return;
  const id=state.noteId, key=id||'new', draft=noteDraft(id), title=$('#tgsNoteTitle',form).value.trim();
  if (!title) return toast('Ponle un título a la nota','err');
  form.dataset.busy='1';$('button[type=submit]',form).disabled=true;
  try {
    const patch={title,body:$('#tgsNoteBody',form).value};
    const saved=id?await Notes.update(id,patch):await Notes.create({...patch,profile_id:perfilActivo()?.id||null});
    putNote(saved);drafts.delete(key);saveDrafts();if(state.noteId===id)state.noteId=saved.id;paint();toast('Nota guardada');
  } catch {toast('No se pudo guardar. El borrador sigue aquí.','err');}
  finally{delete form.dataset.busy;$('button[type=submit]',form).disabled=false;}
}
function handleClick(e) {
  const button=e.target.closest('[data-act]');if(!button)return;
  const act=button.dataset.act;
  if(act==='show-done'){state.showDone=!state.showDone;paint();return;}
  if(act==='new-note'){state.noteId=null;paint();$('#tgsNoteTitle',frame)?.focus();return;}
  if(act==='open-note'){state.noteId=button.dataset.id;paint();return;}
  if(act==='delete-note'){
    const note=noteById(state.noteId);if(!note)return;
    return sheet({
      title:'Eliminar nota definitivamente',
      body:html`<p class="sheetText">¿Eliminar «${noteTitle(note)}»? Se borrarán el título, el contenido y cualquier borrador de esta nota. No se podrá recuperar.</p>`,
      actions:[
        {label:'Cancelar',onClick:({close})=>close()},
        {label:'Eliminar definitivamente',variant:'danger',onClick:async({close})=>{
          close();
          try{
            await Notes.remove(note.id);
            state.notes=state.notes.filter(n=>n.id!==note.id);
            drafts.delete(note.id);saveDrafts();
            if(state.noteId===note.id)state.noteId=null;
            remember();paint();toast('Nota eliminada');
          }catch{toast('No se pudo eliminar la nota','err');}
        }}
      ]
    });
  }
  if(act==='archive-note'){
    const note=noteById(state.noteId);if(!note)return;
    return archivePrompt('nota',async()=>{
      try{await Notes.update(note.id,{status:'done'});state.notes=state.notes.filter(n=>n.id!==note.id);drafts.delete(note.id);saveDrafts();state.noteId=null;remember();paint();toast('Nota archivada');}
      catch{toast('No se pudo archivar','err');}
    });
  }
  const task=taskById(button.closest('[data-task]')?.dataset.task);if(!task)return;
  if(act==='toggle')return toggleTask(task);
  if(act==='edit')return taskEdit(task);
  if(act==='focus')return selectFocus(task);
}

export async function render(container) {
  const gen=++renderGeneration;
  root=container;document.body.dataset.skin='taskgrid';
  state.section=/^#\/tareas\/(recordatorios|notas)(?:$|\?)/.test(location.hash)?'notes':'tasks';
  const cache=readCache(cacheKey(),{tasks:[],notes:[]});
  state.tasks=(cache.tasks||[]).filter(scoped);state.notes=(cache.notes||[]).filter(scoped).filter(n=>n.status!=='done');
  const cachedDrafts=readCache(draftKey(),{});for(const [id,draft] of Object.entries(cachedDrafts||{}))if(!drafts.has(id))drafts.set(id,draft);
  root.innerHTML=html`<section class="tg tgs">
    <nav class="tgs-nav" aria-label="Tareas y notas"><a href="${taskRoute}" data-section="tasks" aria-current="${state.section==='tasks'}">✓ Tareas</a><a href="${noteRoute}" data-section="notes" aria-current="${state.section==='notes'}">▤ Notas</a></nav>
    <main class="tgs-view"></main></section>`;
  frame=$('.tgs',root);paint();
  frame.addEventListener('click',handleClick);
  frame.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='tgsCapture')addTask(e.target);if(e.target.id==='tgsNoteEditor')saveNote(e.target);});
  frame.addEventListener('input',e=>{
    if(e.target.id==='tgsCaptureInput')state.capture=e.target.value;
    else if(e.target.id==='tgsNoteSearch'){state.noteSearch=e.target.value;paint();}
    else if(e.target.id==='tgsNoteTitle'||e.target.id==='tgsNoteBody'){
      const d=noteDraft(state.noteId);d.title=$('#tgsNoteTitle',frame).value;d.body=$('#tgsNoteBody',frame).value;d.dirty=true;saveDrafts();
      $('#tgsNoteStatus',frame).textContent='Cambios sin guardar';
    }
  });
  watch('tasks',['tasks','notes'],queueReload);
  await reload(gen);
}
export function destroy() {
  if(focus)finishFocus(focus);
  ++renderGeneration;clearTimeout(reloadTimer);unwatch('tasks');root=null;frame=null;delete document.body.dataset.skin;
}
