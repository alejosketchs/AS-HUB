// AS HUB — AS FINANZAS (copiloto financiero)
import { Finance, sb, watch, unwatch, readCache, writeCache } from '../db.js';
import {
  $, $$, html, raw, esc, money, num, toast, sheet, confirmSheet,
  todayISO, addDays, monthRange, pct, dayOf,
} from '../ui.js';
import { TZ, ACCENTS, APP_VERSION } from '../config.js';
import { perfilActivo, cerrarSesion } from '../session.js';
import { bindCOPInput, formatCOPInput, parseCOP } from '../cop-input.js';
import { batchSkipReasons } from '../bancolombia-text.js';
import { alertWindow, AMOUNT_SRC, parseBancolombiaAlert, parseCOPAmount } from '../../supabase/functions/bancolombia-ingest/parser.js';
import { findAutomaticTwins, findDuplicatePairs } from '../tx-dupes.js';
import {
  withoutIgnored, totals as calcTotals,
  isIncome, isExpense, isSaving, isWithdrawal, isReimbursable, isRealExpense, isVarTx,
} from '../finance-totals.js';

/* ============================ constantes ============================ */
const TABS = [
  { id: 'estado', label: 'Estado financiero' },
  { id: 'movimientos', label: 'Movimientos' },
  { id: 'presupuesto', label: 'Presupuesto' },
  { id: 'ahorros', label: 'Ahorros' },
  { id: 'categorias', label: 'Categorías' },
  { id: 'deudas', label: 'Deudas' },
  { id: 'estadisticas', label: 'Estadísticas' },
];

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
  'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS_CORTOS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];

const KINDS = {
  fixed: { label: 'Gastos fijos', emoji: '📌', line: '📌' },
  variable: { label: 'Gastos variables', emoji: '🎲', line: '🔁' },
  saving: { label: 'Ahorro', emoji: '🐖', line: '🐖' },
  income: { label: 'Ingresos', emoji: '💰', line: '💰' },
};

const TX_LABEL = {
  income: 'Ingreso', expense: 'Gasto', saving: 'Ahorro', withdrawal: 'Retiro de ahorro',
};

/* Grupos del presupuesto semanal: cada categoría es independiente, el grupo
   solo ordena visualmente. */
const GROUPS = {
  need: { label: 'Necesidades', hint: 'Mercado, gasolina, transporte' },
  life: { label: 'Vida / disfrute', hint: 'Comidas por fuera, ocio, mecato' },
};

/* Semáforo por porcentaje utilizado. */
const SEMAFORO = [
  { max: 70, key: 'ok', dot: '🟢', text: 'Vas bien' },
  { max: 90, key: 'warn', dot: '🟡', text: 'Te estás acercando al límite' },
  { max: 100, key: 'hot', dot: '🟠', text: 'Casi agotaste el presupuesto' },
  { max: Infinity, key: 'over', dot: '🔴', text: 'Presupuesto agotado o excedido' },
];
const semaforo = (p) => SEMAFORO.find((s) => p < s.max);

const SLICE_COLORS = ['#e8348f', '#4a7fe0', '#a8e050', '#ffb347', '#7b5fe0',
  '#26c6a0', '#ff6b6b', '#8bd8ff', '#d5b8ff', '#b0b0a8'];

/* Palabras que delatan un gasto hormiga cuando no está en la subcategoría de mecato. */
const HORMIGA_RE = /caf[eé]|snack|antojo|mecato|golosina|dulce|helado|postre|chocolat/;

/* ============================ estado ============================ */
let root;
let state = {
  tab: 'movimientos',
  showIgnored: false,
  profileId: '',
  year: 0, month: 0,
  weekOffset: 0,
  profiles: [], cats: [], subs: [], tx: [], budgets: [], goals: [], debts: [],
  cardProfiles: [], inboxPending: [], merchantRules: [], changeReqs: [],
  loaded: false, snapshot: null, cashOverride: null,
};

/* ============================ utilidades ============================ */
// fragmento anidado: ya viene escapado por html(), no se debe volver a escapar
const H = (strings, ...values) => raw(html(strings, ...values));

const n = (v) => Number(v) || 0;
function asBool(v) {
  if (v === true || v === 1) return true;
  if (typeof v === 'string') return ['true', '1', 'si', 'sí', 'yes'].includes(v.trim().toLowerCase());
  return false;
}
const amt = (x) => n(x.amount);
const dateAt = (iso) => new Date(iso + 'T12:00:00');
const dayNum = (iso) => Number(iso.slice(8, 10));
const diffDays = (a, b) => Math.round((dateAt(b) - dateAt(a)) / 864e5);
const norm = (s) => String(s || '').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

