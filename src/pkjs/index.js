// The phone's side of the app: messages to and from the watch, and opening the settings.

var budget = require('./budget');
var recurring = require('./recurring');
var spends = require('./spends');
var settings = require('./settings');
var settingsPage = require('./settings_page');

// The budget, and the latest spend for Undo last. The watch only uses that spend when it has none
// of its own to undo.
function amounts() {
  var message = { Budget: budget.forWatch() }, last = spends.latest();
  if (last) {
    message.Time = spends.id(last);
    message.Amount = last.p;
    message.Category = last.c;
    message.Split = last.n || 1;
  }
  return message;
}
// The watch keeps its own copy of the settings too, so it gets everything each time the app opens
function forWatch() {
  var message = settings.forWatch(), more = amounts();
  Object.keys(more).forEach(function (key) { message[key] = more[key]; });
  return message;
}
Pebble.addEventListener('ready', function () {
  recurring.addDue();
  var message = forWatch();
  message.Ready = 1;
  Pebble.sendAppMessage(message);
});

var budgetTimer;
Pebble.addEventListener('appmessage', function (e) {
  var p = e.payload;
  if (p.Undo !== undefined) spends.remove(p.Undo);
  // The watch can still be holding spends from before the history was deleted
  else if (p.Time > settings.clearedAt()) spends.add(p);
  // The watch adds these up too, but this puts it right if anything went wrong on the way.
  // It waits for a gap, so that a queue of spends gets one answer.
  clearTimeout(budgetTimer);
  budgetTimer = setTimeout(function () { Pebble.sendAppMessage(amounts()); }, 200);
});

Pebble.addEventListener('showConfiguration', function () {
  Pebble.openURL(settingsPage.make());
});

Pebble.addEventListener('webviewclosed', function (e) {
  var result;
  // Some phones pass the text on still encoded. Closing without saving gives none.
  try { result = JSON.parse(e.response); } catch (err) {
    try { result = JSON.parse(decodeURIComponent(e.response)); } catch (err2) { return; }
  }
  if (!result || !settings.apply(result)) return;
  recurring.addDue();  // one can start today
  Pebble.sendAppMessage(forWatch());
});
