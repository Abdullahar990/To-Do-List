// Pure logic: loading saved tasks, dates in words, sorting and filtering. No page, no storage.
const RANK = { low: 1, medium: 2, high: 3 };
const pad = (n) => String(n).padStart(2, '0');
// Calendar day number, so a 23 or 25 hour day still counts as one.
const day = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
const time = (t) => (t.dueDate === '' ? Infinity : new Date(t.dueDate).getTime());
export const isLate = (t, now) => !t.completed && time(t) <= now.getTime();

export function parseTasks(raw) {
  let stored;
  try { stored = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((t) => t && typeof t.text === 'string' && Object.hasOwn(RANK, t.priority) &&
      (t.dueDate === '' || !Number.isNaN(new Date(t.dueDate).getTime())))
    .map(({ text, priority, dueDate, completed }) => ({ text, priority, dueDate, completed: completed === true }));
}

// A whole-day choice is stored as 23:59, so the saved format stays the one old tasks use.
export function dueFor(choice, now, picked = '') {
  if (choice === 'pick') return picked;
  const days = { today: 0, tomorrow: 1, week: 7 }[choice];
  if (days === undefined) return '';
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T23:59`;
}

export function dueWords(dueDate, now) {
  if (dueDate === '') return { text: '', late: false };
  const due = new Date(dueDate);
  const left = due - now, days = day(due) - day(now);
  const clock = `${pad(due.getHours())}:${pad(due.getMinutes())}`;
  const timed = clock === '23:59' ? '' : `, ${clock}`;
  if (left <= 0) {
    const text = days === 0 ? `Late since ${clock}` : `${-days} ${days === -1 ? 'day' : 'days'} late`;
    return { text, late: true };
  }
  let text;
  if (days === 0) text = 'Today';
  else if (days === 1) text = 'Tomorrow';
  else if (days <= 7) text = `In ${days} days`;
  else text = due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: due.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  text += timed;
  if (left < 60_000) text += `, in ${Math.ceil(left / 1000)} sec`;
  else if (left <= 3_600_000) text += `, in ${Math.ceil(left / 60_000)} min`;
  return { text, late: false };
}

export function view(tasks, filter, sort, now) {
  const byDate = (a, b) => (time(a) === time(b) ? 0 : time(a) - time(b));
  const byPriority = (a, b) => RANK[b.priority] - RANK[a.priority];
  const [first, second] = sort === 'priority' ? [byPriority, byDate] : [byDate, byPriority];
  const keep = {
    all: () => true,
    today: (t) => t.dueDate !== '' && day(new Date(t.dueDate)) === day(now),
    late: (t) => isLate(t, now),
    done: () => false,
  }[filter];
  return {
    open: tasks.filter((t) => !t.completed && keep(t))
      .sort((a, b) => isLate(b, now) - isLate(a, now) || first(a, b) || second(a, b)),
    done: filter === 'all' || filter === 'done' ? tasks.filter((t) => t.completed) : [],
  };
}

export function countWords(tasks, now) {
  if (!tasks.length) return '';
  const open = tasks.filter((t) => !t.completed).length;
  if (!open) return 'Nothing to do';
  const late = tasks.filter((t) => isLate(t, now)).length;
  return `${open} to do${late ? `, ${late} late` : ''}`;
}

/** Milliseconds until the words on screen can next change. */
export function nextTick(tasks, now) {
  const soon = tasks.some((t) => !t.completed && time(t) > now.getTime() && time(t) - now <= 60_000);
  return soon ? 1000 : 60_000 - (now.getTime() % 60_000);
}

/** The list another tab saved, reusing our objects for the same tasks, so rows and open edits survive. */
export function merge(mine, theirs) {
  const pool = new Set(mine);
  const out = [...theirs];
  const matched = new Set();
  for (const keys of [['text', 'priority', 'dueDate', 'completed'], ['text', 'priority', 'dueDate']]) {
    theirs.forEach((t, i) => {
      if (matched.has(i)) return;
      const same = [...pool].find((m) => keys.every((k) => m[k] === t[k]));
      if (!same) return;
      pool.delete(same);
      matched.add(i);
      out[i] = Object.assign(same, t);
    });
  }
  return out;
}