function timeOf(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('es-CO', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
}

function fmtLongDay(iso) {
  const d = dateAt(iso);
  return `${d.getDate()} de ${MES_CORTO[d.getMonth()]}`;
}

/** Lunes de la semana que contiene la fecha dada. */
function weekStart(iso) {
  const d = dateAt(iso);
  return addDays(iso, -((d.getDay() + 6) % 7));
}

function weekRange(offset = 0) {
  const start = addDays(weekStart(todayISO()), 7 * offset);
  return { start, end: addDays(start, 6) };
}

function fmtWeek({ start, end }) {
  const a = dateAt(start); const b = dateAt(end);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MESES[a.getMonth()].toLowerCase()}`;
  return `${a.getDate()} ${MES_CORTO[a.getMonth()]} – ${b.getDate()} ${MES_CORTO[b.getMonth()]}`;
}

const profile = () => state.profiles.find((p) => p.id === state.profileId) || state.profiles[0] || null;
const catById = (id) => state.cats.find((c) => c.id === id) || null;
const subById = (id) => state.subs.find((s) => s.id === id) || null;
const goalById = (id) => state.goals.find((g) => g.id === id) || null;

function range() {
  return monthRange(state.year, state.month);
}

function txBetween(from, to) {
  return state.tx.filter((t) => t.transaction_date >= from && t.transaction_date <= to);
}

function monthTx() {
  const { from, to } = range();
  return txBetween(from, to);
}

const sumBy = (list, f) => list.reduce((acc, x) => acc + n(f(x)), 0);

/** Descripciones ya usadas, de la más frecuente a la menos, para autocompletar. */
function descHistory() {
  const seen = new Map();
  state.tx.forEach((t) => {
    const d = (t.description || '').trim();
    if (!d) return;
    seen.set(d, (seen.get(d) || 0) + 1);
  });
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([d]) => d).slice(0, 40);
}

/** Quiénes han reembolsado antes, para autocompletar. */
function payerHistory() {
  return [...new Set(state.tx.map((t) => (t.reimburse_by || '').trim()).filter(Boolean))];
}

/* ============================ motor de cálculo ============================
   Conceptos que nunca se mezclan:
   - gasto real: reduce el patrimonio (excluye reembolsables)
   - ahorro: sigue siendo mío, solo cambia de lugar (no es gasto)
   - reembolsable: salió de la cuenta pero vuelve (cuenta en saldo, no en presupuesto)
   - saldo: dinero en la cuenta ahora mismo
   - dinero libre: saldo menos obligaciones, presupuesto protegido y deudas
   - ignorado: se ve en la lista, pero no cuenta en ninguna suma (finance-totals.js) */
const refundCatId = () => state.cats.find((c) => c.slug === 'refund')?.id || null;
const isRefund = (t) => isIncome(t) && !!refundCatId() && t.category_id === refundCatId();
const totals = (list) => calcTotals(list, { refundCatId: refundCatId() });

/** Saldo disponible: saldo inicial más todo lo que entró menos todo lo que salió. */
function liquidityAtCutoff() {
  return state.snapshot ? sumBy((state.snapshot.assets||[]).filter(a=>a.type==='liquid'),amt) : null;
}
function balanceDate() { return state.cashOverride?.asOf || state.snapshot?.cutoff || ''; }
function saldo() {
  if(state.cashOverride?.amount != null && Number.isFinite(Number(state.cashOverride.amount))) return n(state.cashOverride.amount);
  const confirmed=liquidityAtCutoff();
  if(confirmed!==null)return confirmed;
  const t = totals(state.tx);
  return n(profile()?.opening_balance) + t.cashIn - t.cashOut;
}

const activeBudgets = () => state.budgets.filter((b) => b.active !== false);
const fixedLines = () => activeBudgets().filter((b) => b.kind === 'fixed' && b.period !== 'week');
const savingLines = () => activeBudgets().filter((b) => b.kind === 'saving' && b.period !== 'week');
const weeklyLines = () => activeBudgets().filter((b) => b.period === 'week');
const weeklyTotal = () => sumBy(weeklyLines(), amt);
const monthlyVariableLines=()=>activeBudgets().filter(b=>b.kind==='variable'&&b.period!=='week');
const variableLines=()=>[...weeklyLines(),...monthlyVariableLines()];
function weekAllocation(b,start,end) {
  if(b.period==='week')return amt(b);
  let amount=0;
  for(let day=start;day<=end;day=addDays(day,1)){
    const [y,m]=day.split('-').map(Number);
    amount+=amt(b)/dayNum(monthRange(y,m).to);
  }
  return Math.round(amount);
}

/** Un gasto fijo se da por pagado cuando hay un movimiento del mes con su
 *  subcategoría o con su nombre en la descripción. */
function fixedStatus(list) {
  return fixedLines().map((b) => {
    const key = norm(b.name);
    const hits = list.filter((t) => isExpense(t) && (
      (b.subcategory_id && t.subcategory_id === b.subcategory_id)
      || (key && norm(t.description).includes(key))));
    const paid = sumBy(hits, amt);
    return { b, hits, paid, done: hits.length > 0, pending: hits.length ? 0 : n(b.amount) };
  });
}

/** Línea semanal a la que pertenece un gasto: primero por subcategoría, luego por categoría. */
function weekLineFor(t) {
  const lines = variableLines();
  return lines.find((b) => b.subcategory_id && b.subcategory_id === t.subcategory_id)
    || lines.find((b) => !b.subcategory_id && b.category_id === t.category_id)
    || null;
}

function weekReport(offset = 0) {
  const { start, end } = weekRange(offset);
  // Solo gasto variable real: los fijos tienen su propio plan y los reembolsables vuelven.
  const week = txBetween(start, end).filter(isVarTx);
  const items = variableLines().map((b) => {
    const spent = sumBy(week.filter((t) => weekLineFor(t)?.id === b.id), amt);
    const budget = weekAllocation(b,start,end);
    const used = budget ? Math.round((spent / budget) * 100) : (spent ? 100 : 0);
    return { b, spent, budget, left: budget - spent, used, sem: semaforo(used) };
  });
  const other = sumBy(week.filter((t) => !weekLineFor(t)), amt);
  const groups = Object.keys(GROUPS).map((key) => {
    const its = items.filter((i) => (i.b.group_key || 'life') === key);
    return { key, ...GROUPS[key], items: its, budget: sumBy(its, (i) => i.budget), spent: sumBy(its, (i) => i.spent), left: sumBy(its, (i) => Math.max(0, i.left)) };
  });
  return {
    start, end, items, groups, other,
    budget: sumBy(items,i=>i.budget),
    spent: sumBy(items, (i) => i.spent),
    left: sumBy(items, (i) => Math.max(0, i.left)),
  };
}

/** Reembolsables que aún no han vuelto a la cuenta. */
function reimbPending() {
  const items = state.tx.filter((t) => isReimbursable(t) && !t.reimbursed_at);
  const by = new Map();
  items.forEach((t) => {
    const k = (t.reimburse_by || '').trim() || 'Sin indicar';
    by.set(k, (by.get(k) || 0) + amt(t));
  });
  return { items, total: sumBy(items, amt), by: [...by.entries()].sort((a, b) => b[1] - a[1]) };
}

/** Todo lo que se puede saber del mes: totales, ritmo, proyección. */
function monthEngine(year = state.year, month = state.month) {
  const { from, to } = monthRange(year, month);
  const list = txBetween(from, to);
  const t = totals(list);
  const today = todayISO();
  const daysInMonth = dayNum(to);
  let elapsed = 0;
  if (today > to) elapsed = daysInMonth;
  else if (today >= from) elapsed = dayNum(today);
  const elapsedPct = Math.round((elapsed / daysInMonth) * 100);

  const varBudget = Math.round(weeklyTotal() * (daysInMonth / 7)) + sumBy(monthlyVariableLines(),amt);
  const fixed = fixedStatus(list);
  const fixedPlanned = sumBy(fixedLines(), amt);
  const fixedPaid = sumBy(fixed, (f) => f.paid);
  const fixedPending = sumBy(fixed, (f) => f.pending);
  const savingPlanned = sumBy(savingLines(), amt);

  const usedPct = varBudget ? Math.round((t.variable / varBudget) * 100) : 0;
  const dailyAvg = elapsed ? t.variable / elapsed : 0;
  const weeklyAvg = dailyAvg * 7;

  let pace;
  if (!elapsed) pace = { key: 'idle', dot: '⏳', text: 'El mes aún no empieza' };
  else if (!varBudget) pace = { key: 'idle', dot: '⚙️', text: 'Configura tu presupuesto semanal' };
  else if (usedPct >= 100) pace = { key: 'fast', dot: '🔴', text: 'Presupuesto variable agotado' };
  else if (usedPct > elapsedPct + 5) pace = { key: 'fast', dot: '🔴', text: 'Estás gastando más rápido de lo previsto' };
  else pace = { key: 'ok', dot: '🟢', text: 'Vas bien este mes' };

  const projVar = elapsed ? Math.round(dailyAvg * daysInMonth) : varBudget;
  const projExpense = fixedPaid + fixedPending + projVar;
  const projSaving = Math.max(t.saving, savingPlanned);
  const expectedIncome = Math.max(t.income, n(profile()?.base_income));
  const projFree = expectedIncome - projExpense - projSaving;
  const savingRate = t.income ? Math.round((t.saving / t.income) * 100) : 0;

  return {
    from, to, list, t, daysInMonth, elapsed, elapsedPct,
    varBudget, fixed, fixedPlanned, fixedPaid, fixedPending, savingPlanned,
    usedPct, dailyAvg, weeklyAvg, pace,
    projVar, projExpense, projSaving, expectedIncome, projFree, savingRate,
  };
}

/** Dinero realmente libre, siempre calculado a hoy. */
function freeMoney() {
  const today = todayISO();
  const y = Number(today.slice(0, 4)); const m = Number(today.slice(5, 7));
  const eng = monthEngine(y, m);
  const wk = weekReport(0);
  const { to } = monthRange(y, m);
  // Semanas que faltan después de esta, dentro del mes.
  const daysAfter = Math.max(0, diffDays(wk.end, to));
  const protectedBudget = Math.max(0,eng.varBudget-eng.t.variable);
  const debts = sumBy(state.debts.filter((d) => d.status !== 'paid'), amt);
  const reimb = reimbPending().total;
  const s = saldo();
  return {
    saldo: s,
    fixedPending: eng.fixedPending,
    protectedBudget,
    debts,
    reimb,
    free: s - eng.fixedPending - protectedBudget - debts,
    week: wk,
    eng,
  };
}

function breakdown(list, keyOf) {
  const map = new Map();
  list.forEach((t) => {
    const { key, name, emoji } = keyOf(t);
    const prev = map.get(key) || { key, name, emoji, value: 0, count: 0 };
    prev.value += amt(t);
    prev.count += 1;
    map.set(key, prev);
  });
  return [...map.values()].sort((a, b) => b.value - a.value);
}

const byCat = (t) => {
  const c = catById(t.category_id);
  return { key: c?.id || 'sin', name: c?.name || 'Sin categoría', emoji: c?.emoji || '📦' };
};
const bySub = (t) => {
  const c = catById(t.category_id); const s = subById(t.subcategory_id);
  return {
    key: s?.id || ('cat:' + (c?.id || 'sin')),
    name: s ? `${s.name} · ${c?.name || ''}` : (c?.name || 'Sin categoría'),
    emoji: s?.emoji || c?.emoji || '📦',
  };
};

function hormigaTx(list) {
  const mecatoIds = state.subs.filter((s) => norm(s.name).includes('mecato')).map((s) => s.id);
  return list.filter((t) => isRealExpense(t)
    && (mecatoIds.includes(t.subcategory_id) || HORMIGA_RE.test(norm(t.description))));
}

/* ============================ carga ============================ */
async function privateFinanceRecord(pid,type) {
  const {data,error}=await sb.from('suite_data').select('payload')
    .like('id','finance:'+pid+':'+type+':%').order('id',{ascending:false}).limit(1);
  if(error)throw error;
  return data?.[0]?.payload || null;
}
async function loadAll({ silent = false } = {}) {
  const pid = state.profileId;
  const [profiles, cats, subs, tx, budgets, goals, debts, cardProfiles, inboxPending, merchantRules, changeReqs, snapshot, cashOverride] = await Promise.all([
    Finance.profiles(), Finance.categories(), Finance.subcategories(),
    Finance.allTransactions(pid), Finance.budgets(pid), Finance.goals(pid), Finance.debts(pid),
    Finance.cardProfiles(), Finance.inboxPending(), Finance.merchantRules(pid),
    // Si la tabla aún no existe (migración sin correr), Finanzas sigue funcionando.
    Finance.changeRequestsPending(pid).catch(() => []),
    privateFinanceRecord(pid,'state').catch(()=>state.snapshot),
    privateFinanceRecord(pid,'cash').catch(()=>state.cashOverride),
  ]);
  Object.assign(state, { profiles, cats, subs, tx, budgets, goals, debts, cardProfiles, inboxPending, merchantRules, changeReqs, snapshot, cashOverride, loaded: true });
  writeCache('fin:' + pid, { profiles, cats, subs, tx, budgets, goals, debts, cardProfiles, inboxPending, merchantRules, changeReqs, snapshot, cashOverride });
  aplicarAcento(profiles.find((x) => x.id === pid));
  if (!silent) toast('Finanzas al día');
  paint();
}

function hydrate() {
  const c = readCache('fin:' + state.profileId);
  if (c) Object.assign(state, c, { loaded: true });
}

/* ============================ cabecera ============================ */
function statsHTML() {
  const fm = freeMoney();
  const eng = monthEngine();
  const re = reimbPending();
  return html`
    <div class="finPace finPace--${eng.pace.key}">${eng.pace.dot} ${eng.pace.text}</div>
    <div class="finStats finStats--home">
      <div class="finStat finStat--bal">
        <span>Saldo ${balanceDate()?'confirmado':'disponible'} <button type="button" data-act="opening" aria-label="Ajustar saldo inicial">✎</button></span>
        <b>${money(fm.saldo)}</b>
        ${balanceDate()?H`<small>Al ${balanceDate()} · no es saldo bancario en vivo</small>`:''}
      </div>
      <button class="finStat finStat--free" type="button" data-act="free-detail">
        <span>Margen estimado <i>ver cálculo</i></span>
        <b>${money(fm.free)}</b>
      </button>
      <div class="finStat finStat--week">
        <span>Te queda esta semana</span>
        <b>${money(fm.week.left)}</b>
        <small>de ${money(fm.week.budget)} · ${fmtWeek(fm.week)}</small>
      </div>
      <div class="finStat finStat--sav">
        <span>Ahorro del mes</span>
        <b>${money(eng.t.saving)}</b>
        <small>${eng.t.income?eng.savingRate+'% de tus ingresos':'Sin ingresos para calcular tasa'}</small>
      </div>
      <button class="finStat finStat--re" type="button" data-act="reconcile">
        <span>Reembolsos pendientes <i>${re.items.length ? 'conciliar' : ''}</i></span>
        <b>${money(re.total)}</b>
        ${re.by.length ? H`<small>${re.by.map(([k, v]) => `${k}: ${money(v)}`).join(' · ')}</small>` : ''}
      </button>
    </div>`;
}

/* ============================ vista: MOVIMIENTOS ============================ */
function isD1Merchant(label) {
  return /(?:^|[^a-z0-9])d\s*1(?:[^a-z0-9]|$)/i.test(String(label || ''));
}
function hasD1Merchant(t, sub, cat) {
  if ([t.description, sub?.name, cat?.name].some(isD1Merchant)) return true;
  if (t.source !== 'automatico' || !t.source_raw_text) return false;
  try {
    return isD1Merchant(parseBancolombiaAlert(t.source_raw_text)?.description);
  } catch { return false; }
}

function rowHTML(t) {
  const cat = catById(t.category_id);
  const sub = subById(t.subcategory_id);
  const goal = goalById(t.goal_id);
  const title = t.description || sub?.name || cat?.name || goal?.name || TX_LABEL[t.type] || 'Movimiento';
  // Por tipo y no con isIncome()/isSaving(): esos ya dejan fuera los ignorados.
  let cls = 'finRow--out'; let sign = '− '; let icon = sub?.emoji || cat?.emoji || '💸';
  if (t.type === 'income') { cls = 'finRow--in'; sign = '+ '; }
  if (t.type === 'saving') { cls = 'finRow--sav'; sign = '→ '; icon = '🐖'; }
  if (t.type === 'withdrawal') { cls = 'finRow--wd'; sign = '← '; icon = '🐖'; }
  const brandD1 = t.type === 'expense' && hasD1Merchant(t, sub, cat);
  if (t.ignored) cls += ' is-ignored';
  // Sin hora conocida (movimientos históricos importados) no se muestra nada.
  const meta = [
    goal ? `Meta: ${goal.name}` : null,
    cat?.name, sub?.name, timeOf(t.occurred_at),
  ].filter(Boolean).join(' · ');
  let chip = '';
  if (isReimbursable(t)) {
    chip = t.reimbursed_at
      ? `<em class="finChip finChip--ok">✓ Reembolsado${t.reimburse_by ? ' · ' + esc(t.reimburse_by) : ''}</em>`
      : `<em class="finChip finChip--re">↩ Reembolsable${t.reimburse_by ? ' · ' + esc(t.reimburse_by) : ''}</em>`;
  } else if (isRefund(t)) {
    chip = '<em class="finChip finChip--ok">↩ Reembolso recibido</em>';
  }
  const auto = t.source === 'automatico';
  if (auto) chip += '<em class="finChip finChip--auto">🤖 Automático</em>';
  if (t.ignored) chip += '<em class="finChip finChip--ignored">Ignorado</em>';
  return html`
    <div class="finRow ${cls}" data-tx="${t.id}">
      <div class="finRowIcon${brandD1 ? ' finRowIcon--d1' : ''}" title="${brandD1 ? 'Tiendas D1' : ''}">${brandD1 ? 'D1' : icon}</div>
      <div class="finRowText"><b>${title}</b><small>${meta}</small>${raw(chip)}</div>
      <div class="finRowAmt">${sign}${money(t.amount)}</div>
      <div class="finIcons">
        ${auto ? H`<button type="button" data-act="tx-audit" aria-label="Ver correo original">🧾</button>
        <button type="button" data-act="tx-rule" aria-label="Categorizar siempre así">🏷️</button>` : ''}
        ${t.ignored ? H`<button type="button" data-act="tx-unignore" aria-label="Volver a contar" title="Volver a contar en los totales">↺</button>` : ''}
        <button type="button" data-act="tx-edit" aria-label="Editar">✎</button>
        <button type="button" data-act="tx-del" aria-label="Eliminar">✕</button>
      </div>
    </div>`;
}

function viewMovimientos() {
  const all = monthTx();
  const ignoredCount = all.filter((x) => !!x.ignored).length;
  const list = state.showIgnored ? all : withoutIgnored(all);
  const t = totals(all);
  const hoy = sumBy(all.filter((x) => isRealExpense(x) && x.transaction_date === todayISO()), amt);
  const re = reimbPending();
  const days = [...new Set(list.map((x) => x.transaction_date))].sort().reverse();

  return html`
    <div class="finPanel">
      <div class="finPanelHead">
        <div>
          <span class="finTag">Tu mes en movimiento</span>
          <h2>Movimientos</h2>
        </div>
        ${ignoredCount ? H`<button class="finBtn finBtn--sm finBtn--plain finIgnoredToggle" type="button" data-act="tx-toggle-ignored" aria-pressed="${state.showIgnored}">${state.showIgnored ? 'Ocultar ignorados' : 'Ver ignorados'} (${ignoredCount})</button>` : ''}
      </div>

      <div class="finMini finMini--4">
        <div class="finMiniBox"><span>FIJOS</span><b>${money(t.fixed)}</b></div>
        <div class="finMiniBox"><span>VARIABLES</span><b>${money(t.variable)}</b></div>
        <div class="finMiniBox"><span>HOY</span><b>${money(hoy)}</b></div>
        <button class="finMiniBox finMiniBox--btn" type="button" data-act="reconcile">
          <span>POR REEMBOLSAR</span><b>${money(re.total)}</b>
        </button>
      </div>

      ${days.length ? raw(`<div class="finDays">${days.map((iso) => {
    const items = list.filter((x) => x.transaction_date === iso);
    const dt = totals(items);
    const d = dateAt(iso);
    return html`
          <section class="finDay">
            <div class="finDayHead">
              <div class="finDayDate">
                <b>${d.getDate()}</b>
                <span>${DIAS_CORTOS[d.getDay()]}<i>${MES_CORTO[d.getMonth()]} de ${d.getFullYear()}</i></span>
              </div>
              <div class="finDaySum">
                <span class="in">${dt.cashIn ? '+ ' + money(dt.cashIn) : money(0)}</span>
                <span class="out">${dt.cashOut ? '− ' + money(dt.cashOut) : money(0)}</span>
              </div>
            </div>
            ${raw(items.map(rowHTML).join(''))}
          </section>`;
  }).join('')}</div>`) : H`<div class="finEmpty">${ignoredCount ? 'No hay movimientos visibles. Usa «Ver ignorados» para revisar los que no cuentan en los totales.' : 'Sin movimientos en ' + MESES[state.month - 1] + '. Toca el botón flotante "+" para registrar el primero.'}</div>`}
    </div>`;
}

/* ============================ vista: PRESUPUESTO ============================ */
function weekItemHTML(it) {
  return html`
    <div class="finWeekItem is-${it.sem.key}" data-budget="${it.b.id}">
      <b>${it.b.name}<i>${money(it.spent)} / ${money(it.budget)}</i></b>
      <div class="finBar"><i style="width:${Math.min(100, it.used)}%"></i></div>
      <div class="finWeekFoot">
        <span>${it.sem.dot} ${num(it.used)}% utilizado</span>
        ${it.left >= 0
    ? H`<span class="left">Te quedan ${money(it.left)}</span>`
    : H`<span class="over">Excedido ${money(-it.left)}</span>`}
      </div>
      <div class="finWeekState">
        <small>${it.sem.text}</small>
        <span class="finIcons">
          <button type="button" data-act="wk-edit" aria-label="Editar">✎</button>
          <button type="button" data-act="bud-del" aria-label="Eliminar">✕</button>
        </span>
      </div>
    </div>`;
}

function viewPresupuesto() {
  const p = profile();
  const eng = monthEngine();
  const fm = freeMoney();
  const wk = weekReport(state.weekOffset);
  const weeksLabel = (eng.daysInMonth / 7).toFixed(1).replace('.', ',');

  const fixedRows = eng.fixed.map(({ b, done, paid }) => html`
    <div class="finLine ${done ? 'is-done' : ''}" data-budget="${b.id}">
      <span><i class="finDot">${done ? '✓' : '○'}</i> ${b.name}${done && paid !== n(b.amount) ? H`<small> pagado ${money(paid)}</small>` : ''}</span>
      <b>${money(b.amount)}</b>
      <span class="finIcons" style="flex:none">
        <button type="button" data-act="bud-edit" aria-label="Editar">✎</button>
        <button type="button" data-act="bud-del" aria-label="Eliminar">✕</button>
      </span>
    </div>`).join('');

  const savingRows = savingLines().map((b) => html`
    <div class="finLine" data-budget="${b.id}">
      <span>🐖 ${b.name}</span>
      <b>${money(b.amount)}</b>
      <span class="finIcons" style="flex:none">
        <button type="button" data-act="bud-edit" aria-label="Editar">✎</button>
        <button type="button" data-act="bud-del" aria-label="Eliminar">✕</button>
      </span>
    </div>`).join('');

  const monthlyRows=monthlyVariableLines().map(b=>html`<div class="finLine" data-budget="${b.id}"><span>${b.name}</span><b>${money(b.amount)}</b><span class="finIcons" style="flex:none"><button type="button" data-act="bud-edit" aria-label="Editar">✎</button><button type="button" data-act="bud-del" aria-label="Eliminar">×</button></span></div>`).join('');
  const groupHTML = (g) => html`
    <section class="finGroup finGroup--${g.key}">
      <div class="finGroupHead">
        <div><b>${g.label}</b><small>${g.hint}</small></div>
        <i>${money(g.spent)} / ${money(g.budget)}</i>
      </div>
      ${g.items.length
    ? raw(g.items.map(weekItemHTML).join(''))
    : H`<div class="finEmpty" style="padding:14px">Sin categorías en este grupo.</div>`}
    </section>`;

  return html`
    <div class="finTwo">
      <div class="finPanel">
        <div class="finPanelHead">
          <div>
            <span class="finTag finTag--lime">Ritmo semanal</span>
            <h2>Esta semana</h2>
          </div>
          <div class="finWeekNav">
            <button class="finArrow" type="button" data-act="wk-prev" aria-label="Semana anterior">‹</button>
            <span>${state.weekOffset === 0 ? 'Semana actual' : state.weekOffset === -1 ? 'Semana pasada' : state.weekOffset === 1 ? 'Próxima semana' : 'Semana'} · ${fmtWeek(wk)}</span>
            <button class="finArrow" type="button" data-act="wk-next" aria-label="Semana siguiente">›</button>
          </div>
        </div>

        <div class="finWeekHero ${wk.left <= 0 && wk.budget ? 'is-over' : ''}">
          <span>${wk.left > 0 ? 'Te quedan' : 'Ya no te queda'}</span>
          <b>${money(Math.max(0, wk.left))}</b>
          <small>para gastar esta semana · gastado ${money(wk.spent)} de ${money(wk.budget)}</small>
        </div>

        ${wk.items.length
    ? raw(wk.groups.map(groupHTML).join(''))
    : H`<div class="finEmpty">Agrega categorías semanales para ver cuánto te queda.</div>`}

        ${wk.other ? H`<p class="finNote">Fuera del presupuesto semanal: <b>${money(wk.other)}</b> (personal, imprevistos, varios).</p>` : ''}

        <div class="finPanelFoot">
          <button class="finBtn finBtn--sm" type="button" data-act="wk-new">+ Categoría semanal</button>
        </div>
      </div>

      <div class="finPanel">
        <div class="finPanelHead">
          <div><span class="finTag">Plan del mes</span><h2>Presupuesto mensual</h2><p>${MESES[state.month - 1]} de ${state.year}</p></div>
        </div>

        <div class="finBudgetGrid">
          <div class="finBox finBox--in">
            <span>💰 Ingreso esperado <button type="button" data-act="base" aria-label="Editar ingreso base">✎</button></span>
            <b>${money(p?.base_income)}</b>
            <small>Registrado este mes: ${money(eng.t.income)}</small>
          </div>
          <div class="finBox finBox--fix">
            <span>📌 Gastos fijos</span>
            <b>${money(eng.fixedPlanned)}</b>
            <small>Pagado ${money(eng.fixedPaid)} · pendiente ${money(eng.fixedPending)}</small>
          </div>
          <div class="finBox finBox--var">
            <span>🎲 Variables del mes</span>
            <b>${money(eng.varBudget)}</b>
            <small>${money(sumBy(monthlyVariableLines(),amt))} al mes${weeklyTotal()?' + '+money(weeklyTotal())+' por semana':''} · usado ${money(eng.t.variable)}</small>
          </div>
          <div class="finBox finBox--sav">
            <span>🐖 Ahorro planeado</span>
            <b>${money(eng.savingPlanned)}</b>
            <small>Ahorrado este mes: ${money(eng.t.saving)}</small>
          </div>
          <button class="finBox finBox--total" type="button" data-act="free-detail">
            <span>✦ Dinero realmente libre</span>
            <b>${money(fm.free)}</b>
            <small>Saldo ${money(fm.saldo)} − fijos pendientes − presupuesto protegido − deudas · toca para ver el cálculo</small>
          </button>
        </div>

        <div class="finLines">
          <p class="finGroupTitle">📌 Gastos fijos del mes · ${money(eng.fixedPlanned)}</p>
          ${raw(fixedRows)}
          ${eng.fixed.length ? '' : H`<div class="finEmpty" style="padding:14px">Sin gastos fijos configurados.</div>`}
          <div class="finPanelFoot"><button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="bud-new" data-kind="fixed">+ Gasto fijo</button></div>

          <p class="finGroupTitle">Variables mensuales (prorrateadas por semana)</p>
          ${raw(monthlyRows)}
          ${monthlyRows?'':H`<div class="finEmpty" style="padding:14px">Sin variables mensuales configuradas.</div>`}
          <div class="finPanelFoot"><button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="bud-new" data-kind="variable">+ Variable mensual</button></div>
          <p class="finGroupTitle">Ahorro planeado · ${money(eng.savingPlanned)}</p>
          ${raw(savingRows)}
          ${savingLines().length ? '' : H`<div class="finEmpty" style="padding:14px">Sin ahorro planeado.</div>`}
          <div class="finPanelFoot"><button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="bud-new" data-kind="saving">+ Ahorro planeado</button></div>
        </div>
        ${state.snapshot&&state.budgets.some(b=>b.active===false)?H`<details class="finDetails" style="margin-top:18px"><summary>Plan anterior en pausa (${state.budgets.filter(b=>b.active===false).length})</summary>
          <p class="finNote">Conservado para revisión. No suma al presupuesto esencial actual.</p>
          ${raw(state.budgets.filter(b=>b.active===false).map(b=>html`<div class="finLine" data-budget="${b.id}"><span>${b.name} · ${b.period==='week'?'semanal':'mensual'}</span><b>${money(b.amount)}</b><button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="bud-resume">Reactivar</button></div>`).join(''))}</details>`:''}
      </div>
    </div>`;
}

/* ============================ vista: AHORROS ============================ */
function viewAhorros() {
  const eng = monthEngine();
  const totalSaved = sumBy(state.goals, (g) => g.current);
  const totalTarget = sumBy(state.goals, (g) => g.target);
  return html`
    <div class="finPanel">
      <div class="finPanelHead">
        <div><span class="finTag">Paso a paso</span><h2>Metas de ahorro</h2></div>
        <button class="finBtn" type="button" data-act="goal-new">+ Nueva meta</button>
      </div>

      <div class="finMini">
        <div class="finMiniBox"><span>AHORRADO TOTAL</span><b>${money(totalSaved)}</b></div>
        <div class="finMiniBox"><span>META TOTAL</span><b>${money(totalTarget)}</b></div>
        <div class="finMiniBox"><span>ESTE MES</span><b>${money(eng.t.saving)}</b></div>
      </div>

      ${state.goals.length ? raw(`<div class="finGoals">${state.goals.map((g) => {
    const p2 = pct(n(g.current), n(g.target));
    return html`
        <article class="finGoal" data-goal="${g.id}">
          <div class="finGoalImg">
            ${g.image_url ? raw(`<img src="${esc(g.image_url)}" alt="">`) : ''}
            <em>✦ Imagen de tu meta ✦</em>
            <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="goal-img">Añadir imagen</button>
          </div>
          <div class="finGoalBody">
            <div class="finGoalTop"><b>🎯 ${g.name}</b><i>${num(p2)}%</i></div>
            <div class="finBar"><i style="width:${p2}%"></i></div>
            <p class="finGoalNums">${money(g.current)} / ${money(g.target)}</p>
            <p class="finGoalDate">${g.target_date ? 'Fecha objetivo: ' + g.target_date + ' · ' : ''}Faltan ${money(Math.max(0, n(g.target) - n(g.current)))}</p>
            <div class="finGoalActions">
              <button class="finBtn finBtn--sm" type="button" data-act="goal-in">+ Ingresar ahorro</button>
              <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="goal-out">Retirar</button>
              <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="goal-edit">Editar</button>
              <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="goal-del">Eliminar</button>
            </div>
          </div>
        </article>`;
  }).join('')}</div>`) : H`<div class="finEmpty">Todavía no tienes metas. Crea la primera con “+ Nueva meta”.</div>`}
      ${state.snapshot?H`<div class="finSnapshotSection"><h3>Inversiones al corte · no disponibles hoy</h3>${raw(snapshotAssets('investment'))}<p class="finNote">Meta de emergencia a 3 meses: <b>${money(state.snapshot.provisions?.emergencyTarget)}</b>. No se cuenta inversión bloqueada como efectivo ni se vuelve a sumar a metas antiguas.</p></div>`:''}
      <p class="finNote">Ahorrar no es gastar: cada ingreso a una meta crea un movimiento de tipo <b>Ahorro</b> que baja del saldo disponible sin sumar a tus gastos.</p>
    </div>`;
}

/* ============================ vista: CATEGORÍAS ============================ */
function viewCategorias() {
  const section = (title, emoji, cats, kindForNew) => {
    return html`
      <section class="finCatSection">
        <div class="finCatHead">
          <h3>${emoji} ${title}</h3>
          <button class="finBtn finBtn--sm" type="button" data-act="cat-new" data-kind="${kindForNew}">+ Categoría</button>
        </div>
        ${cats.length ? raw(`<div class="finCats">${cats.map((c) => {
      const subs = state.subs.filter((s) => s.category_id === c.id);
      return html`
          <article class="finCat" data-cat="${c.id}">
            <b>${c.emoji || '📦'} ${c.name}</b>
            <div class="finCatBtns">
              <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="cat-edit">Editar</button>
              <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="cat-del">Eliminar</button>
              <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="sub-new">+ Subcategoría</button>
            </div>
            ${raw(subs.map((s) => html`
              <div class="finSub" data-sub="${s.id}">
                <span>${s.emoji || '•'} ${s.name}</span>
                <span class="finIcons">
                  <button type="button" data-act="sub-edit" aria-label="Editar">✎</button>
                  <button type="button" data-act="sub-del" aria-label="Eliminar">✕</button>
                </span>
              </div>`).join(''))}
          </article>`;
    }).join('')}</div>`) : H`<div class="finEmpty">Sin categorías en este grupo.</div>`}
      </section>`;
  };

  return html`
    <div class="finPanel">
      <div class="finPanelHead">
        <div><span class="finTag">Mapa de gastos</span><h2>Categorías</h2></div>
      </div>
      ${raw(section('Gastos', '💸', state.cats.filter((c) => c.kind === 'fixed' || c.kind === 'variable'), 'variable'))}
      ${raw(section('Ingresos', KINDS.income.emoji, state.cats.filter((c) => c.kind === 'income'), 'income'))}
    </div>
    ${raw(viewAutomatizacion())}`;
}

/* ============================ tarjetas/cuentas -> perfil ============================ */
function viewAutomatizacion() {
  const rows = state.cardProfiles.map((c) => {
    const p = state.profiles.find((x) => x.id === c.profile_id);
    return html`
      <div class="finLine" data-card="${c.id}">
        <span>${c.active ? '🔗' : '⏸️'} •••• ${c.last4} <small>${p?.emoji || ''} ${p?.name || c.profile_id}${c.label ? ' · ' + c.label : ''}</small></span>
        <span class="finIcons" style="flex:none">
          <button type="button" data-act="card-edit" aria-label="Editar">✎</button>
          <button type="button" data-act="card-del" aria-label="Eliminar">✕</button>
        </span>
      </div>`;
  }).join('');
  return html`
    <div class="finPanel" style="margin-top:20px">
      <div class="finPanelHead">
        <div><span class="finTag finTag--lime">Ingesta automática</span><h2>Tarjetas y cuentas → perfil</h2>
        <p>Así sabe a quién asignar cada alerta de Bancolombia según los últimos 4 dígitos.</p></div>
        <button class="finBtn finBtn--sm" type="button" data-act="card-new">+ Tarjeta o cuenta</button>
      </div>
      ${state.cardProfiles.length ? raw(rows) : H`<div class="finEmpty">Sin tarjetas/cuentas mapeadas todavía: las alertas quedarán en la bandeja de revisión.</div>`}
    </div>
    ${raw(viewMerchantRules())}`;
}

function viewMerchantRules() {
  const rows = state.merchantRules.map((r) => {
    const cat = catById(r.category_id); const sub = subById(r.subcategory_id);
    return html`
      <div class="finLine" data-rule="${r.id}">
        <span>🏷️ ${r.merchant_key}${r.note ? ' → "' + r.note + '"' : ''} <small>${sub ? sub.emoji + ' ' + sub.name + ' · ' : ''}${cat?.emoji || ''} ${cat?.name || 'Sin categoría'}</small></span>
        <span class="finIcons" style="flex:none">
          <button type="button" data-act="rule-edit" aria-label="Editar">✎</button>
          <button type="button" data-act="rule-del" aria-label="Eliminar">✕</button>
        </span>
      </div>`;
  }).join('');
  return html`
    <div class="finPanel" style="margin-top:20px">
      <div class="finPanelHead">
        <div><span class="finTag finTag--lime">Ingesta automática</span><h2>Categoría automática por comercio</h2>
        <p>Un comercio que se repite (Oxxo, Jerónimo Martins...) cae directo en esta categoría, sin pasar por la bandeja.</p></div>
        <button class="finBtn finBtn--sm" type="button" data-act="rule-new">+ Regla</button>
      </div>
      ${state.merchantRules.length ? raw(rows) : H`<div class="finEmpty">Sin reglas todavía. Desde un movimiento automático puedes tocar 🏷️ "Categorizar siempre así".</div>`}
    </div>`;
}

function merchantRuleSheet(r, prefillMerchant) {
  const catOpts = () => state.cats.filter((c) => c.kind === 'fixed' || c.kind === 'variable');
  const data = {
    merchant_key: r?.merchant_key || prefillMerchant || '',
    category_id: r?.category_id || '',
    subcategory_id: r?.subcategory_id || '',
    note: r?.note || '',
  };
  sheet({
    title: r ? 'Editar regla de comercio' : 'Nueva regla de comercio',
    body: html`
      <div class="finForm">
        ${raw(field('Comercio (tal cual aparece en el correo)', `<input type="text" data-f="merchant_key" value="${esc(data.merchant_key)}" placeholder="OXXO">`))}
        ${raw(field('Categoría', `<select data-f="category_id"><option value="">— elige —</option>${
    optionList(catOpts(), data.category_id, (c) => ({ value: c.id, label: `${c.emoji || ''} ${c.name}` }))}</select>`))}
        ${raw(field('Subcategoría (opcional)', '<select data-f="subcategory_id"><option value="">— toda la categoría —</option></select>'))}
        ${raw(field('Nota (opcional, reemplaza el nombre del comercio en el movimiento)', `<input type="text" data-f="note" value="${esc(data.note)}" placeholder="Ej: Mercado del mes">`))}
      </div>`,
    onOpen: ({ root: rt, close }) => {
      const get = (f) => $(`[data-f="${f}"]`, rt);
      const paintSubs = () => {
        const list = state.subs.filter((s) => s.category_id === get('category_id').value);
        get('subcategory_id').innerHTML = '<option value="">— toda la categoría —</option>'
          + optionList(list, data.subcategory_id, (s) => ({ value: s.id, label: `${s.emoji || ''} ${s.name}` }));
      };
      paintSubs();
      get('category_id').addEventListener('change', () => { data.subcategory_id = ''; paintSubs(); });
      rt.__save = async () => {
        const merchant_key = get('merchant_key').value.trim().toUpperCase().replace(/\s+/g, ' ');
        const category_id = get('category_id').value || null;
        if (!merchant_key) return toast('Escribe el nombre del comercio', 'err');
        if (!category_id) return toast('Elige una categoría', 'err');
        const payload = { merchant_key, category_id, subcategory_id: get('subcategory_id').value || null, note: get('note').value.trim() || null };
        try {
          if (r) await Finance.updateMerchantRule(r.id, payload);
          else await Finance.addMerchantRule({ ...payload, profile_id: state.profileId });
          close();
          await loadAll({ silent: true });
          toast('Regla guardada');
        } catch { toast('No se pudo guardar (¿ya existe una regla para ese comercio?)', 'err'); }
      };
    },
    actions: [
      { label: 'Cancelar', onClick: ({ close }) => close() },
      { label: 'Guardar', variant: 'primary', onClick: ({ root: rt }) => rt.__save?.() },
    ],
  });
}

function cardProfileSheet(c) {
  return simpleSheet({
    title: c ? 'Editar tarjeta/cuenta' : 'Nueva tarjeta o cuenta',
    note: 'Los últimos 4 dígitos vienen tal cual en la alerta del banco ("terminada en 1234" o "cuenta *1234").',
    fields: [
      { key: 'last4', label: 'Últimos 4 dígitos', value: c?.last4 || '', placeholder: '1234' },
      { key: 'label', label: 'Etiqueta (opcional)', value: c?.label || '', placeholder: 'Tarjeta débito' },
    ],
    onSave: (v) => {
      const last4 = v.last4.trim();
      if (!/^\d{4}$/.test(last4)) throw new Error('Los últimos 4 dígitos deben ser 4 números');
      const payload = { profile_id: state.profileId, last4, label: v.label.trim() };
      return c ? Finance.updateCardProfile(c.id, payload) : Finance.addCardProfile({ ...payload, active: true });
    },
  });
}

/* ============================ bandeja de revisión ============================ */
const INBOX_GAP_LABEL = {
  perfil: 'perfil',
  monto: 'monto',
  categoría: 'categoría',
  tipo: 'tipo',
  pago_tarjeta_propia: 'pago de tu tarjeta (no entra solo)',
  ingreso_tarjeta_credito: 'ingreso de la tarjeta de crédito (no entra solo)',
  pago_desde_8213: 'pago desde ahorros a la tarjeta (no entra solo)',
  reverso: 'reverso o devolución (no entra solo)',
};
const INBOX_BLOCKS = new Set(['pago_tarjeta_propia', 'ingreso_tarjeta_credito', 'pago_desde_8213', 'reverso']);

function inboxCodes(item) {
  return batchSkipReasons(item).filter((k) => k !== 'estado');
}

/** Qué le falta a una fila, o por qué no entra en "Aprobar todas" (vacío = lista). */
function inboxMissing(item) {
  return inboxCodes(item).map((k) => INBOX_GAP_LABEL[k] || k);
}

// Estos datos son de lectura. No cambian los campos ni la fecha que guarda Completar.
const INBOX_UNKNOWN = 'No identificado';
function safeInboxCounterpart(value) {
  const label = String(value || '').replace(/\s+/g, ' ').trim()
    .split(/\s+(?:el\s+\d{1,2}[/-]\d|a las\s+\d|con\s+(?:tu|su)\b|desde\s+(?:tu|su)\b)|[.,;]\s*(?=si\s|[¿?]|dudas\b|consulta\b)|\s+[¿?]|\s+(?:si tienes dudas|si no reconoce[sz]?|comun[ií]quese)\b/i)[0]
    .replace(/[.,;]+$/g, '').trim().slice(0, 160);
  if (!label || /^(?:transferencia(?: (?:enviada|recibida|procesada))?|pago|compra|retiro|reverso|devoluci[oó]n|(?:la |una )?(?:cuenta|llave)|(?:tu|su) cuenta|no identificado)$/i.test(label)) return '';
  // Cuentas, documentos o llaves numéricas largas nunca se presentan completos.
  return label.replace(/\*?\d(?:[\s.-]?\d){4,}/g, (m) => '•••• ' + m.replace(/\D/g, '').slice(-4))
    .replace(/\*+(\d{4})\b/g, '•••• $1');
}

function inboxCounterpart(windowText, amountMatch, p, fromRaw, type, isTransfer) {
  const tail = amountMatch ? windowText.slice(amountMatch.index + amountMatch[0].length) : '';
  let explicit = '';
  if (isTransfer && type === 'expense') {
    // En una transferencia saliente, la cuenta después de «a» es el destino;
    // last4 del parser suele ser la cuenta de ORIGEN y no debe confundirse.
    const account = tail.match(/\b(?:a|hacia)\s+((?:(?:la|una)\s+)?(?:cuenta|llave|nequi|daviplata)\b[^¿?]{0,130})/i);
    const named = tail.match(/\b(?:a nombre de|a favor de|hacia|a)\s+((?!(?:las|los|la|tu|su|mi|una|un|trav[eé]s|partir|nombre)\b)[\p{L}\p{N}@*][^¿?]{1,120})/iu);
    explicit = safeInboxCounterpart(account?.[1] || named?.[1]);
  } else if (isTransfer && type === 'income') {
    const origin = tail.match(/\bdesde\s+((?:(?:la|una)\s+)?(?:cuenta|llave)\b[^¿?]{0,130})/i)
      || tail.match(/\ba las\s+\d{1,2}:\d{2}(?::\d{2})?\s+de\s+([^¿?]{2,120})/i);
    explicit = safeInboxCounterpart(origin?.[1]);
  }
  return explicit || safeInboxCounterpart(p?.description) || safeInboxCounterpart(fromRaw?.description) || INBOX_UNKNOWN;
}

function inboxReportedOperation(windowText) {
  // Mostrar solo una fecha/hora EXPRESA del banco; nunca usarla para guardar la transacción.
  const m = windowText.match(/\bel\s+(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+a las\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\b(?:\s*([ap])\.?\s*m\.?)?/i);
  if (!m) return '';
  const [, day, month, year, hour, minute, second, ampm] = m;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (Number(year) < 2000 || date.getUTCDate() !== Number(day) || date.getUTCMonth() + 1 !== Number(month)
      || date.getUTCFullYear() !== Number(year) || Number(hour) > 23 || Number(minute) > 59 || Number(second || '0') > 59) return '';
  if (ampm && (Number(hour) < 1 || Number(hour) > 12)) return '';
  const h = ampm ? Number(hour) % 12 + (ampm.toLowerCase() === 'p' ? 12 : 0) : Number(hour);
  const pad = (v) => String(v).padStart(2, '0');
  return pad(day) + '/' + pad(month) + '/' + year + ' · ' + pad(h) + ':' + minute + (second ? ':' + second : '');
}

function inboxFacts(item) {
  const p = item?.parsed || null;
  const rawText = item?.raw_text || '';
  const windowText = alertWindow(rawText);
  const amountMatch = new RegExp(AMOUNT_SRC).exec(windowText);
  let fromRaw = null;
  try { fromRaw = parseBancolombiaAlert(rawText); } catch { /* formato no identificado */ }
  const amount = Number(p?.amount) > 0 ? Number(p.amount) : (Number(fromRaw?.amount) > 0 ? Number(fromRaw.amount) : parseCOPAmount(amountMatch?.[1]));
  const type = ['expense', 'income'].includes(p?.type) ? p.type : fromRaw?.type;
  const kind = p?.kind || fromRaw?.kind || '';
  const isTransfer = /^transferencia/.test(kind) || /\btransfer\w*/i.test(windowText);
  const when = item?.received_at ? new Date(item.received_at) : null;
  const validWhen = !!when && Number.isFinite(when.getTime());
  const date = validWhen ? when.toLocaleDateString('es-CO', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : INBOX_UNKNOWN;
  const hour = validWhen ? when.toLocaleTimeString('es-CO', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }) : INBOX_UNKNOWN;
  const direction = isTransfer
    ? (type === 'expense' ? 'Transferencia enviada' : type === 'income' ? 'Transferencia recibida' : 'Transferencia · sentido no identificado')
    : (kind ? kind.replace(/_/g, ' ').replace(/^\p{L}/u, (c) => c.toUpperCase()) : (type === 'income' ? 'Ingreso' : type === 'expense' ? 'Gasto' : INBOX_UNKNOWN));
  const counterpartLabel = isTransfer ? (type === 'expense' ? 'Destino / destinatario' : type === 'income' ? 'Origen / remitente' : 'Origen o destino') : 'Comercio / referencia';
  return {
    date, hour, direction, counterpartLabel,
    amount: Number.isFinite(amount) && amount > 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount).replace(/\s+/g, '') : INBOX_UNKNOWN,
    counterpart: inboxCounterpart(windowText, amountMatch, p, fromRaw, type, isTransfer),
    reportedOperation: inboxReportedOperation(windowText),
    amountLabel: isTransfer ? 'Monto de transferencia (COP)' : 'Monto (COP)',
  };
}

function inboxFactsHTML(item) {
  const f = inboxFacts(item);
  return html`
    <div class="finInboxSummary">
      <div class="finInboxKind">${f.direction}</div>
      <dl class="finInboxFacts">
        <div><dt>Fecha de alerta</dt><dd>${f.date}</dd></div>
        <div><dt>Hora de alerta (Bogotá)</dt><dd>${f.hour}</dd></div>
        <div class="finInboxAmount"><dt>${f.amountLabel}</dt><dd>${f.amount}</dd></div>
        <div class="finInboxDestination"><dt>${f.counterpartLabel}</dt><dd>${f.counterpart}</dd></div>
      </dl>
      ${f.reportedOperation ? H`<p class="finInboxReported">Operación informada por el banco: ${f.reportedOperation}</p>` : ''}
    </div>`;
}

function inboxItemHTML(item) {
  const p = item.parsed;
  const codes = inboxCodes(item);
  const blocked = codes.some((k) => INBOX_BLOCKS.has(k));
  const missing = codes.filter((k) => !INBOX_BLOCKS.has(k)).map((k) => INBOX_GAP_LABEL[k] || k);
  const cat = p?.category_name ? p.category_name + (p.subcategory_name ? ' › ' + p.subcategory_name : '') : '';
  return html`
    <article class="finInboxItem ${codes.length ? 'is-incomplete' : ''}" data-inbox="${item.id}">
      <div class="finInboxText">
        <h3>${item.subject || 'Correo de Bancolombia'}</h3>
        ${raw(inboxFactsHTML(item))}
        ${cat ? H`<p class="finInboxDetail">Categoría: ${cat}</p>` : ''}
        ${blocked ? H`<p class="finInboxDetail">No entra solo. Revísalo y, si corresponde, complétalo a mano.</p>` : ''}
        ${missing.length ? H`<p class="finInboxMissing">Falta: ${missing.join(', ')}</p>` : ''}
      </div>
      <div class="finInboxActions">
        <button class="finBtn finBtn--sm" type="button" data-act="inbox-complete">Completar</button>
        <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="inbox-ignore">Ignorar</button>
      </div>
    </article>`;
}

function inboxSheet() {
  const ready = state.inboxPending.filter((x) => !inboxMissing(x).length);
  sheet({
    title: 'Bandeja de revisión',
    body: html`
      <p class="sheetText">Correos del banco que no se pudieron asignar solos: formato no reconocido o tarjeta/cuenta sin mapear.</p>
      ${ready.length ? H`<button class="finBtn finBtn--sm" type="button" data-act="inbox-approve-all">✓ Aprobar todas (${ready.length})</button>` : ''}
      <div class="finInboxList">${state.inboxPending.length ? raw(state.inboxPending.map(inboxItemHTML).join(''))
    : H`<div class="finEmpty">Sin pendientes 🎉</div>`}</div>`,
    onOpen: ({ root: r, close }) => {
      r.querySelector('.sheet')?.classList.add('finInboxSheet');
      r.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        if (btn.dataset.act === 'inbox-approve-all') {
          close();
          setTimeout(() => inboxApproveAllSheet(ready), 220);
          return;
        }
        const id = btn.closest('[data-inbox]').dataset.inbox;
        const item = state.inboxPending.find((x) => x.id === id);
        if (!item) return;
        if (btn.dataset.act === 'inbox-ignore') {
          return confirmSheet('Ignorar correo', 'No se creará ningún movimiento a partir de este correo.', async () => {
            try { await Finance.updateInbox(id, { status: 'ignored' }); await loadAll({ silent: true }); toast('Correo ignorado'); }
            catch { toast('No se pudo actualizar', 'err'); }
          });
        }
        if (btn.dataset.act === 'inbox-complete') {
          close();
          setTimeout(() => txSheet(null, item), 220);
        }
      });
    },
    actions: [{ label: 'Cerrar', onClick: ({ close }) => close() }],
  });
}

/** Confirma y aprueba en lote las filas listas; las incompletas siguen pendientes y resaltadas. */
function inboxApproveAllSheet(ready) {
  const sum = (type) => ready.filter((x) => x.parsed.type === type).reduce((s, x) => s + n(x.parsed.amount), 0);
  const expense = sum('expense');
  const income = sum('income');
  const pending = state.inboxPending.length - ready.length;
  sheet({
    title: 'Aprobar todas',
    body: html`
      <p class="sheetText">Se van a aprobar <b>${ready.length}</b> movimientos, por <b>${money(expense + income)}</b> en total.</p>
      <p class="sheetText">${expense ? `Gastos: ${money(expense)}` : ''}${expense && income ? ' · ' : ''}${income ? `Ingresos: ${money(income)}` : ''}</p>
      ${pending ? H`<p class="sheetText">${pending} se quedan pendientes y siguen resaltados.</p>` : ''}`,
    actions: [
      { label: 'Cancelar', onClick: ({ close }) => close() },
      {
        label: 'Sí, aprobar', variant: 'primary', onClick: async ({ close }) => {
          close();
          try {
            const res = await Finance.applyInboxBatch(ready.map((x) => x.id));
            await loadAll({ silent: true });
            const skipped = res?.skipped?.length || 0;
            toast(`${res?.applied?.length || 0} aprobadas${skipped ? ` · ${skipped} quedan pendientes` : ''}`);
            if (state.inboxPending.length) setTimeout(inboxSheet, 220);
          } catch { toast('No se pudo aprobar; no se creó ningún movimiento', 'err'); }
        },
      },
    ],
  });
}

function auditSheet(tx) {
  sheet({
    title: 'Correo original',
    body: html`
      <p class="sheetText">Movimiento creado automáticamente a partir de esta alerta de Bancolombia.</p>
      <pre class="finRawText">${tx.source_raw_text || 'Sin texto guardado.'}</pre>`,
    actions: [{ label: 'Cerrar', onClick: ({ close }) => close() }],
  });
}

/* ============================ cambios propuestos (Money Admin) ============================ */
function catLabel(catId, subId) {
  const c = catById(catId); const s = subById(subId);
  if (!c) return 'Sin categoría';
  return `${c.emoji || ''} ${c.name}${s ? ' › ' + s.name : ''}`.trim();
}

/** Antes → después en palabras, a partir de lo que vio el bot (old_value) y lo que propone (new_value). */
function changeWords(r) {
  const o = r.old_value || {}; const v = r.new_value || {};
  const countsText = (ignored) => (ignored ? 'Ignorado (no cuenta en los totales)' : 'Cuenta en los totales');
  switch (r.change_type) {
    case 'category': return { what: 'Categoría', before: catLabel(o.category_id, o.subcategory_id), after: catLabel(v.category_id, v.subcategory_id) };
    case 'ignore': return { what: 'Ignorar', before: countsText(!!o.ignored), after: countsText(!!v.ignored) };
    case 'amount': return { what: 'Monto', before: money(o.amount), after: money(v.amount) };
    case 'description': return { what: 'Descripción', before: `“${o.description || ''}”`, after: `“${v.description || ''}”` };
    default: return { what: r.change_type, before: '—', after: '—' };
  }
}

/** La misma revisión que hace apply_change_request: si el movimiento ya no está como lo vio el bot, habrá conflicto. */
function changeIsStale(r) {
  const t = r.tx; const o = r.old_value || {};
  if (!t) return true;
  const same = (a, b) => (a ?? null) === (b ?? null);
  switch (r.change_type) {
    case 'category': return !same(o.category_id, t.category_id) || !same(o.subcategory_id, t.subcategory_id);
    case 'ignore': return !!o.ignored !== !!t.ignored;
    case 'amount': return n(o.amount) !== n(t.amount);
    case 'description': return !same(o.description, t.description);
    default: return false;
  }
}

function changeCardHTML(r) {
  const t = r.tx || {};
  const w = changeWords(r);
  return html`
    <article class="finChange" data-change="${r.id}">
      <div class="finChangeTx">
        <span><b>${t.description || TX_LABEL[t.type] || 'Movimiento'}</b>
          <small>${t.transaction_date ? `${fmtLongDay(t.transaction_date)} de ${t.transaction_date.slice(0, 4)}` : ''} · ${TX_LABEL[t.type] || ''}</small></span>
        <b class="finChangeAmt">${t.type === 'income' ? '+ ' : '− '}${money(t.amount)}</b>
      </div>
      <p class="finChangeDiff"><span class="finTag">${w.what}</span> <s>${w.before}</s> → <b>${w.after}</b></p>
      ${r.reason ? H`<p class="finChangeWhy">${r.reason}</p>` : ''}
      ${changeIsStale(r) ? H`<small class="finMissing">⚠ El movimiento cambió desde que se propuso: al aprobar quedará en conflicto y no se tocará.</small>` : ''}
      ${r.change_type === 'category' ? H`<label class="finChangeRule"><input type="checkbox" data-f="rule" ${r.save_merchant_rule ? 'checked' : ''}> Recordar para este comercio</label>` : ''}
      <div class="finChangeActions">
        <button class="finBtn finBtn--sm" type="button" data-act="chg-apply">✓ Aprobar</button>
        <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="chg-reject">Rechazar</button>
      </div>
    </article>`;
}

function changesBodyHTML() {
  const list = state.changeReqs;
  return html`
    <p class="sheetText">Money Admin propone corregir estos movimientos. Nada cambia hasta que lo apruebes.</p>
    ${list.length > 1 ? H`<button class="finBtn finBtn--sm" type="button" data-act="chg-apply-all">✓ Aprobar todo (${list.length})</button>` : ''}
    <div class="finChanges">${list.length ? raw(list.map(changeCardHTML).join(''))
    : H`<div class="finEmpty">Sin cambios pendientes 🎉</div>`}</div>`;
}

/** Casilla "Recordar para este comercio" de la tarjeta (null si no es de categoría). */
function ruleChoice(card) {
  const box = card?.querySelector('[data-f="rule"]');
  return box ? box.checked : null;
}

function changesSheet() {
  sheet({
    title: `Cambios propuestos (${state.changeReqs.length})`,
    body: changesBodyHTML(),
    onOpen: ({ root: r }) => {
      const refresh = async () => {
        await loadAll({ silent: true });
        $('.sheetBody', r).innerHTML = changesBodyHTML();
        $('.sheetHead h3', r).textContent = `Cambios propuestos (${state.changeReqs.length})`;
      };
      let busy = false;
      r.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn || busy) return;
        const act = btn.dataset.act;
        if (!['chg-apply', 'chg-reject', 'chg-apply-all'].includes(act)) return;
        busy = true;
        try {
          if (act === 'chg-apply-all') {
            let applied = 0; let conflicts = 0; let failed = 0;
            for (const card of r.querySelectorAll('[data-change]')) {
              try {
                const s = await Finance.applyChangeRequest(card.dataset.change, ruleChoice(card));
                if (s === 'applied') applied += 1;
                else if (s === 'conflict') conflicts += 1;
              } catch { failed += 1; }
            }
            toast(`${applied} aplicados${conflicts ? ` · ${conflicts} en conflicto (no se tocaron)` : ''}${failed ? ` · ${failed} con error` : ''}`, failed ? 'err' : undefined);
          } else {
            const card = btn.closest('[data-change]');
            if (act === 'chg-reject') {
              await Finance.rejectChangeRequest(card.dataset.change);
              toast('Cambio rechazado');
            } else if (await Finance.applyChangeRequest(card.dataset.change, ruleChoice(card)) === 'conflict') {
              toast('El movimiento cambió desde la propuesta: quedó en conflicto y no se tocó', 'err');
            } else {
              toast('Cambio aplicado');
            }
          }
          await refresh();
        } catch {
          toast('No se pudo guardar; el movimiento no cambió', 'err');
        } finally { busy = false; }
      });
    },
    actions: [{ label: 'Cerrar', onClick: ({ close }) => close() }],
  });
}

/* ============================ vista: DEUDAS ============================ */
function debtHTML(d) {
  const paid = d.status === 'paid';
  return html`
    <article class="finDebt ${paid ? 'is-paid' : ''}" data-debt="${d.id}">
      <div class="finDebtTop">
        <span class="finDebtState">${paid ? '✓ PAGADA' : '⏳ PENDIENTE'}</span>
        <span class="finDebtAmt">${money(d.amount)}</span>
      </div>
      <b>${d.person}</b>
      <p>${d.concept || 'Sin concepto'}</p>
      ${d.notes?H`<small class="finDebtNotes">${d.notes}</small>`:''}
      <small>Creada ${d.created_date || '—'}${paid && d.paid_at ? ' · pagada ' + d.paid_at.slice(0, 10) : ''}</small>
      ${!paid && d.due_date ? H`<p class="finDebtNext">📅 Próximo pago: <b>${d.due_date}</b>${d.due_date < todayISO() ? ' · vencida' : ''}</p>` : ''}
      <div class="finDebtActions">
        <button class="finBtn finBtn--sm ${paid ? 'finBtn--plain' : ''}" type="button" data-act="debt-toggle">${paid ? 'Marcar pendiente' : '✓ Marcar como pagada'}</button>
        <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="debt-edit">Editar</button>
        <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act="debt-del">Eliminar</button>
      </div>
    </article>`;
}

function viewDeudas() {
  const pendientes = state.debts.filter((d) => d.status !== 'paid')
    .sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')));
  const pagadas = state.debts.filter((d) => d.status === 'paid')
    .sort((a, b) => String(b.paid_at || '').localeCompare(String(a.paid_at || '')));
  const total = sumBy(pendientes, amt);
  const historico = sumBy(pagadas, amt);
  const next = pendientes.find((d) => d.due_date);
  return html`
    <div class="finPanel">
      <div class="finPanelHead">
        <div><span class="finTag finTag--lime">Obligaciones</span><h2>Deudas</h2></div>
        <button class="finBtn" type="button" data-act="debt-new">+ Nueva deuda</button>
      </div>

      <div class="finMini">
        <div class="finMiniBox finMiniBox--pink"><span>DEUDA REGISTRADA / ESTIMADA</span><b>${money(total)}</b></div>
        <div class="finMiniBox"><span>PAGADA HISTÓRICAMENTE</span><b>${money(historico)}</b></div>
        <div class="finMiniBox"><span>PRÓXIMO PAGO</span><b>${next ? next.due_date : '—'}</b>${next ? H`<small>${next.person} · ${money(next.amount)}</small>` : ''}</div>
      </div>

      ${pendientes.length
    ? H`<div class="finDebts">${raw(pendientes.map(debtHTML).join(''))}</div>`
    : H`<div class="finEmpty">Sin deudas pendientes. 🎉</div>`}

      ${state.snapshot?H`<p class="finNote">Saldos base estimados al corte; verifica exigibilidad. El mínimo anterior no se duplica como deuda.</p>${raw(snapshotObligations())}`:''}
      ${pagadas.length ? H`
        <details class="finDetails" style="margin-top:18px">
          <summary>▸ Deudas archivadas (${num(pagadas.length)}) · ${money(historico)}</summary>
          <div class="finDebts" style="padding-top:12px">${raw(pagadas.map(debtHTML).join(''))}</div>
        </details>` : ''}
    </div>`;
}

/* ============================ vista: ESTADÍSTICAS ============================ */
function donutHTML(slices, total, caption) {
  const R = 45; const W = 27; const C = 2 * Math.PI * R;
  let acc = 0;
  const arcs = slices.map((s, i) => {
    const dash = total ? (n(s.value) / total) * C : 0;
    const el = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${SLICE_COLORS[i % SLICE_COLORS.length]}"
      stroke-width="${W}" stroke-dasharray="${dash.toFixed(2)} ${(C - dash).toFixed(2)}"
      stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90 60 60)"/>`;
    acc += dash;
    return el;
  }).join('');
  return html`
    <figure class="finDonut">
      ${raw(`<svg viewBox="0 0 120 120" width="184" height="184" aria-hidden="true">
        <circle cx="60" cy="60" r="${R}" fill="none" stroke="#efeee2" stroke-width="${W}"/>${arcs}
        <circle cx="60" cy="60" r="${R - W / 2}" fill="#fff"/></svg>`)}
      <figcaption><span>${caption}</span><b>${money(total)}</b></figcaption>
    </figure>`;
}

