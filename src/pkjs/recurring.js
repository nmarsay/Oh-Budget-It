// Spends that repeat. Each has what, p (pence), c (category), n (how many ways it is split) and
// where, like any spend. every is how often, date is when it started, as year-month-day, and count
// is how many have been added since.

var spends = require('./spends');

var KEY = 'recurring';
var EVERY = [['week', 'Weekly'], ['fortnight', 'Every 2 weeks'], ['four', 'Every 4 weeks'],
  ['month', 'Monthly'], ['quarter', 'Every 3 months'], ['year', 'Yearly']];

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
}
function save(list) { localStorage.setItem(KEY, JSON.stringify(list)); }

// The day the next one is due. It counts from the start, so that one on the 31st goes back to the
// 31st after a short month. The settings page has its own copy, so it can't use anything outside.
function nextDue(r) {
  var from = r.date.split('-'), year = Number(from[0]), month = from[1] - 1, day = Number(from[2]);
  var days = { week: 7, fortnight: 14, four: 28 }[r.every];
  if (days) return new Date(year, month, day + days * r.count);
  month += { month: 1, quarter: 3, year: 12 }[r.every] * r.count;
  return new Date(year, month, Math.min(day, new Date(year, month + 1, 0).getDate()));
}

// Adds the ones that have come due. This only runs while the app is open, so there can be several
// to catch up on. Each is dated the day it was due.
function addDue() {
  var list = load(), all = spends.load(), before = all.length;
  function taken(time) { return all.some(function (s) { return spends.id(s) === time; }); }
  list.forEach(function (r) {
    for (var due = nextDue(r); due <= new Date(); due = nextDue(r)) {
      var time = due.getTime() / 1000;
      while (taken(time)) time++;  // a spend is known by its time
      all.push({ t: time, p: r.p, c: r.c, n: r.n, where: r.where, what: r.what, auto: 1 });
      r.count++;
    }
  });
  if (all.length === before) return;
  spends.save(all);
  save(list);
}

module.exports = { EVERY: EVERY, load: load, save: save, nextDue: nextDue, addDue: addDue };
