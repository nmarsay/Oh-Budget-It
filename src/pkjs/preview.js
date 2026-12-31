// A drawing of the watch's graph of the total, for the settings page.

// Runs in the settings page, so it can't use anything outside it. It copies src/c/graph_screen.c
// and src/c/line_graph.c, so change them together. The sizes are the watch's own.
// watch has the width and height of the screen, and whether it is round and has colour. kind is a
// number from TotalGraph in src/c/settings.h. b has the target, what has been spent, the day and
// how many days there are, what had been spent by each day (byDay), and the categories (cats).
// money writes an amount, to the nearest pound if its second argument is true.
function drawGraph(canvas, watch, kind, b, money) {
  var ctx = canvas.getContext('2d'), w = watch.w, h = watch.h, round = watch.round, colour = watch.colour;
  var shown = canvas.clientHeight || 160, dots = window.devicePixelRatio || 1, big = w >= 200;
  canvas.height = Math.round(shown * dots);
  canvas.width = Math.round(shown * dots * w / h);
  ctx.scale(canvas.width / w, canvas.height / h);
  var BLACK = '#000', WHITE = '#fff', GREY = colour ? '#555' : BLACK, BLANK = colour ? '#aaa' : WHITE;
  var x0 = w / 2, y0 = h / 2;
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
    ctx.fillStyle = BLACK;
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
    var today = b.day / b.days, spent = Math.max(0, Math.min(2, b.spent / b.target));
    if (spent < today) wedge(colour ? '#0f0' : WHITE, 0, today);
    else wedge(colour ? '#f00' : BLACK, 0, spent);
    if (colour || spent < today) wedge(WHITE, 0, Math.max(today, spent), half);
    var end = colour ? Math.min(spent, today) : spent, past = colour ? Math.max(0, spent - 1) : 0;
    wedge(GREY, past, end);
    for (var day = 0; day < b.days; day++) {
      var at = day / b.days;
      mark(at, half, big ? 2 : 1, at >= past && at < end ? WHITE : BLACK);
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
    var most = slices.slice().sort(function (a, b) { return b.spent - a.spent; }), rows = most.slice(0, 3);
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
    if (most.length > 3) {
      var tip = place(count - 1) + size / 2 + 10;
      ctx.beginPath();
      ctx.moveTo(x0, tip);
      ctx.lineTo(x0 - 6, tip - 6);
      ctx.lineTo(x0 + 6, tip - 6);
      ctx.fill();
    }
  }

  function drawLines() {
    var small = big ? 18 : 14, nameY = round ? h * 0.16 : title * 2 / 3;
    var secondY = nameY + (title + hint) * 0.6, top = secondY + hint / 2 + (big ? 14 : 8);
    var bottom = round ? h * 0.75 : h - small - 10, right = round ? w * 214 / 260 : w - 10;
    var most = Math.max(b.target, b.spent, 1), marked = b.target || b.spent;
    var away = b.spent - b.target * b.day / b.days;
    var second = !b.target ? money(b.spent) + ' spent' : money(Math.abs(away), true) === money(0, true) ? 'On target so far' :
      money(Math.abs(away), true) + (away > 0 ? ' over' : ' under') + ' so far';
    function width(y) { return function (size) { return round ? across(w / 2, y, size) : w - 4; }; }
    function yOf(amount) { return bottom - (bottom - top) * Math.max(0, amount) / most; }
    fit('Total', title, true, width(nameY));
    write('Total', x0, nameY);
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
    if (b.target) line([[left, bottom], [right, yOf(b.target)]], big ? 3 : 1, GREY, [8, 6]);
    var points = b.byDay.map(function (spent, day) { return [xOf(day), yOf(spent)]; });
    var end = points[points.length - 1], blue = colour ? '#00a' : BLACK;
    line(points, big ? 7 : 5, BLACK);
    circle(end[0], end[1], big ? 7 : 5, BLACK);
    line(points, big ? 5 : 3, blue);
    circle(end[0], end[1], big ? 5 : 3, blue);
  }

  if (kind === 3) {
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
  } else if (b.target) drawRing();
  circle(x0, y0, inner, WHITE);
  if (kind === 2 && slices.length) drawKey(slices);
  else if (kind === 2) lines(['Total', money(b.spent) + ' spent']);
  else if (!b.target) lines(['Total', money(b.spent) + ' spent', 'No target']);
  else if (b.spent > b.target) {
    lines(['Total', 'is ' + money(b.spent - b.target) + ' over', 'the budget of', money(b.target)]);
  } else lines(['Total', money(b.target - b.spent) + ' left', 'of ' + money(b.target)]);
}

module.exports = { drawGraph: drawGraph };