function chartCard({ tag, title, slices, total, lead }) {
  const top = slices[0];
  return html`
    <div class="finPanel">
      <div class="finPanelHead"><div><span class="finTag finTag--lime">${tag}</span><h2>${title}</h2></div></div>
      ${top ? H`<p class="finInsight">${lead} <b>${top.emoji} ${top.name}</b>, con <b>${money(top.value)}</b>
        (${(total ? (top.value / total) * 100 : 0).toFixed(1)}%).</p>` : ''}
      ${slices.length ? H`
        <div class="finDonutWrap">
          ${raw(donutHTML(slices, total, 'TOTAL'))}
          <div class="finLegend">
            ${raw(slices.slice(0, 8).map((s, i) => html`
              <div>
                <i style="background:${SLICE_COLORS[i % SLICE_COLORS.length]}"></i>
                <span>${s.emoji} ${s.name}</span>
                <b>${(total ? (s.value / total) * 100 : 0).toFixed(1)}%</b>
              </div>`).join(''))}
          </div>
        </div>` : H`<div class="finEmpty">Sin datos en este periodo.</div>`}
    </div>`;
}

function barListHTML(rows, total) {
  return html`<div class="finBars">${raw(rows.map((r) => html`
    <div class="finBarRow">
      <span>${r.emoji} ${r.name}</span>
      <b>${money(r.value)}</b>
      <div class="finBar"><i style="width:${pct(r.value, total)}%"></i></div>
      <small>${pct(r.value, total)}% · ${num(r.count)} ${r.count === 1 ? 'movimiento' : 'movimientos'}</small>
    </div>`).join(''))}</div>`;
}

