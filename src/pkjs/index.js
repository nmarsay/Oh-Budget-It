var KEY = 'spends';
var CATS_KEY = 'categories';
var SPLIT_KEY = 'splitting';
var WHERE_KEY = 'askWhere';
var WHAT_KEY = 'askWhat';
var TARGETS_KEY = 'targets';   // pence for each category's name
var PAY_KEY = 'payDay';
var CLEARED_KEY = 'cleared';   // when the history was last deleted, in seconds

// The Type column in the CSV: how many ways a spend is split, counting from one. The first
// two are the names BudgetingApp uses. The same list is in src/c/main.c.
var SPLITS = ['Personal', 'Joint', 'Three ways', 'Four ways', 'Five ways', 'Six ways',
  'Seven ways', 'Eight ways', 'Nine ways', 'Ten ways'];

// The same list is in src/c/main.c, for a watch that hasn't heard from the phone yet
var DEFAULT_CATS = ['Groceries', 'Eating out', 'Transport', 'Entertainment', 'Shopping', 'Holidays',
  'Charity', 'Bills', 'General'];

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
}
function save(list) { localStorage.setItem(KEY, JSON.stringify(list)); }
function pad(n) { return (n < 10 ? '0' : '') + n; }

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
// in src/c/main.c.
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

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isOn(key) { return localStorage.getItem(key) === '1'; }
function turn(key, on) { localStorage.setItem(key, on ? '1' : '0'); }
function clearedAt() { return Number(localStorage.getItem(CLEARED_KEY)) || 0; }

// The settings, as a message for the watch
function settings() {
  return {
    Categories: loadCats().join(','),
    Splitting: isOn(SPLIT_KEY) ? 1 : 0,
    AskWhere: isOn(WHERE_KEY) ? 1 : 0,
    AskWhat: isOn(WHAT_KEY) ? 1 : 0,
    Cleared: clearedAt()
  };
}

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

// The watch keeps its own copy of the settings, so it gets them each time the app opens
Pebble.addEventListener('ready', function () {
  var message = settings();
  message.Ready = 1;
  // The latest spend, so the watch can undo it even if it was saved by an older version
  var last = load().sort(function (a, b) { return a.t - b.t; }).pop();
  if (last) {
    message.Time = last.t;
    message.Amount = last.p;
    message.Category = last.c;
    message.Split = last.n || 1;
  }
  Pebble.sendAppMessage(message);
});

Pebble.addEventListener('appmessage', function (e) {
  var p = e.payload;
  if (p.Undo !== undefined) {
    save(load().filter(function (s) { return s.t !== p.Undo; }));
    return;
  }
  // The watch can still be holding spends from before the history was deleted
  if (p.Time === undefined || p.Time <= clearedAt()) return;
  var list = load();
  var dup = list.some(function (s) { return s.t === p.Time; });
  if (!dup) {
    list.push({ t: p.Time, p: p.Amount, c: p.Category, n: p.Split || 1,
      where: tidy(p.Where), what: tidy(p.What) });
    save(list);
  }
});

