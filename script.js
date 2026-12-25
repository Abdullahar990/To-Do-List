import { initRefraction } from './glass.js';
import { countWords, dueFor, dueWords, merge, nextTick, parseTasks, view } from './tasks.js';

const byId = (id) => document.getElementById(id);
const [form, textInput, due, priority, when, filters, menu, options, dark, openList, doneList, doneTitle, empty, count, toast, undo] =
  ['add', 'task-text', 'due', 'priority', 'when', 'filters', 'menu', 'options', 'dark', 'open', 'done', 'done-title', 'empty', 'count', 'toast', 'undo'].map(byId);
// [heading, sentence, button that puts the cursor in the task field]
const START = ['No tasks yet', 'Type what you need to do in the box above and press Enter. A date and a priority are optional.', 'Write your first task'];
const ALL_DONE = ['All done', 'Nothing is left on your list.', 'Add another task'];
const EMPTY = {
  all: '',
  today: 'Nothing due today.',
  late: 'Nothing is late.',
  done: 'Nothing done yet.',
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const rows = new WeakMap(); // task -> its row
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => {
  try { localStorage.setItem(key, value); } catch {} // full or blocked: the list still works until reload
};

let tasks = parseTasks(read('tasks'));
let filter = Object.hasOwn(EMPTY, read('filter')) ? read('filter') : 'all';
let sort = read('sort') === 'priority' ? 'priority' : 'date';
let editing = null; // { task, input, finish }
let rendering = false;
let timer;

const save = () => write('tasks', JSON.stringify(tasks));

function rowFor(task) {
  let li = rows.get(task);
  if (li) return li;
  li = byId('row').content.firstElementChild.cloneNode(true);
  rows.set(task, li);
  li.querySelector('input').addEventListener('change', (event) => {
    task.completed = event.target.checked;
    save();
    fill(li, task, new Date());
    setTimeout(render, calm.matches ? 0 : 450); // the check fills before the row moves
  });
  li.querySelector('.text').addEventListener('click', () => edit(task, li));
  li.querySelector('.delete').addEventListener('click', (event) => remove(task, li, event.detail === 0));
  return li;
}

function fill(li, task, now) {
  const { text, late } = task.completed ? { text: '', late: false } : dueWords(task.dueDate, now);
  li.classList.toggle('completed', task.completed);
  li.classList.toggle('late', late);
  const box = li.querySelector('input');
  box.checked = task.completed;
  box.setAttribute('aria-label', `Mark "${task.text}" as done`);
  const name = li.querySelector('.text');
  if (name) {
    name.textContent = task.text;
    name.disabled = task.completed;
  }
  li.querySelector('.due').hidden = !text;
  li.querySelector('.due span').textContent = text;
  li.querySelector('.priority').dataset.level = task.priority;
  li.querySelector('.priority span').textContent = `${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority`;
  li.querySelector('.delete').setAttribute('aria-label', `Delete "${task.text}"`);
}

function sync(list, shown, now) {
  const wanted = shown.map((task) => {
    const li = rowFor(task);
    fill(li, task, now);
    return li;
  });
  for (const li of [...list.children]) if (!wanted.includes(li)) li.remove();
  wanted.forEach((li, i) => { if (list.children[i] !== li) list.insertBefore(li, list.children[i] ?? null); });
}

function render() {
  clearTimeout(timer);
  const now = new Date();
  let shown = view(tasks, filter, sort, now);
  // The row being edited is about to leave the list: keep what was typed first.
  if (editing && ![...shown.open, ...shown.done].includes(editing.task)) {
    editing.finish(true);
    return;
  }
  const active = document.activeElement;
  rendering = true; // moving a focused field blurs it, which must not end an edit
  sync(openList, shown.open, now);
  sync(doneList, shown.done, now);
  if (active !== document.activeElement && active.isConnected) active.focus();
  rendering = false;
  if (active !== document.activeElement && active !== document.body && !active.isConnected) {
    (openList.querySelector('input') ?? textInput).focus();
  }
  doneList.hidden = !shown.done.length;
  doneTitle.hidden = !shown.done.length || filter === 'done';
  // With no tasks there is nothing to filter, whichever filter is remembered.
  filters.parentElement.hidden = !tasks.length;
  if (!tasks.length && filters.contains(active)) textInput.focus();
  // Under All, an empty open list is a finished one.
  const nothing = !shown.open.length && (filter === 'all' || !shown.done.length);
  const allDone = nothing && filter === 'all' && tasks.length > 0;
  empty.hidden = !nothing;
  count.classList.toggle('quiet', allDone);
  const [title, sentence, action] = !tasks.length ? START : allDone ? ALL_DONE : ['', EMPTY[filter], ''];
  byId('empty-title').textContent = title;
  byId('empty-text').textContent = sentence;
  byId('start').textContent = action;
  for (const part of [byId('empty-title'), byId('start')]) part.hidden = !action;
  count.textContent = countWords(tasks, now);
  timer = setTimeout(render, nextTick(tasks, now));
}

function edit(task, li) {
  const button = li.querySelector('.text');
  const input = document.createElement('input');
  input.className = 'edit';
  input.value = task.text;
  input.setAttribute('aria-label', 'Edit task');
  const before = task.text;
  const finish = (keep) => {
    if (editing?.input !== input) return;
    editing = null;
    const value = input.value.trim();
    input.replaceWith(button);
    if (keep && value && value !== before) {
      task.text = value;
      if (!tasks.includes(task)) tasks.push(task); // deleted in another tab while it was being edited
      save();
    }
    render();
  };
  editing = { task, input, finish };
  button.replaceWith(input);
  input.focus();
  input.addEventListener('keydown', (event) => {
    if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    finish(event.key === 'Enter');
    button.focus();
  });
  input.addEventListener('blur', () => { if (!rendering) finish(true); });
}

// Undo toast: at least 6 seconds, and it waits while hovered or focused.
let deleted = null;
let hideTimer;
const held = () => toast.matches(':hover, :focus-within');
function wait() {
  clearTimeout(hideTimer);
  if (!held()) hideTimer = setTimeout(hide, 6500);
}
function hide() {
  if (held()) return;
  toast.hidden = true;
  deleted = null;
}
for (const type of ['pointerenter', 'focusin']) toast.addEventListener(type, () => clearTimeout(hideTimer));
for (const type of ['pointerleave', 'focusout']) toast.addEventListener(type, () => setTimeout(wait));

function remove(task, li, byKeyboard) {
  const index = tasks.indexOf(task);
  if (index < 0) return;
  const list = li.parentElement, at = [...list.children].indexOf(li);
  tasks.splice(index, 1);
  deleted = { task, index };
  save();
  render();
  byId('toast-text').textContent = 'Task deleted';
  toast.hidden = false;
  if (byKeyboard) undo.focus();
  else {
    const rest = list.querySelectorAll('.delete');
    (rest[Math.min(at, rest.length - 1)] ?? textInput).focus({ preventScroll: true });
  }
  wait();
}

undo.addEventListener('click', () => {
  if (!deleted) return;
  const { task, index } = deleted;
  tasks.splice(Math.min(index, tasks.length), 0, task);
  deleted = null;
  save();
  toast.hidden = true;
  render();
  const row = rows.get(task); // not on the page when the filter hides the task
  (row?.isConnected ? row.querySelector('.delete') : textInput).focus();
});

byId('start').addEventListener('click', () => textInput.focus());
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = textInput.value.trim();
  if (!text) return textInput.focus();
  const now = new Date();
  const task = { text, priority: priority.value, dueDate: dueFor(due.value, now, when.value), completed: false };
  tasks.push(task);
  save();
  if (!view([task], filter, sort, now).open.length) setFilter('all'); // never add out of sight
  else render();
  form.reset();
  pick();
  textInput.focus();
});