function viewEstadisticas() {
  const eng = monthEngine();
  const fm = freeMoney();
  const real = eng.list.filter(isRealExpense);
  const label = `${MESES[state.month - 1]} de ${state.year}`;

  const gastos = breakdown(real, byCat);
  const subs = breakdown(real, bySub).slice(0, 10);

  // Comparación con el mes anterior, por categoría.
  const py = state.month === 1 ? state.year - 1 : state.year;
  const pm = state.month === 1 ? 12 : state.month - 1;
  const prevEng = monthEngine(py, pm);
  const prevReal = prevEng.list.filter(isRealExpense);
  const prevMap = new Map(breakdown(prevReal, byCat).map((r) => [r.key, r]));
  const curMap = new Map(gastos.map((r) => [r.key, r]));
  const keys = new Set([...prevMap.keys(), ...curMap.keys()]);
  const cmp = [...keys].map((k) => {
    const c = curMap.get(k); const p = prevMap.get(k);
    const cur = c?.value || 0; const prev = p?.value || 0;
    return { name: (c || p).name, emoji: (c || p).emoji, cur, prev, delta: cur - prev };
  });
  const up = cmp.filter((r) => r.delta > 0).sort((a, b) => b.delta - a.delta);
  const down = cmp.filter((r) => r.delta < 0).sort((a, b) => a.delta - b.delta);

  const hormiga = hormigaTx(eng.list);
  const hormigaTotal = sumBy(hormiga, amt);
  const hormigaAvg = hormiga.length ? hormigaTotal / hormiga.length : 0;

  const cmpRow = (r) => html`
    <div class="finCmpRow">
      <span>${r.emoji} ${r.name}</span>
      <small>${money(r.prev)} → ${money(r.cur)}</small>
      <b class="${r.delta > 0 ? 'up' : 'down'}">${r.delta > 0 ? '▲ +' : '▼ −'}${money(Math.abs(r.delta))}</b>
    </div>`;

  return html`
    ${state.snapshot?raw(snapshotOverview(true)):''}
    <div class="finPanel" style="margin-bottom:20px">
      <div class="finPanelHead">
        <div><span class="finTag">Radiografía</span><h2>Estadísticas</h2><p>${label}</p></div>
      </div>
      <div class="finStats finStats--six">
        <div class="finStat finStat--in"><span>Ingresos del mes</span><b>${money(eng.t.income)}</b><small>sin contar reembolsos</small></div>
        <div class="finStat finStat--out"><span>Gastos reales</span><b>${money(eng.t.expense)}</b><small>fijos ${money(eng.t.fixed)} · variables ${money(eng.t.variable)}</small></div>
        <div class="finStat finStat--sav"><span>Ahorros realizados</span><b>${money(eng.t.saving)}</b><small>no cuentan como gasto</small></div>
        <div class="finStat finStat--bal"><span>Saldo disponible</span><b>${money(fm.saldo)}</b><small>${balanceDate()?'confirmado al '+balanceDate():'según registros'}</small></div>
        <div class="finStat finStat--free"><span>Dinero realmente libre</span><b>${money(fm.free)}</b><small>sin tocar obligaciones ni plan</small></div>
        <div class="finStat"><span>Tasa de ahorro</span><b>${eng.t.income?eng.savingRate+'%':'N/D'}</b><small>ahorro ÷ ingresos × 100</small></div>
      </div>
    </div>

    <div class="finTwo" style="margin-bottom:20px">
      <div class="finPanel">
        <div class="finPanelHead"><div><span class="finTag finTag--lime">¿Voy bien?</span><h2>Ritmo del mes</h2></div></div>
        <div class="finRhythm">
          <div class="finRhythmRow">
            <span>Ha transcurrido <b>${eng.elapsedPct}%</b> del mes</span>
            <div class="finBar finBar--thin"><i style="width:${eng.elapsedPct}%"></i></div>
          </div>
          <div class="finRhythmRow">
            <span>Has utilizado <b>${eng.usedPct}%</b> de tu presupuesto variable</span>
            <div class="finBar finBar--thin ${eng.usedPct > eng.elapsedPct + 5 ? 'is-over' : ''}"><i style="width:${Math.min(100, eng.usedPct)}%"></i></div>
          </div>
          <div class="finPace finPace--${eng.pace.key}" style="margin:6px 0 0">${eng.pace.dot} ${eng.pace.text}</div>
        </div>
        <div class="finMini" style="margin-top:16px">
          <div class="finMiniBox"><span>PROMEDIO DIARIO</span><b>${money(Math.round(eng.dailyAvg))}</b></div>
          <div class="finMiniBox"><span>PROMEDIO SEMANAL</span><b>${money(Math.round(eng.weeklyAvg))}</b></div>
          <div class="finMiniBox"><span>PRESUPUESTO VARIABLE</span><b>${money(eng.varBudget)}</b></div>
        </div>
        <p class="finNote">Solo cuenta el gasto variable real: los fijos se pagan una vez y los reembolsables no son tuyos.</p>
      </div>

      <div class="finPanel">
        <div class="finPanelHead"><div><span class="finTag finTag--lime">Si sigues así</span><h2>Proyección de ${MESES[state.month - 1].toLowerCase()}</h2></div></div>
        <div class="finProj">
          <div class="finProjRow"><span>Gasto proyectado</span><b>${money(eng.projExpense)}</b><small>fijos ${money(eng.fixedPaid + eng.fixedPending)} + variables ${money(eng.projVar)}</small></div>
          <div class="finProjRow"><span>Ahorro proyectado</span><b>${money(eng.projSaving)}</b><small>lo mayor entre ahorrado y planeado</small></div>
          <div class="finProjRow ${eng.projFree < 0 ? 'is-neg' : ''}"><span>Disponible proyectado</span><b>${money(eng.projFree)}</b><small>ingreso esperado ${money(eng.expectedIncome)} − gasto − ahorro</small></div>
        </div>
        <p class="finNote">Usa tu promedio diario de gasto variable, los fijos que faltan por pagar y el ahorro planeado. Cambia sola con cada movimiento.</p>
      </div>
    </div>

    <div class="finTwo" style="margin-bottom:20px">
      ${raw(chartCard({
    tag: '¿A dónde se fue?', title: 'Gasto por categoría', slices: gastos,
    total: eng.t.expense, lead: 'Tu mayor categoría de gasto es',
  }))}
      <div class="finPanel">
        <div class="finPanelHead"><div><span class="finTag finTag--lime">Al detalle</span><h2>Gasto por subcategoría</h2></div></div>
        ${subs.length ? raw(barListHTML(subs, eng.t.expense)) : H`<div class="finEmpty">Sin gastos este mes.</div>`}
      </div>
    </div>

    <div class="finTwo">
      <div class="finPanel">
        <div class="finPanelHead"><div><span class="finTag finTag--lime">Mes anterior</span><h2>Comparación</h2><p>${MESES[pm - 1]} ${money(prevEng.t.expense)} → ${MESES[state.month - 1]} ${money(eng.t.expense)}</p></div></div>
        ${cmp.length ? H`
          <p class="finGroupTitle">▲ Categorías que aumentaron</p>
          ${up.length ? raw(up.map(cmpRow).join('')) : H`<p class="finNote" style="margin:4px 0 10px">Ninguna.</p>`}
          <p class="finGroupTitle">▼ Categorías que disminuyeron</p>
          ${down.length ? raw(down.map(cmpRow).join('')) : H`<p class="finNote" style="margin:4px 0 10px">Ninguna.</p>`}` : H`<div class="finEmpty">Sin datos para comparar.</div>`}
      </div>

      <div class="finPanel">
        <div class="finPanelHead"><div><span class="finTag finTag--lime">Gastos hormiga</span><h2>Lo pequeño suma</h2></div></div>
        <div class="finMini">
          <div class="finMiniBox"><span>TOTAL DEL MES</span><b>${money(hormigaTotal)}</b></div>
          <div class="finMiniBox"><span>MOVIMIENTOS</span><b>${num(hormiga.length)}</b></div>
          <div class="finMiniBox"><span>PROMEDIO</span><b>${money(Math.round(hormigaAvg))}</b></div>
        </div>
        ${hormiga.length ? H`
          <p class="finInsight">Mecato, cafés, snacks y antojos se llevan <b>${pct(hormigaTotal, eng.t.variable)}%</b> de tu gasto variable.
          A este ritmo son <b>${money(Math.round(eng.elapsed ? (hormigaTotal / eng.elapsed) * eng.daysInMonth : 0))}</b> al mes.</p>
          ${raw(barListHTML(breakdown(hormiga, (t) => ({ key: norm(t.description) || 'x', name: t.description || 'Sin descripción', emoji: subById(t.subcategory_id)?.emoji || '🍫' })).slice(0, 8), hormigaTotal))}`
    : H`<div class="finEmpty">Sin gastos hormiga este mes. 👏</div>`}
        <p class="finNote">Los gastos reembolsables (como el parqueadero del trabajo) no entran aquí.</p>
      </div>
    </div>`;
}

