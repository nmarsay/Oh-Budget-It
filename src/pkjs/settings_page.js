// The settings page. It is one long address with the whole page in it, so it needs no website.

var currency = require('./currency');
var preview = require('./preview');
var recurring = require('./recurring');
var shops = require('./shops');
var spends = require('./spends');
var settings = require('./settings');

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// The next two run in the settings page, not here.

// The parts of the Pebble phone app that it adds to the page, or null for versions before 2.0. up
// says whether the code on the phone (pkjs) is ready for messages, and plugin waits for plugin.js.
function findPhone() {
  var app = window.Pebble, phone = { app: app, up: false };
  if (!app || !app.sendMessage || !app.addEventListener) return null;
  phone.plugin = new Promise(function (ready) {
    app.addEventListener('ready', function (e) {
      if (e.target === 'plugin') ready();
      if (e.target === 'pkjs') phone.up = true;
    });
  });
  return phone;
}

// data has the settings and the latest spends. It runs again after each save, and then view has
// what was open on the page.
function pageScript(data, phone, view) {
  function el(id) { return document.getElementById(id); }
  function make(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text) e.textContent = text;
    return e;
  }
  // Amounts, in the currency from before any change to it on this page
  function plain(amount) { return data.money.whole ? String(amount) : (amount / 100).toFixed(2); }
  function pounds(amount) { return data.money.symbol + plain(amount); }
  // Many countries write 4,50 for 4.50
  function tidy(text) { return text.trim().replace(/,(\d\d?)$/, '.$1').replace(/[£€$¥₹₩,\s]/g, ''); }
  function amount(text) { return Math.round(parseFloat(tidy(text)) * (data.money.whole ? 1 : 100)); }
  function finish(result) {
    // The emulator gives an address to go back to; the phone app watches for pebblejs://close
    var back = location.href.match(/[?&]return_to=([^&#]*)/);
    location.href = (back ? decodeURIComponent(back[1]) : 'pebblejs://close#') +
      encodeURIComponent(JSON.stringify(result));
  }

  // Saves without closing the page, if the phone app can. The answer is the page with the changes in.
  function save(result) {
    result.id = Date.now();
    if (!phone || !phone.up) {
      finish(result);
      return;
    }
    el('save').disabled = true;
    el('save').textContent = 'Saving\u2026';
    var late = new Promise(function (done, fail) { setTimeout(fail, 5000); });
    Promise.race([late, phone.app.sendMessage('pkjs', result)]).then(function (page) {
      if (!page || !page.html) throw page;
      var details = Array.prototype.map.call(document.querySelectorAll('details'), function (d) { return d.open; });
      var now = { part: shownPart, days: openDays, details: details, graph: shownGraph, scroll: window.pageYOffset };
      el('page').outerHTML = page.html;
      pageScript(page.data, phone, now);
    }).catch(function () { finish(result); });  // the phone won't save the same one twice
  }

  // The tabs. Save keeps the changes from all of them.
  var PARTS = ['Display', 'Input', 'Spends', 'Export'], shownPart;
  function showPart(name) {
    shownPart = name;
    PARTS.forEach(function (part) {
      el('part' + part).hidden = part !== name;
      el('tab' + part).className = part === name ? 'open' : '';
      el('tab' + part).setAttribute('aria-pressed', part === name);
    });
    if (name === 'Spends') drawSpends();
    if (name === 'Display') drawPreview();
    window.scrollTo(0, 0);
  }
  PARTS.forEach(function (part) { el('tab' + part).onclick = function () { showPart(part); }; });
  showPart('Display');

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
    row.dot = make('span', 'dot');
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

  // Each colour belongs to a place in the list, so they stay put when the rows move
  function paint() {
    rows().forEach(function (row, i) { row.dot.style.background = '#' + data.colours[i]; });
  }

  // Sorting. It happens once, when it is chosen; the menu goes back to My own order when the list
  // is no longer in the order it says.
  var sorted = data.sort;
  function target(row) { return amount(row.target.value); }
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
        paint();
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

  // The spends, with the changes made to them on this page. old is how each one was. row is only
  // there when a different category has been picked. fresh is for ones added on this page.
  var history = data.spends.map(function (s) {
    var old = { t: s[1], p: s[2], n: s[3], c: s[4], where: s[5], what: s[6] };
    return { id: s[0], auto: s[7], old: old, t: old.t, cost: plain(old.p), n: old.n,
      where: old.where, what: old.what };
  });
  // In pence, or 0 if it isn't an amount
  function cost(s) {
    return /^(\d{1,7}(\.\d{0,2})?|\.\d{1,2})$/.test(tidy(s.cost)) ? amount(s.cost) : 0;
  }
  function share(s) { return Math.round(cost(s) / s.n); }
  function nameOf(row) { return row.name.value.replace(/\s+/g, ' ').trim(); }
  function catRow(s) {
    return s.row || rows().filter(function (row) { return row.was && row.was === s.old.c; })[0];
  }
  function catName(s) { return catRow(s) && nameOf(catRow(s)) || s.old.c; }
  // One that was added but not filled in
  function blank(s) { return s.fresh && !s.cost.trim() && !s.where.trim() && !s.what.trim(); }
  // What is different about a spend, or nothing
  function change(s) {
    if (blank(s)) return null;
    if (s.gone) return { id: s.id, gone: true };
    var now = { t: s.t, p: cost(s), n: s.n, where: s.where.trim(), what: s.what.trim() };
    if (s.fresh) {
      now.fresh = true;
      now.c = catName(s);
      return now;
    }
    var different = {};
    Object.keys(now).forEach(function (part) { if (now[part] !== s.old[part]) different[part] = now[part]; });
    if (s.row) different.c = catName(s);
    if (!Object.keys(different).length) return null;
    different.id = s.id;
    return different;
  }
  function costProblem(s) {
    if (!cost(s)) return 'The cost should be an amount, like 12 or 4.50.';
    return cost(s) > 999999 ? 'The most a spend can be is ' + pounds(999999) + '.' : '';
  }
  function spendProblem(s) {
    if (s.gone || !change(s)) return '';
    if (costProblem(s)) return costProblem(s);
    if (!catName(s)) return 'Choose a category for the spend.';
    if (!s.t) return 'Choose the date of the spend.';
    if (s.fresh && s.t < data.month) return 'The date should be in the last month.';
    return new Date(s.t * 1000).setHours(0, 0, 0, 0) > Date.now() ? 'The date can\'t be after today.' : '';
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  // For a date box
  function forInput(d) {
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  // The recurring spends. next is the date in the box; a new one, or a different every, starts
  // the count again from there.
  function recurringSpend(r) {
    var next = r.date ? forInput(nextDue(r)) : '';
    return { old: { c: r.c, date: r.date, count: r.count, every: r.every, next: next },
      cost: r.p ? plain(r.p) : '', n: r.n, where: r.where, what: r.what, every: r.every, next: next };
  }
  var recurring = data.recurring.map(recurringSpend);
  function restarted(r) { return r.next !== r.old.next || r.every !== r.old.every; }
  function unused(r) { return !r.old.date && !r.what.trim() && !r.cost.trim() && !r.where.trim(); }
  function recurringNow() {
    return recurring.filter(function (r) { return !r.gone && !unused(r); }).map(function (r) {
      return { what: r.what.trim(), p: cost(r), c: catName(r), n: r.n, where: r.where.trim(), every: r.every,
        date: restarted(r) ? r.next : r.old.date, count: restarted(r) ? 0 : r.old.count };
    });
  }
  function recurringProblem(r) {
    if (r.gone || unused(r)) return '';
    if (!r.where.trim()) return 'Fill in Where for the recurring spend.';
    if (costProblem(r)) return costProblem(r);
    if (!catName(r)) return 'Choose a category for "' + r.where.trim() + '".';
    if (!r.next) return 'Choose the next date for "' + r.where.trim() + '".';
    return restarted(r) && r.next < forInput(new Date()) ? 'The next date can\'t be before today.' : '';
  }

  // The list of spends, newest first, under their days. Each day opens and closes, and starts
  // closed unless it is today. Only one spend is open for changes at a time.
  var opened, openDays = {}, dayTotals = {};
  function dayOf(s) {
    var date = new Date(s.t * 1000);
    return s.t ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()] + ' ' + dayName(date) : 'No date';
  }
  openDays[dayOf({ t: Date.now() / 1000 })] = true;
  function drawSpends() {
    var box = el('spends'), day = '';
    box.textContent = '';
    dayTotals = {};
    if (opened && !opened.every) openDays[dayOf(opened)] = true;
    history = history.filter(function (s) { return s === opened || !blank(s); });
    history.sort(function (a, b) { return (b.t || 0) - (a.t || 0) || b.id - a.id; });
    history.forEach(function (s) {
      if (s.old.t < data.month) return;
      if (dayOf(s) !== day) box.appendChild(dayLine(day = dayOf(s)));
      if (openDays[day]) addLine(box, s);
    });
    if (!box.firstChild) box.appendChild(make('p', 'soft', 'You have no spends in the last month.'));
    drawTotals();

    var list = el('recurring');
    list.textContent = '';
    recurring = recurring.filter(function (r) { return r === opened || !unused(r); });
    recurring.forEach(function (r) { addLine(list, r); });
  }
  // A spend of either kind, which opens for changes when it is tapped
  function addLine(box, s) {
    s.line = make('button', 'spend');
    s.line.onclick = function () {
      if (s.gone) s.gone = false;
      else opened = opened === s ? null : s;
      if (!s.every) openDays[dayOf(s)] = true;  // its date may have changed
      drawSpends();
      update();
      s.line.scrollIntoView({ block: 'nearest' });
    };
    box.appendChild(s.line);
    drawLine(s);
    if (opened === s) box.appendChild(editor(s));
  }
  function everyName(r) { return data.every.filter(function (e) { return e[0] === r.every; })[0][1]; }
  function dayLine(day) {
    var line = make('button', 'day' + (openDays[day] ? ' open' : ''));
    line.setAttribute('aria-expanded', !!openDays[day]);
    line.onclick = function () {
      if (opened && !opened.every && dayOf(opened) === day) opened = null;
      openDays[day] = !openDays[day];
      drawSpends();
    };
    dayTotals[day] = make('span', 'spent');
    [make('span', 'arrow', '\u203a'), make('span', 'about', day), dayTotals[day]]
      .forEach(function (part) { line.appendChild(part); });
    return line;
  }
  function drawTotals() {
    Object.keys(dayTotals).forEach(function (day) {
      dayTotals[day].textContent = pounds(history.reduce(function (sum, s) {
        return sum + (!s.gone && s.old.t >= data.month && dayOf(s) === day ? share(s) : 0);
      }, 0));
    });
  }
  function drawLine(s) {
    var place = rows().indexOf(catRow(s));
    var dot = make('span', 'dot'), about = make('span', 'about');
    dot.style.background = '#' + (data.colours[place] || '555555');
    about.appendChild(make('span', '', s.every ? s.where || 'New recurring spend' : catName(s) || 'New spend'));
    var details = s.every ? [catName(s), s.what] : [s.where, s.what];
    if (s.n > 1) details.push(data.splits[s.n - 1] + ', ' + pounds(cost(s)) + ' in all');
    if (s.every) {
      var next = s.next.split('-');
      details.unshift(everyName(s), s.next && 'next ' + dayName(new Date(next[0], next[1] - 1, next[2])));
    } else {
      if (s.auto) details.unshift('Recurring');
      if (change(s)) details.unshift(s.fresh ? 'New' : 'Changed');
    }
    if (s.gone) details = ['Deleted. Tap to put it back.'];
    about.appendChild(make('small', '', details.filter(Boolean).join(' \u00b7 ')));
    s.line.textContent = '';
    s.line.className = 'spend' + (s.gone ? ' gone' : '');
    s.line.setAttribute('aria-expanded', opened === s);
    [dot, about, make('span', 'spent', pounds(share(s)))].forEach(function (part) { s.line.appendChild(part); });
  }
  function editor(s) {
    var box = make('div', 'editor');
    function field(name, input, value, className, changed) {
      var label = make('label', className, name);
      input.value = value;
      input.oninput = input.onchange = function () {
        changed(input.value);
        drawLine(s);
        drawTotals();
        update();
      };
      label.appendChild(input);
      box.appendChild(label);
      return input;
    }
    function menu(names) {
      var select = make('select');
      names.forEach(function (name, i) {
        var option = make('option', '', name);
        option.value = i;
        select.appendChild(option);
      });
      return select;
    }
    // As long as the answers from the watch can be
    function words(name, part) {
      field(name, make('input'), s[part], 'wide', function (value) { s[part] = value; }).maxLength = 63;
    }

    if (s.every) words('Where', 'where');
    field('Cost', make('input'), s.cost, '', function (value) { s.cost = value; })
      .setAttribute('inputmode', 'decimal');
    field('Split', menu(data.splits), s.n - 1, '', function (value) { s.n = Number(value) + 1; });

    // A category that has been removed can stay, but can't be picked. A new one has none yet.
    var cats = rows().filter(nameOf), names = cats.map(nameOf);
    if (cats.indexOf(catRow(s)) < 0) {
      cats.push(s.row);
      names.push(catName(s) || 'Choose');
    }
    field('Category', menu(names), cats.indexOf(catRow(s)), 'wide', function (value) {
      var row = cats[value];
      s.row = row && row.was && row.was === s.old.c ? undefined : row;
    });

    var date = make('input'), today = forInput(new Date());
    date.type = 'date';
    if (s.every) {
      var often = data.every.map(function (e) { return e[0]; });
      field('How often', menu(data.every.map(function (e) { return e[1]; })), often.indexOf(s.every), 'wide',
        function (value) { s.every = often[value]; });
      date.min = today;
      field('Next date', date, s.next, 'wide', function (value) { s.next = value; });
    } else {
      date.max = today;
      if (s.fresh) date.min = forInput(new Date(data.month * 1000));
      field('Date', date, s.t ? forInput(new Date(s.t * 1000)) : '', 'wide', function (value) {
        var part = value.split('-'), old = new Date(s.old.t * 1000);
        // It keeps its time of day
        s.t = value ? Math.floor(new Date(part[0], part[1] - 1, part[2], old.getHours(), old.getMinutes(),
          old.getSeconds()) / 1000) : 0;
      });
    }
    if (!s.every) words('Where', 'where');
    words('What', 'what');

    var done = make('button', '', 'Done'), remove = make('button', 'bad', 'Delete');
    done.onclick = function () { s.line.click(); };
    remove.onclick = function () {
      s.gone = true;
      // One that was never saved just goes
      recurring = recurring.filter(function (r) { return r !== s || r.old.date; });
      history = history.filter(function (other) { return other !== s || !s.fresh; });
      opened = null;
      drawSpends();
      update();
    };
    box.appendChild(done);
    box.appendChild(remove);
    return box;
  }

  // The names for where and what, from A to Z. was is how each one was, or empty for a new one.
  // Only one is open for changes at a time.
  var names = {}, openName;
  ['where', 'what'].forEach(function (part) {
    names[part] = data.names[part].map(function (n) {
      return { part: part, was: n[0], name: n[0], count: n[1], repeats: n[2] };
    }).sort(function (a, b) { return a.was.toLowerCase().localeCompare(b.was.toLowerCase()); });
    el(part + 'Add').onclick = function () {
      openName = { part: part, was: '', name: '', count: 0 };
      names[part].unshift(openName);
      drawNames(part);
      openName.input.focus();
    };
    drawNames(part);
  });
  function typed(n) { return n.name.replace(/\s+/g, ' ').trim(); }
  function nameChange(n) {
    if (n.gone) return n.was ? { was: n.was, gone: true } : null;
    return typed(n) === n.was ? null : { was: n.was, name: typed(n) };
  }
  function nameProblem(n) {
    if (!nameChange(n) || n.gone || key(typed(n))) return '';
    return n.was ? 'Type a name to use for "' + n.was + '".' : 'Names need a letter or a number.';
  }
  function namesNow() {
    var now = {};
    Object.keys(names).forEach(function (part) { now[part] = names[part].map(nameChange).filter(Boolean); });
    return now;
  }
  function drawNames(part) {
    var box = el(part + 'Names'), count = 0;
    box.textContent = '';
    names[part] = names[part].filter(function (n) { return n === openName || n.was || typed(n); });
    names[part].forEach(function (n) {
      if (!n.gone) count++;
      n.line = make('button', 'spend');
      n.line.onclick = function () {
        var before = openName;
        if (n.gone) n.gone = false;
        else openName = openName === n ? null : n;
        if (before && before.part !== part) drawNames(before.part);
        drawNames(part);
        showSave();
        n.line.scrollIntoView({ block: 'nearest' });
      };
      box.appendChild(n.line);
      drawName(n);
      if (openName === n) box.appendChild(nameEditor(n));
    });
    el(part + 'Count').textContent = '(' + count + ')';
  }
  function drawName(n) {
    var about = make('span', 'about'), notes = [];
    about.appendChild(make('span', '', typed(n) || n.was || (n.part === 'where' ? 'New where' : 'New what')));
    if (n.was && nameChange(n) && !n.gone) notes.push('Was ' + n.was);
    if (n.count) notes.push(n.count + (n.count === 1 ? ' spend' : ' spends'));
    if (n.repeats) notes.push('Recurring');
    if (!n.count && !n.repeats) notes.push('Not used yet');
    if (n.gone) notes = ['Removed. Tap to put it back.'];
    about.appendChild(make('small', '', notes.join(' \u00b7 ')));
    n.line.textContent = '';
    n.line.className = 'spend' + (n.gone ? ' gone' : '');
    n.line.setAttribute('aria-expanded', openName === n);
    n.line.appendChild(about);
  }
  function nameEditor(n) {
    var box = make('div', 'editor'), label = make('label', 'wide', 'Name'), note = make('p', 'soft wide');
    n.input = make('input');
    n.input.value = n.name;
    n.input.maxLength = 63;
    function explain() {
      var other = names[n.part].filter(function (o) {
        return o !== n && !o.gone && key(typed(o)) && key(typed(o)) === key(typed(n));
      })[0];
      note.textContent = other ? 'You already have "' + typed(other) + '". They will become one, spelt this way.' :
        n.was && nameChange(n) ? 'Your spends with "' + n.was + '" will change to this. So will new ones, if that is what the watch hears.' : '';
    }
    n.input.oninput = function () {
      n.name = n.input.value;
      drawName(n);
      explain();
      showSave();
    };
    label.appendChild(n.input);
    [label, note].forEach(function (part) { box.appendChild(part); });
    explain();
    var done = make('button', '', 'Done');
    done.onclick = function () { n.line.click(); };
    box.appendChild(done);
    if (!n.count && !n.repeats) {
      var remove = make('button', 'bad', 'Remove');
      remove.onclick = function () {
        n.gone = true;
        if (!n.was) n.name = '';
        openName = null;
        drawNames(n.part);
        showSave();
      };
      box.appendChild(remove);
    }
    return box;
  }

  // Everything that Save would keep
  function settingsNow() {
    return { cats: rows().map(function (row) {
      return { name: row.name.value, was: row.was, target: row.target.value };
    }), sort: el('sort').value, currency: el('currency').value, pay: pay(), graph: picked('graph'), skip: el('skip').checked,
      first: picked('method') === 'where', split: el('split').checked,
      spends: history.map(change).filter(Boolean), recurring: recurringNow(), names: namesNow() };
  }
  function showCurrency() {
    var now = data.currencies[el('currency').selectedIndex], small = now.whole ? '1234' : '12.34';
    el('currencyNote').textContent = now.code === data.money.code ? '' :
      'Amounts aren\'t converted. When you save, ' + pounds(1234) + ' becomes ' + now.symbol + small + '.';
  }
  // The choices with a big button each. Their names are method, for what the watch asks for after
  // the amount (category, or where first), and graph.
  function picked(name) { return document.querySelector('[name=' + name + ']:checked').value; }
  function setUpChoices(name, value) {
    var choices = document.querySelectorAll('[name=' + name + ']');
    function outline() {
      choices.forEach(function (c) { c.parentNode.className = c.checked ? 'choice chosen' : 'choice'; });
    }
    choices.forEach(function (c) {
      c.checked = c.value === String(value);
      c.onchange = function () { outline(); showSkip(); drawPreview(); showSave(); };
    });
    outline();
  }
  // The donuts don't have a graph for each category
  function showSkip() { el('skip').parentNode.hidden = picked('graph') === '1' || picked('graph') === '2'; }
  var saved;
  function showSave() {
    var changed = JSON.stringify(settingsNow()) !== saved;
    el('save').disabled = !changed;
    el('save').textContent = changed ? 'Save changes' : 'No changes to save';
    el('problem').textContent = '';
  }

  // The watch's graphs, with the changes made on this page. They are side by side in a strip that
  // swipes, with the total first, then what Up and Down go to on the watch. shownGraph is the name
  // of the one in sight.
  var summary, shownGraph = 'Total';
  function graphViews(kind) {
    var named = summary.cats.filter(function (c) { return !c.gone && c.name; });
    var spent = summary.cats.filter(function (c) { return c.spent > 0; });
    var views = [{ name: 'Total' }];
    if (kind === 1 || kind === 2) spent.forEach(function (c) { views.push({ name: c.name, slice: c }); });
    else {
      named.forEach(function (c) { if (c.target || !el('skip').checked) views.push({ name: c.name, cat: c }); });
    }
    return views;
  }
  function graphAt() { return Math.round(el('graphs').scrollLeft / (el('graphs').clientWidth || 1)); }
  function showArrows() {
    var at = graphAt(), slides = el('graphs').children;
    if (!slides[at]) return;
    shownGraph = slides[at].name;
    el('graphBack').disabled = !at;
    el('graphNext').disabled = at === slides.length - 1;
  }
  function moveGraph(by) {
    var strip = el('graphs');
    strip.scrollTo({ left: (graphAt() + by) * strip.clientWidth, behavior: 'smooth' });
  }
  el('graphs').onscroll = showArrows;
  el('graphBack').onclick = function () { moveGraph(-1); };
  el('graphNext').onclick = function () { moveGraph(1); };
  function drawPreview() {
    el('preview').hidden = !summary;
    if (!summary || el('partDisplay').hidden) return;
    var strip = el('graphs'), kind = Number(picked('graph')), views = graphViews(kind), at = 0;
    var graphName = document.querySelector('[name=graph]:checked').parentNode.querySelector('b').textContent;
    function money(amount, nearest) {
      if (data.money.whole) return data.money.onWatch + Math.round(amount);
      return data.money.onWatch + (amount / 100).toFixed(nearest ? 0 : 2);
    }
    while (strip.children.length > views.length) strip.removeChild(strip.lastChild);
    views.forEach(function (view, i) {
      var slide = strip.children[i] || strip.appendChild(make('div'));
      var canvas = slide.firstChild || slide.appendChild(make('canvas'));
      slide.name = view.name;
      if (view.name === shownGraph) at = i;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', graphName + ', ' + view.name);
      drawGraph(canvas, data.watch, kind, summary, money, view);
    });
    strip.scrollLeft = at * strip.clientWidth;
    showArrows();
  }

  // Works out the period and the sums again, as the settings change
  function update() {
    var p = pay();
    paint();
    el('sort').value = sorted !== 'own' && inOrder() ? sorted : 'own';
    el('dayBox').hidden = p.type !== 'month';
    el('dateBox').hidden = !byDate(p.type);
    var sums = {}, daily = {}, total = 0, listed = 0, targets = 0;
    summary = null;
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
      var byDay = [];
      for (var i = 0; i <= day; i++) byDay.push(0);
      var none = byDay.slice();
      summary = { start: period.start, day: day, days: days, byDay: byDay, cats: [] };
      history.forEach(function (s) {
        if (s.gone || s.t * 1000 < period.start.getTime() || s.t * 1000 >= period.next.getTime()) return;
        var key = '_' + (s.row ? s.row.was || nameOf(s.row) : s.old.c);
        sums[key] = (sums[key] || 0) + share(s);
        total += share(s);
        var on = Math.round((new Date(s.t * 1000).setHours(0, 0, 0, 0) - period.start) / 86400000) + 1;
        for (var i = Math.min(on, day); i <= day; i++) {
          byDay[i] += share(s);
          daily[key] = daily[key] || none.slice();
          daily[key][i] += share(s);
        }
      });
    }
    var taken = {};
    rows().forEach(function (row) { if (row.was) taken['_' + row.was] = true; });
    rows().forEach(function (row, i) {
      var key = '_' + (row.was || row.name.value.trim());
      // A new row gets the spends of a category that was removed, if it has the same name
      var counts = row.was || !taken[key], spent = counts ? sums[key] || 0 : 0;
      taken[key] = true;
      row.spent.textContent = pounds(spent);
      row.spent.className = 'spent' + (target(row) < spent ? ' over' : '');
      listed += spent;
      if (summary) {
        summary.cats.push({ name: nameOf(row), spent: spent, target: Math.max(0, target(row) || 0),
          byDay: counts && daily[key] || none, colour: '#' + data.colours[i] });
      }
      if (target(row) > 0) targets += target(row);
    });
    el('other').hidden = total === listed;
    el('otherSpent').textContent = pounds(total - listed);
    el('targetTotal').textContent = targets ? pounds(targets) : '';
    el('spentTotal').textContent = pounds(total);
    el('spentTotal').className = 'spent' + (targets && total > targets ? ' over' : '');
    if (summary) {
      summary.cats.push({ name: 'Other', spent: total - listed, colour: '#555555', gone: true });
      summary.target = targets;
      summary.spent = total;
    }
    drawPreview();
    showSave();
  }

  data.currencies.forEach(function (c) {
    var option = make('option', '', c.name + ' (' + c.symbol.trim() + ')');
    option.value = c.code;
    el('currency').appendChild(option);
  });
  el('currency').value = data.money.code;
  el('currency').onchange = function () { showCurrency(); showSave(); };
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
  el('split').onchange = showSave;
  el('skip').onchange = function () { drawPreview(); showSave(); };
  setUpChoices('method', data.method);
  setUpChoices('graph', data.graph);
  showSkip();
  data.cats.forEach(addRow);
  update();
  saved = JSON.stringify(settingsNow());
  showSave();
  if (view) {
    openDays = view.days;
    shownGraph = view.graph;
    document.querySelectorAll('details').forEach(function (d, i) { d.open = view.details[i]; });
    showPart(view.part);
    window.scrollTo(0, view.scroll);
    el('save').textContent = 'Saved';
  }

  el('add').onclick = function () {
    var row = addRow({ name: '', target: '' });
    update();
    row.name.focus();
  };
  // It starts as one from now, so it is at the top of the list
  el('addSpend').onclick = function () {
    var now = Math.floor(Date.now() / 1000);
    opened = { fresh: true, id: now, old: { t: now, c: '' }, t: now, cost: '', n: 1, where: '', what: '' };
    history.push(opened);
    drawSpends();
    update();
    el('spends').scrollIntoView();
  };
  el('addRecurring').onclick = function () {
    opened = recurringSpend({ what: '', c: '', n: 1, where: '', every: 'month' });
    recurring.push(opened);
    drawSpends();
    update();
    opened.line.scrollIntoView();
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
  };
  el('save').onclick = function () {
    var result = settingsNow(), cats = readCats(result.cats);
    var problem = cats.problem ||
      (byDate(result.pay.type) && !result.pay.date ? 'Choose the date of one of your pay days.' : '');
    if (problem) showPart(cats.problem ? 'Input' : 'Display');
    else {
      var wrong = history.filter(spendProblem)[0] || recurring.filter(recurringProblem)[0];
      if (wrong) {
        problem = wrong.every ? recurringProblem(wrong) : spendProblem(wrong);
        opened = wrong;
        showPart('Spends');
        wrong.line.scrollIntoView();
      } else {
        wrong = names.where.concat(names.what).filter(nameProblem)[0];
        if (wrong) {
          problem = nameProblem(wrong);
          openName = wrong;
          showPart('Input');
          el(wrong.part + 'Box').open = true;
          drawNames('where');
          drawNames('what');
          wrong.line.scrollIntoView();
        }
      }
    }
    el('problem').textContent = problem;
    if (problem) return;
    result.cats = cats.list;
    save(result);
  };
  el('copy').onclick = function () {
    el('csvBox').open = true;  // it can't be copied while it is hidden
    el('csv').select();
    document.execCommand('copy');
    el('copy').textContent = 'Copied';
  };
  // Saving the CSV as a file. plugin.js does the writing. Older versions of the phone app can't.
  var app = phone && phone.app, folder = null, plugin = app && app.showDirectoryPicker && phone.plugin;
  function showFolder(chosen) {
    folder = chosen;
    el('saveFile').textContent = folder ? 'Save to ' + folder.name : 'Save as a file';
    el('otherFolder').hidden = !folder;
  }
  // The phone remembers the folder from last time
  if (plugin) {
    plugin.then(function () { return app.fileSystem.grants(); }).then(function (found) {
      found = found.filter(function (f) { return f.kind === 'directory' && f.mode === 'readwrite'; });
      if (found.length) showFolder(found[found.length - 1]);
    }).catch(function () {});
  }
  function saveFile(pick) {
    var now = new Date(), old = folder;
    var name = 'Oh Budget It ' + forInput(now) + ' ' + two(now.getHours()) + two(now.getMinutes()) + '.csv';
    function say(text) { el('fileResult').textContent = text; }
    if (!plugin) {
      say('This needs version 2 or later of the Pebble phone app. You can copy the CSV instead.');
      return;
    }
    say('');
    (folder && !pick ? Promise.resolve(folder) : app.showDirectoryPicker({ mode: 'readwrite' })).then(function (chosen) {
      say('Saving\u2026');
      var late = new Promise(function (done, fail) { setTimeout(function () { fail({ name: 'Late' }); }, 15000); });
      return Promise.race([late, plugin.then(function () {
        return app.sendMessage('plugin', { folder: chosen.id, name: name, text: el('csv').value });
      })]).then(function (reply) {
        if (!reply || !reply.saved) throw { name: reply && reply.error };
        showFolder(chosen);
        say('Saved "' + name + '" in ' + chosen.name + '.' +
          (el('save').disabled ? '' : ' Your unsaved changes aren\'t in it.'));
        if (old && old.id !== chosen.id) app.fileSystem.revoke(old.id).catch(function () {});
      });
    }).catch(function (e) {
      if (e.name === 'AbortError') return;  // backed out of choosing a folder
      say(e.name === 'NotAllowedError' ?
        'Saving files isn\'t allowed. Allow it in this app\'s permissions in the Pebble phone app, then try again.' :
        'The file couldn\'t be saved. Try again, or choose another folder.');
    });
  }
  el('saveFile').onclick = function () { saveFile(false); };
  el('otherFolder').onclick = function () { saveFile(true); };

  // Asked on the page, as some phones don't show a page's own pop-up questions
  function askDelete(asking) { el('sure').hidden = !asking; el('delete').hidden = asking; }
  el('delete').onclick = function () { askDelete(true); el('sure').scrollIntoView(); };
  el('keep').onclick = function () { askDelete(false); };
  el('really').onclick = function () { save({ clear: true }); };
}

function checkbox(id, key, text) {
  return '<label><input id="' + id + '" type="checkbox"' + (settings.isOn(key) ? ' checked' : '') + '>' +
    text + '</label>';
}

// The names for where or what, which open and close
function nameList(part, title) {
  return '<details id="' + part + 'Box"><summary>' + title + ' <span id="' + part + 'Count"></span></summary>' +
    '<button id="' + part + 'Add">Add a ' + part + '</button><div id="' + part + 'Names"></div></details>';
}

// A big button for one of a set of choices, where group is the name of the set
function choice(group, value, name, about) {
  return '<label class="choice"><input type="radio" name="' + group + '" value="' + value + '"><span><b>' + name +
    '</b><small>' + about + '</small></span></label>';
}

// The watch's screen. It is the Round 2's if the phone can't tell.
function findWatch() {
  var watch = typeof Pebble !== 'undefined' && Pebble.getActiveWatchInfo && Pebble.getActiveWatchInfo();
  var platform = watch ? watch.platform : 'gabbro';
  var size = { gabbro: [260, 260], chalk: [180, 180], emery: [200, 228] }[platform] || [144, 168];
  return { w: size[0], h: size[1], round: size[0] === size[1],
    colour: ['aplite', 'diorite', 'flint'].indexOf(platform) < 0 };
}

// What is on the page, apart from its styles and scripts, and the data for pageScript
function content() {
  var list = spends.load(), targets = settings.loadTargets();
  var total = list.reduce(function (sum, s) { return sum + spends.share(s); }, 0);
  var watch = findWatch(), colour = watch.colour, graph = settings.loadTotalGraph();
  var data = {
    watch: watch,
    money: currency.load(),
    currencies: currency.LIST,
    pay: settings.loadPay(),
    graph: colour || graph === settings.LINES ? graph : 0,  // the donuts need colour
    method: settings.isOn(settings.FIRST_KEY) ? 'where' : 'category',
    defaults: settings.DEFAULT_CATS,
    cats: settings.loadCats().map(function (name) {
      var target = targets[name];
      return { name: name, was: name,
        target: target === undefined ? '' : currency.plain(target).replace('.00', '') };
    }),
    colours: settings.COLOURS,
    sort: settings.loadSort(),
    stats: spends.stats(list),
    splits: spends.SPLITS,
    every: recurring.EVERY,
    recurring: recurring.load(),
    names: { where: shops.list('where'), what: shops.list('what') },
    month: spends.monthsAgo(1),
    // The Spends tab shows the last month. The longest pay period is five weeks, so these are
    // enough for any of the pay day choices.
    spends: list.filter(function (s) { return s.t > Date.now() / 1000 - 40 * 86400; })
      .map(function (s) {
        return [spends.id(s), s.t, s.p, s.n || 1, s.c, s.where || '', s.what || '', s.auto || 0];
      })
  };

  var html =
    '<div id="page" style="--spent:' + (data.money.symbol.length > 1 ? 92 : 72) + 'px"><div id="tabs"><button id="tabDisplay">Display</button>' +
    '<button id="tabInput">Input</button><button id="tabSpends">Spends</button>' +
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
    '<p>The colours are for the graphs on the watch. Each one belongs to a place in the list, so a category changes colour when it moves.</p>' +
    '<p>Targets are for each pay period, and can be blank. An amount over its target turns red.</p>' +
    '</details>' +

    '<h2>When you add a spend</h2>' +
    choice('method', 'category', 'Record categories only', 'After the amount, the watch asks for the category.') +
    choice('method', 'where', 'Record full spend details',
      'After the amount, the watch asks where and what, then works out the category.') +
    checkbox('split', settings.SPLIT_KEY, 'Split spends with other people') +
    '<details><summary>What these do</summary>' +
    '<p><b>Without your phone</b>, the watch keeps up to 30 spends and sends them the next time you open the app with the phone connected. ' +
    '<b>Record categories only</b> works the same as usual. <b>Record full spend details</b> lets you pick one of your usual shops or skip, ' +
    'then asks for the category.</p>' +
    '<p>Splitting asks how many ways to split each spend, from Personal (just you) and Joint (two) up ' +
    'to Ten ways. When it is off, new spends are Personal.</p>' +
    '<p><b>Record full spend details</b> starts with a list of your most used shops, or you can say one. ' +
    'If it sounds like a shop you have used before, the watch asks if you meant that, and remembers. It also checks before adding a new shop. ' +
    'Then it lists what you usually buy there, with the most common first. ' +
    'The category is the one you used there before, and the watch only asks when it isn\'t sure.</p>' +
    '<p>You say where and what to the watch, or skip them. The phone app sends your voice over the ' +
    'internet to turn it into text.</p></details>' +
    '<h2>Where and what names</h2>' +
    '<p class="soft">Tap a name to correct it, or add ones for the watch to offer.</p>' +
    nameList('where', 'Where') + nameList('what', 'What') +
    '<h2>Currency</h2><select id="currency" aria-label="Currency" style="max-width:100%"></select>' +
    '<p id="currencyNote" class="soft" role="status"></p>' +
    '</section>' +

    '<section id="partSpends" hidden><h2>The last month</h2><button id="addSpend">Add a spend</button>' +
    '<p class="soft">Tap a day to open it, then a spend to change or delete it. The amounts are your share.</p>' +
    '<div id="spends"></div>' +
    '<h2>Recurring spends</h2><p class="soft">These are added for you when they are due.</p>' +
    '<div id="recurring"></div><button id="addRecurring">Add recurring spend</button>' +
    '<details><summary>How this works</summary>' +
    '<p>Each one is added the first time you open the app on the watch after it is due, with the date it was due. ' +
    'Any you missed are added too.</p>' +
    '<p>Changing or deleting one here doesn\'t change the spends it has already added. You can change those in the list above.</p>' +
    '</details></section>' +

    '<section id="partDisplay" hidden>' +
    '<div><h2>Graphs on the watch</h2>' +
    '<p class="soft">Swipe the graph to see your categories. It includes any changes you have made here.</p>' +
    '<div id="preview"><button id="graphBack" aria-label="Previous graph">\u2039</button><div id="graphs"></div>' +
    '<button id="graphNext" aria-label="Next graph">\u203a</button></div>' +
    choice('graph', 0, 'Progress ring', 'What you have spent against your targets, with a ring for each category too.') +
    choice('graph', settings.LINES, 'Line chart', 'What you have spent day by day, with a dashed line for staying on target. Each category has one too.') +
    (!colour ? '' : choice('graph', 1, 'Donut of my budget', 'How much of your whole budget each category has used, and what is left.') +
    choice('graph', 2, 'Donut of my spending', 'How what you have spent is shared between your categories.')) +
    '<details><summary>What these show</summary>' +
    '<p><b>Progress ring:</b> what you have spent, against an even share of your targets for the days so far.</p>' +
    '<p><b>Line chart:</b> the days go from one pay day to the next. The solid line is what you have spent so far. ' +
    'The dashed line is an even share of your targets for each day, so stay below it to keep to your budget. ' +
    'The amount at the top is how far you are from it today.</p>' +
    (!colour ? '' : '<p><b>Donut of my budget:</b> the whole ring is all your targets. Each category you have spent in is a slice, ' +
    'and light grey is what is left. Up and Down go round the slices, to show what you spent and how much of the target that is.</p>' +
    '<p><b>Donut of my spending:</b> the whole ring is what you have spent, shared between your categories. ' +
    'Up and Down go round the slices, to show what you spent and how much of the total that is.</p>') +
    '<p>With the progress ring and the line chart, Up and Down go to one for each category.' +
    (!colour ? '' : ' The donuts don\'t have these.') + '</p></details>' +
    checkbox('skip', settings.SKIP_KEY, 'Leave out categories with no target') + '</div>' +
    '<h2>Pay day</h2>' +
    '<select id="pay" aria-label="How often"><option value="month">Monthly, on a date</option>' +
    '<option value="lastwork">Monthly, last working day</option>' +
    '<option value="week">Weekly</option><option value="fortnight">Every 2 weeks</option>' +
    '<option value="four">Every 4 weeks</option></select>' +
    '<label id="dayBox">Day of the month <select id="day"></select></label>' +
    '<label id="dateBox">One of your pay days <input id="date" type="date"></label>' +
    '<p id="nextPay" class="soft"></p>' +
    '<p class="soft">The graphs on the watch start again each pay day.</p>' +
    '</section>' +

    '<section id="partExport" hidden>' +
    '<h2>All your spends</h2><p class="soft">Total since you started: ' + currency.load().symbol + currency.plain(total) + '</p>' +
    '<button id="saveFile">Save as a file</button><button id="otherFolder" hidden>Choose another folder</button>' +
    '<p id="fileResult" class="soft" role="status"></p>' +
    '<button id="copy">Copy CSV</button><details id="csvBox"><summary>Show the CSV</summary>' +
    '<textarea id="csv" rows="10" readonly>' + escapeHtml(spends.makeCsv(list)) + '</textarea></details>' +
    '<button id="delete">Delete all spending history</button>' +
    '<div id="sure" hidden><p><b>Delete all your spends (' + list.length + ')?</b> This can\'t be ' +
    'undone, so copy the CSV first if you might want them. Your categories, targets, pay day, ' +
    'recurring spends and the names you have added or corrected stay. Any other changes on this page won\'t be saved.</p>' +
    '<button id="really">Yes, delete everything</button><button id="keep">Cancel</button></div></section>' +
    '<div id="saveBar"><div id="problem"></div><button id="save">Save changes</button></div></div>';
  return { html: html, data: data };
}

// Makes the page's address
function make() {
  var page = content();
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
    '.choice{display:flex;margin:8px 0;padding:12px 10px;border:2px solid var(--line);border-radius:8px}' +
    '.chosen{border-color:var(--open)}' +
    '.choice input{flex:none;width:22px;height:22px;margin:0 10px 0 0}' +
    '.choice small{display:block;margin-top:4px;color:var(--soft);font-size:14px}' +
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
    '.target{width:56px;margin-left:4px;text-align:right}.spent{width:var(--spent);text-align:right;font-size:15px}' +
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
    '.dot{width:26px;height:26px;margin:0 3px;border:1px solid #888;border-radius:50%}' +
    '#saveBar{position:fixed;right:0;bottom:0;left:0;z-index:1;padding:8px 12px;background:var(--bg);' +
    'border-top:1px solid var(--line)}#problem{color:var(--bad)}#problem:not(:empty){padding:4px 0 8px}' +
    '#save{display:block;width:100%;margin:0;background:#0055aa;border-color:#0055aa;color:#fff}' +
    '#save:disabled{background:var(--button);border-color:var(--line);color:var(--soft)}' +
    // The preview stays in sight while choosing a graph
    '#preview{position:sticky;top:0;z-index:1;padding:8px 0;background:var(--bg);text-align:center}' +
    '#preview:not([hidden]){display:flex}' +
    '#graphs{flex:1;display:flex;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none}' +
    '#graphs::-webkit-scrollbar{display:none}' +
    '#graphs div{flex:0 0 100%;scroll-snap-align:center;scroll-snap-stop:always}' +
    '#preview button{width:44px;margin:0;padding:0;border:0;background:none;color:var(--text);font-size:32px}' +
    '#preview button:disabled{visibility:hidden}' +
    '#graphs canvas{height:160px;border:6px solid #333;border-radius:' + (page.data.watch.round ? '50%' : '16px') + ';vertical-align:top}' +
    '#sure{border:2px solid var(--bad);border-radius:6px;padding:12px}' +
    '#delete,.bad{color:var(--bad);border-color:var(--bad);background:none}' +
    '.day,.spend{display:flex;align-items:center;width:100%;min-height:52px;margin:0;padding:8px 0;border:0;' +
    'border-bottom:1px solid var(--line);border-radius:0;background:none;text-align:left}' +
    '.day{font-weight:bold}.arrow{width:32px;text-align:center;font-size:26px;line-height:1;color:var(--soft)}' +
    '.day.open .arrow{transform:rotate(90deg)}' +
    '.about{flex:1;min-width:0;padding-left:6px}.about *{display:block;overflow:hidden;' +
    'white-space:nowrap;text-overflow:ellipsis}.about small{color:var(--soft);font-size:14px}' +
    '.gone .about span,.gone .spent{text-decoration:line-through;color:var(--soft)}' +
    '.editor{display:grid;grid-template-columns:1fr 1fr;grid-gap:10px;padding:12px 0 20px;' +
    'border-bottom:1px solid var(--line)}.editor label{margin:0;font-size:14px;color:var(--soft)}' +
    '.editor input,.editor select{display:block;width:100%;height:42px;margin-top:4px}' +
    '.editor button{margin:0}.wide{grid-column:1/3}' +
    '#really{background:#b00020;border-color:#b00020;color:#fff}</style>' + page.html +
    '<script>' + settings.payPeriod.toString() + settings.readCats.toString() +
    recurring.nextDue.toString() + shops.key.toString() + preview.drawGraph.toString() + findPhone.toString() + pageScript.toString() +
    'pageScript(' + JSON.stringify(page.data).replace(/</g, '\\u003c') + ',findPhone());</script>';

  return 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
}

module.exports = { make: make, content: content };
