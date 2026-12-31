// The full list of spends, which is kept on the phone, and the CSV made from it.
// Each has t (when, in seconds), p (pence), c (category), n (how many ways it is split),
// where and what. One that was moved to another date also has an id: the time it had at first,
// which is how the watch knows it. For one added in the settings, that is when it was saved. auto marks the ones added by recurring.js.

var currency = require('./currency');

var KEY = 'spends';

// The Type column in the CSV: how many ways a spend is split, counting from one. The first
// two are the names BudgetingApp uses. The same list is in src/c/menus.c.
var SPLITS = ['Personal', 'Joint', 'Three ways', 'Four ways', 'Five ways', 'Six ways',
  'Seven ways', 'Eight ways', 'Nine ways', 'Ten ways'];

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
}
function save(list) { localStorage.setItem(KEY, JSON.stringify(list)); }
function pad(n) { return (n < 10 ? '0' : '') + n; }

// Speech comes back as a sentence, so it can have a full stop at the end
function tidy(answer) { return (answer || '').replace(/\s+/g, ' ').trim().replace(/\.$/, ''); }
// A semicolon would start a new column
function cell(text) { return (text || '').replace(/;/g, ','); }

// Your share in pence, to the nearest penny. Spends saved before version 1.5.0 have no split.
function share(spend) { return Math.round(spend.p / (spend.n || 1)); }

// The same layout as BudgetingApp's own export: semicolons, no quotes, oldest first
function makeCsv(spends) {
  var rows = spends.slice().sort(function (a, b) { return a.t - b.t; }).map(function (s) {
    var d = new Date(s.t * 1000);
    var date = pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
    return [cell(s.where) || 'NA', cell(s.what) || 'NA', date, cell(s.c), SPLITS[(s.n || 1) - 1], currency.plain(s.p),
      currency.plain(share(s))].join(';');
  });
  return ['Where;What;Date;Category;Type;Cost;Expense'].concat(rows).join('\n');
}

function id(spend) { return spend.id || spend.t; }

// Adds a spend from the watch, which sends it again if it didn't hear that it arrived
function add(message) {
  var list = load();
  if (list.some(function (s) { return id(s) === message.Time; })) return;
  list.push({ t: message.Time, p: message.Amount, c: message.Category, n: message.Split || 1,
    where: tidy(message.Where), what: tidy(message.What) });
  save(list);
}
// Returns the one it removed, if it was there
function remove(time) {
  var list = load(), gone = list.filter(function (s) { return id(s) === time; })[0];
  save(list.filter(function (s) { return s !== gone; }));
  return gone;
}
// Makes the changes from the settings page. Each has the id of a spend, then gone if it was
// deleted, or just the parts that are different. New ones have fresh and all the parts.
function edit(changes) {
  var found = {};
  changes.forEach(function (change) { found[change.id] = change; });
  save(load().filter(function (s) {
    return !(found[id(s)] || {}).gone;
  }).map(function (s) {
    var change = found[id(s)] || {};
    if (change.t) s.id = id(s);
    ['t', 'p', 'c', 'n', 'where', 'what'].forEach(function (part) {
      if (change[part] !== undefined) s[part] = change[part];
    });
    return s;
  }));
  var list = load(), time = Math.floor(Date.now() / 1000);
  function taken(s) { return id(s) === time; }
  changes.forEach(function (change) {
    if (!change.fresh) return;
    while (list.some(taken)) time++;  // a spend is known by its time
    list.push({ id: time, t: change.t, p: change.p, c: change.c, n: change.n, where: change.where, what: change.what });
  });
  save(list);
}

// The same day some months ago, in seconds
function monthsAgo(months) {
  var now = new Date();
  // Some months are too short to have the same day
  var last = new Date(now.getFullYear(), now.getMonth() - months + 1, 0);
  last.setDate(Math.min(now.getDate(), last.getDate()));
  return last.getTime() / 1000;
}
// For each category: what was spent in the last month, and how many spends there were in the last
// month, 3 months and year. They count back from today, not from a pay day.
function stats(list) {
  var found = {};
  var month = monthsAgo(1), quarter = monthsAgo(3), year = monthsAgo(12);
  list.forEach(function (s) {
    var cat = found['_' + s.c] = found['_' + s.c] || { spent: 0, month: 0, quarter: 0, year: 0 };
    if (s.t >= month) {
      cat.spent += share(s);
      cat.month++;
    }
    if (s.t >= quarter) cat.quarter++;
    if (s.t >= year) cat.year++;
  });
  return found;
}
// The last one from the watch, whatever its date
function latest() {
  return load().filter(function (s) { return !s.auto; })
    .sort(function (a, b) { return id(a) - id(b); }).pop();
}

module.exports = { SPLITS: SPLITS, load: load, save: save, id: id, tidy: tidy, add: add, remove: remove, edit: edit,
  latest: latest, share: share, monthsAgo: monthsAgo, stats: stats, makeCsv: makeCsv };