/* ============================ estado financiero conciliado ============================ */
function snapshotAssets(type) {
  return (state.snapshot?.assets||[]).filter(a=>!type||a.type===type).map(a=>html`<div class="finSnapshotRow"><div><b>${a.label}</b><small>${a.certainty}${a.maturity?' · vence '+a.maturity:''}${a.yieldExpected!=null?' · rendimiento esperado '+money(a.yieldExpected):''}</small></div><strong>${money(a.amount)}</strong></div>`).join('');
}
function snapshotObligations() {
  const rows=state.snapshot?.obligations||[];
  if(!rows.length)return '';
  return html`<details class="finDetails finSnapshotSection"><summary>Obligaciones próximas y contingencias (${rows.length})</summary><p class="finNote">No se suman a la deuda pendiente. Fechas y estimaciones no prueban mora ni son pagos.</p>
    ${raw(rows.map(o=>html`<div class="finSnapshotRow"><div><b>${o.name}</b><small>${o.entity} · ${o.when}</small><small>${o.certainty}</small><small>${o.action}</small></div><strong>${o.estimate==null?'Por verificar':money(o.estimate)}</strong></div>`).join(''))}</details>`;
}
function snapshotOverview(compact=false) {
  const a=state.snapshot;if(!a)return '';
  const cash=liquidityAtCutoff(),assets=sumBy(a.assets||[],amt),debt=n(a.debtBase),monthly=n(a.essentialMonthly);
  return html`<section class="finPanel finSnapshot"><div class="finPanelHead"><div><span class="finTag finTag--lime">CORTE ${a.cutoff}</span><h2>Estado financiero</h2><p>Declaración y conciliación · cifras estimadas cuando se indica</p></div></div>
    <div class="finSnapshotGrid"><div><span>Liquidez al corte</span><b>${money(cash)}</b></div><div><span>Deuda base estimada</span><b>${money(debt)}</b></div><div><span>Activos identificados</span><b>${money(assets)}</b></div><div><span>Patrimonio estimado</span><b>${money(assets-debt)}</b></div><div><span>Gasto esencial mensual</span><b>${money(monthly)}</b></div><div><span>Autonomía al corte</span><b>${monthly>0?(cash/monthly*30).toFixed(1)+' días':'N/D'}</b></div></div>
    <p class="finNote">El patrimonio incluye bienes e inversiones, no es dinero disponible. Ingreso recurrente declarado: ${money(a.incomeRecurring)}. Este corte no sustituye futuras conciliaciones.</p>
    ${compact?H`<button class="finBtn finBtn--sm finBtn--plain" type="button" data-tab="estado">Ver estado detallado</button>`:''}</section>`;
}
function viewEstado() {
  if(!state.snapshot)return html`<div class="finPanel"><h2>Estado financiero</h2><p class="finNote">Aún no hay un corte conciliado disponible.</p></div>`;
  const a=state.snapshot,pr=a.provisions||{},base=a.debtCutoff||{};
  return html`${raw(snapshotOverview())}<div class="finTwo">
    <section class="finPanel"><div class="finPanelHead"><div><span class="finTag">Activos al corte</span><h2>Liquidez y patrimonio</h2></div></div>${raw(snapshotAssets())}</section>
    <section class="finPanel"><div class="finPanelHead"><div><span class="finTag finTag--lime">Plan de emergencia al corte</span><h2>Prioridades y proyección</h2></div></div>
    <div class="finSnapshotGrid"><div><span>Faltante inmediato si mínimo sigue impago</span><b>${money(pr.immediateGap)}</b></div><div><span>Brecha mínima de supervivencia</span><b>${money(pr.survivalGap)}</b></div><div><span>Brecha de estabilización</span><b>${money(pr.stabilizationGap)}</b></div><div><span>Fondo emergencia a 3 meses</span><b>${money(pr.emergencyTarget)}</b></div></div>
    <p class="finNote">${pr.notes||''} Horizonte: ${pr.projectionEnd||'—'}.</p>
    <div class="finSnapshotSection"><h3>Tarjeta al corte</h3><div class="finSnapshotRow"><span>Saldo COP declarado</span><strong>${money(base.creditCOP)}</strong></div><div class="finSnapshotRow"><span>Saldo USD declarado</span><strong>USD ${num(base.creditUSD)}</strong></div><div class="finSnapshotRow"><span>TRM referencial</span><strong>${money(base.trm)}</strong></div><div class="finSnapshotRow"><span>Mínimo anterior provisionado (no sumado a deuda)</span><strong>${money(base.cardMinimumPrevious)}</strong></div><p class="finNote">${base.cardMinimumNote||''}</p></div></section>
    </div><section class="finPanel" style="margin-top:18px">${raw(snapshotObligations())}</section>`;
}

/* ============================ pintado ============================ */
const VIEWS = {
  estado: viewEstado,
  movimientos: viewMovimientos,
  presupuesto: viewPresupuesto,
  ahorros: viewAhorros,
  categorias: viewCategorias,
  deudas: viewDeudas,
  estadisticas: viewEstadisticas,
};

function paint() {
  if (!root) return;
  const p = profile();
  const dupeCount = visibleDupes().length;
  const dupeHidden = readDismissedDupes().size;
  root.innerHTML = html`
    <section class="fin">
      <header class="finTop">
        <div class="finBrand">
          <span class="finAvatar">AS</span>
          <div>
            <h1>FINANZAS</h1>
            <p class="finWho"><i>◆</i> ${p?.name || 'Perfil'}${p?.account_label ? ' · ' + p.account_label : ''}</p>
          </div>
        </div>
        <div class="finTopRight">
          <div class="finTopBtns">
            ${state.changeReqs.length ? H`<button class="finBtn finBtn--plain finBtn--alert" type="button" data-act="changes">📝 Cambios propuestos (${state.changeReqs.length})</button>` : ''}
            ${state.inboxPending.length ? H`<button class="finBtn finBtn--plain finBtn--alert" type="button" data-act="inbox">📥 Bandeja (${state.inboxPending.length})</button>` : ''}
            ${(dupeCount || dupeHidden) ? H`<button class="finBtn finBtn--plain" type="button" data-act="dupes">${dupeCount ? `Posibles duplicados (${dupeCount})` : 'Posibles duplicados'}</button>` : ''}
            <button class="finBtn finBtn--plain" type="button" data-act="tools">Exportar</button>
          </div>
          <small>✓ Sincronizado · PC + celular</small>
        </div>
      </header>

      <div class="finMonth">
        <button class="finArrow" type="button" data-act="prev" aria-label="Mes anterior">‹</button>
        <span class="finMonthName">${MESES[state.month - 1]} de ${state.year}</span>
        <button class="finArrow" type="button" data-act="next" aria-label="Mes siguiente">›</button>
      </div>

      ${raw(statsHTML())}

      <nav class="finTabs">
        ${raw(TABS.map((t) => `<button type="button" data-tab="${t.id}"
          aria-current="${state.tab === t.id}">${esc(t.label)}</button>`).join(''))}
      </nav>

      <div class="finBody">${raw((VIEWS[state.tab] || viewMovimientos)())}</div>
    </section>
    <button class="finFab" type="button" data-act="tx-new" aria-label="Nuevo movimiento">+</button>`;
}

/* ============================ acento de color ============================ */
/** Pinta la interfaz con el acento elegido por el perfil. */
function aplicarAcento(perfil) {
  const a = ACCENTS[perfil?.accent] || ACCENTS.lima;
  const raiz = document.documentElement.style;
  raiz.setProperty('--fn-lime', a.base);
  raiz.setProperty('--fn-lime-deep', a.deep);
  raiz.setProperty('--fn-lime-soft', a.soft);
}

function limpiarAcento() {
  const raiz = document.documentElement.style;
  ['--fn-lime', '--fn-lime-deep', '--fn-lime-soft'].forEach((v) => raiz.removeProperty(v));
}

/* ============================ exportar a PDF ============================ */
/** Arma una hoja imprimible y abre el diálogo del sistema (Guardar como PDF). */
function exportarPDF(rango) {
  const p = profile();
  const hoy = todayISO();
  let lista = state.tx;
  let titulo = 'Todo el historial';

  if (rango === 'mes') {
    lista = monthTx();
    titulo = `${MESES[state.month - 1]} de ${state.year}`;
  } else if (rango === 'anio') {
    const y = String(state.year);
    lista = state.tx.filter((t) => t.transaction_date.startsWith(y));
    titulo = `Año ${y}`;
  }

  // Los ignorados no salen en el informe.
  lista = withoutIgnored(lista).sort((a, b) => (a.transaction_date < b.transaction_date ? 1 : -1));
  const t = totals(lista);

  const filas = lista.map((x) => {
    const c = catById(x.category_id); const sub = subById(x.subcategory_id); const g = goalById(x.goal_id);
    let tipo = TX_LABEL[x.type] || x.type;
    if (isReimbursable(x)) tipo += x.reimbursed_at ? ' (reembolsado)' : ' (reembolsable)';
    const signo = isIncome(x) || isWithdrawal(x) ? '+' : '−';
    return `<tr>
      <td>${esc(x.transaction_date)}</td>
      <td>${esc(x.description || sub?.name || c?.name || g?.name || 'Movimiento')}</td>
      <td>${esc(g ? 'Meta: ' + g.name : [c?.name, sub?.name].filter(Boolean).join(' · '))}</td>
      <td>${esc(tipo)}</td>
      <td class="r ${x.type}">${signo} ${esc(money(x.amount))}</td>
    </tr>`;
  }).join('');

  const deudas = state.debts.filter((d) => d.status !== 'paid');
  const plan = activeBudgets();

  const hoja = document.createElement('div');
  hoja.id = 'printArea';
  hoja.innerHTML = `
    <header>
      <h1>AS FINANZAS</h1>
      <p><b>${esc(p?.name || '')}</b>${p?.account_label ? ' · ' + esc(p.account_label) : ''}</p>
      <p>${esc(titulo)} · generado el ${esc(hoy)} · AS Home v${esc(APP_VERSION)}</p>
    </header>
    <table class="tot">
      <tr><th>Ingresos</th><th>Gastos reales</th><th>Ahorro</th><th>Balance</th></tr>
      <tr><td>${esc(money(t.income))}</td><td>${esc(money(t.expense))}</td><td>${esc(money(t.saving))}</td><td>${esc(money(t.income - t.expense - t.saving))}</td></tr>
    </table>
    <h2>Movimientos (${lista.length})</h2>
    ${lista.length ? `<table class="mov">
      <thead><tr><th>Fecha</th><th>Descripción</th><th>Categoría</th><th>Tipo</th><th class="r">Monto</th></tr></thead>
      <tbody>${filas}</tbody></table>` : '<p>Sin movimientos en este rango.</p>'}
    ${plan.length ? `<h2>Plan</h2>
      <table class="mov"><thead><tr><th>Obligación</th><th>Grupo</th><th>Frecuencia</th><th class="r">Monto</th></tr></thead>
      <tbody>${plan.map((b) => `<tr><td>${esc(b.name)}</td><td>${esc(KINDS[b.kind]?.label || b.kind)}</td>
        <td>${b.period === 'week' ? 'Semanal' : 'Mensual'}</td>
        <td class="r">${esc(money(b.amount))}</td></tr>`).join('')}</tbody></table>` : ''}
    ${deudas.length ? `<h2>Deudas pendientes</h2>
      <table class="mov"><thead><tr><th>Persona</th><th>Concepto</th><th>Vence</th><th class="r">Monto</th></tr></thead>
      <tbody>${deudas.map((d) => `<tr><td>${esc(d.person)}</td><td>${esc(d.concept || '')}</td>
        <td>${esc(d.due_date || '—')}</td><td class="r">${esc(money(d.amount))}</td></tr>`).join('')}</tbody></table>` : ''}
    <footer>Documento generado por AS Home para uso personal.</footer>`;

  document.getElementById('printArea')?.remove();
  document.body.appendChild(hoja);
  document.body.classList.add('is-printing');

  const limpiar = () => {
    document.body.classList.remove('is-printing');
    hoja.remove();
    window.removeEventListener('afterprint', limpiar);
  };
  window.addEventListener('afterprint', limpiar);
  setTimeout(() => { window.print(); setTimeout(limpiar, 1200); }, 60);
}

