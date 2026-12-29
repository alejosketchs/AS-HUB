// Pomodoro plan and task blocks. All worked time is separate from legacy timers.
export const WORK_SECONDS = 25 * 60;
export const BREAK_SECONDS = 5 * 60;
// Storage uses PostgreSQL integer; no arbitrary user-facing duration limit.
export const MAX_DURATION_MIN = 2147483647;
export const MAX_SESSION_MIN = 60;
export const durationFromParts = (hours, minutes) => Number.isSafeInteger(hours) && hours >= 0 && Number.isInteger(minutes) && minutes >= 0 && minutes < 60 && hours * 60 + minutes <= MAX_DURATION_MIN ? hours * 60 + minutes : NaN;
export const contributionSeconds = (requested, remaining) => Math.max(0, Math.min(MAX_SESSION_MIN * 60, Math.floor(Number(requested) || 0), Math.floor(Number(remaining) || 0)));
const num = (v, fallback = 0) => Number.isFinite(Number(v)) ? Math.round(Number(v)) : fallback;
export const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, num(v, lo)));
export const blockMinutes = (v) => clampInt(v, 1, MAX_DURATION_MIN);
export const spentSeconds = (b) => clampInt(b?.worked_sec || 0, 0, 2147483647);
export const remainingSeconds = (b) => Math.max(0, blockMinutes(b?.minutes) * 60 - spentSeconds(b));
export function taskBlocks(task) {
  if (Array.isArray(task?.focus_blocks) && task.focus_blocks.length) {
    return task.focus_blocks.map((b, i) => ({
      id: String(b.id || 'block-' + (i + 1)),
      title: String(b.title || (task.focus_blocks.length === 1 ? 'Tarea' : 'Bloque ' + (i + 1))),
      minutes: blockMinutes(b.minutes || 30), worked_sec: spentSeconds(b),
    }));
  }
  return [{ id: 'main', title: 'Tarea', minutes: blockMinutes(task?.duration_min || 30), worked_sec: 0 }];
}
export const totalMinutes = (blocks) => blocks.reduce((sum, b) => sum + blockMinutes(b.minutes), 0);
export const totalSpent = (blocks) => blocks.reduce((sum, b) => sum + spentSeconds(b), 0);
export function pomodoroPlan(workSeconds) {
  let remain = contributionSeconds(workSeconds, workSeconds);
  const segments = [];
  while (remain > 0) {
    const seconds = Math.min(WORK_SECONDS, remain);
    segments.push({ kind: 'work', ms: seconds * 1000 });
    remain -= seconds;
    if (remain > 0) segments.push({ kind: 'break', ms: BREAK_SECONDS * 1000 });
  }
  return segments;
}
export function pomodoroAt(plan, elapsedMs) {
  let remaining = Math.max(0, Number(elapsedMs) || 0);
  let workedMs = 0, workIndex = 0;
  const workCount = plan.filter(p => p.kind === 'work').length;
  for (let i = 0; i < plan.length; i++) {
    const phase = plan[i];
    if (phase.kind === 'work') workIndex++;
    if (remaining < phase.ms) {
      if (phase.kind === 'work') workedMs += remaining;
      return { done: false, index: i, kind: phase.kind, remainingMs: phase.ms - remaining, phaseMs: phase.ms, workedSec: Math.floor(workedMs / 1000), workIndex, workCount };
    }
    if (phase.kind === 'work') workedMs += phase.ms;
    remaining -= phase.ms;
  }
  return { done: true, index: plan.length, kind: 'done', remainingMs: 0, phaseMs: 0, workedSec: Math.floor(workedMs / 1000), workIndex: workCount, workCount };
}
export function formatClock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const h = Math.floor(minutes / 60);
  return (h ? String(h).padStart(2, '0') + ':' : '') + String(minutes % 60).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
export function formatDuration(minutes) {
  minutes = Math.max(0, Math.round(minutes || 0));
  const hours = Math.floor(minutes / 60), min = minutes % 60;
  if (hours && min) return hours + ' h ' + min + ' min';
  return hours ? hours + ' h' : min + ' min';
}
export const quadOf = (task) => task.important ? (task.urgent ? 1 : 2) : (task.urgent ? 3 : 4);

// Stable order inside each Eisenhower group: estimated total, shortest first.
export const compareTaskDuration = (a, b) => totalMinutes(taskBlocks(a)) - totalMinutes(taskBlocks(b));

// A completed break is a hard gate. Wall-clock time while waiting never counts as work.
export function focusElapsed(plan, offsetMs, startedAt, now) {
  const total = plan.reduce((sum, phase) => sum + phase.ms, 0);
  const offset = Math.max(0, Math.min(total, Number(offsetMs) || 0));
  if (startedAt == null) return { elapsedMs: offset, waiting: false };
  const elapsed = Math.min(total, offset + Math.max(0, now - startedAt));
  let end = 0;
  for (const phase of plan) {
    end += phase.ms;
    if (phase.kind === 'break' && end > offset && elapsed >= end) {
      return { elapsedMs: end, waiting: true };
    }
  }
  return { elapsedMs: elapsed, waiting: false };
}

// Return just the most recent meaningful cue after a delayed or background tick.
export function focusNotice(plan, from, to) {
  if (to <= from) return null;
  let start = 0, cue = null;
  for (let i = 0; i < plan.length; i++) {
    const phase = plan[i], end = start + phase.ms;
    if (phase.kind === 'work' && phase.ms >= 60000 && from < start + phase.ms / 2 && to >= start + phase.ms / 2) cue = 'half';
    if (from < end && to >= end) {
      cue = i === plan.length - 1 ? 'done' : phase.kind === 'break' ? 'ready' : 'break';
    }
    start = end;
  }
  return cue;
}
