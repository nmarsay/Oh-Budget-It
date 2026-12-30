// The currencies. Changing it doesn't change any amounts: they are kept as a number of pence, or of
// whatever the currency's smallest unit is. Three have no pence in everyday use, so theirs are a
// number of yen, won or rupees.

var KEY = 'currency';

// Code, name, symbol, then what the watch calls the two parts of an amount
var LIST = [
  ['GBP', 'British pound', '£', 'Pounds', 'Pence'],
  ['EUR', 'Euro', '€', 'Euros', 'Cents'],
  ['USD', 'US dollar', '$', 'Dollars', 'Cents'],
  ['AUD', 'Australian dollar', '$', 'Dollars', 'Cents'],
  ['BRL', 'Brazilian real', 'R$', 'Reais', 'Centavos'],
  ['CAD', 'Canadian dollar', '$', 'Dollars', 'Cents'],
  ['CNY', 'Chinese yuan', '¥', 'Yuan', 'Fen'],
  ['DKK', 'Danish krone', 'kr ', 'Kroner', 'Øre'],
  ['HKD', 'Hong Kong dollar', '$', 'Dollars', 'Cents'],
  ['INR', 'Indian rupee', '₹', 'Hundreds', 'Rupees', true],
  ['JPY', 'Japanese yen', '¥', 'Hundreds', 'Yen', true],
  ['MXN', 'Mexican peso', '$', 'Pesos', 'Centavos'],
  ['NZD', 'New Zealand dollar', '$', 'Dollars', 'Cents'],
  ['NOK', 'Norwegian krone', 'kr ', 'Kroner', 'Øre'],
  ['PLN', 'Polish złoty', 'zł ', 'Złoty', 'Grosze'],
  ['SGD', 'Singapore dollar', '$', 'Dollars', 'Cents'],
  ['ZAR', 'South African rand', 'R', 'Rand', 'Cents'],
  ['KRW', 'South Korean won', '₩', 'Hundreds', 'Won', true],
  ['SEK', 'Swedish krona', 'kr ', 'Kronor', 'Öre'],
  ['CHF', 'Swiss franc', 'CHF ', 'Francs', 'Rappen']
].map(function (c) {
  return { code: c[0], name: c[1], symbol: c[2], major: c[3], minor: c[4], whole: !!c[5] };
});

function find(code) { return LIST.filter(function (c) { return c.code === code; })[0]; }
function load() { return find(localStorage.getItem(KEY)) || LIST[0]; }
function save(code) { if (find(code)) localStorage.setItem(KEY, code); }

// How many of the smallest unit there are in 1
function units() { return load().whole ? 1 : 100; }
// An amount without the symbol
function plain(amount) { return load().whole ? String(amount) : (amount / 100).toFixed(2); }
// For the watch: currency_set() in src/c/currency.c reads it
function forWatch() {
  var c = load();
  return [c.symbol, c.major, c.minor, c.minor.toLowerCase(), c.whole ? '1' : '0'].join('|');
}

module.exports = { LIST: LIST, load: load, save: save, units: units, plain: plain, forWatch: forWatch };
