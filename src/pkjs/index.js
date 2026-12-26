var KEY = 'spends';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
}
function save(list) { localStorage.setItem(KEY, JSON.stringify(list)); }
function pad(n) { return (n < 10 ? '0' : '') + n; }

Pebble.addEventListener('ready', function () {
  Pebble.sendAppMessage({ Ready: 1 });
});

Pebble.addEventListener('appmessage', function (e) {
  var p = e.payload;
  if (p.Time === undefined) return;
  var list = load();
  var dup = list.some(function (s) { return s.t === p.Time; });
  if (!dup) {
    list.push({ t: p.Time, p: p.Amount, c: p.Category });
    save(list);
  }
});

Pebble.addEventListener('showConfiguration', function () {
  var total = 0;
  var csv = 'date,time,amount,category\n' + load().map(function (s) {
    var d = new Date(s.t * 1000);
    total += s.p;
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ',' +
      pad(d.getHours()) + ':' + pad(d.getMinutes()) + ',' + (s.p / 100).toFixed(2) + ',' + s.c;
  }).join('\n');

  var html = '<!doctype html><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<body style="font-family:sans-serif;padding:16px">' +
    '<h2>Total £' + (total / 100).toFixed(2) + '</h2>' +
    '<textarea id="c" readonly style="width:100%;height:50vh">' + csv + '</textarea>' +
    '<p><button onclick="var c=document.getElementById(\'c\');c.select();' +
    'document.execCommand(\'copy\');this.textContent=\'Copied\'">Copy CSV</button> ' +
    '<button onclick="location.href=\'pebblejs://close#\'">Close</button></p>';

  Pebble.openURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
});