function pick() {
  when.hidden = when.disabled = due.value !== 'pick';
}
due.addEventListener('change', pick);

function moveThumb() {
  const on = filters.querySelector('[aria-pressed="true"]');
  const thumb = filters.querySelector('.thumb');
  thumb.style.setProperty('--x', `${on.offsetLeft}px`);
  thumb.style.setProperty('--w', `${on.offsetWidth}px`);
}
function setFilter(value) {
  filter = value;
  write('filter', value);
  for (const button of filters.querySelectorAll('button')) button.setAttribute('aria-pressed', button.value === value);
  moveThumb();
  render();
}
filters.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button) setFilter(button.value);
});

function openMenu(open) {
  menu.hidden = !open;
  options.setAttribute('aria-expanded', open);
  if (!open) return;
  dark.checked = document.documentElement.dataset.theme === 'dark';
  menu.querySelector(`[value="${sort}"]`).focus();
}
options.addEventListener('click', () => openMenu(menu.hidden));
document.addEventListener('pointerdown', (event) => {
  if (!menu.hidden && !menu.contains(event.target) && !options.contains(event.target)) openMenu(false);
});
menu.addEventListener('focusout', (event) => {
  if (event.relatedTarget && !menu.contains(event.relatedTarget) && event.relatedTarget !== options) openMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (!menu.hidden) {
    openMenu(false);
    options.focus();
  } else if (!toast.hidden) {
    if (toast.contains(document.activeElement)) textInput.focus();
    else if (document.activeElement === textInput) return; // Escape there must not throw Undo away
    toast.hidden = true;
    deleted = null;
  }
});
menu.addEventListener('change', (event) => {
  if (event.target === dark) {
    const theme = dark.checked ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    write('theme', theme);
  } else {
    sort = event.target.value;
    write('sort', sort);
    render();
  }
});

// Another tab saved: take its list, so neither tab overwrites the other.
function reload() {
  let raw;
  try { raw = localStorage.getItem('tasks'); } catch { return; }
  tasks = merge(tasks, parseTasks(raw));
  render();
}
addEventListener('storage', (event) => { if (event.key === 'tasks' || event.key === null) reload(); });
addEventListener('pageshow', (event) => { if (event.persisted) reload(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

// The page keeps clear of the bars, whatever height they wrap to.
const sizes = new ResizeObserver((entries) => {
  for (const { target } of entries) document.documentElement.style.setProperty(`--${target.dataset.size}`, `${target.offsetHeight}px`);
});
document.querySelectorAll('[data-size]').forEach((el) => sizes.observe(el));
new ResizeObserver(moveThumb).observe(filters);
menu.querySelector(`[value="${sort}"]`).checked = true;
setFilter(filter);
document.documentElement.dataset.ready = '';
initRefraction();
