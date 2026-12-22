/** Pointer intent is an enhancement for mouse hover, never for activation. */
export type Sample = { x: number; y: number; time: number };
export type Rect = { left: number; right: number; top: number; bottom: number };
export const RECHECK_MS = 50;
export const MAX_DEFER_MS = 250;
export const SAMPLE_COUNT = 5;
const SAMPLE_AGE_MS = 120;
const VERTICAL_MARGIN = 8;

export function addSample(history: Sample[], point: Sample): Sample[] {
  const last = history.at(-1);
  if (last && last.x === point.x && last.y === point.y) return history;
  return [...history.filter(p => point.time - p.time <= SAMPLE_AGE_MS), point].slice(-SAMPLE_COUNT);
}

/** Project the recent movement onto the actual facing edge of the flyout. */
export function headingToSubmenu(history: Sample[], panel: Rect, parent: Rect, now: number): boolean {
  const recent = history.filter(p => now - p.time <= SAMPLE_AGE_MS);
  const from = recent[0], to = recent.at(-1);
  if (!from || !to || now - to.time >= RECHECK_MS) return false;
  const right = panel.left >= parent.right - 1;
  const left = panel.right <= parent.left + 1;
  if (!right && !left) return false; // stacked/overlapping layouts
  const direction = right ? 1 : -1;
  const edge = right ? panel.left : panel.right;
  const dx = to.x - from.x, dy = to.y - from.y;
  const remaining = direction * (edge - to.x);
  if (direction * dx < 3 || remaining < 0) return false;
  const projection = to.y + dy * (edge - to.x) / dx;
  return projection >= panel.top - VERTICAL_MARGIN && projection <= panel.bottom + VERTICAL_MARGIN;
}

export type IntentMode = "immediate" | "fixed" | "intent";
type Pending = { row: number; start: number; last: Sample | undefined };
export function createHoverController(options: {
  mode: IntentMode;
  geometry: () => { panel: Rect; parent: Rect } | null;
  activate: (row: number) => void;
  now?: () => number;
  schedule?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  unschedule?: (timer: ReturnType<typeof setTimeout>) => void;
}) {
  let history: Sample[] = [], pending: Pending | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const now = options.now ?? (() => performance.now());
  const schedule = options.schedule ?? setTimeout;
  const unschedule = options.unschedule ?? clearTimeout;

  function cancel() {
    if (timer !== undefined) unschedule(timer);
    timer = undefined;
    pending = undefined;
  }
  function reset() { cancel(); history = []; }
  function point(x: number, y: number) { history = addSample(history, { x, y, time: now() }); }
  function moving() {
    const g = options.geometry();
    return g !== null && headingToSubmenu(history, g.panel, g.parent, now());
  }
  function finish(row: number) { cancel(); options.activate(row); }
  function check() {
    timer = undefined;
    if (!pending) return;
    const last = history.at(-1);
    if (now() - pending.start >= MAX_DEFER_MS || last === pending.last || !moving()) {
      finish(pending.row);
      return;
    }
    pending.last = last;
    timer = schedule(check, RECHECK_MS);
  }
  function enter(row: number, active: number | null) {
    cancel();
    if (row === active) return;
    if (active === null) {
      // Start intent history at the first open row, not the trigger or an earlier menu.
      const last = history.at(-1);
      history = last ? [last] : [];
      finish(row);
      return;
    }
    if (options.mode === "immediate") { finish(row); return; }
    if (options.mode === "fixed") {
      pending = { row, start: now(), last: history.at(-1) };
      timer = schedule(() => { if (pending) finish(pending.row); }, MAX_DEFER_MS);
    } else if (moving()) {
      pending = { row, start: now(), last: history.at(-1) };
      timer = schedule(check, RECHECK_MS);
    } else finish(row);
  }
  return { point, enter, cancel, reset };
}
