# Chacha Code — ali++ IDE

**Chacha Code** is a desktop IDE prototype for **ali++**, a small programming language with Turkish keywords. It was built as a university programming languages course project. The goal is to let Turkish-speaking beginners learn programming logic without the extra load of English keywords.

![Chacha Code screenshot](docs/screenshot.png)

The IDE is a single HTML file (`chacha-code-ide.html`) wrapped in an [Electron](https://www.electronjs.org/) window. Programs are executed by `alipp.js`, a real interpreter for the language (no dependencies).

## The ali++ language

| Concept | ali++ |
|---|---|
| if / else if / else | `eğer` / `değilse eğer` / `değilse` |
| while / for / for-each | `iken` (or `süre`) / `için (…; …; …)` / `için (x : dizi)` |
| break / continue | `kır` / `devam` |
| function / return | `fonksiyon` / `dön` |
| print | `yazdır` |
| true / false / null | `doğru` / `yanlış` / `boş` |
| and / or / not | `ve` / `veya` / `değil` (also `&&` `\|\|` `!`) |
| string / int / float / bool / array | `metin` / `tam_sayı` / `ondalık` / `mantıksal` / `tam_sayı[]` |

```
fonksiyon topla(sayı1, sayı2) {
    tam_sayı sonuç = sayı1 + sayı2
    dön sonuç
}

tam_sayı a = 15
tam_sayı b = 27
yazdır("Toplam: " + topla(a, b))

için (tam_sayı i = 1; i <= 5; i++) {
    yazdır("Sayı: " + i)
}
```

Source files use the `.ck` extension.

Operators: `+ - * / %`, `== != < > <= >=`, `= += -= *= /= %=`, `++ --`, array literals `[1, 2]` and indexing `d[0]`. `+` joins text when either side is text. `/` is real division (`7 / 2` is `3.5`).

Built-in functions: `yazdır` (print), `oku` (read input), `uzunluk` (length), `ekle` / `çıkar` (array push / pop), `tipBul` (type of a value), `metne`, `sayıya`, `tam_sayıya` (conversions), `karekök`, `mutlak`, `yuvarla`, `üs`, `rastgele`.

## Interpreter

`alipp.js` runs programs in three stages:

1. **Tokenizer**: Unicode identifiers (`sonuç`, `sıcaklık`), numbers, strings with escapes, `//` and `/* */` comments.
2. **Parser**: recursive descent into an AST, following the grammar in the project report. Semicolons are optional.
3. **Tree-walking evaluator**: lexical scopes, closures, recursion, functions callable before their definition.

Type checking happens at runtime on declared variables: `tam_sayı x = "a"` or `tam_sayı x = 7 / 2` is an error, and so is assigning a value of the wrong type later. Errors are reported in Turkish with the line number, and the IDE jumps to that line, for example:

```
Çalışma zamanı hatası (satır 3): İndeks sınır dışında: 5 (uzunluk 2)
Sözdizimi hatası (satır 2): ")" bekleniyordu, "{" bulundu
```

Infinite loops and runaway recursion are stopped with an error instead of freezing the IDE. The Problems panel shows syntax errors with their line (after a run, or with its refresh button), and the debug panel shows the values of global variables after a run.

## IDE features

- Run programs (`Ctrl+R`) with real output, errors and run time
- Editor with ali++ syntax highlighting, line numbers, tabs and autocomplete
- File explorer with sample project (`merhaba.ck`, `faktöriyel.ck`, `hava_hesap.ck`)
- Output, debug (variables, call list), problems and docs panels
- Syntax checking in the Problems panel, code formatting, search and replace
- Built-in terminal with simple commands (`yardım` for help)
- Git, extensions and breakpoint/step controls (UI mock-ups, not functional yet)
- Dark and light themes

## Running

Requirements: [Node.js](https://nodejs.org/).

```bash
npm install
npm start          # opens the IDE in an Electron window
npm test           # runs the interpreter tests (Node 18+)
npm run build      # builds a Windows installer into dist/
```

The IDE can also be opened directly in a browser: open `chacha-code-ide.html`.

The interpreter also works on its own in Node:

```js
const AliPP = require('./alipp.js');
AliPP.run('yazdır("Merhaba, " + "Dünya")');   // Merhaba, Dünya
```

## Note

The user interface and the language keywords are in Turkish.

## License

MIT
