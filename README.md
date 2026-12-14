# Chacha Code — ali++ IDE

**Chacha Code** is a desktop IDE prototype for **ali++**, a small programming language with Turkish keywords. It was built as a university programming languages course project. The goal is to let Turkish-speaking beginners learn programming logic without the extra load of English keywords.

![Chacha Code screenshot](docs/screenshot.png)

The whole IDE is a single HTML file (`chacha-code-ide.html`) wrapped in an [Electron](https://www.electronjs.org/) window.

## The ali++ language

| Concept | ali++ |
|---|---|
| if / else | `eğer` / `değilse` |
| while / for | `iken` / `için` |
| function / return | `fonksiyon` / `dön` |
| print | `yazdır` |
| true / false | `doğru` / `yanlış` |
| and / or / not | `ve` / `veya` / `değil` |
| string / int / float / bool | `metin` / `tam_sayı` / `ondalık` / `mantıksal` |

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

## IDE features

- Editor with ali++ syntax highlighting, line numbers, tabs and autocomplete
- File explorer with sample project (`merhaba.ck`, `faktöriyel.ck`, `hava_hesap.ck`)
- Output, debug (variables, watch, breakpoints), problems and docs panels
- Linter, code formatting, search and replace
- Built-in terminal with simple commands (`yardım` for help)
- Git and extensions panels (UI mock-ups)
- Dark and light themes

## Project status

This is a **UI prototype**. The run button currently uses a simplified interpreter that only evaluates `yazdır(...)` calls with string literals. It does not yet evaluate variables, function calls, conditions or loops, so the output of the sample programs is not the real program output. The compile steps shown in the output panel are illustrative. The git, debug and extensions panels are simulated. A real tokenizer, parser and tree-walking interpreter based on the language grammar is the next step.

## Running

Requirements: [Node.js](https://nodejs.org/).

```bash
npm install
npm start          # opens the IDE in an Electron window
npm run build      # builds a Windows installer into dist/
```

The IDE can also be opened directly in a browser: open `chacha-code-ide.html`.

## Note

The user interface and the language keywords are in Turkish.

## License

MIT
