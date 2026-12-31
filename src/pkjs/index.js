// The phone's side of the app: messages to and from the watch, and opening the settings.

var budget = require('./budget');
var recurring = require('./recurring');
var spends = require('./spends');
var settings = require('./settings');
var shops = require('./shops');
var settingsPage = require('./settings_page');

// The budget, the most used shops, and the latest spend for Undo last. The watch only uses that spend when it has none
// of its own to undo.
function amounts() {
  var message = { Budget: budget.forWatch(), Days: budget.daysForWatch(), Shops: shops.forWatch() }, last = spends.latest();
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

// When the watch asks where first, it checks the shop (1), asks what is usually bought
// there (3), then asks for the category (2)
function answer(p) {
  if (p.Check === 1) {
    var shop = shops.check(p.Where);
    return { Check: 1, Where: shop.name, Sure: shop.sure };
  }
  if (p.Check === 3) return { Check: 3, What: shops.usual(p.Where), Sure: 0 };
  var guess = shops.guess(p.Where, p.What, settings.loadCats());
  return { Check: 2, Category: guess.cat, Sure: guess.sure ? 1 : 0 };
}

var budgetTimer;
Pebble.addEventListener('appmessage', function (e) {
  var p = e.payload;
  if (p.Check !== undefined) {
    Pebble.sendAppMessage(answer(p));
    return;
  }
  if (p.Undo !== undefined) shops.undone((spends.remove(p.Undo) || {}).where);
  // The watch can still be holding spends from before the history was deleted
  else if (p.Time > settings.clearedAt()) {
    p.Where = shops.correct('where', p.Where);
    p.What = shops.correct('what', p.What);
    spends.add(p);
    shops.added(p.Where);
  }
  // The watch adds these up too, but this puts it right if anything went wrong on the way.
  // It waits for a gap, so that a queue of spends gets one answer.
  clearTimeout(budgetTimer);
  budgetTimer = setTimeout(function () { Pebble.sendAppMessage(amounts()); }, 200);
});

Pebble.addEventListener('showConfiguration', function () {
  Pebble.openURL(settingsPage.make());
});

// Saves what the settings page sent back, and tells the watch. Returns whether it was any use.
var lastSaved;
function save(result) {
  if (result && result.id && result.id === lastSaved) return true;  // the page tried twice
  if (!result || !settings.apply(result)) return false;
  lastSaved = result.id;
  recurring.addDue();  // one can start today
  Pebble.sendAppMessage(forWatch());
  return true;
}
// The page is still open, and gets the new version of what is on it. This needs version 2 of the
// phone app. With older ones, the page closes to save.
Pebble.addEventListener('configmessage', function (e) {
  e.respond(save(e.data) ? settingsPage.content() : {});
});
Pebble.addEventListener('webviewclosed', function (e) {
  var result;
  // Some phones pass the text on still encoded. Closing without saving gives none.
  try { result = JSON.parse(e.response); } catch (err) {
    try { result = JSON.parse(decodeURIComponent(e.response)); } catch (err2) { return; }
  }
  save(result);
});
