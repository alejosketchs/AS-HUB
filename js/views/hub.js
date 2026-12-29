// AS HOME – tablero de metas personal, sin consultas de tareas ni finanzas.
import { $, html, raw, todayISO, buildDate } from '../ui.js';
import { APP_VERSION, BUILD_DATE } from '../config.js';
import { dailyQuote } from '../daily-motivation.js';

const MOODBOARD = 'MOODBOARD_2027_METAS_2026-12-28.webp';
const PRIVATE_BUCKET = 'as-home-private';
const PRIVATE_OBJECT = 'alejo/' + MOODBOARD;
let boardURL = null;
let generation = 0;
const isLocalPreview = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export function destroy() {
  ++generation;
  if (boardURL) { URL.revokeObjectURL(boardURL); boardURL=null; }
}
async function loadBoard(root, thisGeneration) {
  const image = root.querySelector('#visionBoardImage'), status = root.querySelector('#visionBoardStatus');
  const link = root.querySelector('#visionBoardOpen');
  const show = url => {
    if (thisGeneration !== generation || !image?.isConnected) return;
    image.addEventListener('load', () => {
      if (thisGeneration !== generation) return;
      status.hidden=true; image.hidden=false; link.href=url; link.hidden=false;
    }, { once:true });
    image.addEventListener('error', () => {
      if (thisGeneration !== generation) return;
      status.textContent='No se pudo cargar el moodboard. Vuelve a abrir Inicio.';
    }, { once:true });
    image.src=url;
  };
  try {
    if (isLocalPreview()) {
      show('/.local-assets/' + MOODBOARD);
      return;
    }
    // Never put this personal image in the public static bundle or a public bucket.
    const { sb } = await import('../supabase.js');
    const { data, error } = await sb.storage.from(PRIVATE_BUCKET).download(PRIVATE_OBJECT);
    if (thisGeneration !== generation || !image?.isConnected) return;
    if (error || !data || !data.type.startsWith('image/')) throw error || new Error('Invalid image');
    boardURL=URL.createObjectURL(data); show(boardURL);
  } catch {
    if (thisGeneration === generation && status?.isConnected) status.textContent='Moodboard privado no disponible. Revisa tu conexión e inténtalo de nuevo.';
  }
}
function dailyMarkup() {
  const quote = dailyQuote(todayISO());
  return html`
    <aside class="visionDaily" aria-label="Reflexión del día">
      <div class="visionDailyHead"><span class="visionDailyBadge">✦ REFLEXIÓN DEL DÍA</span><span>${quote.theme.toUpperCase()}</span></div>
      <blockquote>“${quote.quote}”</blockquote>
      <small>Reflexión original · Inspirada en temas del Seminario Phoenix</small>
    </aside>`;
}
export async function render(root) {
  destroy();
  const thisGeneration = generation;
  root.innerHTML = html`
    <section class="view visionHome">
      ${raw(dailyMarkup())}
      <header class="visionHeader">
        <div class="visionTitleGroup">
          <span class="visionKicker">NORTE PERSONAL /</span>
          <h1>MIS METAS <em>2027.</em></h1>
        </div>
        <p>Construir la vida que quiero, un día a la vez.</p>
      </header>
      <figure class="visionBoard" aria-label="Moodboard personal de metas 2027">
        <div id="visionBoardStatus" role="status" class="visionBoardStatus">Cargando tu moodboard…</div>
        <a id="visionBoardOpen" class="visionBoardOpen" target="_blank" rel="noopener noreferrer" aria-label="Abrir moodboard completo" hidden>
          <img id="visionBoardImage" alt="Moodboard personal de metas 2027" width="3300" height="2400" decoding="async" hidden>
        </a>
      </figure>
      <section class="visionActions" aria-label="Ir a la acción">
        <a href="#/tareas" class="visionAction visionAction--tasks">
          <span class="visionActionIcon" aria-hidden="true">✓</span>
          <span><small>HACERLO REALIDAD</small><b>Tareas</b></span>
          <span aria-hidden="true" class="visionArrow">↗</span>
        </a>
        <a href="#/finanzas" class="visionAction visionAction--finance">
          <span class="visionActionIcon" aria-hidden="true">$</span>
          <span><small>GESTIONAR MIS RECURSOS</small><b>Finanzas</b></span>
          <span aria-hidden="true" class="visionArrow">↗</span>
        </a>
        <a href="#/habitos" class="visionAction visionAction--habits">
          <span class="visionActionIcon" aria-hidden="true">✦</span>
          <span><small>UN DÍA A LA VEZ</small><b>Hábitos</b></span>
          <span aria-hidden="true" class="visionArrow">↗</span>
        </a>
      </section>
      <footer class="hubFoot visionFoot">
        <b>AS HOME · PERSONAL</b>
        <div class="hubFootMeta">
          <span>versión <b>${APP_VERSION}</b></span>
          <span>actualizado <b id="hubBuild">${BUILD_DATE}</b></span>
        </div>
      </footer>
    </section>`;
  loadBoard(root, thisGeneration);
  buildDate(BUILD_DATE).then((date) => {
    const element = $('#hubBuild', root);
    if (element) element.textContent = date;
  });
}
