// The settings, which are kept on the phone. The watch has a copy of the ones it needs.

var currency = require('./currency');
var recurring = require('./recurring');
var spends = require('./spends');

var CATS_KEY = 'categories';
var SPLIT_KEY = 'splitting';
var WHERE_KEY = 'askWhere';
var WHAT_KEY = 'askWhat';
var FIRST_KEY = 'whereFirst';   // whether the watch asks where before the category
var TARGETS_KEY = 'targets';   // pence for each category's name
var SORT_KEY = 'sortedBy';     // the choice in the settings page's Sort by menu
var PAY_KEY = 'payDay';
var GRAPH_KEY = 'totalGraph';   // how the watch draws the total: a number from TotalGraph in src/c/settings.h
var SKIP_KEY = 'skipNoTarget';  // whether the watch leaves out the graphs of categories with no target
var CLEARED_KEY = 'cleared';   // when the history was last deleted, in seconds
var EDITED_KEY = 'edited';     // when the settings page last changed a spend, in seconds

// The same list is in src/c/settings.c, for a watch that hasn't heard from the phone yet
var DEFAULT_CATS = ['Groceries', 'Eating out', 'Transport', 'Leisure', 'Shopping', 'Holidays',
  'Charity', 'Bills', 'General'];

// The colour for each place in the list, for the settings page. The watch has the same ones in
// src/c/settings.c, which says how they were chosen.
var COLOURS = ['0000AA', 'FF5500', '00FFFF', 'AA00FF', 'AAAA00', 'FFAAFF', 'AA0055', 'FFFF00',
  '00AAFF', 'AA5500', 'FF00FF', 'FFAA55', '0055FF', 'FF00AA', 'FFFFAA', '00AAAA', 'AA00AA',
  'FFAA00', 'AAAAFF', '555555'];

function loadCats() {
  try {
    var list = JSON.parse(localStorage.getItem(CATS_KEY));
    if (list && list.length) return list;
  } catch (e) {}
  return DEFAULT_CATS;
}
function loadTargets() {
  try { return JSON.parse(localStorage.getItem(TARGETS_KEY)) || {}; } catch (e) { return {}; }
}

function loadTotalGraph() { return Number(localStorage.getItem(GRAPH_KEY)) || 0; }
function loadSort() { return localStorage.getItem(SORT_KEY) || 'own'; }

// Makes sure pay day settings make sense. type is month (on a day of the month), lastwork (the
// last working day), week, fortnight or four (weeks). The last three count from a date.
function checkPay(pay) {
  pay = pay || {};
  var types = ['month', 'lastwork', 'week', 'fortnight', 'four'];
  var day = Math.round(Number(pay.day));
  var date = /^\d{4}-\d\d-\d\d$/.test(pay.date) ? pay.date : '';
  var type = types.indexOf(pay.type) >= 0 ? pay.type : 'month';
  if (types.indexOf(type) >= 2 && !date) type = 'month';
  return { type: type, day: day >= 1 && day <= 31 ? day : 1, date: date };
}
function loadPay() {
  try { return checkPay(JSON.parse(localStorage.getItem(PAY_KEY))); } catch (e) { return checkPay(); }
}

// The settings page has its own copies of the next two functions, so they can't use anything
// outside them.

// The pay day that starts the budget period a date is in, and the one after it
function payPeriod(pay, today) {
  var y = today.getFullYear(), m = today.getMonth(), d = today.getDate();
  var every = { week: 7, fortnight: 14, four: 28 }[pay.type];
  if (every) {
    var from = pay.date.split('-');
    // In UTC, every day is the same length
    var days = Math.round((Date.UTC(y, m, d) - Date.UTC(from[0], from[1] - 1, from[2])) / 86400000);
    var into = ((days % every) + every) % every;
    return { start: new Date(y, m, d - into), next: new Date(y, m, d - into + every) };
  }
  function payDay(month) {
    var last = new Date(y, month + 1, 0), day = Math.min(pay.day, last.getDate());
    // Back from a Sunday or Saturday to the Friday
    if (pay.type === 'lastwork') day = last.getDate() - ({ 0: 2, 6: 1 }[last.getDay()] || 0);
    return new Date(last.getFullYear(), last.getMonth(), day);
  }
  var first = payDay(m) <= today ? m : m - 1;
  return { start: payDay(first), next: payDay(first + 1) };
}

