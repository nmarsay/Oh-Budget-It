// Works out which shop was meant, and which category it is likely to be. The shops are the ones in
// the spends already saved, and any names added or corrected in the settings.

var recurring = require('./recurring');
var spends = require('./spends');

// The names from the settings, for where and for what. Each has fixed, a list of names that are
// always spelt that way, offer, the ones of those that were added for the watch to offer, and
// heard, the name to use for the key of one that was corrected.
var NAMES_KEY = 'names';
var HEARD_KEY = 'heardAs';     // the shop that was really meant, for the key of what was heard
var UNDONE_KEY = 'undoneShop'; // the shop of a spend that was just undone, whose category may be wrong

var EXACT = 0, CLOSE = 1, NEW = 2;  // the same numbers are in src/c/where_screen.c

function loadHeard() {
  try { return JSON.parse(localStorage.getItem(HEARD_KEY)) || {}; } catch (e) { return {}; }
}
function saveHeard(heard) { localStorage.setItem(HEARD_KEY, JSON.stringify(heard)); }

function loadNames() {
  var names;
  try { names = JSON.parse(localStorage.getItem(NAMES_KEY)); } catch (e) {}
  return names || { where: { fixed: [], offer: [], heard: {} }, what: { fixed: [], offer: [], heard: {} } };
}

