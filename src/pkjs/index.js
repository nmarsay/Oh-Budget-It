var KEY = 'spends';
var CATS_KEY = 'categories';
var SPLIT_KEY = 'splitting';
var WHERE_KEY = 'askWhere';
var WHAT_KEY = 'askWhat';

// The Type column in the CSV: how many ways a spend is split, counting from one. The first
// two are the names BudgetingApp uses. The same list is in src/c/main.c.
var SPLITS = ['Personal', 'Joint', 'Three ways', 'Four ways', 'Five ways', 'Six ways',
  'Seven ways', 'Eight ways', 'Nine ways', 'Ten ways'];

// The same list is in src/c/main.c, for a watch that hasn't heard from the phone yet
var DEFAULT_CATS = ['Food', 'Drinks', 'Transport', 'Shopping', 'Bills', 'Fun', 'Tech', 'Other'];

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

// Turns the text from the settings box into a list of names, or says what is wrong with it.
// The settings page has its own copy of this function, so it can't use anything outside it.
// The limits match MAX_CATS and NAME_SIZE in src/c/main.c.
function readCats(text) {
  var list = [], seen = {}, problem = '';
  text.split(/[,\n]/).forEach(function (name) {
    name = name.replace(/\s+/g, ' ').trim();
    var key = '_' + name.toLowerCase();
    if (!name || seen[key]) return;
    seen[key] = true;
    // Accented letters and symbols take up more than one byte
    if (encodeURIComponent(name).replace(/%../g, 'x').length > 23) {
      problem = problem || '"' + name + '" is too long. Names can be up to 23 letters.';
    }
    list.push(name);
  });
  if (list.length > 20) problem = problem || 'That is ' + list.length + ' categories. The most is 20.';
  return { list: list, problem: problem };
}

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isOn(key) { return localStorage.getItem(key) === '1'; }
function turn(key, on) { localStorage.setItem(key, on ? '1' : '0'); }

// The settings, as a message for the watch
function settings() {
  return {
    Categories: loadCats().join(','),
    Splitting: isOn(SPLIT_KEY) ? 1 : 0,
    AskWhere: isOn(WHERE_KEY) ? 1 : 0,
    AskWhat: isOn(WHAT_KEY) ? 1 : 0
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
    return [cell(s.where), cell(s.what), date, cell(s.c), SPLITS[(s.n || 1) - 1], pounds(s.p),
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
  if (p.Time === undefined) return;
  var list = load();
  var dup = list.some(function (s) { return s.t === p.Time; });
  if (!dup) {
    list.push({ t: p.Time, p: p.Amount, c: p.Category, n: p.Split || 1,
      where: tidy(p.Where), what: tidy(p.What) });
    save(list);
  }
});

// Runs in the settings page, not here
function pageScript() {
  function el(id) { return document.getElementById(id); }
  el('save').onclick = function () {
    var cats = readCats(el('cats').value);
    el('problem').textContent = cats.problem;
    if (cats.problem) return;
    // The emulator gives an address to go back to; the phone app watches for pebblejs://close
    var back = location.href.match(/[?&]return_to=([^&#]*)/);
    location.href = (back ? decodeURIComponent(back[1]) : 'pebblejs://close#') +
      encodeURIComponent(JSON.stringify({ cats: cats.list, split: el('split').checked,
        where: el('where').checked, what: el('what').checked }));
  };
  el('copy').onclick = function () {
    el('csv').select();
    document.execCommand('copy');
    el('copy').textContent = 'Copied';
  };
}

function checkbox(id, key, text) {
  return '<label><input id="' + id + '" type="checkbox"' + (isOn(key) ? ' checked' : '') + '>' +
    text + '</label>';
}

Pebble.addEventListener('showConfiguration', function () {
  var spends = load();
  var total = spends.reduce(function (sum, s) { return sum + share(s); }, 0);

  var html = '<!doctype html><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>body{font:16px sans-serif;padding:16px;margin:0}h2{margin:0 0 8px}' +
    'textarea{width:100%;box-sizing:border-box;font:16px sans-serif;padding:8px}' +
    'button{font:16px sans-serif;padding:12px 20px;margin:8px 0 32px}' +
    'label{display:block;margin:24px 0 8px}input{width:22px;height:22px;margin:0 10px 0 0;' +
    'vertical-align:middle}#problem{color:#b00020;margin:8px 0 0}</style>' +
    '<h2>Categories</h2>' +
    '<p>Put a comma between each one, with the ones you use most first. The watch opens on ' +
    'the first, and the Up button moves to the next.</p>' +
    '<textarea id="cats" rows="4">' + escapeHtml(loadCats().join(', ')) + '</textarea>' +
    checkbox('split', SPLIT_KEY, 'Split spends with other people') +
    '<p>The watch then asks how many ways to split each one, from Personal (just you) and ' +
    'Joint (two) up to Ten ways. When this is off, new spends are Personal.</p>' +
    checkbox('where', WHERE_KEY, 'Ask where I spent it') +
    checkbox('what', WHAT_KEY, 'Ask what I bought') +
    '<p>You say the answers to the watch, or skip them. The phone app sends your voice over the ' +
    'internet to turn it into text. If the phone isn\'t connected, the watch doesn\'t ask. The ' +
    'first Pebble and Pebble Steel have no microphone, so they never ask.</p>' +
    '<p id="problem"></p><button id="save">Save</button>' +
    '<h2>Your total £' + pounds(total) + '</h2>' +
    '<textarea id="csv" rows="10" readonly>' + escapeHtml(makeCsv(spends)) + '</textarea>' +
    '<button id="copy">Copy CSV</button>' +
    '<script>' + readCats.toString() + '(' + pageScript.toString() + ')();</script>';

  Pebble.openURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
});

Pebble.addEventListener('webviewclosed', function (e) {
  var result;
  // Some phones pass the text on still encoded. Closing without saving gives none.
  try { result = JSON.parse(e.response); } catch (err) {
    try { result = JSON.parse(decodeURIComponent(e.response)); } catch (err2) { return; }
  }
  if (!result || !result.cats) return;
  var cats = readCats(result.cats.join(','));
  if (cats.problem) return;
  // An empty box goes back to the original list
  localStorage.setItem(CATS_KEY, JSON.stringify(cats.list));
  turn(SPLIT_KEY, result.split);
  turn(WHERE_KEY, result.where);
  turn(WHAT_KEY, result.what);
  Pebble.sendAppMessage(settings());
});