// Runs in the settings page, not here. data has the settings and the latest spends.
function pageScript(data) {
  function el(id) { return document.getElementById(id); }
  function make(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text) e.textContent = text;
    return e;
  }
  function pounds(pence) { return '£' + (pence / 100).toFixed(2); }
  function finish(result) {
    // The emulator gives an address to go back to; the phone app watches for pebblejs://close
    var back = location.href.match(/[?&]return_to=([^&#]*)/);
    location.href = (back ? decodeURIComponent(back[1]) : 'pebblejs://close#') +
      encodeURIComponent(JSON.stringify(result));
  }

  // Pay day
  function pay() { return { type: el('pay').value, day: Number(el('day').value), date: el('date').value }; }
  function byDate(type) { return type === 'week' || type === 'fortnight' || type === 'four'; }
  function dayName(date) {
    return date.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep',
      'Oct', 'Nov', 'Dec'][date.getMonth()];
  }

  // The category table. Each row keeps the name its spends were saved under.
  var body = el('rows');
  function rows() { return Array.prototype.slice.call(body.children); }
  function addRow(cat) {
    var row = make('tr');
    row.was = cat.was || '';
    row.grip = make('td', 'grip', '\u2630');
    row.name = make('input');
    row.name.value = cat.name;
    row.name.placeholder = 'Name';
    row.name.setAttribute('aria-label', 'Category');
    row.target = make('input', 'money');
    row.target.value = cat.target;
    row.target.placeholder = '\u2013';
    row.target.setAttribute('inputmode', 'decimal');
    row.target.setAttribute('aria-label', 'Target');
    row.spent = make('td', 'money');
    var remove = make('button', 'remove', '\u00d7');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove category');
    remove.onclick = function () { body.removeChild(row); update(); };
    row.name.oninput = row.target.oninput = update;
    row.appendChild(row.grip);
    [row.name, row.target].forEach(function (input) { row.appendChild(make('td')).appendChild(input); });
    row.appendChild(row.spent);
    row.appendChild(make('td')).appendChild(remove);
    row.grip.addEventListener('pointerdown', function (e) { startDrag(e, row); });
    row.grip.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    body.appendChild(row);
    return row;
  }

  // Moves the rows around the one being dragged, which would lose the touch if it was moved
  function startDrag(e, row) {
    e.preventDefault();
    var y = e.clientY;
    row.className = 'dragged';
    function middle(other) {
      var box = other.getBoundingClientRect();
      return box.top + box.height / 2;
    }
    function place() {
      var other;
      while ((other = row.previousElementSibling) && y < middle(other)) {
        body.insertBefore(other, row.nextElementSibling);
      }
      while ((other = row.nextElementSibling) && y > middle(other)) body.insertBefore(other, row);
    }
    function move(e) { y = e.clientY; place(); }
    // Scroll when held near the top or bottom of the screen
    var timer = setInterval(function () {
      var step = y < 60 ? -8 : y > window.innerHeight - 60 ? 8 : 0;
      if (step) { window.scrollBy(0, step); place(); }
    }, 20);
    function stop() {
      clearInterval(timer);
      row.className = '';
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', stop);
      document.removeEventListener('pointercancel', stop);
    }
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', stop);
    document.addEventListener('pointercancel', stop);
  }

  // Works out the period and the sums again, as the settings change
  function update() {
    var p = pay();
    el('dayBox').hidden = p.type !== 'month';
    el('dateBox').hidden = !byDate(p.type);
    var sums = {}, total = 0, listed = 0, targets = 0;
    el('period').textContent = 'Choose the date of one of your pay days.';
    if (!byDate(p.type) || p.date) {
      var period = payPeriod(p, new Date());
      var end = new Date(period.next.getFullYear(), period.next.getMonth(), period.next.getDate() - 1);
      el('period').textContent = 'This period is ' + dayName(period.start) + ' to ' + dayName(end) +
        '. Next pay day: ' + dayName(period.next) + '.';
      data.recent.forEach(function (s) {
        if (s[0] * 1000 < period.start.getTime() || s[0] * 1000 >= period.next.getTime()) return;
        sums['_' + s[2]] = (sums['_' + s[2]] || 0) + s[1];
        total += s[1];
      });
    }
    var taken = {};
    rows().forEach(function (row) { if (row.was) taken['_' + row.was] = true; });
    rows().forEach(function (row) {
      var key = '_' + (row.was || row.name.value.trim());
      // A new row gets the spends of a category that was removed, if it has the same name
      var spent = row.was || !taken[key] ? sums[key] || 0 : 0;
      taken[key] = true;
      var target = Math.round(parseFloat(row.target.value.replace(/[£,\s]/g, '')) * 100);
      row.spent.textContent = pounds(spent);
      row.spent.className = 'money' + (target < spent ? ' over' : '');
      listed += spent;
      if (target > 0) targets += target;
    });
    el('other').hidden = total === listed;
    el('otherSpent').textContent = pounds(total - listed);
    el('targetTotal').textContent = targets ? pounds(targets) : '';
    el('spentTotal').textContent = pounds(total);
    el('spentTotal').className = 'money' + (targets && total > targets ? ' over' : '');
  }

  el('pay').value = data.pay.type;
  for (var i = 1; i <= 31; i++) {
    var ending = i > 10 && i < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][i % 10] || 'th';
    var option = make('option', '', i + ending);
    option.value = i;
    el('day').appendChild(option);
  }
  el('day').value = data.pay.day;
  el('date').value = data.pay.date;
  el('pay').onchange = el('day').onchange = el('date').onchange = el('date').oninput = update;
  data.cats.forEach(addRow);
  update();

  el('add').onclick = function () {
    var row = addRow({ name: '', target: '' });
    update();
    row.name.focus();
  };
  el('reset').onclick = function () {
    var old = rows();
    data.defaults.forEach(function (name) {
      // Keep the target and the spends of a category that is already there
      var match = old.filter(function (row) {
        return row.name.value.trim().toLowerCase() === name.toLowerCase();
      })[0];
      addRow({ name: name, was: match ? match.was : '', target: match ? match.target.value : '' });
    });
    old.forEach(function (row) { body.removeChild(row); });
    update();
    el('note').textContent = 'These are the original categories. Press Save to use them.';
  };
  el('save').onclick = function () {
    var cats = readCats(rows().map(function (row) {
      return { name: row.name.value, was: row.was, target: row.target.value };
    }));
    var p = pay();
    var problem = cats.problem || (byDate(p.type) && !p.date ? 'Choose the date of one of your pay days.' : '');
    el('problem').textContent = problem;
    if (problem) return;
    finish({ cats: cats.list, pay: p, split: el('split').checked, where: el('where').checked,
      what: el('what').checked });
  };
  el('copy').onclick = function () {
    el('csv').select();
    document.execCommand('copy');
    el('copy').textContent = 'Copied';
  };
  // Asked on the page, as some phones don't show a page's own pop-up questions
  function askDelete(asking) { el('sure').hidden = !asking; el('delete').hidden = asking; }
  el('delete').onclick = function () { askDelete(true); el('sure').scrollIntoView(false); };
  el('keep').onclick = function () { askDelete(false); };
  el('really').onclick = function () { finish({ clear: true }); };
}

