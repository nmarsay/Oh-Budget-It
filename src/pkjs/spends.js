// The full list of spends, which is kept on the phone, and the CSV made from it.
// Each has t (when, in seconds), p (pence), c (category), n (how many ways it is split),
// where and what.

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
function pounds(pence) { return (pence / 100).toFixed(2); }

// The same layout as BudgetingApp's own export: semicolons, no quotes, oldest first
function makeCsv(spends) {
  var rows = spends.slice().sort(function (a, b) { return a.t - b.t; }).map(function (s) {
    var d = new Date(s.t * 1000);
    var date = pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
    return [cell(s.where) || 'NA', cell(s.what) || 'NA', date, cell(s.c), SPLITS[(s.n || 1) - 1], pounds(s.p),
      pounds(share(s))].join(';');
  });
  return ['Where;What;Date;Category;Type;Cost;Expense'].concat(rows).join('\n');
}

// Adds a spend from the watch, which sends it again if it didn't hear that it arrived
function add(message) {
  var list = load();
  if (list.some(function (s) { return s.t === message.Time; })) return;
  list.push({ t: message.Time, p: message.Amount, c: message.Category, n: message.Split || 1,
    where: tidy(message.Where), what: tidy(message.What) });
  save(list);
}
function remove(time) { save(load().filter(function (s) { return s.t !== time; })); }
function latest() { return load().sort(function (a, b) { return a.t - b.t; }).pop(); }

module.exports = { load: load, save: save, add: add, remove: remove, latest: latest, share: share,
  pounds: pounds, makeCsv: makeCsv };
