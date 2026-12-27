// The settings, which are kept on the phone. The watch has a copy of the ones it needs.

var spends = require('./spends');

var CATS_KEY = 'categories';
var SPLIT_KEY = 'splitting';
var WHERE_KEY = 'askWhere';
var WHAT_KEY = 'askWhat';
var TARGETS_KEY = 'targets';   // pence for each category's name
var PAY_KEY = 'payDay';
var CLEARED_KEY = 'cleared';   // when the history was last deleted, in seconds

// The same list is in src/c/settings.c, for a watch that hasn't heard from the phone yet
var DEFAULT_CATS = ['Groceries', 'Eating out', 'Transport', 'Entertainment', 'Shopping', 'Holidays',
  'Charity', 'Bills', 'General'];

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
// name it was saved under before (was), and a target. The limits match MAX_CATS and NAME_SIZE
// in src/c.
function readCats(rows) {
  var list = [], seen = {}, problem = '';
  rows.forEach(function (row) {
    var name = String(row.name || '').replace(/\s+/g, ' ').trim();
    var target = String(row.target === undefined ? '' : row.target).replace(/[£,\s]/g, '');
    if (!name && !row.was && !target) return;  // a new row that wasn't used
    var key = '_' + name.toLowerCase();
    if (!name) problem = problem || 'Give every category a name, or remove it.';
    else if (seen[key]) problem = problem || 'There are two categories called "' + name + '".';
    else if (name.indexOf(',') >= 0) problem = problem || '"' + name + '" can\'t have a comma in it.';
    // Accented letters and symbols take up more than one byte
    else if (encodeURIComponent(name).replace(/%../g, 'x').length > 23) {
      problem = problem || '"' + name + '" is too long. Names can be up to 23 letters.';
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
function clearedAt() { return Number(localStorage.getItem(CLEARED_KEY)) || 0; }

// The settings, as a message for the watch
function forWatch() {
  return {
    Categories: loadCats().join(','),
    Splitting: isOn(SPLIT_KEY) ? 1 : 0,
    AskWhere: isOn(WHERE_KEY) ? 1 : 0,
    AskWhat: isOn(WHAT_KEY) ? 1 : 0,
    Cleared: clearedAt()
  };
}

function saveCats(list) {
  var names = [], targets = {}, renamed = {};
  list.forEach(function (cat) {
    names.push(cat.name);
    if (cat.target) targets[cat.name] = Math.round(parseFloat(cat.target) * 100);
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
    localStorage.setItem(CLEARED_KEY, String(Math.floor(Date.now() / 1000)));
    spends.save([]);
    return true;
  }
  if (!result.cats) return false;
  var cats = readCats(result.cats);
  if (cats.problem) return false;
  saveCats(cats.list);
  localStorage.setItem(PAY_KEY, JSON.stringify(checkPay(result.pay)));
  turn(SPLIT_KEY, result.split);
  turn(WHERE_KEY, result.where);
  turn(WHAT_KEY, result.what);
  return true;
}

module.exports = { SPLIT_KEY: SPLIT_KEY, WHERE_KEY: WHERE_KEY, WHAT_KEY: WHAT_KEY,
  DEFAULT_CATS: DEFAULT_CATS, loadCats: loadCats, loadTargets: loadTargets, loadPay: loadPay,
  checkPay: checkPay, payPeriod: payPeriod, readCats: readCats, isOn: isOn, clearedAt: clearedAt,
  forWatch: forWatch, apply: apply };
