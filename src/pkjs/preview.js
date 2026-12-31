// Drawings of the watch's graphs, for the settings page.

// Runs in the settings page, so it can't use anything outside it. It copies src/c/graph_screen.c
// and src/c/line_graph.c, so change them together. The sizes are the watch's own.
// watch has the width and height of the screen, and whether it is round and has colour. kind is a
// number from TotalGraph in src/c/settings.h. b has the target, what has been spent, the day and
// how many days there are, what had been spent by each day (byDay), and the categories (cats).
// money writes an amount, to the nearest pound if its second argument is true. view is what Up and
// Down have got to: the category with its own graph (cat), the slice picked on the budget donut
// (slice), or how many names the spending donut has gone past (from). It is empty for the total.
function drawGraph(canvas, watch, kind, b, money, view) {
  var ctx = canvas.getContext('2d'), w = watch.w, h = watch.h, round = watch.round, colour = watch.colour;
  var shown = canvas.clientHeight || 160, dots = window.devicePixelRatio || 1, big = w >= 200;
  canvas.height = Math.round(shown * dots);
  canvas.width = Math.round(shown * dots * w / h);
  ctx.scale(canvas.width / w, canvas.height / h);
  var BLACK = '#000', WHITE = '#fff', GREY = colour ? '#555' : BLACK, BLANK = colour ? '#aaa' : WHITE;
  var x0 = w / 2, y0 = h / 2, on = view.cat || b, name = view.cat ? view.cat.name : 'Total';
  // How bright each part of a colour is, as in cats_text_color() in src/c/settings.c
  function light(place) { return { 0: 0, 5: 1, A: 4, F: 11 }[view.cat.colour.charAt(place).toUpperCase()]; }
  var middle = colour && view.cat ? view.cat.colour : WHITE;
  var ink = middle === WHITE || 2 * light(1) + 7 * light(3) + light(5) >= 20 ? BLACK : WHITE;
  var inner = round ? h * 102 / 260 : h * 0.375, outer = Math.sqrt(w * w + h * h) / 2 + 1;
  var half = (inner + w / 2) / 2, title = big ? 28 : 24, hint = big ? 24 : 18;

  if (round) {
    ctx.beginPath();
    ctx.arc(x0, y0, w / 2, 0, 7);
    ctx.clip();
  }
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, h);

  function line(points, width, style, dash) {
    ctx.beginPath();
    points.forEach(function (p) { ctx.lineTo(p[0], p[1]); });
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.lineJoin = 'round';
    ctx.lineCap = dash ? 'butt' : 'round';
    ctx.setLineDash(dash || []);
    ctx.stroke();
  }
  function circle(x, y, radius, style) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 7);
    ctx.fillStyle = style;
    ctx.fill();
  }

  // Text, which shrinks to fit
  function setFont(size, bold) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px "sans-serif-condensed","Roboto Condensed","Arial Narrow",sans-serif';
  }
  function across(radius, y, size) {
    var far = Math.abs(y - y0) + size / 2;
    return far < radius ? 2 * Math.sqrt(radius * radius - far * far) : 0;
  }
  function fit(text, size, bold, room) {
    [28, 24, 18, 14].some(function (smaller) {
      if (smaller <= size) size = smaller;
      setFont(size, bold);
      return ctx.measureText(text).width <= room(size);
    });
    return size;
  }
  function write(text, x, y, align) {
    ctx.fillStyle = ink;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  // The ring around the edge. Parts of it are from 0 to 1, clockwise from the top.
  function wedge(style, from, to, radius) {
    if (to <= from) return;
    ctx.beginPath();
    if (to - from < 1) ctx.moveTo(x0, y0);
    ctx.arc(x0, y0, radius || outer, (from - 0.25) * 2 * Math.PI, (Math.min(to, from + 1) - 0.25) * 2 * Math.PI);
    ctx.fillStyle = style;
    ctx.fill();
  }
  function mark(at, from, width, style) {
    var angle = (at - 0.25) * 2 * Math.PI, x = Math.cos(angle), y = Math.sin(angle);
    line([[x0 + x * from, y0 + y * from], [x0 + x * outer, y0 + y * outer]], width, style);
  }
  function drawRing() {
    var today = b.day / b.days, spent = Math.max(0, Math.min(2, on.spent / on.target));
    if (spent < today) wedge(colour ? '#0f0' : WHITE, 0, today);
    else wedge(colour ? '#f00' : BLACK, 0, spent);
    if (colour || spent < today) wedge(WHITE, 0, Math.max(today, spent), half);
    var end = colour ? Math.min(spent, today) : spent, past = colour ? Math.max(0, spent - 1) : 0;
    wedge(colour && view.cat ? middle : GREY, past, end);
    for (var day = 0; day < b.days; day++) {
      var at = day / b.days;
      mark(at, half, big ? 2 : 1, at >= past && at < end ? (colour && view.cat ? ink : WHITE) : BLACK);
    }
    if (!colour) mark(today, inner, 7, WHITE);
    mark(today, inner, colour ? 5 : 3, BLACK);
  }
  function lines(texts) {
    var size = title;
    function place(i, size) { return y0 + (2 * i - (texts.length - 1)) * size * 0.6; }
    texts.forEach(function (text, i) {
      size = fit(text, size, true, function (size) { return across(inner, place(i, size), size); });
    });
    setFont(size, true);
    texts.forEach(function (text, i) { write(text, x0, place(i, size)); });
  }
  function drawKey(slices) {
    var most = slices.slice().sort(function (a, b) { return b.spent - a.spent; }), from = view.from || 0, rows = most.slice(from, from + 3);
    var count = rows.length + 1, size = title, dot, left;
    function place(i) { return y0 + (2 * i - (count - 1)) * size * 0.6; }
    size = fit('Takeaways', size, true, function (size) {
      return across(inner, y0 + (count - 1) * size * 0.6, size) - 3 * size / 4;
    });
    dot = size / 4;
    left = x0 - (3 * dot + ctx.measureText('Takeaways').width) / 2;
    rows.forEach(function (row, i) {
      circle(left + dot, place(i + 1), dot, row.colour);
      write(row.name, left + 3 * dot, place(i + 1), 'left');
    });
    var heading = money(b.spent) + ' spent', y = place(0);
    fit(heading, size, true, function (size) { return across(inner, y, size); });
    write(heading, x0, y);
    function arrow(way) {
      var tip = y0 + way * (place(count - 1) - y0 + size / 2 + 10);
      ctx.beginPath();
      ctx.moveTo(x0, tip);
      ctx.lineTo(x0 - 6, tip - way * 6);
      ctx.lineTo(x0 + 6, tip - way * 6);
      ctx.fill();
    }
    if (from) arrow(-1);
    if (most.length > from + 3) arrow(1);
  }

  function drawLines() {
    var small = big ? 18 : 14, nameY = round ? h * 0.16 : title * 2 / 3;
    var secondY = nameY + (title + hint) * 0.6, top = secondY + hint / 2 + (big ? 14 : 8);
    var bottom = round ? h * 0.75 : h - small - 10, right = round ? w * 214 / 260 : w - 10;
    var most = Math.max(on.target, on.spent, 1), marked = on.target || on.spent;
    var away = on.spent - on.target * b.day / b.days;
    var second = !on.target ? money(on.spent) + ' spent' : money(Math.abs(away), true) === money(0, true) ? 'On target so far' :
      money(Math.abs(away), true) + (away > 0 ? ' over' : ' under') + ' so far';
    function width(y) { return function (size) { return round ? across(w / 2, y, size) : w - 4; }; }
    function yOf(amount) { return bottom - (bottom - top) * Math.max(0, amount) / most; }
    fit(name, title, true, width(nameY));
    write(name, x0, nameY);
    fit(second, hint, false, width(secondY));
    write(second, x0, secondY);

    setFont(small);
    var left = w * (big ? 44 : 30) / 260, y = Math.min(yOf(marked), bottom - small / 2);
    if (marked > 0) {
      var edge = round ? (w - across(w / 2, y, small)) / 2 : 0;
      left = Math.max(left, edge + 10 + ctx.measureText(money(marked, true)).width);
      write(money(marked, true), left - 7, y, 'right');
      line([[left - 4, yOf(marked)], [left, yOf(marked)]], 1, BLACK);
    }
    function xOf(day) { return left + (right - left) * day / b.days; }
    var dated = [1, Math.floor(b.days / 3), Math.floor(2 * b.days / 3), b.days];
    for (var day = 1; day <= b.days; day++) {
      var date = dated.indexOf(day) >= 0;
      line([[xOf(day), bottom], [xOf(day), bottom + (date ? 6 : 3)]], 1, BLACK);
      if (date) {
        write(new Date(b.start.getFullYear(), b.start.getMonth(), b.start.getDate() + day - 1).getDate(),
          xOf(day), bottom + 8 + small / 2);
      }
    }
    line([[left, top - 4], [left, bottom], [right, bottom]], big ? 2 : 1, BLACK);
    if (on.target) line([[left, bottom], [right, yOf(on.target)]], big ? 3 : 1, GREY, [8, 6]);
    var points = on.byDay.map(function (spent, day) { return [xOf(day), yOf(spent)]; });
    var end = points[points.length - 1], own = !colour ? BLACK : view.cat ? view.cat.colour : '#0000AA';
    line(points, big ? 7 : 5, BLACK);
    circle(end[0], end[1], big ? 7 : 5, BLACK);
    line(points, big ? 5 : 3, own);
    circle(end[0], end[1], big ? 5 : 3, own);
  }

  if (kind === 3) {
    ink = BLACK;  // its middle is always white
    drawLines();
    return;
  }
  var slices = b.cats.filter(function (c) { return c.spent > 0; });
  ctx.fillStyle = BLANK;
  ctx.fillRect(0, 0, w, h);
  if (kind) {
    var sum = slices.reduce(function (sum, c) { return sum + c.spent; }, 0), before = 0;
    var whole = kind === 1 ? Math.max(sum, b.target) : sum;
    slices.forEach(function (c) {
      wedge(c.colour, before / whole, (before + c.spent) / whole);
      before += c.spent;
    });
    if (view.slice) {
      // The others are half as deep. This one is wide enough to see, however little was spent.
      var at = slices.indexOf(view.slice), start = 0;
      for (var i = 0; i < at; i++) start += slices[i].spent / whole;
      wedge(WHITE, 0, sum / whole, half);
      var stop = Math.min(1, Math.max(start + view.slice.spent / whole, start + 1 / 120));
      wedge(view.slice.colour, Math.min(start, stop - 1 / 120), stop);
    }
  } else if (on.target) drawRing();
  circle(x0, y0, inner, middle);
  if (view.slice) {
    var picked = view.slice, words = [picked.name, money(picked.spent) + ' spent'];
    if (!picked.gone) words.push(picked.target ? Math.floor(100 * picked.spent / picked.target) + '% of target' : 'No target');
    lines(words);
  } else if (kind === 2 && slices.length) drawKey(slices);
  else if (kind === 2) lines(['Total', money(b.spent) + ' spent']);
  else if (!on.target) lines([name, money(on.spent) + ' spent', 'No target']);
  else if (on.spent > on.target) {
    lines([name, 'is ' + money(on.spent - on.target) + ' over', 'the budget of', money(on.target)]);
  } else lines([name, money(on.target - on.spent) + ' left', 'of ' + money(on.target)]);
}

module.exports = { drawGraph: drawGraph };