/* ============================ menú de Finanzas ============================ */
function accionMenu(m) {
  const p = profile();

  if (m === 'nombre') {
    return simpleSheet({
      title: 'Cambiar nombre de usuario',
      fields: [
        { key: 'name', label: 'Nombre', value: p?.name || '' },
        { key: 'emoji', label: 'Emoji', value: p?.emoji || '👤' },
        { key: 'account_label', label: 'Cuenta asociada', value: p?.account_label || '', placeholder: 'Bancolombia Ahorros' },
      ],
      onSave: (v) => Finance.updateProfile(state.profileId, {
        name: v.name.trim() || p?.name,
        emoji: v.emoji.trim() || '👤',
        account_label: v.account_label.trim(),
      }),
    });
  }


  if (m === 'pdf') {
    return sheet({
      title: 'Exportar a PDF',
      body: html`
        <p class="sheetText">Se abre el diálogo de impresión: elige <b>Guardar como PDF</b>.
        Funciona igual en el computador y en el celular.</p>
        <div class="finMenu">
          <button class="finMenuItem" type="button" data-r="mes">
            <i>📅</i><span><b>${MESES[state.month - 1]} de ${state.year}</b><small>Solo el mes que estás viendo</small></span>
          </button>
          <button class="finMenuItem" type="button" data-r="anio">
            <i>🗓️</i><span><b>Año ${state.year}</b><small>Los doce meses</small></span>
          </button>
          <button class="finMenuItem" type="button" data-r="todo">
            <i>📚</i><span><b>Todo el historial</b><small>Cada movimiento registrado</small></span>
          </button>
        </div>`,
      onOpen: ({ root: r, close }) => {
        $$('[data-r]', r).forEach((b) => b.addEventListener('click', () => {
          close();
          setTimeout(() => exportarPDF(b.dataset.r), 220);
        }));
      },
      actions: [{ label: 'Cancelar', onClick: ({ close }) => close() }],
    });
  }

  if (m === 'salir') {
    return confirmSheet('Cerrar sesión', 'Tendrás que volver a entrar con tu correo y contraseña en este dispositivo.', async () => {
      await cerrarSesion();
      location.reload();
    });
  }
}

/* ============================ hojas ============================ */
const field = (label, inner) => html`<div class="finField"><label>${label}</label>${raw(inner)}</div>`;

