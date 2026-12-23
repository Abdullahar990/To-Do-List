// Run with TZ=Europe/London (npm test does): the clocks change on 28 March and 31 October 2027.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countWords, dueFor, dueWords, merge, nextTick, parseTasks, view } from '../tasks.js';

const at = (s) => new Date(s);
const NOW = at('2027-01-15T12:00');
const task = (text, dueDate = '', priority = 'low', completed = false) => ({ text, priority, dueDate, completed });
const words = (due, now = NOW) => dueWords(due, now).text;

test('old saved tasks load unchanged, and a task may have no date', () => {
  const old = [task('a', '2027-01-20T09:30', 'high', true), task('b')];
  assert.deepEqual(parseTasks(JSON.stringify(old)), old);
});

test('malformed saved data is ignored', () => {
  for (const raw of [null, '', 'not json', '{}', '5', 'null']) assert.deepEqual(parseTasks(raw), []);
  const bad = [null, 1, {}, { text: 1, priority: 'low', dueDate: '' }, task('x', 'soon'), task('x', '', 'urgent'), { text: 'x', priority: 'low' }];
  assert.deepEqual(parseTasks(JSON.stringify([...bad, { ...task('ok'), completed: 'yes', extra: 1 }])), [task('ok')]);
});

test('due dates for the quick choices', () => {
  assert.equal(dueFor('', NOW), '');
  assert.equal(dueFor('today', NOW), '2027-01-15T23:59');
  assert.equal(dueFor('tomorrow', NOW), '2027-01-16T23:59');
  assert.equal(dueFor('week', NOW), '2027-01-22T23:59');
  assert.equal(dueFor('pick', NOW, '2027-02-01T08:00'), '2027-02-01T08:00');
  assert.equal(dueFor('tomorrow', at('2027-12-31T23:59')), '2028-01-01T23:59');
});

test('due dates in plain words', () => {
  assert.equal(words(''), '');
  assert.equal(words('2027-01-15T17:00'), 'Today, 17:00');
  assert.equal(words('2027-01-15T23:59'), 'Today');
  assert.equal(words('2027-01-16T23:59'), 'Tomorrow');
  assert.equal(words('2027-01-18T08:05'), 'In 3 days, 08:05');
  assert.equal(words('2027-01-22T23:59'), 'In 7 days');
  assert.equal(words('2027-02-20T23:59'), '20 Feb');
  assert.equal(words('2028-02-20T23:59'), '20 Feb 2028');
});

test('late tasks say how late', () => {
  assert.deepEqual(dueWords('2027-01-15T09:00', NOW), { text: 'Late since 09:00', late: true });
  assert.equal(words('2027-01-14T23:59'), '1 day late');
  assert.equal(words('2027-01-13T23:59'), '2 days late');
  assert.equal(dueWords('2027-01-15T12:00', NOW).late, true);
});

test('a countdown shows only within the last hour', () => {
  assert.equal(words('2027-01-15T13:01'), 'Today, 13:01');
  assert.equal(words('2027-01-15T13:00'), 'Today, 13:00, in 60 min');
  assert.equal(words('2027-01-15T12:25'), 'Today, 12:25, in 25 min');
  assert.equal(words('2027-01-15T12:01', at('2027-01-15T12:00:18')), 'Today, 12:01, in 42 sec');
});

test('days are calendar days across both clock changes', () => {
  assert.equal(dueFor('tomorrow', at('2027-03-27T23:30')), '2027-03-28T23:59');
  assert.equal(words('2027-03-29T00:30', at('2027-03-27T23:30')), 'In 2 days, 00:30');
  assert.equal(words('2027-11-01T23:59', at('2027-10-30T00:30')), 'In 2 days');
  // 00:30 to 02:30 on the spring night is one real hour.
  assert.equal(words('2027-03-28T02:30', at('2027-03-28T00:30')), 'Today, 02:30, in 60 min');
});

test('midnight turns today into late and tomorrow into today', () => {
  const after = at('2027-01-16T00:00');
  assert.equal(words('2027-01-15T23:59', after), '1 day late');
  assert.equal(words('2027-01-16T23:59', after), 'Today');
});

const list = [
  task('none'),
  task('later high', '2027-01-20T10:00', 'high'),
  task('today', '2027-01-15T18:00', 'medium'),
  task('late low', '2027-01-10T10:00'),
  task('done', '2027-01-10T10:00', 'high', true),
  task('late today', '2027-01-15T08:00', 'medium'),
];
const names = (filter, sort = 'date') => {
  const { open, done } = view(list, filter, sort, NOW);
  return [...open, ...done].map((t) => t.text);
};

test('overdue first, then by date or by priority', () => {
  assert.deepEqual(names('all'), ['late low', 'late today', 'today', 'later high', 'none', 'done']);
  assert.deepEqual(names('all', 'priority'), ['late today', 'late low', 'later high', 'today', 'none', 'done']);
});

test('filters, without reordering the saved list', () => {
  assert.deepEqual(names('today'), ['late today', 'today']);
  assert.deepEqual(names('late'), ['late low', 'late today']);
  assert.deepEqual(names('done'), ['done']);
  assert.equal(list[0].text, 'none');
});

test('the numbers in words', () => {
  assert.equal(countWords(list, NOW), '5 to do, 2 late');
  assert.equal(countWords([task('a')], NOW), '1 to do');
  assert.equal(countWords([task('a', '', 'low', true)], NOW), 'Nothing to do');
  assert.equal(countWords([], NOW), '');
});

test('the clock ticks once a minute, and every second in the last minute', () => {
  assert.equal(nextTick([], at('2027-01-15T12:00:20')), 40_000);
  assert.equal(nextTick([task('a', '2027-01-15T12:30')], NOW), 60_000);
  assert.equal(nextTick([task('a', '2027-01-15T12:01')], at('2027-01-15T12:00:30')), 1000);
  assert.equal(nextTick([task('a', '2027-01-15T12:01', 'low', true)], at('2027-01-15T12:00:30')), 30_000);
});

test('changes from another tab keep the same task objects', () => {
  const a = task('a'), b = task('b'), twin = task('a');
  const fresh = [task('new'), { ...b, completed: true }, task('a'), task('a')];
  const merged = merge([a, b, twin], fresh);
  assert.equal(merged[0], fresh[0]);
  assert.equal(merged[1], b);
  assert.equal(b.completed, true);
  assert.equal(merged[2], a);
  assert.equal(merged[3], twin);
});
