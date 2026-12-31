// What has been spent in this pay period, worked out here so the watch only has to draw it.

var spends = require('./spends');
var settings = require('./settings');

// The Budget message, which is the struct in src/c/budget.h: this pay day and the next two, then
// a target and an amount spent for the total and for each category. Each is a 32-bit number.
function forWatch() {
  var pay = settings.loadPay(), targets = settings.loadTargets();
  var period = settings.payPeriod(pay, new Date());
  var sums = {}, total = 0, allTargets = 0;
  spends.load().forEach(function (s) {
    if (s.t * 1000 < period.start.getTime() || s.t * 1000 >= period.next.getTime()) return;
    sums['_' + s.c] = (sums['_' + s.c] || 0) + spends.share(s);
    total += spends.share(s);
  });
  var lines = [];
  settings.loadCats().forEach(function (name) {
    var target = targets[name] || 0;
    allTargets += target;
    lines.push(target, sums['_' + name] || 0);
  });
  var days = [period.start, period.next, settings.payPeriod(pay, period.next).next];
  var numbers = days.map(function (day) { return day.getTime() / 1000; })
    .concat(allTargets, total, lines);

  return toBytes(numbers);
}

function toBytes(numbers) {
  var bytes = [];
  numbers.forEach(function (n) {
    n = Math.min(n, 2000000000);  // about the most that fits
    bytes.push(n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255);
  });
  return bytes;
}

// The Days message, for the line graphs: what had been spent by the end of each day so far.
// src/c/days.c describes it. The other graphs don't need it, so they get an empty one.
function daysForWatch() {
  if (settings.loadTotalGraph() !== settings.LINES) return [0];
  var period = settings.payPeriod(settings.loadPay(), new Date()), cats = settings.loadCats();
  function dayOf(time) {  // counting from 0. It can be an hour out when the clocks change.
    return Math.floor((time - period.start.getTime() + 3600000) / 86400000);
  }
  var today = dayOf(Date.now()), rows = [];
  function add(line, day, amount) {
    var row = rows[line] = rows[line] || [];
    for (var i = day; i <= today; i++) row[i] = (row[i] || 0) + amount;
  }
  spends.load().forEach(function (s) {
    var time = s.t * 1000;
    if (time < period.start.getTime() || time >= period.next.getTime()) return;
    var day = Math.min(dayOf(time), today), line = cats.indexOf(s.c) + 1;
    add(0, day, spends.share(s));
    if (line) add(line, day, spends.share(s));
  });
  var bytes = toBytes([period.start.getTime() / 1000]).concat(today + 1);
  rows.forEach(function (row, line) {
    var all = row[today];
    if (!(all > 0)) return;
    bytes = bytes.concat(line, toBytes([all]));
    for (var i = 0; i <= today; i++) bytes.push(Math.round((row[i] || 0) / all * 255));
  });
  return bytes;
}

module.exports = { forWatch: forWatch, daysForWatch: daysForWatch };
