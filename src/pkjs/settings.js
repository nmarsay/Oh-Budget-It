// The settings, which are kept on the phone. The watch has a copy of the ones it needs.

var spends = require('./spends');

var CATS_KEY = 'categories';
var SPLIT_KEY = 'splitting';
var WHERE_KEY = 'askWhere';
var WHAT_KEY = 'askWhat';
var TARGETS_KEY = 'targets';   // pence for each category's name
var COLOURS_KEY = 'colours';   // for each category's name, like FF5500
var SORT_KEY = 'sortedBy';     // the choice in the settings page's Sort by menu
var PAY_KEY = 'payDay';
var GRAPH_KEY = 'totalGraph';   // how the watch draws the total: a number from TotalGraph in src/c/settings.h
var CLEARED_KEY = 'cleared';   // when the history was last deleted, in seconds

// The same list is in src/c/settings.c, for a watch that hasn't heard from the phone yet
var DEFAULT_CATS = ['Groceries', 'Eating out', 'Transport', 'Leisure', 'Shopping', 'Holidays',
  'Charity', 'Bills', 'General'];

// Colours for the categories, in the order the settings page shows them. The watch can show all
// of these exactly. There are no reds or greens, because the graphs use those, and no black or
// white. There are as many as the most categories, so that each can have its own.
var COLOURS = [['FF5500', 'Orange'], ['FFAA55', 'Peach'], ['FFAA00', 'Amber'], ['FFFF00', 'Yellow'],
  ['FFFFAA', 'Cream'], ['AAAA00', 'Olive'], ['00AAAA', 'Teal'], ['00FFFF', 'Cyan'],
  ['00AAFF', 'Sky blue'], ['0055FF', 'Blue'], ['0000AA', 'Navy'], ['AAAAFF', 'Lilac'],
  ['AA00FF', 'Violet'], ['AA00AA', 'Purple'], ['FF00FF', 'Magenta'], ['FF00AA', 'Pink'],
  ['FFAAFF', 'Light pink'], ['AA0055', 'Berry'], ['AA5500', 'Brown'], ['555555', 'Grey']];
// The order they are given out in, so that the first few look different from each other
var FIRST_COLOURS = ['0055FF', 'FF5500', '00AAAA', 'FF00AA', 'FFAA00', '00FFFF', 'AA00FF', 'AA5500',
  'FFFF00', '0000AA', 'FFAAFF', 'AAAA00', '00AAFF', 'AA00AA', '555555', 'FFAA55', 'AAAAFF',
  'AA0055', 'FFFFAA', 'FF00FF'];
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

// The settings page has its own copy of this function too
function freeColour(colours, used) {
  return colours.filter(function (colour) { return used.indexOf(colour) < 0; })[0] || colours[0];
}
// Every category gets a colour, even if none has been chosen for it yet
function loadColours() {
  var saved = {}, colours = {}, cats = loadCats();
  try { saved = JSON.parse(localStorage.getItem(COLOURS_KEY)) || {}; } catch (e) {}
  var used = cats.map(function (name) { return saved[name]; });
  cats.forEach(function (name) {
    colours[name] = FIRST_COLOURS.indexOf(saved[name]) >= 0 ? saved[name] : freeColour(FIRST_COLOURS, used);
    used.push(colours[name]);
  });
  return colours;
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
// name it was saved under before (was), a target and a colour. The page's name boxes stop at
// 10 characters too. The other limits match MAX_CATS and NAME_SIZE in src/c.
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
    else if (name.length > 10 || encodeURIComponent(name).replace(/%../g, 'x').length > 23) {
      problem = problem || '"' + name + '" is too long. Names can be up to 10 characters.';
    } else if (target && !/^(\d{1,7}(\.\d{0,2})?|\.\d{1,2})$/.test(target)) {
      problem = problem || 'The target for "' + name + '" should be an amount, like 200 or 49.50.';
    }
    seen[key] = true;
    list.push({ name: name, was: row.was || '', target: target, colour: row.colour });
  });
  if (!list.length) problem = problem || 'Add at least one category.';
  if (list.length > 20) problem = problem || 'That is ' + list.length + ' categories. The most is 20.';
  return { list: list, problem: problem };
}

function isOn(key) { return localStorage.getItem(key) === '1'; }
function turn(key, on) { localStorage.setItem(key, on ? '1' : '0'); }
function clearedAt() { return Number(localStorage.getItem(CLEARED_KEY)) || 0; }

// The colours as the watch stores them: a byte each, with two bits for each of red, green and blue
function coloursForWatch() {
  var colours = loadColours();
  return loadCats().map(function (name) {
    var n = parseInt(colours[name], 16);
    return 192 + (n >> 16) / 85 * 16 + (n >> 8 & 255) / 85 * 4 + (n & 255) / 85;
  });
}

// The settings, as a message for the watch
function forWatch() {
  return {
    Categories: loadCats().join(','),
    Colors: coloursForWatch(),
    Splitting: isOn(SPLIT_KEY) ? 1 : 0,
    AskWhere: isOn(WHERE_KEY) ? 1 : 0,
    AskWhat: isOn(WHAT_KEY) ? 1 : 0,
    TotalGraph: loadTotalGraph(),
    Cleared: clearedAt()
  };
}

function saveCats(list) {
  var names = [], targets = {}, colours = {}, renamed = {};
  list.forEach(function (cat) {
    names.push(cat.name);
    if (cat.target) targets[cat.name] = Math.round(parseFloat(cat.target) * 100);
    colours[cat.name] = cat.colour;
    if (cat.was && cat.was !== cat.name) renamed['_' + cat.was] = cat.name;
  });
  localStorage.setItem(CATS_KEY, JSON.stringify(names));
  localStorage.setItem(TARGETS_KEY, JSON.stringify(targets));
  localStorage.setItem(COLOURS_KEY, JSON.stringify(colours));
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
  localStorage.setItem(SORT_KEY, String(result.sort || 'own'));
  localStorage.setItem(PAY_KEY, JSON.stringify(checkPay(result.pay)));
  localStorage.setItem(GRAPH_KEY, String(Number(result.graph) || 0));
  turn(SPLIT_KEY, result.split);
  turn(WHERE_KEY, result.where);
  turn(WHAT_KEY, result.what);
  return true;
}

module.exports = { SPLIT_KEY: SPLIT_KEY, WHERE_KEY: WHERE_KEY, WHAT_KEY: WHAT_KEY,
  DEFAULT_CATS: DEFAULT_CATS, COLOURS: COLOURS, FIRST_COLOURS: FIRST_COLOURS, loadCats: loadCats,
  loadTargets: loadTargets, loadColours: loadColours, freeColour: freeColour, loadSort: loadSort, loadPay: loadPay,
  loadTotalGraph: loadTotalGraph,
  checkPay: checkPay, payPeriod: payPeriod, readCats: readCats, isOn: isOn, clearedAt: clearedAt,
  forWatch: forWatch, apply: apply };