// Checks the rows of the category table, or says what is wrong with them. Each has a name, the
// name it was saved under before (was) and a target. The page's name boxes stop at
// 10 characters too. The other limits match MAX_CATS and NAME_SIZE in src/c.
function readCats(rows) {
  var list = [], seen = {}, problem = '';
  rows.forEach(function (row) {
    var name = String(row.name || '').replace(/\s+/g, ' ').trim();
    // Many countries write 49,50 for 49.50
    var target = String(row.target === undefined ? '' : row.target).trim().replace(/,(\d\d?)$/, '.$1')
      .replace(/[£€$¥₹₩,\s]/g, '');
    if (!name && !row.was && !target) return;  // a new row that wasn't used
    var key = '_' + name.toLowerCase();
    if (!name) problem = problem || 'Give every category a name, or remove it.';
    else if (seen[key]) problem = problem || 'There are two categories called "' + name + '".';
    else if (name.indexOf(',') >= 0) problem = problem || '"' + name + '" can\'t have a comma in it.';
    // Accented letters and symbols take up more than one byte
    else if (name.length > 10 || encodeURIComponent(name).replace(/%../g, 'x').length > 23) {
      problem = problem || '"' + name + '" is too long. Names can be up to 10 characters.';
    } else if (target && !/^(\d{1,7}(\.\d{0,2})?|\.\d{1,2})$/.test(target)) {
      problem = problem || 'The target for "' + name + '" should be an amount, like 200 or 49.50.';
    }
    seen[key] = true;
    list.push({ name: name, was: row.was || '', target: target });
  });
  if (!list.length) problem = problem || 'Add at least one category.';
  if (list.length > 20) problem = problem || 'That is ' + list.length + ' categories. The most is 20.';
  return { list: list, problem: problem };
}

function isOn(key) { return localStorage.getItem(key) === '1'; }
function turn(key, on) { localStorage.setItem(key, on ? '1' : '0'); }
function saveTime(key) { localStorage.setItem(key, String(Math.floor(Date.now() / 1000))); }
function loadTime(key) { return Number(localStorage.getItem(key)) || 0; }
function clearedAt() { return loadTime(CLEARED_KEY); }

// The settings, as a message for the watch
function forWatch() {
  return {
    Categories: loadCats().join(','),
    Currency: currency.forWatch(),
    Splitting: isOn(SPLIT_KEY) ? 1 : 0,
    AskWhere: isOn(WHERE_KEY) ? 1 : 0,
    AskWhat: isOn(WHAT_KEY) ? 1 : 0,
    WhereFirst: isOn(FIRST_KEY) ? 1 : 0,
    TotalGraph: loadTotalGraph(),
    SkipNoTarget: isOn(SKIP_KEY) ? 1 : 0,
    // The watch forgets the spends it could undo from before this, as they may be out of date
    Cleared: Math.max(clearedAt(), loadTime(EDITED_KEY))
  };
}

function saveCats(list) {
  var names = [], targets = {}, renamed = {};
  list.forEach(function (cat) {
    names.push(cat.name);
    if (cat.target) targets[cat.name] = Math.round(parseFloat(cat.target) * currency.units());
    if (cat.was && cat.was !== cat.name) renamed['_' + cat.was] = cat.name;
  });
  localStorage.setItem(CATS_KEY, JSON.stringify(names));
  localStorage.setItem(TARGETS_KEY, JSON.stringify(targets));
  if (!Object.keys(renamed).length) return;
  // Past spends move to the new name
  spends.save(spends.load().map(function (s) {
    s.c = renamed['_' + s.c] || s.c;
    return s;
  }));
}

// Takes what the settings page sent back. Returns true if it was any use.
function apply(result) {
  if (result.clear) {
    saveTime(CLEARED_KEY);
    spends.save([]);
    localStorage.setItem('heardAs', '');  // what shops.js has learnt from them
    return true;
  }
  if (!result.cats) return false;
  var cats = readCats(result.cats);
  if (cats.problem) return false;
  saveCats(cats.list);
  // After the categories, as these have the new names
  if (result.recurring) recurring.save(result.recurring);
  if (result.spends && result.spends.length) {
    spends.edit(result.spends);
    saveTime(EDITED_KEY);
  }
  // After the targets, which were typed in the old currency
  if (result.currency) currency.save(result.currency);
  localStorage.setItem(SORT_KEY, String(result.sort || 'own'));
  localStorage.setItem(PAY_KEY, JSON.stringify(checkPay(result.pay)));
  localStorage.setItem(GRAPH_KEY, String(Number(result.graph) || 0));
  turn(SPLIT_KEY, result.split);
  turn(FIRST_KEY, result.first);
  turn(WHERE_KEY, result.where);
  turn(WHAT_KEY, result.what);
  turn(SKIP_KEY, result.skip);
  return true;
}

module.exports = { SPLIT_KEY: SPLIT_KEY, WHERE_KEY: WHERE_KEY, WHAT_KEY: WHAT_KEY, FIRST_KEY: FIRST_KEY,
  SKIP_KEY: SKIP_KEY, DEFAULT_CATS: DEFAULT_CATS, COLOURS: COLOURS, loadCats: loadCats,
  loadTargets: loadTargets, loadSort: loadSort, loadPay: loadPay, loadTotalGraph: loadTotalGraph,
  checkPay: checkPay, payPeriod: payPeriod, readCats: readCats, isOn: isOn, clearedAt: clearedAt,
  forWatch: forWatch, apply: apply };
