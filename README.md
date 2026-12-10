# Wirtualny instrument sterowany gestami dłoni

Aplikacja internetowa, na której można grać za pomocą gestów dłoni rozpoznawanych z kamery laptopa. Działa lokalnie w przeglądarce, bez serwera i bez dodatkowych kontrolerów. System śledzi dłoń, rozpoznaje gest, zamienia go na dźwięk, a ruch dłoni pozwala modyfikować brzmienie.

## Funkcje

- **Śledzenie dłoni** w czasie rzeczywistym: 21 punktów charakterystycznych (MediaPipe Hand Landmarker), obsługa jednej dłoni.
- **Normalizacja danych**: wynik nie zależy od położenia dłoni w kadrze ani od jej odległości od kamery.
- **Dwa klasyfikatory gestów** do porównania:
  - reguły geometryczne (które palce są wyprostowane),
  - własny model uczenia maszynowego (TensorFlow.js).
- **Stan „brak gestu”** (pięść, luźna dłoń) oraz stabilizacja gestu w kilku kolejnych klatkach, żeby ograniczyć przypadkowe dźwięki.
- **Generowanie dźwięku** (Tone.js / Web Audio API): każdy gest gra własną nutę lub akord, dźwięk trwa, dopóki gest jest trzymany.
- **Sterowanie ruchem dłoni**: wysokość dłoni steruje filtrem, położenie poziome przestrojeniem (pitch bend), odległość od kamery głośnością.
- **Narzędzie do zbierania danych**: nagrywanie i etykietowanie próbek gestów, podział train / val / test po nagraniach, eksport i import zbioru.
- **Trening i ewaluacja w przeglądarce**: dokładność, macierz pomyłek, precision / recall / F1 oraz porównanie z klasyfikatorem regułowym.

## Technologie

React, TypeScript, Vite, MediaPipe Tasks Vision, TensorFlow.js, Tone.js, IndexedDB (biblioteka `idb`).

## Uruchomienie

Wymagania: Node.js 18+ oraz kamera w komputerze.

```bash
npm install
npm run dev
```

Otwórz adres z terminala (zwykle `http://localhost:5173`) i zezwól na dostęp do kamery. Przeglądarka wymaga też kliknięcia przed pierwszym dźwiękiem: wejdź w zakładkę **Dźwięk** i kliknij **Włącz dźwięk**.

## Jak grać

| Gest | Dźwięk |
|---|---|
| Jeden palec | C4 |
| Dwa palce | D4 |
| Trzy palce | E4 |
| Cztery palce | F4 |
| Otwarta dłoń | G4 |
| Kciuk | A4 |
| Mały palec | B4 |
| Shaka (kciuk + mały) | akord C-dur |
| Rock (wskazujący + mały) | akord G-dur |
| Pięść / brak dłoni | cisza |

W gestach liczbowych (1–4) kciuk liczy się jako palec, np. kciuk + wskazujący + środkowy to trzy palce.

Mapowanie gestów na dźwięki zmienisz w `src/audio/instrument.ts` (`GESTURE_NOTES`).

## Zbieranie danych i trening modelu

1. Zakładka **Zbieranie danych**: wybierz gest, kliknij „Nagraj”, trzymaj gest 4 s. Zbierz min. 8–10 nagrań na gest w różnych warunkach (odległość, obrót dłoni, lewa/prawa ręka, wnętrze/grzbiet dłoni).
2. „Eksportuj dataset.json” zapisuje zbiór do pliku (kopia: `ml/data/dataset.json`).
3. Zakładka **Trening i ewaluacja**: „Trenuj model” trenuje sieć w przeglądarce i pokazuje wyniki na zbiorze testowym.
4. „Pobierz model” zapisuje pliki modelu. Po wrzuceniu ich do `public/models/` aplikacja ładuje model automatycznie.

Podział na zbiory robiony jest po **nagraniach**, a nie po pojedynczych klatkach, żeby kolejne, prawie identyczne klatki nie trafiły jednocześnie do treningu i testu.

## Struktura repozytorium

```
src/
  App.tsx                 główny interfejs
  components/             HandTracker, DataCollector, Trainer, AudioPanel
  hand-tracking/          konfiguracja MediaPipe
  gestures/               normalizacja, reguły geometryczne, stabilizator
  ml/                     zbiór danych, trening, ewaluacja, klasyfikator
  audio/                  instrument (Tone.js), wyzwalanie dźwięku, ruch dłoni
  storage/                IndexedDB, eksport/import plików
ml/                       dane (ml/data) i notatniki
docs/                     pomiary, wyniki testów, raport
```

## Postęp prac

Każdy etap to milestone w GitHubie (zakładka *Issues → Milestones*) i tag wersji.

| Etap | Zakres | Status |
|---|---|---|
| 1 | Setup projektu | ✅ |
| 2 | Kamera i śledzenie dłoni | ✅ |
| 3 | Normalizacja i gesty regułowe | ✅ |
| 4 | Zbiór danych gestów | ✅ |
| 5 | Klasyfikator ML | 🟡 działa, jakość do poprawy (więcej danych) |
| 6 | Moduł audio | ✅ |
| 7 | Sterowanie parametrami ruchem | ✅ |
| 8 | Nagrywanie i odtwarzanie melodii | ⏳ |
| 9 | Pomiary wydajności i opóźnień | ⏳ |
| 10 | Testy z użytkownikami i dokumentacja | ⏳ |

## Wyniki

_Uzupełnić po etapach 5, 9 i 10:_ dokładność klasyfikatorów (ML vs reguły), macierze pomyłek (`docs/report/`), pomiary opóźnienia gest → dźwięk (`docs/measurements/`).

## Ograniczenia pierwszej wersji

- obsługa jednej dłoni,
- gesty rozpoznawane niezależnie w pojedynczych klatkach (bez gestów dynamicznych),
- jakość modelu ML zależy od ilości i różnorodności zebranych próbek.
