// The settings page. It is one long address with the whole page in it, so it needs no website.

var spends = require('./spends');
var settings = require('./settings');

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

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
  return '<label><input id="' + id + '" type="checkbox"' + (settings.isOn(key) ? ' checked' : '') + '>' +
    text + '</label>';
}

// Makes the page's address
function make() {
  var list = spends.load(), targets = settings.loadTargets();
  var total = list.reduce(function (sum, s) { return sum + spends.share(s); }, 0);
  var data = {
    pay: settings.loadPay(),
    defaults: settings.DEFAULT_CATS,
    cats: settings.loadCats().map(function (name) {
      var target = targets[name];
      return { name: name, was: name,
        target: target === undefined ? '' : spends.pounds(target).replace('.00', '') };
    }),
    // The longest period is five weeks, so these are enough for any of the pay day choices
    recent: list.filter(function (s) { return s.t > Date.now() / 1000 - 40 * 86400; })
      .map(function (s) { return [s.t, spends.share(s), s.c]; })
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
    checkbox('split', settings.SPLIT_KEY, 'Split spends with other people') +
    '<p>The watch then asks how many ways to split each one, from Personal (just you) and ' +
    'Joint (two) up to Ten ways. When this is off, new spends are Personal.</p>' +
    checkbox('where', settings.WHERE_KEY, 'Ask where I spent it') +
    checkbox('what', settings.WHAT_KEY, 'Ask what I bought') +
    '<p>You say the answers to the watch, or skip them. The phone app sends your voice over the ' +
    'internet to turn it into text. If the phone isn\'t connected, the watch doesn\'t ask.</p>' +
    '<p id="problem"></p><button id="save">Save</button>' +
    '<h2>All your spends</h2><p>Your total since you started: £' + spends.pounds(total) + '</p>' +
    '<textarea id="csv" rows="10" readonly>' + escapeHtml(spends.makeCsv(list)) + '</textarea>' +
    '<button id="copy">Copy CSV</button>' +
    '<h2>Delete</h2><button id="delete">Delete all spending history</button>' +
    '<div id="sure" hidden><p><b>Delete all your spends (' + list.length + ')?</b> This can\'t be ' +
    'undone, so copy the CSV first if you might want them. Your categories, targets and pay day ' +
    'stay. Any other changes on this page won\'t be saved.</p>' +
    '<button id="really">Yes, delete everything</button><button id="keep">Cancel</button></div>' +
    '<script>' + settings.payPeriod.toString() + settings.readCats.toString() + '(' + pageScript.toString() + ')(' +
    JSON.stringify(data).replace(/</g, '\\u003c') + ');</script>';

  return 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
}

module.exports = { make: make };
