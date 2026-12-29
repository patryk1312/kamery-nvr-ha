# Kamery NVR

![Wersja](https://img.shields.io/github/v/release/patryk1312/kamery-nvr-ha?label=wersja&color=d11f45) ![Home Assistant](https://img.shields.io/badge/Home%20Assistant-integracja-41BDF5) ![Licencja](https://img.shields.io/badge/licencja-w%C5%82asno%C5%9Bciowa%2C%20p%C5%82atna-critical)

**[Polski](#polski) | [English](#english)**

> [!IMPORTANT]
> **Wszelkie prawa zastrzeżone.** To nie jest projekt open source. Instalowanie i używanie, także prywatne, wymaga płatnej licencji i pisemnej zgody właściciela. Szczegóły: [LICENSE](LICENSE).
>
> **All rights reserved.** This is not open source. Installing or using it, even privately, requires a paid licence and the owner's written consent. See [LICENSE](LICENSE).

## Polski

Integracja łączy Home Assistant z rejestratorem Kamery NVR w sieci lokalnej. Obraz, zdarzenia i nagrania są w jednym miejscu, a zmiany stanu przychodzą od razu, bez odpytywania.

### Co daje

| Funkcja | Opis |
|---|---|
| Gotowy pulpit | pasek zdarzeń, główne kamery i widok wszystkich kamer |
| Podgląd na żywo | wszystkie kamery jednym połączeniem, z cofaniem, pauzą, zdjęciem i pełnym ekranem |
| Zdarzenia | ludzie, pojazdy i zwierzęta, ze zdjęciem lub krótkim filmem |
| Czujniki | ruch, osoba, pojazd, zwierzę, ostatnie auto, przekroczenie linii |
| Media | zdarzenia do przeglądania w „Mediach” Home Assistant |
| Panel | cały panel rejestratora w bocznym menu |

### Wymagania

- działający rejestrator Kamery NVR (nie jest częścią tego repozytorium),
- Home Assistant z HACS,
- klucz dostępu z panelu rejestratora.

### Instalacja dla osób z licencją

1. HACS, menu z trzema kropkami, „Niestandardowe repozytoria”.
2. Dodaj `https://github.com/patryk1312/kamery-nvr-ha`, typ „Integracja”.
3. Pobierz „Kamery NVR” i uruchom Home Assistant ponownie.
4. Ustawienia, Urządzenia i usługi, „Dodaj integrację”, „Kamery NVR”. Podaj adres rejestratora i klucz.

Klucza nie publikuj, także w zgłoszeniach.

### Karty

| Karta | Co pokazuje |
|---|---|
| `custom:kamery-nvr-zdarzenia` | ostatnie zdarzenia |
| `custom:kamery-nvr-kamera` | jedną kamerę |
| `custom:kamery-nvr-card` | wszystkie kamery |

### Licencja

Copyright © 2026 patryk1312. Wszelkie prawa zastrzeżone. O płatną licencję zapytasz w zakładce [Issues](https://github.com/patryk1312/kamery-nvr-ha/issues). Wyjątkiem jest odtwarzacz `video-rtc.js` z projektu [go2rtc](https://github.com/AlexxIT/go2rtc), na licencji MIT ([LICENSE-go2rtc](LICENSE-go2rtc)).

## English

This integration connects Home Assistant to a Kamery NVR recorder on the local network. Live view, events and recordings are in one place, and state changes are pushed without polling. The interface is in Polish.

### Features

| Feature | Description |
|---|---|
| Ready-made dashboard | event strip, main cameras and a wall of all cameras |
| Live view | all cameras over one connection, with rewind, pause, snapshot and full screen |
| Events | people, vehicles and animals, with a photo or a short clip |
| Sensors | motion, person, vehicle, animal, last car, line crossing |
| Media | events available in the Home Assistant media browser |
| Panel | the full recorder panel in the sidebar |

### Requirements

- a running Kamery NVR recorder (not part of this repository),
- Home Assistant with HACS,
- an access key from the recorder panel.

### Installation for licence holders

1. HACS, three-dot menu, "Custom repositories".
2. Add `https://github.com/patryk1312/kamery-nvr-ha`, type "Integration".
3. Download "Kamery NVR" and restart Home Assistant.
4. Settings, Devices & services, "Add integration", "Kamery NVR". Enter the recorder address and the key.

Never publish the key, including in issues.

### Licence

Copyright © 2026 patryk1312. All rights reserved. To ask about a paid licence, open an [issue](https://github.com/patryk1312/kamery-nvr-ha/issues). The `video-rtc.js` player comes from [go2rtc](https://github.com/AlexxIT/go2rtc) and is covered by the MIT licence ([LICENSE-go2rtc](LICENSE-go2rtc)).
