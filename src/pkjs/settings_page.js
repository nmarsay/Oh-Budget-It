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

  // The tabs. Save keeps the changes from all of them.
  var PARTS = ['Input', 'Display', 'Export'];
  function showPart(name) {
    PARTS.forEach(function (part) {
      el('part' + part).hidden = part !== name;
      el('tab' + part).className = part === name ? 'open' : '';
      el('tab' + part).setAttribute('aria-pressed', part === name);
    });
    window.scrollTo(0, 0);
  }
  PARTS.forEach(function (part) { el('tab' + part).onclick = function () { showPart(part); }; });
  showPart('Input');

  // Pay day
  function pay() { return { type: el('pay').value, day: Number(el('day').value), date: el('date').value }; }
  function byDate(type) { return type === 'week' || type === 'fortnight' || type === 'four'; }
  function dayName(date) {
    return date.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep',
      'Oct', 'Nov', 'Dec'][date.getMonth()];
  }

  // The categories. Each row keeps the name its spends were saved under.
  var body = el('rows');
  function rows() { return Array.prototype.slice.call(body.children); }
  // A box to type in. It ignores touches until it is tapped, so that holding it moves the row
  // and doesn't select its text.
  function cell(className, input) {
    var box = make('span', className);
    box.appendChild(input);
    box.onclick = function (e) {
      if (e.target === input) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    };
    return box;
  }
  function addRow(cat) {
    var row = make('div', 'row');
    row.was = cat.was || '';
    row.grip = make('span', 'grip', '\u2630');
    row.dot = make('button', 'dot');
    row.dot.type = 'button';
    row.dot.onclick = function () { openColours(row); };
    setColour(row, cat.colour || freeColour(data.firstColours, colours()));
    row.name = make('input');
    row.name.value = cat.name;
    row.name.placeholder = 'Name';
    row.name.maxLength = 10;
    row.name.setAttribute('aria-label', 'Category');
    row.target = make('input');
    row.target.value = cat.target;
    row.target.placeholder = '\u2013';
    row.target.setAttribute('inputmode', 'decimal');
    row.target.setAttribute('aria-label', 'Target');
    row.spent = make('span', 'spent');
    var remove = make('button', 'remove', '\u00d7');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove category');
    remove.onclick = function () { body.removeChild(row); update(); };
    row.name.oninput = row.target.oninput = update;
    [row.grip, row.dot, cell('name', row.name), cell('target', row.target), row.spent, remove]
      .forEach(function (part) { row.appendChild(part); });
    row.addEventListener('pointerdown', function (e) { hold(e, row); });
    body.appendChild(row);
    return row;
  }

  // Colours
  function colours() { return rows().map(function (row) { return row.colour; }); }
  function setColour(row, colour) {
    var name = data.colours.filter(function (c) { return c[0] === colour; })[0][1];
    row.colour = colour;
    row.dot.style.background = '#' + colour;
    row.dot.setAttribute('aria-label', 'Colour: ' + name);
  }
  function openColours(row) {
    var others = rows().filter(function (other) { return other !== row; });
    el('colourFor').textContent = 'Colour for ' + (row.name.value.trim() || 'this category');
    el('colours').textContent = '';
    data.colours.forEach(function (c) {
      var cell = make('div'), button = make('button', 'dot' + (c[0] === row.colour ? ' chosen' : ''));
      var user = others.filter(function (other) { return other.colour === c[0]; })[0];
      button.style.background = '#' + c[0];
      button.setAttribute('aria-label', c[1]);
      button.onclick = function () {
        setColour(row, c[0]);
        el('picker').hidden = true;
        update();
      };
      cell.appendChild(button);
      cell.appendChild(make('span', '', user ? user.name.value : ''));
      el('colours').appendChild(cell);
    });
    el('picker').hidden = false;
  }

  // Sorting. It happens once, when it is chosen; the menu goes back to My own order when the list
  // is no longer in the order it says.
  var sorted = data.sort;
  function target(row) { return Math.round(parseFloat(row.target.value.replace(/[£,\s]/g, '')) * 100); }
  function compare(a, b) {
    if (sorted === 'name') {
      var first = a.name.value.trim(), second = b.name.value.trim();
      if (!first || !second) return (first ? 0 : 1) - (second ? 0 : 1);
      return first.toLowerCase().localeCompare(second.toLowerCase());
    }
    function value(row) {
      if (sorted === 'target') return target(row) >= 0 ? target(row) : -1;
      var stats = data.stats['_' + (row.was || row.name.value.trim())];
      return stats ? stats[sorted] : 0;
    }
    return value(b) - value(a);
  }
  function inOrder() {
    return rows().every(function (row, i, all) { return !i || compare(all[i - 1], row) <= 0; });
  }
  el('sort').onchange = function () {
    sorted = el('sort').value;
    if (sorted !== 'own') {
      var before = rows();
      // Some phones mix up rows that are equal, unless their old places decide it
      before.slice().sort(function (a, b) {
        return compare(a, b) || before.indexOf(a) - before.indexOf(b);
      }).forEach(function (row) { body.appendChild(row); });
    }
    update();
  };

  // Holding a row still starts a drag. Moving first is a scroll, and letting go is a tap. The
  // grip starts one straight away.
  var dragging = false, dropped = 0;
  function hold(e, row) {
    if (dragging || e.isPrimary === false || e.button > 0 || e.target.tagName === 'INPUT') return;
    var x = e.clientX, y = e.clientY;
    if (e.target === row.grip) {
      e.preventDefault();
      startDrag(row, y);
      return;
    }
    var timer = setTimeout(function () {
      forget();
      startDrag(row, y);
    }, 350);
    function moved(e) { if (Math.abs(e.clientX - x) > 10 || Math.abs(e.clientY - y) > 10) forget(); }
    function forget() {
      clearTimeout(timer);
      document.removeEventListener('pointermove', moved);
      document.removeEventListener('pointerup', forget);
      document.removeEventListener('pointercancel', forget);
    }
    document.addEventListener('pointermove', moved);
    document.addEventListener('pointerup', forget);
    document.addEventListener('pointercancel', forget);
  }
  // Keeps the page still during a drag
  body.addEventListener('touchmove', function (e) { if (dragging) e.preventDefault(); }, { passive: false });
  body.addEventListener('contextmenu', function (e) { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  // Letting go of a row isn't a tap on whatever is under the finger
  body.addEventListener('click', function (e) {
    if (Date.now() - dropped < 400) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  // Moves the rows around the one being dragged, which would lose the touch if it was moved
  function startDrag(row, y) {
    dragging = true;
    if (document.activeElement) document.activeElement.blur();
    if (navigator.vibrate) navigator.vibrate(30);
    row.className = 'row dragged';
    function middle(other) {
      var box = other.getBoundingClientRect();
      return box.top + box.height / 2;
    }
    function place() {
      var other, next = row.nextElementSibling;
      while ((other = row.previousElementSibling) && y < middle(other)) {
        body.insertBefore(other, row.nextElementSibling);
      }
      while ((other = row.nextElementSibling) && y > middle(other)) body.insertBefore(other, row);
      if (row.nextElementSibling !== next) {
        sorted = 'own';
        el('sort').value = sorted;
      }
    }
    function move(e) { y = e.clientY; place(); }
    // Scroll when held near the top or bottom of the screen
    var timer = setInterval(function () {
      var step = y < 60 ? -8 : y > window.innerHeight - 120 ? 8 : 0;
      if (step) { window.scrollBy(0, step); place(); }
    }, 20);
    function stop() {
      clearInterval(timer);
      dragging = false;
      dropped = Date.now();
      row.className = 'row';
      update();
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', stop);
      document.removeEventListener('pointercancel', stop);
    }
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', stop);
    document.addEventListener('pointercancel', stop);
  }

  // Everything that Save would keep
  function settingsNow() {
    return { cats: rows().map(function (row) {
      return { name: row.name.value, was: row.was, target: row.target.value, colour: row.colour };
    }), sort: el('sort').value, pay: pay(), graph: el('graph').value, split: el('split').checked, where: el('where').checked,
      what: el('what').checked };
  }
  var saved;
  function showSave() {
    var changed = JSON.stringify(settingsNow()) !== saved;
    el('save').disabled = !changed;
    el('save').textContent = changed ? 'Save changes' : 'No changes to save';
    el('problem').textContent = '';
  }

  // Works out the period and the sums again, as the settings change
  function update() {
    var p = pay();
    el('sort').value = sorted !== 'own' && inOrder() ? sorted : 'own';
    el('dayBox').hidden = p.type !== 'month';
    el('dateBox').hidden = !byDate(p.type);
    var sums = {}, total = 0, listed = 0, targets = 0;
    el('period').textContent = 'Choose your pay day in Display to see what you have spent.';
    el('nextPay').textContent = '';
    if (!byDate(p.type) || p.date) {
      var period = payPeriod(p, new Date());
      var end = new Date(period.next.getFullYear(), period.next.getMonth(), period.next.getDate() - 1);
      // Rounded, as a day can be 23 or 25 hours when the clocks change
      var days = Math.round((period.next - period.start) / 86400000);
      var day = Math.round((new Date().setHours(0, 0, 0, 0) - period.start) / 86400000) + 1;
      el('period').textContent = dayName(period.start) + ' to ' + dayName(end) + ' \u00b7 day ' + day + ' of ' + days;
      el('nextPay').textContent = 'Next pay day: ' + dayName(period.next);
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
      row.spent.textContent = pounds(spent);
      row.spent.className = 'spent' + (target(row) < spent ? ' over' : '');
      listed += spent;
      if (target(row) > 0) targets += target(row);
    });
    el('other').hidden = total === listed;
    el('otherSpent').textContent = pounds(total - listed);
    el('targetTotal').textContent = targets ? pounds(targets) : '';
    el('spentTotal').textContent = pounds(total);
    el('spentTotal').className = 'spent' + (targets && total > targets ? ' over' : '');
    showSave();
  }

  el('graph').value = data.graph;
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
  ['graph', 'split', 'where', 'what'].forEach(function (id) { el(id).onchange = showSave; });
  data.cats.forEach(addRow);
  update();
  saved = JSON.stringify(settingsNow());
  showSave();

  el('add').onclick = function () {
    var row = addRow({ name: '', target: '' });
    update();
    row.name.focus();
  };
  el('reset').onclick = function () {
    var old = rows(), used = colours();
    data.defaults.forEach(function (name) {
      // Keep the target and the spends of a category that is already there
      var match = old.filter(function (row) {
        return row.name.value.trim().toLowerCase() === name.toLowerCase();
      })[0];
      var colour = match ? match.colour : freeColour(data.firstColours, used);
      used.push(colour);
      addRow({ name: name, was: match ? match.was : '', target: match ? match.target.value : '',
        colour: colour });
    });
    old.forEach(function (row) { body.removeChild(row); });
    update();
  };
  el('save').onclick = function () {
    var result = settingsNow(), cats = readCats(result.cats);
    var problem = cats.problem ||
      (byDate(result.pay.type) && !result.pay.date ? 'Choose the date of one of your pay days.' : '');
    el('problem').textContent = problem;
    if (problem) {
      showPart(cats.problem ? 'Input' : 'Display');
      return;
    }
    result.cats = cats.list;
    finish(result);
  };
  el('picker').onclick = function (e) { if (e.target === el('picker')) el('picker').hidden = true; };
  el('closeColours').onclick = function () { el('picker').hidden = true; };
  el('copy').onclick = function () {
    el('csvBox').open = true;  // it can't be copied while it is hidden
    el('csv').select();
    document.execCommand('copy');
    el('copy').textContent = 'Copied';
  };
  // Asked on the page, as some phones don't show a page's own pop-up questions
  function askDelete(asking) { el('sure').hidden = !asking; el('delete').hidden = asking; }
  el('delete').onclick = function () { askDelete(true); el('sure').scrollIntoView(); };
  el('keep').onclick = function () { askDelete(false); };
  el('really').onclick = function () { finish({ clear: true }); };
}

function checkbox(id, key, text) {
  return '<label><input id="' + id + '" type="checkbox"' + (settings.isOn(key) ? ' checked' : '') + '>' +
    text + '</label>';
}

// Whether the watch has a colour screen, or true if the phone can't tell
function watchHasColour() {
  var watch = typeof Pebble !== 'undefined' && Pebble.getActiveWatchInfo && Pebble.getActiveWatchInfo();
  return !watch || ['aplite', 'diorite', 'flint'].indexOf(watch.platform) < 0;
}

// Makes the page's address
function make() {
  var list = spends.load(), targets = settings.loadTargets(), colours = settings.loadColours();
  var total = list.reduce(function (sum, s) { return sum + spends.share(s); }, 0);
  var data = {
    pay: settings.loadPay(),
    graph: settings.loadTotalGraph(),
    defaults: settings.DEFAULT_CATS,
    cats: settings.loadCats().map(function (name) {
      var target = targets[name];
      return { name: name, was: name, colour: colours[name],
        target: target === undefined ? '' : spends.pounds(target).replace('.00', '') };
    }),
    colours: settings.COLOURS,
    firstColours: settings.FIRST_COLOURS,
    sort: settings.loadSort(),
    stats: spends.stats(list),
    // The longest period is five weeks, so these are enough for any of the pay day choices
    recent: list.filter(function (s) { return s.t > Date.now() / 1000 - 40 * 86400; })
      .map(function (s) { return [s.t, spends.share(s), s.c]; })
  };

  var html = '<!doctype html><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>:root{color-scheme:light dark;--bg:#fff;--text:#222;--soft:#555;--line:#bbb;' +
    '--button:#f2f2f2;--bad:#b00020;--open:#0055aa}' +
    '@media (prefers-color-scheme:dark){:root{--bg:#121212;--text:#eee;--soft:#aaa;--line:#555;' +
    '--button:#2a2a2a;--bad:#ff8a95;--open:#5599ff}}' +
    'body{font:16px sans-serif;padding:12px 12px 110px;margin:0;color:var(--text);background:var(--bg)}' +
    'h2{margin:36px 0 8px}h2:first-of-type{margin-top:0}[hidden]{display:none!important}' +
    'textarea,select,input{font:16px sans-serif;box-sizing:border-box;padding:8px;' +
    'border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text)}' +
    'textarea{width:100%}label{display:block;margin:16px 0 8px}' +
    'input[type=checkbox]{width:22px;height:22px;margin:0 10px 0 0;vertical-align:middle}' +
    'button{font:16px sans-serif;padding:12px 16px;margin:8px 8px 8px 0;border:1px solid var(--line);' +
    'border-radius:6px;background:var(--button);color:var(--text)}' +
    '#tabs{display:flex;margin-bottom:20px;border-bottom:1px solid var(--line)}' +
    '#tabs button{flex:1;margin:0;padding:12px 0;border:0;border-bottom:4px solid transparent;' +
    'border-radius:0;background:none;color:var(--soft)}' +
    '#tabs .open{border-color:var(--open);color:var(--text);font-weight:bold}' +
    'details{margin:12px 0;color:var(--soft)}summary{padding:6px 0}.soft{margin:4px 0;color:var(--soft)}' +
    '.row{display:flex;align-items:center;padding:5px 0;' +
    '-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
    '.row input{width:100%;padding:8px 5px;pointer-events:none;-webkit-user-select:text;user-select:text}' +
    '.row input:focus{pointer-events:auto}.target input{text-align:right}' +
    '.grip,.remove{width:28px}.space{width:34px}.name{flex:1 1 0;min-width:0}' +
    '.target{width:56px;margin-left:4px;text-align:right}.spent{width:72px;text-align:right;font-size:15px}' +
    '.head,.head .spent{font-size:14px;color:var(--soft)}#totals{border-top:2px solid var(--line);font-weight:bold}' +
    '#totals .target{width:80px}.over{color:var(--bad);font-weight:bold}' +
    '.grip{text-align:center;font-size:22px;color:var(--soft);cursor:grab;touch-action:none}' +
    // Very small phones need the room for the names, and any part of the row can be held
    '@media (max-width:340px){.grip{display:none}body{padding-left:8px;padding-right:8px}' +
    '.row input{font-size:15px}}' +
    // The one being moved. Its boxes are see-through, so the colour fills the whole row.
    '.dragged{background:#0055aa;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.5)}' +
    '.dragged *,.dragged .remove{color:#fff}.dragged input{background:none;border-color:#fff}' +
    '.remove{height:38px;margin:0;padding:0;border:0;background:none;color:var(--soft);font-size:24px}' +
    '.dot{width:28px;height:28px;margin:0 3px;padding:0;border:1px solid #888;border-radius:50%}' +
    '#picker{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2;background:rgba(0,0,0,.5)}' +
    '#picker>div{position:absolute;right:0;bottom:0;left:0;max-height:100%;overflow:auto;' +
    'box-sizing:border-box;padding:16px 12px;background:var(--bg)}' +
    '#colours{display:flex;flex-wrap:wrap;margin:12px 0}#colours div{width:20%;height:66px}' +
    '#colours .dot{display:block;width:42px;height:42px;margin:0 auto}' +
    '#colours .chosen{box-shadow:0 0 0 2px var(--bg),0 0 0 5px var(--text)}' +
    '#colours span{display:block;font-size:12px;color:var(--soft);text-align:center;overflow:hidden;' +
    'white-space:nowrap;text-overflow:ellipsis}' +
    '#saveBar{position:fixed;right:0;bottom:0;left:0;z-index:1;padding:8px 12px;background:var(--bg);' +
    'border-top:1px solid var(--line)}#problem{color:var(--bad)}#problem:not(:empty){padding:4px 0 8px}' +
    '#save{display:block;width:100%;margin:0;background:#0055aa;border-color:#0055aa;color:#fff}' +
    '#save:disabled{background:var(--button);border-color:var(--line);color:var(--soft)}' +
    '#sure{border:2px solid var(--bad);border-radius:6px;padding:12px}' +
    '#delete{color:var(--bad);border-color:var(--bad);background:none}' +
    '#really{background:#b00020;border-color:#b00020;color:#fff}</style>' +

    '<div id="tabs"><button id="tabInput">Input</button><button id="tabDisplay">Display</button>' +
    '<button id="tabExport">Export</button></div>' +

    '<section id="partInput"><h2>Categories</h2><p id="period" class="soft"></p>' +
    '<label>Sort by <select id="sort"><option value="own">My own order</option>' +
    '<option value="name">Name</option><option value="target">Target</option>' +
    '<option value="spent">Spent, last month</option>' +
    '<option value="month">Number of spends, last month</option>' +
    '<option value="quarter">Number of spends, last 3 months</option>' +
    '<option value="year">Number of spends, last year</option></select></label>' +
    '<div class="row head"><span class="grip"></span><span class="space"></span>' +
    '<span class="name">Category</span><span class="target">Target</span>' +
    '<span class="spent">Spent</span><span class="space" style="width:28px"></span></div>' +
    '<div id="rows"></div>' +
    '<div id="other" class="row"><span class="grip"></span><span class="space"></span>' +
    '<span class="name">Other categories</span><span id="otherSpent" class="spent"></span>' +
    '<span class="space" style="width:28px"></span></div>' +
    '<div id="totals" class="row"><span class="grip"></span><span class="space"></span>' +
    '<span class="name">Total</span><span id="targetTotal" class="target"></span>' +
    '<span id="spentTotal" class="spent"></span><span class="space" style="width:28px"></span></div>' +
    '<button id="add">Add category</button><button id="reset">Reset categories</button>' +
    '<details><summary>How this works</summary>' +
    '<p>Hold a category anywhere, then drag to move it. The watch opens on the top one, and Up moves to the next.</p>' +
    '<p>Targets are for each pay period, and can be blank. An amount over its target turns red.</p>' +
    '</details>' +
    '<div id="picker" hidden><div><b id="colourFor"></b><div id="colours"></div>' +
    '<button id="closeColours">Cancel</button></div></div>' +

    '<h2>When you add a spend</h2>' +
    checkbox('split', settings.SPLIT_KEY, 'Split spends with other people') +
    checkbox('where', settings.WHERE_KEY, 'Ask where I spent it') +
    checkbox('what', settings.WHAT_KEY, 'Ask what I bought') +
    '<details><summary>What these do</summary>' +
    '<p>Splitting asks how many ways to split each spend, from Personal (just you) and Joint (two) up ' +
    'to Ten ways. When it is off, new spends are Personal.</p>' +
    '<p>You say where and what to the watch, or skip them. The phone app sends your voice over the ' +
    'internet to turn it into text. If the phone isn\'t connected, the watch doesn\'t ask.</p></details>' +
    '</section>' +

    '<section id="partDisplay" hidden>' +
    '<h2>Pay day</h2>' +
    '<select id="pay" aria-label="How often"><option value="month">Monthly, on a date</option>' +
    '<option value="lastwork">Monthly, last working day</option>' +
    '<option value="week">Weekly</option><option value="fortnight">Every 2 weeks</option>' +
    '<option value="four">Every 4 weeks</option></select>' +
    '<label id="dayBox">Day of the month <select id="day"></select></label>' +
    '<label id="dateBox">One of your pay days <input id="date" type="date"></label>' +
    '<p id="nextPay" class="soft"></p>' +
    '<p class="soft">The graphs on the watch start again each pay day.</p>' +
    // The donuts need colour, which leaves nothing to choose without it
    '<div' + (watchHasColour() ? '' : ' hidden') + '><h2>Graph of the total</h2>' +
    '<select id="graph" aria-label="Graph of the total"><option value="0">Progress ring</option>' +
    '<option value="1">Donut of my budget</option><option value="2">Donut of my spending</option></select>' +
    '<details><summary>What these show</summary>' +
    '<p><b>Progress ring:</b> what you have spent, against an even share of your targets for the days so far.</p>' +
    '<p><b>Donut of my budget:</b> the whole ring is all your targets. Each category you have spent in is a slice, ' +
    'and light grey is what is left.</p>' +
    '<p><b>Donut of my spending:</b> the whole ring is what you have spent, shared between your categories.</p>' +
    '<p>Each category still has its own progress ring.</p></details></div>' +
    '</section>' +

    '<section id="partExport" hidden>' +
    '<h2>All your spends</h2><p class="soft">Total since you started: £' + spends.pounds(total) + '</p>' +
    '<button id="copy">Copy CSV</button><details id="csvBox"><summary>Show the CSV</summary>' +
    '<textarea id="csv" rows="10" readonly>' + escapeHtml(spends.makeCsv(list)) + '</textarea></details>' +
    '<button id="delete">Delete all spending history</button>' +
    '<div id="sure" hidden><p><b>Delete all your spends (' + list.length + ')?</b> This can\'t be ' +
    'undone, so copy the CSV first if you might want them. Your categories, targets and pay day ' +
    'stay. Any other changes on this page won\'t be saved.</p>' +
    '<button id="really">Yes, delete everything</button><button id="keep">Cancel</button></div></section>' +
    '<div id="saveBar"><div id="problem"></div><button id="save">Save changes</button></div>' +
    '<script>' + settings.payPeriod.toString() + settings.readCats.toString() +
    settings.freeColour.toString() + '(' + pageScript.toString() + ')(' +
    JSON.stringify(data).replace(/</g, '\\u003c') + ');</script>';

  return 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
}

module.exports = { make: make };
