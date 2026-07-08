# 🎯 Planer

Prosta aplikacja desktopowa na Windows, która pokazuje **jedno, edytowalne zadanie** — odpowiedź na pytanie *„nad czym teraz pracuję?"*. Uruchamia się ze startem systemu i utrwala wpis między sesjami.

## Podgląd

```
┌──────────────────────────────────┐
│  Nad czym pracuję?               │
│  ┌────────────────────────────┐  │
│  │ Implementacja panelu      │  │
│  │ logowania w aplikacji…    │  │
│  │                           │  │
│  └────────────────────────────┘  │
│  ☑ Uruchamiaj z systemem   Zapisz│
└──────────────────────────────────┘
```

## Funkcje

- **Jeden edytowalny wpis** — Twoje aktualne zadanie.
- **Autostart** — uruchamia się automatycznie przy logowaniu do Windows.
- **Automatyczny zapis** — podczas pisania (po ~0,8 s bezczynności), przez `Ctrl+S` oraz przy opuszczeniu pola.
- **Ciemny, minimalistyczny interfejs** po polsku.
- **Bezpieczeństwo** — `contextIsolation: true`, `nodeIntegration: false`; dostęp do dysku i rejestru tylko w procesie głównym.
- **Persistencja** — wpis trzymany w pliku `entry.json` w katalogu użytkownika.

## Wymagania

- **Użytkownik końcowy:** Windows 10/11 (x64).
- **Deweloper:** [Node.js](https://nodejs.org) 18+ (lub najnowszy LTS) oraz npm.

## Instalacja (użytkownik końcowy)

1. Uruchom instalator **`Planer Setup 1.0.0.exe`**.
2. Jeśli pojawi się SmartScreen → *Więcej informacji* → *Uruchom mimo to* (aplikacja nie jest podpisana płatnym certyfikatem).
3. Wybierz folder instalacji (domyślnie `C:\Users\<Ty>\AppData\Local\Programs\Planer\`) i zakończ kreator.
4. Po pierwszym uruchomieniu aplikacja **automatycznie ustawi autostart** i pojawi się w *Menedżer zadań → Autostart*.

## Użytkowanie

| Akcja | Jak |
|---|---|
| **Uruchom** | Menu Start → *Planer*, skrót na pulpicie lub `Planer.exe`. |
| **Zamknij** | Zamknij okno (✕). Aplikacja nie ma ikony w zasobniku (tray). |
| **Autostart włącz/wyłącz** | Checkbox *„Uruchamiaj z systemem"* w oknie, lub *Menedżer zadań → Autostart*. |
| **Odinstaluj** | *Ustawienia → Aplikacje → Planer → Odinstaluj*. |

Dane wpisu przechowywane są w: `%APPDATA%\Planer\entry.json`.

## Dla dewelopera

```bash
npm install      # instalacja zależności (electron, electron-builder)
npm start        # uruchomienie w trybie deweloperskim
npm run dist     # budowa instalatora Windows (NSIS) → folder dist/
```

Po `npm run dist` instalator znajdziesz w `dist/Planer Setup 1.0.0.exe`.

### Struktura projektu

```
planner/
├── package.json          # konfiguracja, skrypty, blok build (electron-builder)
├── src/
│   ├── main.js           # proces główny: okno, IPC, fs, autostart
│   ├── preload.js        # contextBridge (window.api)
│   └── renderer/
│       ├── index.html    # UI + Content-Security-Policy
│       ├── renderer.js   # wczytywanie/zapis, autosave, skróty
│       └── styles.css    # ciemny, minimalistyczny styl
└── dist/                 # wynik buildu (gitignored)
```

### Jak to działa

- **Autostart** — natywne `app.setLoginItemSettings({ openAtLogin })`. Wpis trafia do klucza rejestru `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` i jest widoczny w *Menedżer zadań → Autostart*. Włączany domyślnie przy pierwszym uruchomieniu; można go przełączać checkboxem w UI.
- **Persistencja** — wpis zapisywany atomowo (plik tymczasowy + rename) w `app.getPath('userData')/entry.json`.
- **Bezpieczeństwo** — renderer nie ma bezpośredniego dostępu do Node.js; komunikuje się z procesem głównym wyłącznie przez `contextBridge`.

## Stack technologiczny

[Electron](https://www.electronjs.org/) · JavaScript (vanilla) · [electron-builder](https://www.electron.build/) (NSIS)

## Licencja

MIT
