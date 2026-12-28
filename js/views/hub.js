// AS HUB – tablero de metas personal, sin consultas de tareas ni finanzas.
import { $, html, raw, todayISO, buildDate } from '../ui.js';
import { APP_VERSION, BUILD_DATE } from '../config.js';
import { dailyQuote } from '../daily-motivation.js';

const GOALS = [
  {
    "id": "comic",
    "label": "OFICIO CREATIVO",
    "title": "Hacer cómics",
    "desc": "Crear y avanzar todos los días en mi proyecto personal.",
    "color": "cream",
    "wide": true,
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"8\" y=\"11\" width=\"84\" height=\"58\" rx=\"2\" fill=\"var(--art-paper)\"/><path d=\"M50 11v58M9 38l41-7M51 46l40-11M29 12l3 20M71 47l-2 21\"/><path d=\"M14 54l15-14 13 10-10 9-4 5-3-5Z\" fill=\"var(--art-pop)\"/><path d=\"M60 17h23v12H71l-6 6v-6h-5z\" fill=\"var(--art-pop)\"/><path d=\"M59 54l9-5m9 8 9-6M15 22l6-5m-3 11 11-8\"/><path d=\"M56 8l3-5m5 7 5-3M92 37l5-2\" stroke-width=\"2\"/></svg>"
  },
  {
    "id": "strength",
    "label": "CUERPO FUERTE",
    "title": "Entrenar a diario",
    "desc": "Más fuerza, constancia y energía.",
    "color": "lime",
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M11 32h12v16H11zm66 0h12v16H77z\" fill=\"var(--art-paper)\"/><rect x=\"22\" y=\"21\" width=\"13\" height=\"38\" rx=\"3\" fill=\"var(--art-pop)\"/><rect x=\"65\" y=\"21\" width=\"13\" height=\"38\" rx=\"3\" fill=\"var(--art-pop)\"/><path d=\"M35 35h30v10H35z\" fill=\"var(--art-paper)\"/><path d=\"M42 13l8-5-3 10 10-2M17 66l7 5m57-5-7 5\" stroke-width=\"2.3\"/></svg>"
  },
  {
    "id": "food",
    "label": "CUIDARME",
    "title": "Comer saludable",
    "desc": "Ensaladas, verduras y comida real.",
    "color": "mint",
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><ellipse cx=\"50\" cy=\"43\" rx=\"31\" ry=\"26\" fill=\"var(--art-paper)\"/><ellipse cx=\"50\" cy=\"43\" rx=\"22\" ry=\"18\"/><path d=\"M38 40c-10-17 15-22 13-3 11-17 24-2 11 7 8 12-10 17-13 6-11 16-23 1-11-10Z\" fill=\"var(--art-pop)\"/><path d=\"M45 37l4 13 8-8M49 50l-10-4M12 20v40m-5-40v12c0 9 10 9 10 0V20m73 1c-10 9-10 19 0 19v20\" stroke-width=\"2.5\"/><circle cx=\"61\" cy=\"48\" r=\"3\" fill=\"#ef6b68\"/><circle cx=\"40\" cy=\"44\" r=\"3\" fill=\"#ef6b68\"/></svg>"
  },
  {
    "id": "income",
    "label": "INGRESOS",
    "title": "$5 MILLONES",
    "desc": "Ganar cinco millones de pesos colombianos al mes.",
    "color": "gold",
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"14\" y=\"19\" width=\"72\" height=\"42\" rx=\"2\" fill=\"var(--art-paper)\"/><path d=\"M18 25c6 0 8-2 8-3m48 0c0 3 2 5 7 5M18 55c5 0 8 3 8 4m48 0c0-4 2-6 7-6\"/><circle cx=\"50\" cy=\"40\" r=\"13\" fill=\"var(--art-pop)\"/><path d=\"M54 32h-6c-6 0-6 7 0 7h4c6 0 6 8 0 8h-6m4-17v20\"/><path d=\"M14 66h72M11 70h78\" stroke-width=\"2.2\"/></svg>"
  },
  {
    "id": "piano",
    "label": "MÚSICA",
    "title": "Practicar piano",
    "desc": "Tocar un poco cada día y mejorar mi técnica.",
    "color": "lilac",
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"9\" y=\"18\" width=\"82\" height=\"46\" rx=\"3\" fill=\"var(--art-paper)\"/><path d=\"M10 29h80M22 29v35M34 29v35M46 29v35M58 29v35M70 29v35M82 29v35\"/><path d=\"M19 29h7v22h-7zm12 0h7v22h-7zm24 0h7v22h-7zm12 0h7v22h-7zm12 0h7v22h-7z\" fill=\"currentColor\" stroke-width=\"1\"/><path d=\"M23 9v9m21-13v13M62 6l-3 12m27-7-8 7\" stroke-width=\"2\"/></svg>"
  },
  {
    "id": "music",
    "label": "EXPRESIÓN",
    "title": "Componer canciones",
    "desc": "Crear música nueva constantemente.",
    "color": "peach",
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M22 15v51m12-51v51m12-51v51m12-51v51m12-51v51\" stroke-width=\"1.3\" opacity=\".28\"/><path d=\"M15 27h72m-72 8h72m-72 8h72m-72 8h72m-72 8h72\" stroke-width=\"1.4\" opacity=\".5\"/><path d=\"M43 57V22l33-8v34M43 30l33-8\" stroke-width=\"4\"/><ellipse cx=\"36\" cy=\"58\" rx=\"8\" ry=\"6\" transform=\"rotate(-12 36 58)\" fill=\"var(--art-pop)\"/><ellipse cx=\"69\" cy=\"49\" rx=\"8\" ry=\"6\" transform=\"rotate(-12 69 49)\" fill=\"var(--art-pop)\"/><path d=\"M12 15l6 5m60 40 10 4M84 15l5-5\" stroke-width=\"2.2\"/></svg>"
  },
  {
    "id": "reader",
    "label": "MENTE CURIOSA",
    "title": "Leer y estudiar",
    "desc": "Aprender todos los días y cultivar mi inteligencia.",
    "color": "blue",
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M50 22c-13-12-29-11-39-6v48c12-5 26-4 39 7 13-11 27-12 39-7V16c-10-5-26-6-39 6Z\" fill=\"var(--art-paper)\"/><path d=\"M50 22v49M18 25c7-3 17-1 24 4m-24 5c7-3 17-1 24 4m-24 5c7-3 17-1 24 4m-24 5c7-3 17-1 24 4m16-27c7-5 17-7 24-4m-24 13c7-5 17-7 24-4m-24 13c7-5 17-7 24-4m-24 13c7-5 17-7 24-4\" stroke-width=\"1.8\"/><path d=\"M72 12v38l-5-4-5 4V14\" fill=\"var(--art-pop)\"/></svg>"
  },
  {
    "id": "people",
    "label": "MIS VÍNCULOS",
    "title": "Tiempo con quienes amo",
    "desc": "Compartir experiencias y estar realmente presente.",
    "color": "pink",
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"27\" cy=\"32\" r=\"12\" fill=\"var(--art-paper)\"/><circle cx=\"73\" cy=\"32\" r=\"12\" fill=\"var(--art-paper)\"/><path d=\"M8 64c0-13 8-20 19-20s19 7 19 20zm46 0c0-13 8-20 19-20s19 7 19 20z\" fill=\"var(--art-pop)\"/><path d=\"M50 39C29 26 50 13 50 25c0-12 21-1 0 14z\" fill=\"#ef6b68\"/><path d=\"M50 11V6m-15 9-4-5m34 5 4-5\" stroke-width=\"2\"/></svg>"
  },
  {
    "id": "flight",
    "label": "LIBERTAD",
    "title": "Volar en parapente",
    "desc": "Obtener mi licencia y disfrutar el vuelo.",
    "color": "blue",
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 53l21-23 15 17 15-12 28 28H5Z\" fill=\"var(--art-pop)\"/><path d=\"M12 53l14-17 8 10-8-6-5 7z\" fill=\"var(--art-paper)\"/><path d=\"M33 17Q63-5 93 17Q63 9 33 17Z\" fill=\"var(--art-paper)\"/><path d=\"M33 17l29 23m31-23L62 40m-14-26 14 26m15-26-15 26\" stroke-width=\"1.7\"/><circle cx=\"63\" cy=\"43\" r=\"4\" fill=\"currentColor\"/><path d=\"M63 47l-1 10 9 6m-9-6-7 6m7-14-6-7\" stroke-width=\"3\"/><path d=\"M4 69h92M7 12h12m-9 5h7\" stroke-width=\"2\"/></svg>"
  },
  {
    "id": "shop",
    "label": "VIVIR DE MI ARTE",
    "title": "Llevar mis cómics al mundo",
    "desc": "Vender cómics y productos de mi arte en Comic Con y otros espacios.",
    "color": "lime",
    "wide": true,
    "art": "<svg viewBox=\"0 0 100 80\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M10 34h80v35H10z\" fill=\"var(--art-paper)\"/><path d=\"M7 34l9-17h68l9 17zm0 0v8c0 6 14 6 14 0v-8m0 8c0 6 15 6 15 0v-8m0 8c0 6 15 6 15 0v-8m0 8c0 6 14 6 14 0v-8m0 8c0 6 14 6 14 0v-8m0 8c0 6 14 6 14 0v-8\" fill=\"var(--art-pop)\"/><path d=\"M23 55h9v14h-9zm14-4h9v18h-9zm14 6h8v12h-8zm15-5h11v17H66z\" fill=\"#f0ad83\"/><path d=\"M24 17l-3 17m16-17-1 17m15-17v17m14-17 1 17m13-17 1 17M7 73h86\" stroke-width=\"2\"/></svg>"
  }
];
// Imágenes de referencias públicas de Pinterest (tablero original no accesible).
// Se enlazan a sus fuentes: no contienen ni envían información de la cuenta.
const GOAL_PHOTOS = {
  "comic": {
    "image": "https://i.pinimg.com/originals/08/d0/77/08d0772d15fa184fd1d6ba3dfa1960cd.jpg",
    "source": "https://www.pinterest.com/pin/art-desk-in-2024--16677461114481952/",
    "alt": "Mesa de ilustración con cuadernos y dibujos de personajes",
    "caption": "Cómics todos los días",
    "position": "50% 55%"
  },
  "strength": {
    "image": "https://i.pinimg.com/736x/44/35/01/443501a6aa852ca161ae613b42526f4c.jpg",
    "source": "https://www.pinterest.com/pin/lifts--374080312816549685/",
    "alt": "Mancuernas y zapatillas en el gimnasio",
    "caption": "Entrenar a diario",
    "position": "50% 50%"
  },
  "food": {
    "image": "https://i.pinimg.com/736x/ee/dc/95/eedc954524de206ac1194b9fcfaea29e.jpg",
    "source": "https://www.pinterest.com/pin/2181499815662525/",
    "alt": "Platos coloridos de comida saludable con verduras, ensaladas y proteína",
    "caption": "Comer saludable",
    "position": "50% 50%"
  },
  "income": {
    "image": "https://i.pinimg.com/originals/00/e0/14/00e01406312fbabd82b2ecaf34226988.jpg",
    "source": "https://co.pinterest.com/pin/5770305766878326/",
    "alt": "Billetes de pesos colombianos",
    "caption": "$5 millones COP al mes",
    "position": "50% 49%"
  },
  "piano": {
    "image": "https://i.pinimg.com/736x/b8/7c/c4/b87cc4ff7dbd38fd59b71de66b331c71.jpg",
    "source": "https://www.pinterest.com/pin/343258802868381339/",
    "alt": "Teclado de piano acústico junto a partituras y un libro",
    "caption": "Piano todos los días",
    "position": "50% 33%"
  },
  "music": {
    "image": "https://i.pinimg.com/originals/dc/27/61/dc27616bf2ca473811877606a242b22f.jpg",
    "source": "https://www.pinterest.com/pin/242561129981254668/",
    "alt": "Estudio equipado con teclado, monitores y equipo para componer música",
    "caption": "Componer canciones",
    "position": "50% 50%"
  },
  "reader": {
    "image": "https://i.pinimg.com/736x/6f/ab/42/6fab42b2dd2ea44e6d70cf19625b337f.jpg",
    "source": "https://www.pinterest.com/pin/933722935220775289/",
    "alt": "Libros abiertos y anotados con marcadores de color",
    "caption": "Leer y estudiar",
    "position": "50% 44%"
  },
  "people": {
    "image": "https://i.pinimg.com/originals/24/c1/04/24c10462fde13734fb946d5a129b435c.jpg",
    "source": "https://www.pinterest.com/rg6414/picnic-w-bffs/",
    "alt": "Amigas compartiendo frutas durante un picnic al aire libre",
    "caption": "Tiempo con quienes amo",
    "position": "50% 45%"
  },
  "flight": {
    "image": "https://i.pinimg.com/474x/3f/a2/cf/3fa2cfb61f2b588fa8a2ad8b472a0ece.jpg",
    "source": "https://www.pinterest.com/ideas/parachute-aesthetic/941063335888/",
    "alt": "Parapentes de colores sobre una costa montañosa",
    "caption": "Licencia de parapente",
    "position": "50% 40%"
  },
  "shop": {
    "image": "https://i.pinimg.com/originals/83/cd/ad/83cdad0cdfb40d8744540ce5521a5954.jpg",
    "source": "https://www.pinterest.com/pin/artist-alley-display-mollsiewallsie-mollsiewallsie--13088655159719983/",
    "alt": "Puesto de Artist Alley con ilustraciones, stickers, pines y merchandising",
    "caption": "Vivir de mi arte · Comic Con",
    "position": "50% 55%"
  }
};
function goalCard(goal) {
  const photo = GOAL_PHOTOS[goal.id];
  return html`
    <figure class="visionCard visionCard--${goal.color}" data-goal="${goal.id}" aria-label="${goal.title}: ${goal.desc}">
      <div class="visionArt">${raw(goal.art)}</div>
      <img class="visionPhotoImg" src="${photo.image}" alt="${photo.alt}" style="object-position:${photo.position}" decoding="async" loading="lazy" referrerpolicy="no-referrer">
      <figcaption class="visionCaption">${photo.caption}</figcaption>
      <a class="visionSource" href="${photo.source}" target="_blank" rel="noopener noreferrer" aria-label="Ver fuente de la imagen: ${photo.caption}" title="Ver referencia en Pinterest">↗</a>
    </figure>`;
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
      <div class="visionGrid" aria-label="Visualizador de metas 2027">
        ${raw(GOALS.map(goalCard).join(''))}
      </div>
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
      </section>
      <footer class="hubFoot visionFoot">
        <b>AS SUITE · PERSONAL</b>
        <div class="hubFootMeta">
          <span>versión <b>${APP_VERSION}</b></span>
          <span>actualizado <b id="hubBuild">${BUILD_DATE}</b></span>
        </div>
      </footer>
    </section>`;
  // Si una CDN deja de responder o no hay red, se conserva la ilustración local.
  root.querySelectorAll?.('.visionPhotoImg').forEach(img => {
    const show = () => { if (img.naturalWidth > 0) img.classList.add('is-ready'); };
    if (img.complete) show();
    else img.addEventListener('load', show, { once: true });
  });
  buildDate(BUILD_DATE).then((date) => {
    const element = $('#hubBuild', root);
    if (element) element.textContent = date;
  });
}