function checkbox(id, key, text) {
  return '<label><input id="' + id + '" type="checkbox"' + (isOn(key) ? ' checked' : '') + '>' +
    text + '</label>';
}

Pebble.addEventListener('showConfiguration', function () {
  var spends = load(), targets = loadTargets();
  var total = spends.reduce(function (sum, s) { return sum + share(s); }, 0);
  var data = {
    pay: loadPay(),
    defaults: DEFAULT_CATS,
    cats: loadCats().map(function (name) {
      var target = targets[name];
      return { name: name, was: name, target: target === undefined ? '' : pounds(target).replace('.00', '') };
    }),
    // The longest period is five weeks, so these are enough for any of the pay day choices
    recent: spends.filter(function (s) { return s.t > Date.now() / 1000 - 40 * 86400; })
      .map(function (s) { return [s.t, share(s), s.c]; })
  };

  var html = '<!doctype html><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>body{font:16px sans-serif;padding:12px;margin:0;color:#222;background:#fff}' +
    'h2{margin:32px 0 8px}h2:first-of-type{margin-top:0}[hidden]{display:none!important}' +
    'textarea,select,input{font:16px sans-serif;box-sizing:border-box;padding:8px;' +
    'border:1px solid #bbb;border-radius:6px;background:#fff;color:#222}textarea{width:100%}' +
    'button{font:16px sans-serif;padding:12px 16px;margin:8px 8px 8px 0;border:1px solid #bbb;' +
    'border-radius:6px;background:#f2f2f2;color:#222}label{display:block;margin:16px 0 8px}' +
    'input[type=checkbox]{width:22px;height:22px;margin:0 10px 0 0;vertical-align:middle}' +
    '#save{display:block;width:100%;background:#0055aa;border-color:#0055aa;color:#fff}' +
    'table{width:100%;border-collapse:collapse;table-layout:fixed}' +
    'th{text-align:left;font-size:14px;color:#555;padding:4px}td{padding:3px 2px}' +
    'td input{width:100%;padding:8px 6px}.money{text-align:right}td.money{font-size:15px}' +
    '.grip{text-align:center;font-size:22px;color:#777;cursor:grab;touch-action:none;' +
    '-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
    '.dragged{background:#cfe3f7}.remove{width:32px;height:38px;margin:0;padding:0;border:0;' +
    'background:none;color:#777;font-size:24px}tfoot td{padding:8px 4px}' +
    '#totals td{border-top:2px solid #bbb;font-weight:bold}.over{color:#b00020;font-weight:bold}' +
    '#problem{color:#b00020}#sure{border:2px solid #b00020;border-radius:6px;padding:12px}' +
    '#delete{color:#b00020;border-color:#b00020;background:#fff}' +
    '#really{background:#b00020;border-color:#b00020;color:#fff}</style>' +
    '<h2>Pay day</h2>' +
    '<select id="pay"><option value="month">Monthly, on a date</option>' +
    '<option value="lastwork">Monthly, last working day</option>' +
    '<option value="week">Weekly</option><option value="fortnight">Every 2 weeks</option>' +
    '<option value="four">Every 4 weeks</option></select>' +
    '<label id="dayBox">Day of the month <select id="day"></select></label>' +
    '<label id="dateBox">One of your pay days <input id="date" type="date"></label>' +
    '<p id="period"></p>' +
    '<h2>Categories</h2>' +
    '<p>Press and hold \u2630, then drag to change the order. The watch opens on the top one, and ' +
    'the Up button moves to the next. Targets are for each pay period, and you can leave them blank.</p>' +
    '<table><colgroup><col style="width:34px"><col><col style="width:68px">' +
    '<col style="width:78px"><col style="width:34px"></colgroup>' +
    '<thead><tr><th></th><th>Category</th><th class="money">Target</th><th class="money">Spent</th>' +
    '<th></th></tr></thead><tbody id="rows"></tbody><tfoot>' +
    '<tr id="other"><td></td><td colspan="2">Other categories</td>' +
    '<td id="otherSpent" class="money"></td><td></td></tr>' +
    '<tr id="totals"><td></td><td>Total</td><td id="targetTotal" class="money"></td>' +
    '<td id="spentTotal" class="money"></td><td></td></tr></tfoot></table>' +
    '<button id="add">Add category</button><button id="reset">Reset categories</button><p id="note"></p>' +
    '<h2>On the watch</h2>' +
    checkbox('split', SPLIT_KEY, 'Split spends with other people') +
    '<p>The watch then asks how many ways to split each one, from Personal (just you) and ' +
    'Joint (two) up to Ten ways. When this is off, new spends are Personal.</p>' +
    checkbox('where', WHERE_KEY, 'Ask where I spent it') +
    checkbox('what', WHAT_KEY, 'Ask what I bought') +
    '<p>You say the answers to the watch, or skip them. The phone app sends your voice over the ' +
    'internet to turn it into text. If the phone isn\'t connected, the watch doesn\'t ask. The ' +
    'first Pebble and Pebble Steel have no microphone, so they never ask.</p>' +
    '<p id="problem"></p><button id="save">Save</button>' +
    '<h2>All your spends</h2><p>Your total since you started: £' + pounds(total) + '</p>' +
    '<textarea id="csv" rows="10" readonly>' + escapeHtml(makeCsv(spends)) + '</textarea>' +
    '<button id="copy">Copy CSV</button>' +
    '<h2>Delete</h2><button id="delete">Delete all spending history</button>' +
    '<div id="sure" hidden><p><b>Delete all your spends (' + spends.length + ')?</b> This can\'t be ' +
    'undone, so copy the CSV first if you might want them. Your categories, targets and pay day ' +
    'stay. Any other changes on this page won\'t be saved.</p>' +
    '<button id="really">Yes, delete everything</button><button id="keep">Cancel</button></div>' +
    '<script>' + payPeriod.toString() + readCats.toString() + '(' + pageScript.toString() + ')(' +
    JSON.stringify(data).replace(/</g, '\\u003c') + ');</script>';

  Pebble.openURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
});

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
  save(load().map(function (s) {
    s.c = renamed['_' + s.c] || s.c;
    return s;
  }));
}

Pebble.addEventListener('webviewclosed', function (e) {
  var result;
  // Some phones pass the text on still encoded. Closing without saving gives none.
  try { result = JSON.parse(e.response); } catch (err) {
    try { result = JSON.parse(decodeURIComponent(e.response)); } catch (err2) { return; }
  }
  if (!result) return;
  if (result.clear) {
    localStorage.setItem(CLEARED_KEY, String(Math.floor(Date.now() / 1000)));
    save([]);
  } else {
    if (!result.cats) return;
    var cats = readCats(result.cats);
    if (cats.problem) return;
    saveCats(cats.list);
    localStorage.setItem(PAY_KEY, JSON.stringify(checkPay(result.pay)));
    turn(SPLIT_KEY, result.split);
    turn(WHERE_KEY, result.where);
    turn(WHAT_KEY, result.what);
  }
  Pebble.sendAppMessage(settings());
});