// Names that only differ in capitals, accents, spaces, punctuation, double letters, a "the" at the
// start or an "s" at the end of a word have the same key. The settings page has its own copy, so it
// can't use anything outside.
function key(name) {
  var text = (name || '').toLowerCase();
  if (text.normalize) text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  text = text.replace(/&/g, ' and ').replace(/['\u2018\u2019`]/g, '').replace(/[\s.,!?;:"()\/+_-]+/g, ' ').trim();
  return text.replace(/^the (?=.)/, '').split(' ').map(function (word) {
    return word.length > 3 ? word.replace(/s$/, '') : word;
  }).join('').replace(/(.)\1+/g, '$1');
}

// Roughly how a name sounds: its consonants, with the ones that sound alike made the same
function sound(key) {
  return key.replace(/ph/g, 'f').replace(/[ckq]+/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/d/g, 't')
    .replace(/[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1');
}

// How many letters have to be added, taken away or changed to turn one word into the other
function edits(a, b) {
  var row = [], i, j;
  for (j = 0; j <= b.length; j++) row[j] = j;
  for (i = 1; i <= a.length; i++) {
    var corner = row[0];
    row[0] = i;
    for (j = 1; j <= b.length; j++) {
      var above = row[j];
      row[j] = Math.min(above + 1, row[j - 1] + 1, corner + (a[i - 1] === b[j - 1] ? 0 : 1));
      corner = above;
    }
  }
  return row[b.length];
}

// How different two keys are, from 0 for the same to 1. Up to LIKE is worth asking about.
var LIKE = 0.35;
function difference(a, b) {
  if (a === b) return 0;
  var score = edits(a, b) / Math.max(a.length, b.length);
  // One name with more on the end, like Tesco Express
  if (Math.min(a.length, b.length) >= 4 && (a.indexOf(b) === 0 || b.indexOf(a) === 0)) score = Math.min(score, 0.1);
  // Names that sound alike can be spelt differently, but not completely. Very short sounds are too
  // often the same by chance.
  var c = sound(a), d = sound(b), longest = Math.max(c.length, d.length);
  if (score <= 0.6 && (longest >= 4 || (longest === 3 && c === d))) score = Math.min(score, edits(c, d) / longest + 0.01);
  return score;
}

// Every answer in some spends, by its key, with how often each spelling was used, and the names
// from the settings. The part is where or what. The watch only gets the unused names it should offer.
function find(list, part, forWatch) {
  var found = {}, saved = loadNames()[part];
  list.forEach(function (s) {
    var name = s[part], k = key(name);
    if (!k) return;
    var one = found['_' + k] = found['_' + k] || { key: k, count: 0, last: 0, spellings: {} };
    one.count++;
    one.last = Math.max(one.last, s.t);
    one.spellings[name] = (one.spellings[name] || 0) + 1;
    if (!one.name || one.spellings[name] > one.spellings[one.name]) one.name = name;
  });
  saved.fixed.forEach(function (name, i) {
    var k = key(name);
    if (!found['_' + k] && forWatch && saved.offer.indexOf(name) < 0) return;
    found['_' + k] = found['_' + k] || { key: k, count: 0, last: i };
    found['_' + k].name = name;
  });
  return found;
}
// The most used of those, for a list on the watch, which has room for 250 bytes
function top(found, most) {
  var room = 250;
  return Object.keys(found).map(function (k) { return found[k]; }).sort(function (a, b) {
    return b.count - a.count || b.last - a.last;
  }).slice(0, most).map(function (one) { return one.name; }).filter(function (name) {
    room -= encodeURIComponent(name).replace(/%../g, 'x').length + 1;
    return room >= 0;
  }).join('\n');
}

// The most used shops of the last 3 months, then any others added in the settings
function forWatch() {
  var from = spends.monthsAgo(3);
  return top(find(spends.load().filter(function (s) { return !s.auto && s.t >= from; }), 'where', true), 10);
}
// What was bought most in the last 30 spends at a shop, then any others added in the settings
function usual(where) {
  var shop = key(where);
  return top(find(spends.load().filter(function (s) { return shop && !s.auto && key(s.where) === shop; })
    .sort(function (a, b) { return b.t - a.t; }).slice(0, 30), 'what', true), 5);
}

// For the settings page: each name, how many spends have it, and whether a recurring one does
function list(part) {
  var found = find(spends.load(), part), repeats = find(recurring.load(), part);
  Object.keys(repeats).forEach(function (k) {
    if (!found[k]) found[k] = { name: repeats[k].name, count: 0 };
    found[k].repeats = repeats[k].count > 0;
  });
  return Object.keys(found).map(function (k) { return [found[k].name, found[k].count, found[k].repeats ? 1 : 0]; });
}
// Makes the changes from the settings page. Each has the name, and what it was before if it isn't
// new, or gone if it was removed. Spends with the old name get the new one, and so will any that
// are heard as the old one from now on.
function rename(changes) {
  var names = loadNames(), learnt = loadHeard(), all = spends.load(), repeats = recurring.load();
  ['where', 'what'].forEach(function (part) {
    var saved = names[part];
    (changes[part] || []).forEach(function (change) {
      var was = key(change.was), name = spends.tidy(change.name), now = change.gone ? '' : key(name);
      if (!was && !now) return;
      function same(other) { var k = key(other); return !!k && (k === was || k === now); }
      function use(s) { if (same(s[part])) s[part] = name; }
      function point(heard) {
        Object.keys(heard).forEach(function (h) {
          if (!same(heard[h])) return;
          if (now) heard[h] = name;
          else delete heard[h];
        });
        if (now) delete heard['_' + now];
      }
      var offered = !was || saved.offer.some(same);
      function others(list) { return list.filter(function (other) { return !same(other); }); }
      saved.fixed = others(saved.fixed);
      saved.offer = others(saved.offer);
      point(saved.heard);
      if (part === 'where') point(learnt);
      if (!now) return;
      saved.fixed.push(name);
      if (offered) saved.offer.push(name);
      if (was && was !== now) saved.heard['_' + was] = name;
      all.forEach(use);
      repeats.forEach(use);
    });
  });
  localStorage.setItem(NAMES_KEY, JSON.stringify(names));
  saveHeard(learnt);
  spends.save(all);
  recurring.save(repeats);
}
// An answer from the watch, as the settings say it should be
function correct(part, text) {
  var name = spends.tidy(text), k = key(name), saved = loadNames()[part];
  return saved.heard['_' + k] || saved.fixed.filter(function (other) { return key(other) === k; })[0] || name;
}

// Finds the shop that was meant. sure is EXACT, CLOSE (so ask) or NEW.
var asked = {};
function check(text) {
  var name = spends.tidy(text), k = key(name), shops = find(spends.load(), 'where');
  var known = shops['_' + k] || shops['_' + key(correct('where', name))] || shops['_' + key(loadHeard()['_' + k])];
  asked = {};
  if (known) return { name: known.name, sure: EXACT };
  var best, least = LIKE;
  Object.keys(shops).forEach(function (other) {
    var score = difference(k, shops[other].key);
    if (score < least || (score === least && best && shops[other].count > best.count)) {
      best = shops[other];
      least = score;
    }
  });
  if (!best) return { name: name, sure: NEW };
  asked = { heard: k, meant: best.name };
  return { name: best.name, sure: CLOSE };
}

// Guesses the category from the last few spends there, or just the ones for the same thing if there
// are any. It is only sure when they all agree.
function guess(where, what, cats) {
  var shop = key(where), thing = key(correct('what', what));
  var all = spends.load().filter(function (s) { return cats.indexOf(s.c) >= 0; })
    .sort(function (a, b) { return b.t - a.t; });
  var here = all.filter(function (s) { return shop && key(s.where) === shop; });
  var same = (here.length ? here : all).filter(function (s) {
    return thing && s.what && difference(thing, key(s.what)) < LIKE;
  });
  var last = (same.length ? same : here).slice(0, 5), counts = {}, best = '';
  last.forEach(function (s) {
    counts['_' + s.c] = (counts['_' + s.c] || 0) + 1;
    if (!best || counts['_' + s.c] > counts['_' + best]) best = s.c;
  });
  return { cat: best, sure: here.length > 0 && counts['_' + best] === last.length &&
    localStorage.getItem(UNDONE_KEY) !== shop };
}

// A spend has arrived. If its shop is the one that was offered, what was heard means that from now on.
function added(where) {
  localStorage.setItem(UNDONE_KEY, '');
  if (asked.meant && asked.meant === spends.tidy(where)) {
    var heard = loadHeard();
    heard['_' + asked.heard] = asked.meant;
    saveHeard(heard);
  }
  asked = {};
}
// A spend was undone. Something about it was wrong, so ask again about its shop and category.
function undone(where) {
  var k = key(where), heard = loadHeard();
  if (!k) return;
  localStorage.setItem(UNDONE_KEY, k);
  Object.keys(heard).forEach(function (h) { if (key(heard[h]) === k) delete heard[h]; });
  saveHeard(heard);
}

module.exports = { EXACT: EXACT, CLOSE: CLOSE, NEW: NEW, key: key, difference: difference,
  list: list, rename: rename, correct: correct, forWatch: forWatch, usual: usual, check: check, guess: guess, added: added, undone: undone };
