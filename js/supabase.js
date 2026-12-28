// AS SUITE — cliente único de Supabase + sesión real (Supabase Auth)
//
// Todo lo que hable con Supabase importa `sb` desde aquí. La base solo deja
// leer/escribir con una sesión de Auth de un dueño (ver docs/seguridad.md);
// la llave publicable de config.js es pública y por sí sola no abre nada.
import { SUPABASE_URL, SUPABASE_KEY, AUTH_STORAGE_KEY } from './config.js';

// Se intenta más de un CDN: si uno falla, la app sigue funcionando.
const CDNS = [
  'https://esm.sh/@supabase/supabase-js@2.45.4',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm',
  'https://unpkg.com/@supabase/supabase-js@2.45.4/dist/module/index.js',
];

async function loadCreateClient() {
  let lastError;
  for (const url of CDNS) {
    try {
      const mod = await import(/* @vite-ignore */ url);
      if (mod?.createClient) return mod.createClient;
    } catch (err) { lastError = err; }
  }
  throw lastError || new Error('No se pudo cargar la librería de datos');
}

// Exige el PIN una vez al migrar desde el acceso anterior.
try { localStorage.removeItem('assuite:auth'); } catch { /* storage unavailable */ }

const createClient = await loadCreateClient();

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: AUTH_STORAGE_KEY,
  },
  realtime: { params: { eventsPerSecond: 5 } },
});

/* ---------------- Auth ---------------- */

/** Sesión guardada en este dispositivo (no necesita red). null si no hay. */
export async function getAuthSession() {
  const { data } = await sb.auth.getSession();
  return data?.session || null;
}

export async function signInWithPin(pin) {
  const response = await fetch(SUPABASE_URL + '/functions/v1/as-suite-pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
    body: JSON.stringify({ pin }),
    cache: 'no-store',
  });
  if (!response.ok) {
    const err = new Error('PIN sign-in failed');
    err.code = response.status === 429 ? 'locked' : response.status === 401 || response.status === 400 ? 'invalid' : 'unavailable';
    throw err;
  }
  const { access_token, refresh_token } = await response.json();
  const { data, error } = await sb.auth.setSession({ access_token, refresh_token });
  if (error || !data?.session) throw new Error('No session');
  return data.session;
}
/** scope 'local' = este dispositivo; 'global' = todos los dispositivos. */
export async function signOut(scope = 'local') {
  const { error } = await sb.auth.signOut({ scope });
  if (error) throw error;
}
