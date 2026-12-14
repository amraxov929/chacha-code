// Run with: node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const AliPP = require('../alipp.js');

function runOut(src, opts) {
  const out = [];
  AliPP.run(src, Object.assign({ print: s => out.push(s) }, opts));
  return out;
}
function runError(src) {
  try {
    runOut(src);
  } catch (e) {
    assert.ok(e instanceof AliPP.AliError, 'expected AliError, got ' + e);
    return e;
  }
  assert.fail('expected an error');
}

// Sample programs shipped inside the IDE
const html = fs.readFileSync(path.join(__dirname, '..', 'chacha-code-ide.html'), 'utf8');
function sample(key) {
  const m = html.match(new RegExp("'" + key + "': `([\\s\\S]*?)`"));
  assert.ok(m, 'sample ' + key + ' not found');
  return m[1];
}

test('sample: merhaba.ck', () => {
  assert.deepEqual(runOut(sample('merhaba')), [
    'Merhaba, Dünya!', 'Toplam: 42',
    'Sayı: 1', 'Sayı: 2', 'Sayı: 3', 'Sayı: 4', 'Sayı: 5',
    'b daha büyük',
  ]);
});

test('sample: faktöriyel.ck', () => {
  const out = runOut(sample('faktöriyel'));
  assert.equal(out[0], '0! = 1');
  assert.equal(out[5], '5! = 120');
  assert.equal(out[10], '10! = 3628800');
  assert.deepEqual(out.slice(11, 13), ['---', 'Fibonacci dizisi:']);
  assert.deepEqual(out.slice(13), ['0', '1', '1', '2', '3', '5', '8', '13', '21', '34']);
});

test('sample: hava_hesap.ck', () => {
  assert.deepEqual(runOut(sample('hava')), [
    '-5°C → ❄️ Dondurucu soğuk!',
    '5°C → 🧥 Çok soğuk, mont giyin',
    '15°C → 🌤️ Serin, hırka lazım',
    '25°C → ☀️ Güzel bir hava!',
    '38°C → 🌡️ Çok sıcak, dikkat!',
  ]);
});

test('operators and precedence', () => {
  assert.deepEqual(runOut(`
    yazdır(2 + 3 * 4, (2 + 3) * 4, 10 % 3, 7 / 2, -3 + 1)
    yazdır(doğru ve yanlış, doğru veya yanlış, değil doğru, 1 < 2 && 2 <= 2, !(1 == 1))
    yazdır("ab" + 1 + 2, 1 + 2 + "ab", "a" == "a", [1, 2] == [1, 2])
  `), ['14 20 1 3.5 -2', 'yanlış doğru yanlış doğru yanlış', 'ab12 3ab doğru doğru']);
});

test('while, break, continue, compound assignment', () => {
  assert.deepEqual(runOut(`
    tam_sayı i = 0
    tam_sayı toplam = 0
    iken (doğru) {
      i++
      eğer (i % 2 == 0) { devam }
      eğer (i > 9) { kır }
      toplam += i
    }
    yazdır(toplam)
  `), ['25']);
});

test('arrays and builtins', () => {
  assert.deepEqual(runOut(`
    tam_sayı[] d = [3, 1, 2]
    ekle(d, 10)
    d[0] = 7
    yazdır(d, uzunluk(d), d[3], tipBul(d), tipBul(1.5), uzunluk("çay"))
    metin s = ""
    için (metin h : "abc") { s = h + s }
    yazdır(s)
  `), ['[7, 1, 2, 10] 4 10 dizi ondalık 3', 'cba']);
});

test('closures and recursion', () => {
  assert.deepEqual(runOut(`
    fonksiyon üs2(n) { eğer (n == 0) { dön 1 } dön 2 * üs2(n - 1) }
    yazdır(üs2(10))
    yazdır(sonra(4))
    fonksiyon sonra(x) { dön x + 1 }
  `), ['1024', '5']);
});

test('input via oku()', () => {
  assert.deepEqual(runOut('metin ad = oku("Adın?")\nyazdır("Merhaba " + ad)', { input: () => 'Ali' }), ['Merhaba Ali']);
});

test('type checking', () => {
  assert.match(runError('tam_sayı x = "a"').message, /tam_sayı türünde/);
  assert.match(runError('tam_sayı x = 7 / 2').message, /ondalık/);
  assert.match(runError('metin m = "a"\nm = 5').message, /metin türünde/);
  assert.equal(runOut('ondalık o = 3\no = o / 2\nyazdır(o)')[0], '1.5');
});

test('runtime errors carry line numbers', () => {
  const e = runError('yazdır(1)\nyazdır(y)');
  assert.equal(e.line, 2);
  assert.match(e.message, /"y" tanımlı değil/);
  assert.match(runError('yazdır(1 / 0)').message, /Sıfıra bölme/);
  assert.match(runError('tam_sayı[] d = [1]\nyazdır(d[5])').message, /sınır dışında/);
  assert.match(runError('fonksiyon f(a) { dön a }\nf(1, 2)').message, /1 argüman bekler/);
  assert.match(runError('fonksiyon f(n) { dön f(n + 1) }\nf(0)').message, /özyineleme/);
  assert.match(runError('iken (doğru) { }').message, /sonsuz döngü/);
  assert.match(runError('kır').message, /döngü dışında/);
});

test('syntax errors', () => {
  const e1 = runError('eğer (1 < 2 {\n}');
  assert.equal(e1.kind, 'Sözdizimi');
  assert.match(e1.message, /"\)" bekleniyordu/);
  assert.equal(runError('yazdır("kapanmadı)').kind, 'Sözdizimi');
  assert.equal(runError('fonksiyon f() {\n yazdır(1)\n').line, 1);
  assert.match(runError('yazdır(1) @').message, /Beklenmeyen karakter/);
});

test('globals are reported for the debug panel', () => {
  const r = AliPP.run('tam_sayı a = 5\nmetin b = "x"\nfonksiyon f() { }', { print() {} });
  assert.deepEqual(r.vars, [{ name: 'a', type: 'tam_sayı', value: '5' }, { name: 'b', type: 'metin', value: 'x' }]);
  assert.deepEqual(r.functions, ['f']);
});