function optionList(items, selected, mapper) {
  return items.map((i) => {
    const { value, label } = mapper(i);
    return `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
  }).join('');
}

/** Efecto de un movimiento sobre el saldo de su meta (+ ingreso, − retiro). */
const goalDelta = (t) => (isSaving(t) ? amt(t) : isWithdrawal(t) ? -amt(t) : 0);

async function applyGoal(goalId, delta) {
  const g = goalById(goalId);
  if (!g || !delta) return;
  await Finance.updateGoal(g.id, { current: Math.max(0, n(g.current) + delta) });
}

/** Tipo de gasto según categoría (fijos mensuales) o presupuesto fijo vinculado. */
function spendTypeFor(type, categoryId, subcategoryId) {
  if (type === 'income') return 'income';
  if (type === 'saving' || type === 'withdrawal') return 'saving';
  if (catById(categoryId)?.kind === 'fixed') return 'fixed';
  if (subcategoryId && fixedLines().some((b) => b.subcategory_id === subcategoryId)) return 'fixed';
  return 'variable';
}

/* ============================ manual vs automático ============================ */
const DUPE_DISMISS = 'ashub:dupe-dismiss:';

function readDismissedDupes() {
  try {
    const raw = localStorage.getItem(DUPE_DISMISS + state.profileId);
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list : []);
  } catch { return new Set(); }
}

function dismissDupe(pair) {
  const set = readDismissedDupes();
  set.add(`${pair.manual.id}:${pair.automatic.id}`);
  try { localStorage.setItem(DUPE_DISMISS + state.profileId, JSON.stringify([...set])); } catch { /* cuota */ }
}

function clearDismissedDupes() {
  try { localStorage.removeItem(DUPE_DISMISS + state.profileId); } catch { /* noop */ }
}

function visibleDupes() {
  const hidden = readDismissedDupes();
  return findDuplicatePairs(withoutIgnored(state.tx)).filter((p) => !hidden.has(`${p.manual.id}:${p.automatic.id}`));
}

function txWhen(t) {
  return `${fmtLongDay(t.transaction_date)} · ${money(t.amount)} · ${TX_LABEL[t.type] || t.type}`;
}

/** Copia al automático lo que la persona anotó, sin tocar hora, monto ni origen. */
async function linkOntoAutomatic(auto, payload, { description = true, category = true } = {}) {
  const patch = {};
  const desc = (payload.description || '').trim();
  if (description && desc) patch.description = desc;
  if (category && payload.category_id) {
    patch.category_id = payload.category_id;
    patch.subcategory_id = payload.subcategory_id || null;
    patch.spend_type = payload.spend_type || spendTypeFor(payload.type, payload.category_id, payload.subcategory_id);
  }
  if (payload.type === 'expense' && category) {
    patch.reimbursable = !!payload.reimbursable;
    patch.reimburse_by = payload.reimbursable ? (payload.reimburse_by || '') : '';
    if (!payload.reimbursable) { patch.reimbursed_at = null; patch.reimbursement_id = null; }
  }
  if (Object.keys(patch).length) await Finance.updateTransaction(auto.id, patch);
}

/**
 * Si ya hay un automático parecido, pregunta antes de crear otro.
 * Devuelve true si abrió la pregunta (el guardado normal no debe seguir).
 */
function interceptManualDuplicate(payload, { close, okText }) {
  const twins = findAutomaticTwins(withoutIgnored(state.tx), payload);
  if (!twins.length) return false;
  close();
  setTimeout(() => sameMovementSheet(payload, twins, okText), 220);
  return true;
}

function sameMovementSheet(payload, twins, okText) {
  const rows = twins.map((t) => html`
    <div class="finDupe" data-twin="${t.id}">
      <div>
        <b>${t.description || 'Sin descripción'}</b>
        <small>Automático · ${txWhen(t)}${catById(t.category_id) ? ' · ' + catById(t.category_id).name : ''}</small>
      </div>
      <div class="finDupeActs">
        <button class="finBtn finBtn--sm" type="button" data-link="${t.id}">Sí, es este</button>
      </div>
    </div>`).join('');
  sheet({
    title: '¿Es este mismo?',
    body: html`
      <p class="sheetText">Ya hay un movimiento automático con el mismo valor, el mismo tipo y a lo sumo un día de diferencia. Si es el mismo, se liga y no queda dos veces. El del banco conserva la hora de la alerta.</p>
      <div class="finLines">${raw(rows)}</div>`,
    onOpen: ({ root: r, close }) => {
      r.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-link]');
        if (!btn) return;
        const auto = twins.find((t) => t.id === btn.dataset.link);
        if (!auto) return;
        btn.disabled = true;
        try {
          await linkOntoAutomatic(auto, payload);
          close();
          await loadAll({ silent: true });
          toast('Ligado al movimiento automático, sin duplicar');
        } catch { btn.disabled = false; toast('No se pudo ligar', 'err'); }
      });
    },
    actions: [
      { label: 'Descartar', onClick: ({ close }) => { close(); toast('No se guardó'); } },
      {
        label: 'No, es otro', onClick: async ({ close }) => {
          try {
            await Finance.addTransaction(payload);
            await applyGoal(payload.goal_id, goalDelta(payload));
            close();
            await loadAll({ silent: true });
            toast(okText);
          } catch { toast('No se pudo guardar', 'err'); }
        },
      },
    ],
  });
}

function dupePairHTML(pair) {
  const catOf = (t) => {
    const c = catById(t.category_id);
    const s = subById(t.subcategory_id);
    return [c?.name, s?.name].filter(Boolean).join(' › ');
  };
  return html`
    <article class="finDupe" data-pair="${pair.manual.id}:${pair.automatic.id}">
      <div>
        <b>Del banco: ${pair.automatic.description || 'Sin descripción'}</b>
        <small>${txWhen(pair.automatic)}${catOf(pair.automatic) ? ' · ' + catOf(pair.automatic) : ''}</small>
      </div>
      <div>
        <b>Anotado a mano: ${pair.manual.description || 'Sin descripción'}</b>
        <small>${txWhen(pair.manual)}${catOf(pair.manual) ? ' · ' + catOf(pair.manual) : ''}${pair.days ? ' · ' + pair.days + ' día de diferencia' : ''}</small>
      </div>
      <div class="finDupeActs">
        <button class="finBtn finBtn--sm" type="button" data-dupe="keep-auto">Dejar el del banco</button>
        <button class="finBtn finBtn--sm finBtn--plain" type="button" data-dupe="different">No son el mismo</button>
      </div>
    </article>`;
}

function keepAutomaticSheet(pair) {
  const manualDesc = (pair.manual.description || '').trim();
  sheet({
    title: 'Dejar el del banco',
    body: html`
      <p class="sheetText">Se borra solo el que anotaste a mano (<b>${pair.manual.description || 'sin descripción'}</b>, ${money(pair.manual.amount)}). El del correo se queda, con la hora de la alerta.</p>
      ${manualDesc || pair.manual.category_id ? H`<label class="finCheckbox">
        <input type="checkbox" data-f="carry">
        <span>Pasar al del banco la categoría y la descripción que anoté</span>
      </label>` : ''}`,
    onOpen: ({ root: r, close }) => {
      r.__save = async () => {
        const carry = !!$('[data-f="carry"]', r)?.checked;
        try {
          if (carry) {
            await linkOntoAutomatic(pair.automatic, {
              description: pair.manual.description,
              category_id: pair.manual.category_id,
              subcategory_id: pair.manual.subcategory_id,
              spend_type: pair.manual.spend_type,
              type: pair.manual.type,
              reimbursable: pair.manual.reimbursable,
              reimburse_by: pair.manual.reimburse_by,
            });
          }
          await Finance.removeTransaction(pair.manual.id);
          await applyGoal(pair.manual.goal_id, -goalDelta(pair.manual));
          close();
          await loadAll({ silent: true });
          toast('Quedó el movimiento del banco');
          if (visibleDupes().length) setTimeout(dupesSheet, 220);
        } catch { toast('No se pudo actualizar', 'err'); }
      };
    },
    actions: [
      { label: 'Cancelar', onClick: ({ close }) => { close(); setTimeout(dupesSheet, 220); } },
      { label: 'Sí, borrar el manual', variant: 'danger', onClick: ({ root: r }) => r.__save?.() },
    ],
  });
}

function dupesSheet() {
  const pairs = visibleDupes();
  const hidden = readDismissedDupes().size;
  sheet({
    title: 'Posibles duplicados',
    body: html`
      <p class="sheetText">Uno lo anotaste tú y el otro entró del correo del banco, con el mismo valor y a lo sumo un día de diferencia. No borré ninguno. Si confirmas, se quita el manual y se queda el del banco.</p>
      ${pairs.length ? raw(pairs.map(dupePairHTML).join('')) : H`<div class="finEmpty">Nada pendiente por revisar.</div>`}
      ${hidden ? H`<p class="finNote"><button class="finLink" type="button" data-dupe="reset">Volver a mostrar los que marqué como distintos (${hidden})</button></p>` : ''}`,
    onOpen: ({ root: r, close }) => {
      r.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-dupe]');
        if (!btn) return;
        if (btn.dataset.dupe === 'reset') {
          clearDismissedDupes();
          close();
          setTimeout(dupesSheet, 220);
          return;
        }
        const key = btn.closest('[data-pair]')?.dataset.pair;
        const pair = pairs.find((p) => `${p.manual.id}:${p.automatic.id}` === key);
        if (!pair) return;
        if (btn.dataset.dupe === 'different') {
          dismissDupe(pair);
          close();
          toast('Listo: ese par se queda como está');
          if (visibleDupes().length || readDismissedDupes().size) setTimeout(dupesSheet, 220);
          return;
        }
        if (btn.dataset.dupe === 'keep-auto') {
          close();
          setTimeout(() => keepAutomaticSheet(pair), 220);
        }
      });
    },
    actions: [{ label: 'Cerrar', onClick: ({ close }) => close() }],
  });
}

function txSheet(tx, inboxItem) {
  const editing = !!tx;
  const guess = inboxItem?.parsed;
  const alertDay = inboxItem ? dayOf(inboxItem.received_at) : '';
  const data = {
    type: tx?.type || guess?.type || 'expense',
    amount: tx ? n(tx.amount) : (guess?.amount || ''),
    date: tx?.transaction_date || alertDay || todayISO(),
    category_id: tx?.category_id || guess?.category_id || '',
    subcategory_id: tx?.subcategory_id || guess?.subcategory_id || '',
    goal_id: tx?.goal_id || state.goals[0]?.id || '',
    description: tx?.description || guess?.description || '',
    reimbursable: tx ? !!tx.reimbursable : asBool(guess?.reimbursable),
    reimburse_by: tx?.reimburse_by || guess?.reimburse_by || '',
  };
  const seg = data.type === 'income' ? 'income' : (data.type === 'expense' ? 'expense' : 'saving');
  let segType = seg;
  let savingDir = data.type === 'withdrawal' ? 'withdrawal' : 'saving';

  const catOpts = (type) => {
    const kinds = type === 'income' ? ['income'] : ['fixed', 'variable'];
    const list = state.cats.filter((c) => kinds.includes(c.kind));
    const current = data.category_id && catById(data.category_id);
    if (current && !list.some((c) => c.id === current.id)) list.unshift(current);
    return list;
  };

  sheet({
    title: editing ? 'Editar movimiento' : (inboxItem ? 'Completar movimiento' : 'Nuevo movimiento'),
    body: html`
      <div class="finForm">
        ${inboxItem ? H`<p class="sheetText">Del correo: <b>${inboxItem.subject || 'alerta de Bancolombia'}</b>.
          La fecha queda en ${alertDay || 'el día de la alerta'}${timeOf(inboxItem.received_at) ? ' y la hora a las ' + timeOf(inboxItem.received_at) : ''} (Bogotá), no a la hora en que apruebas.
          Revisa categoría y reembolso antes de guardar${!guess ? ' (no se reconoció el formato, complétalos a mano)' : ''}.</p>
          ${raw(inboxFactsHTML(inboxItem))}
          ${guess?.note ? H`<p class="sheetText">Nota del correo: ${guess.note}</p>` : ''}` : ''}
        <div class="finSeg" data-seg="type">
          <button type="button" data-v="expense" aria-pressed="${segType === 'expense'}">Gasto</button>
          <button type="button" data-v="income" aria-pressed="${segType === 'income'}">Ingreso</button>
          <button type="button" data-v="saving" aria-pressed="${segType === 'saving'}">Ahorro</button>
        </div>
        <div class="finSeg finSeg--sub" data-seg="dir" ${segType === 'saving' ? '' : 'hidden'}>
          <button type="button" data-v="saving" aria-pressed="${savingDir === 'saving'}">→ Ingresar a la meta</button>
          <button type="button" data-v="withdrawal" aria-pressed="${savingDir === 'withdrawal'}">← Retirar de la meta</button>
        </div>
        ${raw(field('Monto', `<input type="text" inputmode="numeric" autocomplete="off" data-f="amount" value="${formatCOPInput(data.amount)}" placeholder="$0">`))}
        ${raw(field('Fecha', `<input type="date" data-f="date" value="${data.date}"${inboxItem ? ' readonly' : ''}>`))}
        <div data-block="goal" ${segType === 'saving' ? '' : 'hidden'}>
          ${raw(field('Meta de ahorro', `<select data-f="goal_id">${
  optionList(state.goals, data.goal_id, (g) => ({ value: g.id, label: `🎯 ${g.name} · ${money(g.current)} / ${money(g.target)}` }))}</select>`))}
        </div>
        <div data-block="cats" ${segType === 'saving' ? 'hidden' : ''}>
          <div class="finFieldRow">
            ${raw(field('Categoría', `<select data-f="category_id"><option value="">— elige —</option>${
  optionList(catOpts(data.type), data.category_id, (c) => ({ value: c.id, label: `${c.emoji || ''} ${c.name}` }))}</select>`))}
            <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act-local="cat-edit" aria-label="Modificar categoría">✎</button>
          </div>
          <div class="finFieldRow" style="margin-top:14px">
            ${raw(field('Subcategoría', '<select data-f="subcategory_id"><option value="">— elige —</option></select>'))}
            <button class="finBtn finBtn--sm finBtn--plain" type="button" data-act-local="sub-edit" aria-label="Modificar subcategoría">✎</button>
          </div>
        </div>
        ${raw(field(segType === 'saving' && savingDir === 'withdrawal' ? 'Motivo' : 'Descripción', `<input type="text" data-f="description" list="txDescList" autocomplete="off" value="${esc(data.description)}" placeholder="Opcional">`))}
        ${raw(`<datalist id="txDescList">${descHistory().map((d) => `<option value="${esc(d)}">`).join('')}</datalist>`)}
        <div data-block="reimb" ${segType === 'expense' ? '' : 'hidden'}>
          <label class="finCheckbox">
            <input type="checkbox" data-f="reimbursable" ${data.reimbursable ? 'checked' : ''}>
            <span>Reembolsable · el dinero vuelve, no consume tu presupuesto</span>
          </label>
          <div data-block="payer" style="margin-top:12px" ${data.reimbursable ? '' : 'hidden'}>
            ${raw(field('¿Quién reembolsa?', `<input type="text" data-f="reimburse_by" list="txPayerList" autocomplete="off" value="${esc(data.reimburse_by)}" placeholder="Dead Camera">`))}
            ${raw(`<datalist id="txPayerList">${payerHistory().map((d) => `<option value="${esc(d)}">`).join('')}</datalist>`)}
            ${tx?.reimbursed_at ? H`<p class="finNote" style="margin-top:8px">✓ Conciliado el ${tx.reimbursed_at.slice(0, 10)}.
              <button class="finLink" type="button" data-act-local="unreconcile">Volver a pendiente</button></p>` : ''}
          </div>
        </div>
      </div>`,
    onOpen: ({ root: r, close }) => {
      const get = (f) => $(`[data-f="${f}"]`, r);
      const block = (k) => $(`[data-block="${k}"]`, r);
      let unreconcile = false;
      bindCOPInput(get('amount'));

      const paintSubs = () => {
        const sel = get('subcategory_id');
        const list = state.subs.filter((s) => s.category_id === get('category_id').value);
        sel.innerHTML = '<option value="">— elige —</option>'
          + optionList(list, data.subcategory_id, (s) => ({ value: s.id, label: `${s.emoji || ''} ${s.name}` }));
      };
      const paintCats = () => {
        const sel = get('category_id');
        sel.innerHTML = '<option value="">— elige —</option>'
          + optionList(catOpts(data.type), data.category_id, (c) => ({ value: c.id, label: `${c.emoji || ''} ${c.name}` }));
        paintSubs();
      };
      const syncBlocks = () => {
        const saving = segType === 'saving';
        $('[data-seg="dir"]', r).hidden = !saving;
        block('goal').hidden = !saving;
        block('cats').hidden = saving;
        block('reimb').hidden = segType !== 'expense';
        block('payer').hidden = !get('reimbursable').checked;
        $('label', get('description').closest('.finField')).textContent = saving && savingDir === 'withdrawal' ? 'Motivo' : 'Descripción';
      };
      paintSubs();

      $$('[data-seg="type"] button', r).forEach((btn) => btn.addEventListener('click', () => {
        segType = btn.dataset.v;
        data.type = segType === 'saving' ? savingDir : segType;
        $$('[data-seg="type"] button', r).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        data.category_id = ''; data.subcategory_id = '';
        paintCats();
        syncBlocks();
      }));
      $$('[data-seg="dir"] button', r).forEach((btn) => btn.addEventListener('click', () => {
        savingDir = btn.dataset.v;
        data.type = savingDir;
        $$('[data-seg="dir"] button', r).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        syncBlocks();
      }));
      get('category_id').addEventListener('change', () => { data.subcategory_id = ''; paintSubs(); });
      get('reimbursable').addEventListener('change', syncBlocks);

      // Al repetir una descripción conocida se rellena lo demás como la última vez.
      get('description').addEventListener('change', () => {
        if (segType !== 'expense') return;
        const key = norm(get('description').value);
        if (!key) return;
        const prev = state.tx.find((t) => isExpense(t) && norm(t.description) === key);
        if (!prev) return;
        if (!get('category_id').value && prev.category_id) {
          data.category_id = prev.category_id; data.subcategory_id = prev.subcategory_id || '';
          paintCats();
        }
        if (prev.reimbursable && !editing) {
          get('reimbursable').checked = true;
          get('reimburse_by').value = prev.reimburse_by || '';
          syncBlocks();
        }
      });

      $('[data-act-local="cat-edit"]', r).addEventListener('click', () => {
        const cat = catById(get('category_id').value);
        if (!cat) return toast('Elige una categoría primero', 'err');
        categorySheet(cat, null, () => { data.category_id = cat.id; paintCats(); });
      });
      $('[data-act-local="sub-edit"]', r).addEventListener('click', () => {
        const sub = subById(get('subcategory_id').value);
        const catId = get('category_id').value;
        if (!sub) return toast('Elige una subcategoría primero', 'err');
        subSheet(catId, sub, () => { data.subcategory_id = sub.id; paintSubs(); });
      });
      $('[data-act-local="unreconcile"]', r)?.addEventListener('click', (e) => {
        unreconcile = true;
        e.target.replaceWith('Se marcará como pendiente al guardar.');
      });

      r.__save = async () => {
        const type = segType === 'saving' ? savingDir : segType;
        const saving = type === 'saving' || type === 'withdrawal';
        const categoryId = saving ? null : (get('category_id').value || null);
        const subId = saving ? null : (get('subcategory_id').value || null);
        const reimbursable = type === 'expense' && get('reimbursable').checked;
        const payload = {
          profile_id: (inboxItem && inboxItem.profile_id) || state.profileId,
          type,
          amount: parseCOP(get('amount').value),
          transaction_date: (inboxItem && alertDay) || get('date').value || todayISO(),
          category_id: categoryId,
          subcategory_id: subId,
          goal_id: saving ? (get('goal_id').value || null) : null,
          spend_type: spendTypeFor(type, categoryId, subId),
          description: get('description').value.trim(),
          reimbursable,
          reimburse_by: reimbursable ? get('reimburse_by').value.trim() : '',
        };
        if (!reimbursable || unreconcile) { payload.reimbursed_at = null; payload.reimbursement_id = null; }
        if (!Number.isSafeInteger(payload.amount) || payload.amount <= 0) {
          toast('Escribe un monto válido mayor que cero', 'err'); return;
        }
        if (saving && !payload.goal_id) { toast('Crea una meta de ahorro primero', 'err'); return; }
        // El momento del movimiento se fija al crearlo y no se toca al editar,
        // para no reescribir la hora real de algo registrado antes.
        // Desde la bandeja, la hora es la del correo (received_at): la pone la RPC.
        if (!editing && !inboxItem) payload.occurred_at = new Date().toISOString();
        try {
          if (editing) {
            await Finance.updateTransaction(tx.id, payload);
            // La meta se ajusta por diferencia: primero se deshace lo viejo, luego se aplica lo nuevo.
            if (goalDelta(tx) || goalDelta(payload)) {
              await applyGoal(tx.goal_id, -goalDelta(tx));
              await applyGoal(payload.goal_id, goalDelta(payload));
            }
          } else if (inboxItem) {
            // Movimiento + fila applied en una sola transacción (finance_inbox_apply).
            // La RPC fija source, source_message_id, el texto del correo y occurred_at.
            await Finance.applyInbox(inboxItem.id, payload);
            await applyGoal(payload.goal_id, goalDelta(payload));
          } else if (interceptManualDuplicate(payload, {
            close,
            okText: saving ? 'Ahorro registrado' : 'Movimiento guardado',
          })) {
            return;
          } else {
            await Finance.addTransaction(payload);
            await applyGoal(payload.goal_id, goalDelta(payload));
          }
          close();
          await loadAll({ silent: true });
          toast(editing ? 'Movimiento actualizado' : (saving ? 'Ahorro registrado' : 'Movimiento guardado'));
        } catch { toast('No se pudo guardar', 'err'); }
      };
    },
    actions: [
      { label: 'Cancelar', onClick: ({ close }) => close() },
      { label: 'Guardar', variant: 'primary', onClick: ({ root: r }) => r.__save?.() },
    ],
  });
}

/** Ingresar o retirar dinero de una meta desde la pestaña Ahorros. */
function goalMoveSheet(goal, dir) {
  const deposit = dir === 'saving';
  sheet({
    title: deposit ? `Ingresar ahorro · ${goal.name}` : `Retirar de ${goal.name}`,
    body: html`
      <div class="finForm">
        <p class="sheetText">${deposit
    ? `Sale del saldo disponible y entra a la meta. Lleva ${money(goal.current)} de ${money(goal.target)}.`
    : `Vuelve al saldo disponible. La meta tiene ${money(goal.current)}.`}</p>
        ${raw(field('Monto', '<input type="text" inputmode="numeric" autocomplete="off" data-f="amount" placeholder="$0">'))}
        ${raw(field('Fecha', `<input type="date" data-f="date" value="${todayISO()}">`))}
        ${raw(field(deposit ? 'Nota (opcional)' : 'Motivo (opcional)', `<input type="text" data-f="description" placeholder="${deposit ? 'Quincena, extra…' : '¿Para qué lo sacas?'}">`))}
      </div>`,
    onOpen: ({ root: r, close }) => {
      const get = (f) => $(`[data-f="${f}"]`, r);
      bindCOPInput(get('amount'));
      r.__save = async () => {
        const amount = parseCOP(get('amount').value);
        if (!Number.isSafeInteger(amount) || amount <= 0) return toast('Escribe un monto válido', 'err');
        if (!deposit && amount > n(goal.current)) return toast('La meta no tiene tanto dinero', 'err');
        const payload = {
          profile_id: state.profileId,
          type: dir,
          amount,
          transaction_date: get('date').value || todayISO(),
          goal_id: goal.id,
          spend_type: 'saving',
          description: get('description').value.trim(),
          occurred_at: new Date().toISOString(),
        };
        try {
          if (interceptManualDuplicate(payload, {
            close,
            okText: deposit ? 'Ahorro ingresado 🐖' : 'Retiro registrado',
          })) return;
          await Finance.addTransaction(payload);
          await applyGoal(goal.id, goalDelta(payload));
          close();
          await loadAll({ silent: true });
          toast(deposit ? 'Ahorro ingresado 🐖' : 'Retiro registrado');
        } catch { toast('No se pudo guardar', 'err'); }
      };
    },
    actions: [
      { label: 'Cancelar', onClick: ({ close }) => close() },
      { label: deposit ? 'Ingresar' : 'Retirar', variant: 'primary', onClick: ({ root: r }) => r.__save?.() },
    ],
  });
}

/** Conciliar reembolsables: se marcan como recibidos y, si se quiere, se crea el ingreso. */
function reconcileSheet() {
  const re = reimbPending();
  if (!re.items.length) return toast('No hay reembolsos pendientes');
  const picked = new Set(re.items.map((t) => t.id));
  const rowHTMLr = (t) => `
    <button class="finCheck finCheck--pick is-done" type="button" data-re="${t.id}">
      <span class="finCheckBox">✓</span>
      <span class="finCheckText"><b>${esc(t.description || 'Gasto')}</b><small>${esc(t.transaction_date)} · ${esc(t.reimburse_by || 'Sin indicar')}</small></span>
      <span class="finCheckAmt">${money(t.amount)}</span>
    </button>`;

  sheet({
    title: 'Conciliar reembolsos',
    body: html`
      <p class="sheetText">Marca lo que ya te devolvieron. Pendiente: <b>${money(re.total)}</b>${re.by.length > 1 ? ' · ' + re.by.map(([k, v]) => `${k} ${money(v)}`).join(', ') : ''}.</p>
      <div class="finChecks">${raw(re.items.map(rowHTMLr).join(''))}</div>
      <div class="finForm" style="margin-top:14px">
        <div class="finReTotal">Seleccionado: <b data-re-total>${money(re.total)}</b></div>
        <label class="finCheckbox">
          <input type="checkbox" data-f="create" checked>
          <span>Crear el ingreso del reembolso automáticamente</span>
        </label>
        ${raw(field('Fecha en que llegó', `<input type="date" data-f="date" value="${todayISO()}">`))}
      </div>`,
    onOpen: ({ root: r, close }) => {
      const get = (f) => $(`[data-f="${f}"]`, r);
      const refresh = () => {
        const total = sumBy(re.items.filter((t) => picked.has(t.id)), amt);
        $('[data-re-total]', r).textContent = money(total);
      };
      $$('[data-re]', r).forEach((btn) => btn.addEventListener('click', () => {
        const id = btn.dataset.re;
        if (picked.has(id)) picked.delete(id); else picked.add(id);
        btn.classList.toggle('is-done', picked.has(id));
        refresh();
      }));
      r.__save = async () => {
        const items = re.items.filter((t) => picked.has(t.id));
        if (!items.length) return toast('Selecciona al menos uno', 'err');
        const when = get('date').value || todayISO();
        const payers = [...new Set(items.map((t) => (t.reimburse_by || '').trim()).filter(Boolean))];
        try {
          let incomeId = null;
          if (get('create').checked) {
            const income = await Finance.addTransaction({
              profile_id: state.profileId,
              type: 'income',
              amount: sumBy(items, amt),
              transaction_date: when,
              category_id: refundCatId(),
              subcategory_id: null,
              spend_type: 'income',
              description: `Reembolso ${payers.join(' + ') || ''}`.trim(),
              occurred_at: new Date().toISOString(),
            });
            incomeId = income?.id || null;
          }
          const stamp = new Date(when + 'T12:00:00').toISOString();
          await Promise.all(items.map((t) => Finance.updateTransaction(t.id, { reimbursed_at: stamp, reimbursement_id: incomeId })));
          close();
          await loadAll({ silent: true });
          toast('Reembolsos conciliados ✓');
        } catch { toast('No se pudo conciliar', 'err'); }
      };
    },
    actions: [
      { label: 'Cancelar', onClick: ({ close }) => close() },
      { label: 'Conciliar', variant: 'primary', onClick: ({ root: r }) => r.__save?.() },
    ],
  });
}

/** Desglose del dinero realmente libre. */
function freeSheet() {
  const fm = freeMoney();
  const line = (label, value, sign = '') => html`
    <div class="finCalcRow ${sign === '−' ? 'is-minus' : sign === '+' ? 'is-plus' : ''}">
      <span>${label}</span><b>${sign}${money(Math.abs(value))}</b>
    </div>`;
  sheet({
    title: 'Dinero realmente libre',
    body: html`
      <div class="finCalc">
        ${raw(line(balanceDate()?'Saldo confirmado al '+balanceDate():'Saldo disponible',fm.saldo))}
        ${raw(line('Gastos fijos pendientes del mes', fm.fixedPending, '−'))}
        ${raw(line('Presupuesto variable restante del mes', fm.protectedBudget, '−'))}
        ${raw(line('Deudas pendientes', fm.debts, '−'))}
        <p class="finNote">Reembolsos pendientes: ${money(fm.reimb)}. No cuentan hasta recibirlos.</p>
        <div class="finCalcRow is-total"><span>Dinero realmente libre</span><b>${money(fm.free)}</b></div>
      </div>
      <p class="finNote">Es lo que puedes usar sin tocar obligaciones, presupuesto de la semana ni lo que falta del mes.
      El presupuesto protegido es el remanente mensual de variables. Si el saldo proviene de un corte, el margen es una estimación.</p>`,
    actions: [{ label: 'Cerrar', onClick: ({ close }) => close() }],
  });
}

function simpleSheet({ title, note, fields, onSave, onSaved }) {
  sheet({
    title,
    body: html`${note ? H`<p class="sheetText">${note}</p>` : ''}<div class="finForm">${raw(fields.map((f) => {
      if (f.type === 'select') {
        return field(f.label, `<select data-f="${f.key}">${
          optionList(f.options, f.value, (o) => ({ value: o.value, label: o.label }))}</select>`);
      }
      const isMoney = f.type === 'number';
      return field(f.label, `<input type="${isMoney ? 'text' : (f.type || 'text')}" data-f="${f.key}"
        value="${esc(isMoney ? formatCOPInput(f.value) : (f.value ?? ''))}" placeholder="${esc(isMoney ? '$0' : (f.placeholder || ''))}"
        ${isMoney ? 'inputmode="numeric" autocomplete="off" data-money' : ''}>`);
    }).join(''))}</div>`,
    onOpen: ({ root: r, close }) => {
      $$('[data-money]', r).forEach(bindCOPInput);
      r.__save = async () => {
        const values = {};
        fields.forEach((f) => {
          const value = $(`[data-f="${f.key}"]`, r).value;
          values[f.key] = f.type === 'number' ? String(parseCOP(value)) : value;
        });
        try {
          await onSave(values);
          close();
          await loadAll({ silent: true });
          toast('Guardado');
          onSaved?.();
        } catch { toast('No se pudo guardar', 'err'); }
      };
    },
    actions: [
      { label: 'Cancelar', onClick: ({ close }) => close() },
      { label: 'Guardar', variant: 'primary', onClick: ({ root: r }) => r.__save?.() },
    ],
  });
}

function categorySheet(cat, kindHint, onSaved) {
  const kind = cat?.kind || kindHint || 'variable';
  return simpleSheet({
    title: cat ? 'Editar categoría' : 'Nueva categoría',
    fields: [
      { key: 'emoji', label: 'Emoji', value: cat?.emoji || '📦' },
      { key: 'name', label: 'Nombre', value: cat?.name || '' },
    ],
    onSave: (v) => {
      const payload = { name: v.name.trim(), emoji: v.emoji.trim() || '📦', kind };
      if (cat) return Finance.updateCategory(cat.id, payload);
      return Finance.addCategory({ ...payload, slug: norm(v.name).replace(/\s+/g, '-') });
    },
    onSaved,
  });
}

function subSheet(catId, sub, onSaved) {
  return simpleSheet({
    title: sub ? 'Editar subcategoría' : 'Nueva subcategoría',
    fields: [
      { key: 'emoji', label: 'Emoji', value: sub?.emoji || '•' },
      { key: 'name', label: 'Nombre', value: sub?.name || '' },
    ],
    onSave: (v) => {
      const payload = { name: v.name.trim(), emoji: v.emoji.trim() || '•' };
      return sub ? Finance.updateSub(sub.id, payload) : Finance.addSub({ ...payload, category_id: catId });
    },
    onSaved,
  });
}

/** Formulario compartido por gastos fijos, ahorro planeado y categorías semanales. */
function budgetSheet(b, { period = b?.period || 'month', kind = b?.kind || 'fixed' } = {}) {
  const weekly = period === 'week';
  const data = {
    name: b?.name || '',
    category_id: b?.category_id || '',
    subcategory_id: b?.subcategory_id || '',
    kind: weekly ? 'variable' : kind,
    amount: b ? n(b.amount) : '',
    group_key: b?.group_key || 'need',
  };
  const catOpts = () => state.cats.filter((c) => c.kind === 'fixed' || c.kind === 'variable');
  const titles = {
    variable: b ? 'Editar variable mensual' : 'Nueva variable mensual',
    week: b ? 'Editar categoría semanal' : 'Nueva categoría semanal',
    fixed: b ? 'Editar gasto fijo' : 'Nuevo gasto fijo',
    saving: b ? 'Editar ahorro planeado' : 'Nuevo ahorro planeado',
  };

  sheet({
    title: titles[weekly ? 'week' : data.kind] || 'Presupuesto',
    body: html`
      <div class="finForm">
        ${raw(field('Nombre', `<input type="text" data-f="name" value="${esc(data.name)}" placeholder="${weekly ? 'Mercado, Gasolina…' : 'Arriendo, Spotify…'}">`))}
        ${raw(field(weekly ? 'Presupuesto semanal' : 'Monto del mes', `<input type="text" inputmode="numeric" autocomplete="off" data-f="amount" data-money value="${formatCOPInput(data.amount)}" placeholder="$0">`))}
        ${(weekly||data.kind==='variable') ? raw(field('Grupo', `<select data-f="group_key">
          <option value="need" ${data.group_key === 'need' ? 'selected' : ''}>Necesidades</option>
          <option value="life" ${data.group_key === 'life' ? 'selected' : ''}>Vida / disfrute</option>
        </select>`)) : ''}
        ${raw(field('Categoría', `<select data-f="category_id"><option value="">— elige —</option>${
  optionList(catOpts(), data.category_id, (c) => ({ value: c.id, label: `${c.emoji || ''} ${c.name}` }))}</select>`))}
        ${raw(field('Subcategoría (opcional)', '<select data-f="subcategory_id"><option value="">— toda la categoría —</option></select>'))}
        <p class="finNote" style="margin:0">${weekly
    ? 'Con subcategoría, solo cuentan esos gastos. Sin ella, cuenta toda la categoría salvo lo que ya tenga su propia línea.'
    : 'La subcategoría sirve para detectar sola cuándo ya pagaste este fijo en el mes.'}</p>
      </div>`,
    onOpen: ({ root: r, close }) => {
      const get = (f) => $(`[data-f="${f}"]`, r);
      bindCOPInput(get('amount'));
      const paintSubs = () => {
        const list = state.subs.filter((s) => s.category_id === get('category_id').value);
        get('subcategory_id').innerHTML = '<option value="">— toda la categoría —</option>'
          + optionList(list, data.subcategory_id, (s) => ({ value: s.id, label: `${s.emoji || ''} ${s.name}` }));
      };
      paintSubs();
      get('category_id').addEventListener('change', () => { data.subcategory_id = ''; paintSubs(); });
      r.__save = async () => {
        const catId = get('category_id').value || null;
        if ((weekly||data.kind==='variable') && !catId) return toast('Elige una categoría', 'err');
        const amount = parseCOP(get('amount').value);
        if (!Number.isFinite(amount) || amount < 0) return toast('Escribe un monto válido', 'err');
        const name = get('name').value.trim() || catById(catId)?.name || '';
        if (!name) return toast('Escribe un nombre', 'err');
        const payload = {
          profile_id: state.profileId,
          category_id: catId,
          subcategory_id: get('subcategory_id').value || null,
          name,
          kind: data.kind,
          amount,
          period,
          is_weekly: weekly,
          group_key: (weekly||data.kind==='variable') ? get('group_key').value : '',
        };
        try {
          if (b) await Finance.updateBudget(b.id, payload);
          else await Finance.addBudget(payload);
          close();
          await loadAll({ silent: true });
          toast(b ? 'Presupuesto actualizado' : 'Presupuesto guardado');
        } catch { toast('No se pudo guardar', 'err'); }
      };
    },
    actions: [
      { label: 'Cancelar', onClick: ({ close }) => close() },
      { label: 'Guardar', variant: 'primary', onClick: ({ root: r }) => r.__save?.() },
    ],
  });
}

/* ============================ eventos ============================ */
function shiftMonth(delta) {
  let m = state.month + delta;
  let y = state.year;
  if (m < 1) { m = 12; y -= 1; }
  if (m > 12) { m = 1; y += 1; }
  state.month = m; state.year = y;
  paint();
  loadAll({ silent: true });
}

function wire() {
  if (root.dataset.finWired) return;
  root.dataset.finWired = '1';

  root.addEventListener('click', async (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) { state.tab = tab.dataset.tab; paint(); return; }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const p = profile();

    if (act === 'prev') return shiftMonth(-1);
    if (act === 'next') return shiftMonth(1);
    if (act === 'tools') return accionMenu('pdf');
    if (act === 'wk-prev') { state.weekOffset -= 1; return paint(); }
    if (act === 'wk-next') { state.weekOffset += 1; return paint(); }
    if (act === 'free-detail') return freeSheet();
    if (act === 'reconcile') return reconcileSheet();
    if (act === 'inbox') return inboxSheet();
    if (act === 'changes') return changesSheet();
    if (act === 'dupes') return dupesSheet();

    if (act === 'base') {
      return simpleSheet({
        title: 'Ingreso esperado del mes',
        note: 'Tu sueldo u otros ingresos fijos. Sirve para la proyección: los gastos fijos nunca se muestran como dinero libre.',
        fields: [{ key: 'base_income', label: 'Ingreso base', type: 'number', value: n(p?.base_income) }],
        onSave: (v) => Finance.updateProfile(state.profileId, { base_income: n(v.base_income) }),
      });
    }
    if (act === 'opening') {
      if(state.snapshot) return simpleSheet({
        title:'Saldo líquido confirmado',
        note:'Actualiza efectivo, cuenta y bolsillo en conjunto, sin inversiones ni reembolsos pendientes. No crea movimientos.',
        fields:[{key:'amount',label:'Liquidez real total (COP)',type:'number',value:saldo()}],
        onSave:async(v)=>{
          const amount=Number(v.amount);
          if(!Number.isFinite(amount)||amount<0)throw new Error('Saldo inválido');
          const asOf=todayISO();
          const {error}=await sb.from('suite_data').upsert({id:'finance:'+state.profileId+':cash:'+asOf,payload:{asOf,amount},updated_at:new Date().toISOString()});
          if(error)throw error;
        },
      });
      return simpleSheet({
        title: 'Saldo inicial',
        note: `El saldo disponible se calcula sumando todos tus movimientos a este saldo inicial. Hoy marca ${money(saldo())}: ajusta el inicial para que coincida con tu cuenta.`,
        fields: [{ key: 'opening_balance', label: 'Saldo inicial', type: 'number', value: n(p?.opening_balance) }],
        onSave: (v) => Finance.updateProfile(state.profileId, { opening_balance: n(v.opening_balance) }),
      });
    }

    /* --- movimientos --- */
    if (act === 'tx-new') return txSheet(null);
    if (act === 'tx-toggle-ignored') { state.showIgnored = !state.showIgnored; return paint(); }
    if (act === 'tx-unignore') {
      const id = btn.closest('[data-tx]').dataset.tx;
      try {
        await Finance.updateTransaction(id, { ignored: false });
        await loadAll({ silent: true });
        toast('Vuelve a contar en los totales');
      } catch { toast('No se pudo actualizar', 'err'); }
      return;
    }
    if (act === 'tx-edit' || act === 'tx-del' || act === 'tx-audit') {
      const id = btn.closest('[data-tx]').dataset.tx;
      const tx = state.tx.find((t) => t.id === id);
      if (act === 'tx-audit') return auditSheet(tx);
      if (act === 'tx-edit') return txSheet(tx);
      return confirmSheet('Eliminar movimiento', '¿Borrar este movimiento? No se puede deshacer.', async () => {
        try {
          await Finance.removeTransaction(id);
          await applyGoal(tx?.goal_id, -goalDelta(tx || {}));
          await loadAll({ silent: true });
          toast('Movimiento eliminado');
        } catch { toast('No se pudo eliminar', 'err'); }
      });
    }

    /* --- presupuesto --- */
    if (act === 'bud-new') return budgetSheet(null, { period: 'month', kind: btn.dataset.kind || 'fixed' });
    if (act === 'wk-new') return budgetSheet(null, { period: 'week' });
    if (act === 'bud-edit' || act === 'wk-edit') {
      const id = btn.closest('[data-budget]')?.dataset.budget;
      const b = state.budgets.find((x) => x.id === id);
      return budgetSheet(b);
    }
    if (act === 'bud-resume') {
      const id=btn.closest('[data-budget]')?.dataset.budget;
      return confirmSheet('Reactivar presupuesto','Esta línea volverá a sumar al plan vigente.',async()=>{
        try{await Finance.updateBudget(id,{active:true});await loadAll({silent:true});toast('Línea reactivada');}catch{toast('No se pudo reactivar','err');}
      });
    }
    if (act === 'bud-del') {
      const id = btn.closest('[data-budget]').dataset.budget;
      return confirmSheet('Eliminar del plan', '¿Quitar esta línea del presupuesto? Los movimientos no se tocan.', async () => {
        try { await Finance.removeBudget(id); await loadAll({ silent: true }); toast('Línea eliminada'); }
        catch { toast('No se pudo eliminar', 'err'); }
      });
    }

    /* --- metas --- */
    if (act === 'goal-in' || act === 'goal-out') {
      const id = btn.closest('[data-goal]').dataset.goal;
      const g = goalById(id);
      return g && goalMoveSheet(g, act === 'goal-in' ? 'saving' : 'withdrawal');
    }
    if (act === 'goal-new' || act === 'goal-edit' || act === 'goal-img') {
      const id = btn.closest('[data-goal]')?.dataset.goal;
      const g = goalById(id);
      return simpleSheet({
        title: g ? 'Editar meta' : 'Nueva meta',
        fields: [
          { key: 'name', label: 'Nombre', value: g?.name || '', placeholder: 'Parapente, Fondo 6 meses…' },
          { key: 'target', label: 'Monto objetivo', type: 'number', value: g ? n(g.target) : '' },
          { key: 'current', label: 'Ahorrado hasta hoy', type: 'number', value: g ? n(g.current) : 0 },
          { key: 'target_date', label: 'Fecha objetivo', type: 'date', value: g?.target_date || '' },
          { key: 'image_url', label: 'Imagen (enlace)', value: g?.image_url || '', placeholder: 'https://…' },
        ],
        onSave: (v) => {
          const payload = {
            profile_id: state.profileId,
            name: v.name.trim(),
            target: n(v.target),
            current: n(v.current),
            target_date: v.target_date || null,
            image_url: v.image_url.trim() || null,
          };
          return g ? Finance.updateGoal(g.id, payload) : Finance.addGoal(payload);
        },
      });
    }
    if (act === 'goal-del') {
      const id = btn.closest('[data-goal]').dataset.goal;
      return confirmSheet('Eliminar meta', '¿Borrar esta meta de ahorro? Los movimientos de ahorro quedan en el historial.', async () => {
        try { await Finance.removeGoal(id); await loadAll({ silent: true }); toast('Meta eliminada'); }
        catch { toast('No se pudo eliminar', 'err'); }
      });
    }

    /* --- categorías --- */
    if (act === 'cat-new' || act === 'cat-edit') {
      const id = btn.closest('[data-cat]')?.dataset.cat;
      const c = state.cats.find((x) => x.id === id);
      return categorySheet(c, btn.dataset.kind);
    }
    if (act === 'cat-del') {
      const id = btn.closest('[data-cat]').dataset.cat;
      return confirmSheet('Eliminar categoría', 'Se borra la categoría y sus subcategorías. Los movimientos que la tenían asignada quedan sin categoría.', async () => {
        try { await Finance.removeCategory(id); await loadAll({ silent: true }); toast('Categoría eliminada'); }
        catch { toast('No se pudo eliminar', 'err'); }
      });
    }
    if (act === 'sub-new' || act === 'sub-edit') {
      const catId = btn.closest('[data-cat]').dataset.cat;
      const id = btn.closest('[data-sub]')?.dataset.sub;
      const s = state.subs.find((x) => x.id === id);
      return subSheet(catId, s);
    }
    if (act === 'sub-del') {
      const id = btn.closest('[data-sub]').dataset.sub;
      return confirmSheet('Eliminar subcategoría', '¿Borrarla del mapa de gastos?', async () => {
        try { await Finance.removeSub(id); await loadAll({ silent: true }); toast('Subcategoría eliminada'); }
        catch { toast('No se pudo eliminar', 'err'); }
      });
    }

    /* --- tarjetas/cuentas -> perfil (ingesta automática) --- */
    if (act === 'card-new' || act === 'card-edit') {
      const id = btn.closest('[data-card]')?.dataset.card;
      return cardProfileSheet(state.cardProfiles.find((x) => x.id === id));
    }
    if (act === 'card-del') {
      const id = btn.closest('[data-card]').dataset.card;
      return confirmSheet('Eliminar mapeo', 'Las alertas de esa tarjeta/cuenta quedarán en la bandeja de revisión.', async () => {
        try { await Finance.removeCardProfile(id); await loadAll({ silent: true }); toast('Mapeo eliminado'); }
        catch { toast('No se pudo eliminar', 'err'); }
      });
    }

    /* --- categoría automática por comercio --- */
    if (act === 'rule-new' || act === 'rule-edit') {
      const id = btn.closest('[data-rule]')?.dataset.rule;
      return merchantRuleSheet(state.merchantRules.find((x) => x.id === id));
    }
    if (act === 'rule-del') {
      const id = btn.closest('[data-rule]').dataset.rule;
      return confirmSheet('Eliminar regla', 'Los próximos movimientos de ese comercio volverán a caer en Sin clasificar.', async () => {
        try { await Finance.removeMerchantRule(id); await loadAll({ silent: true }); toast('Regla eliminada'); }
        catch { toast('No se pudo eliminar', 'err'); }
      });
    }
    if (act === 'tx-rule') {
      const id = btn.closest('[data-tx]').dataset.tx;
      const tx = state.tx.find((t) => t.id === id);
      if (!tx) return;
      const existing = state.merchantRules.find((r) => r.merchant_key === (tx.description || '').trim().toUpperCase().replace(/\s+/g, ' '));
      return merchantRuleSheet(existing, tx.description);
    }

    /* --- deudas --- */
    if (act === 'debt-new' || act === 'debt-edit') {
      const id = btn.closest('[data-debt]')?.dataset.debt;
      const d = state.debts.find((x) => x.id === id);
      return simpleSheet({
        title: d ? 'Editar deuda' : 'Nueva deuda',
        fields: [
          { key: 'person', label: 'Persona o entidad', value: d?.person || '' },
          { key: 'concept', label: 'Concepto', value: d?.concept || '' },
          { key: 'amount', label: 'Monto', type: 'number', value: d ? n(d.amount) : '' },
          { key: 'due_date', label: 'Próximo pago / vence', type: 'date', value: d?.due_date || '' },
        ],
        onSave: (v) => {
          const payload = {
            profile_id: state.profileId,
            person: v.person.trim(),
            concept: v.concept.trim(),
            amount: n(v.amount),
            due_date: v.due_date || null,
          };
          if (d) return Finance.updateDebt(d.id, payload);
          return Finance.addDebt({ ...payload, created_date: todayISO(), status: 'pending' });
        },
      });
    }
    if (act === 'debt-toggle') {
      const id = btn.closest('[data-debt]').dataset.debt;
      const d = state.debts.find((x) => x.id === id);
      const paid = d.status === 'paid';
      try {
        await Finance.updateDebt(id, { status: paid ? 'pending' : 'paid', paid_at: paid ? null : new Date().toISOString() });
        await loadAll({ silent: true });
        toast(paid ? 'Marcada como pendiente' : 'Deuda pagada y archivada ✓');
      } catch { toast('No se pudo actualizar', 'err'); }
      return;
    }
    if (act === 'debt-del') {
      const id = btn.closest('[data-debt]').dataset.debt;
      return confirmSheet('Eliminar deuda', '¿Borrar esta obligación del historial?', async () => {
        try { await Finance.removeDebt(id); await loadAll({ silent: true }); toast('Deuda eliminada'); }
        catch { toast('No se pudo eliminar', 'err'); }
      });
    }
  });
}

/* ============================ ciclo de vida ============================ */
export async function render(container) {
  root = container;
  document.body.dataset.skin = 'finanzas';
  state.profileId = perfilActivo()?.id || 'alejo';

  const today = todayISO();
  state.year = Number(today.slice(0, 4));
  state.month = Number(today.slice(5, 7));
  state.tab = 'estado';
  state.showIgnored = false;
  state.weekOffset = 0;

  hydrate();
  aplicarAcento(profile());
  paint();
  wire();

  try { await loadAll({ silent: true }); }
  catch { if (!state.loaded) toast('Sin conexión: mostrando lo último guardado', 'err'); }

  watch('finance', ['finance_transactions', 'budgets', 'savings_goals', 'debts',
    'finance_categories', 'finance_subcategories', 'profiles',
    'finance_card_profiles', 'finance_email_inbox', 'finance_merchant_rules', 'finance_change_requests','suite_data'],
  () => loadAll({ silent: true }));
}

export function destroy() {
  unwatch('finance');
  limpiarAcento();
  document.getElementById('printArea')?.remove();
  document.body.classList.remove('is-printing');
  delete document.body.dataset.skin;
  root = null;
}
