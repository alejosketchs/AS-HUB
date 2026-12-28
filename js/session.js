// AS SUITE - one personal profile, authenticated and remembered by Supabase.
import { Finance } from './db.js';
import {
  getAuthSession, signIn, signOut, sendPasswordReset, setNewPassword, cameFromRecovery,
} from './supabase.js';
import { $, html, toast } from './ui.js';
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
    <p class="gateStep">Entrar</p>
    <h2 class="gateTitle">Inicia sesión</h2>
    <p class="gateHint" id="gateMsg">${msg || 'Entra una sola vez. Tu sesión queda recordada en este dispositivo.'}</p>
    <form id="gateLogin" class="gateForm" novalidate>
      <div class="field"><label for="gateEmail">CORREO</label>
        <input class="input" id="gateEmail" type="email" autocomplete="username" required></div>
      <div class="field"><label for="gatePass">CONTRASEÑA</label>
        <input class="input" id="gatePass" type="password" autocomplete="current-password" required></div>
      <button class="btn btn--primary btn--block" type="submit">ENTRAR</button>
      <button class="btn btn--sm gateKeySoft" type="button" data-act="reset">Olvidé mi contraseña</button>
    </form>`;
}

function pintarNuevaClave(box) {
  box.innerHTML = html`
    <p class="gateStep">Recuperar acceso</p>
    <h2 class="gateTitle">Nueva contraseña</h2>
    <p class="gateHint" id="gateMsg">Mínimo 10 caracteres. Que no la uses en otro sitio.</p>
    <form id="gateNewPass" class="gateForm" novalidate>
      <div class="field"><label for="gateNew">CONTRASEÑA NUEVA</label>
        <input class="input" id="gateNew" type="password" autocomplete="new-password" minlength="10" required></div>
      <button class="btn btn--primary btn--block" type="submit">GUARDAR</button>
    </form>`;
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
      if (act === 'reset') {
        const email = $('#gateEmail')?.value || '';
        if (!email.includes('@')) return mensaje('Escribe tu correo arriba y vuelve a tocar "Olvidé mi contraseña".');
        try { await sendPasswordReset(email); mensaje('Si el correo es correcto, te llegó un enlace para crear una contraseña nueva.'); }
        catch { mensaje('No se pudo enviar el correo. Intenta en unos minutos.'); }
        return;
      }
    });

    box.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        if (e.target.id === 'gateLogin') {
          const s = await signIn($('#gateEmail').value, $('#gatePass').value);
          user = s.user;
          box.innerHTML = '<p class="gateHint">Entrando…</p>';
          await trasCuenta();
        } else if (e.target.id === 'gateNewPass') {
          const nueva = $('#gateNew').value;
          if (nueva.length < 10) { mensaje('Usa al menos 10 caracteres.'); return; }
          await setNewPassword(nueva);
          toast('Contraseña actualizada');
          await trasCuenta();
        }
      } catch (err) {
        mensaje(/invalid login/i.test(err?.message || '')
          ? 'Correo o contraseña incorrectos.'
          : /pwned|leaked|weak/i.test(err?.message || '')
            ? 'Esa contraseña aparece en filtraciones públicas. Usa otra.'
            : 'No se pudo completar. Revisa tu conexión e intenta otra vez.');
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
      if (cameFromRecovery) return pintarNuevaClave(box);
      await trasCuenta();
    })();
  });
}
