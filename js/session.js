// AS SUITE - one personal profile, authenticated and remembered by Supabase.
import { Finance } from './db.js';
import {
  getAuthSession, signInWithPin, signOut,
} from './supabase.js';
import { $, html } from './ui.js';
import { PERSONAL_PROFILE_ID } from './config.js';

const PERFIL_CACHE = 'assuite:personal-profile';
let actual = null;
const leerPerfilCache = (user) => {
  try {
    const c = JSON.parse(localStorage.getItem(PERFIL_CACHE) || 'null');
    return c?.userId === user?.id && c?.profile?.id === PERSONAL_PROFILE_ID ? c.profile : null;
  } catch { return null; }
};
const guardarPerfilCache = (user, profile) => {
  try {
    const { pin_hash, ...safeProfile } = profile;
    localStorage.setItem(PERFIL_CACHE, JSON.stringify({ userId: user.id, profile: safeProfile }));
    localStorage.removeItem('assuite:perfil');
    localStorage.removeItem('assuite:pinlock');
    localStorage.removeItem('ashub:cache:fin:manuela');
    localStorage.removeItem('ashub:cache:tgModule:manuela');
  } catch { /* storage unavailable */ }
};

export const sesion = () => actual;
export const perfilActivo = () => actual?.profile || null;
export function actualizarPerfilActivo(patch) {
  if (!actual?.profile) return null;
  actual.profile = { ...actual.profile, ...patch };
  guardarPerfilCache(actual.user, actual.profile);
  return actual.profile;
}
export async function cerrarSesion({ todos = false } = {}) {
  try {
    localStorage.removeItem(PERFIL_CACHE);
    localStorage.removeItem('assuite:perfil');
    localStorage.removeItem('assuite:pinlock');
  } catch { /* noop */ }
  await signOut(todos ? 'global' : 'local');
  actual = null;
}

function pintarLogin(box, msg = '') {
  box.innerHTML = html`
    <p class="gateStep">AS SUITE</p>
    <h2 class="gateTitle">Hola, Alejo</h2>
    <p class="gateHint" id="gateMsg">${msg || 'Ingresa tu PIN de 4 dígitos.'}</p>
    <form id="gatePinLogin" class="gateForm" novalidate>
      <div class="field"><label for="gatePin">PIN</label>
        <input class="input" id="gatePin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required></div>
      <button class="btn btn--primary btn--block" type="submit">ENTRAR</button>
    </form>`;
  $('#gatePin')?.focus();
}
const mensaje = (texto) => { const m = $('#gateMsg'); if (m) m.textContent = texto; };

/**
 * Muestra la pantalla de entrada y resuelve cuando hay sesión de cuenta
 * con el unico perfil personal. Devuelve { user, profile }.
 */
export function requireSession() {
  return new Promise((resolve) => {
    const gate = $('#gate');
    const box = $('#gateBox');
    let user = null;

    const terminar = (profile) => {
      actual = { user, profile };
      guardarPerfilCache(user, profile);
      gate.classList.add('hide');
      resolve(actual);
    };

    const trasCuenta = async () => {
      if (!user?.id) return pintarLogin(box);
      let perfiles;
      try { perfiles = await Finance.profiles(); }
      catch {
        const cache = !navigator.onLine && leerPerfilCache(user);
        if (cache) return terminar(cache);
        box.innerHTML = html`<p class="gateHint">No se pudo cargar tu perfil. Revisa la conexión y recarga.</p>`;
        return;
      }
      const profile = perfiles.find((p) => p.id === PERSONAL_PROFILE_ID);
      if (!profile) {
        box.innerHTML = html`<p class="gateHint">Esta cuenta no tiene acceso a tu perfil.</p>
          <button class="btn btn--sm gateKeySoft" type="button" data-act="logout">Cerrar sesión</button>`;
        return;
      }
      return terminar(profile);
    };

    box.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'logout') { await cerrarSesion(); return pintarLogin(box); }
    });

    box.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        if (e.target.id !== 'gatePinLogin') return;
        const input = $('#gatePin');
        const pin = input.value;
        if (!/^\d{4}$/.test(pin)) { mensaje('Escribe los 4 dígitos.'); return; }
        const s = await signInWithPin(pin);
        input.value = '';
        user = s.user;
        box.innerHTML = '<p class="gateHint">Entrando.</p>';
        await trasCuenta();
      } catch (err) {
        mensaje(err?.code === 'locked'
          ? 'Demasiados intentos. Espera antes de volver a probar.'
          : err?.code === 'invalid'
            ? 'PIN incorrecto.'
            : 'No se pudo conectar. Intenta nuevamente en unos minutos.');
      } finally {
        btn.disabled = false;
      }
    });

    (async () => {
      gate.classList.remove('hide');
      box.innerHTML = '<p class="gateHint">Conectando…</p>';

      const cuenta = await getAuthSession();
      if (!cuenta) {
        if (!navigator.onLine) {
          box.innerHTML = html`<p class="gateHint">Sin conexión. Conéctate una vez para entrar.</p>`;
          return;
        }
        return pintarLogin(box);
      }
      user = cuenta.user;
      await trasCuenta();
    })();
  });
}
