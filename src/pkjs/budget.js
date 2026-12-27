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

  var bytes = [];
  numbers.forEach(function (n) {
    n = Math.min(n, 2000000000);  // about the most that fits
    bytes.push(n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255);
  });
  return bytes;
}

module.exports = { forWatch: forWatch };
