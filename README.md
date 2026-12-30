# Kamery NVR

![Wersja](https://img.shields.io/github/v/release/patryk1312/kamery-nvr-ha?label=wersja&color=d11f45) ![Home Assistant](https://img.shields.io/badge/Home%20Assistant-integracja-41BDF5) ![Licencja](https://img.shields.io/badge/licencja-w%C5%82asno%C5%9Bciowa%2C%20p%C5%82atna-critical)

**[Polski](#polski) | [English](#english)**

> [!IMPORTANT]
> **Wszelkie prawa zastrzeżone.** To nie jest projekt open source. Instalowanie i używanie, także prywatne, wymaga płatnej licencji i pisemnej zgody właściciela. Szczegóły: [LICENSE](LICENSE).
>
> **All rights reserved.** This is not open source. Installing or using it, even privately, requires a paid licence and the owner's written consent. See [LICENSE](LICENSE).

## Polski

Repozytorium zawiera **aplikację**, która dodaje panel kamer do bocznego paska, oraz **integrację** z kartami i czujnikami. Każda działa osobno.

Integracja łączy Home Assistant z rejestratorem Kamery NVR w sieci lokalnej. Obraz, zdarzenia i nagrania są w jednym miejscu, a zmiany stanu przychodzą od razu, bez odpytywania.

### Co daje

| Funkcja | Opis |
|---|---|
| Gotowy pulpit | pasek zdarzeń, główne kamery i widok wszystkich kamer |
| Podgląd na żywo | wszystkie kamery jednym połączeniem, z cofaniem, pauzą, zdjęciem i pełnym ekranem |
| Zdarzenia | ludzie, pojazdy i zwierzęta, ze zdjęciem lub krótkim filmem |
| Czujniki | ruch, osoba, pojazd, zwierzę, ostatnie auto, przekroczenie linii |
| Ekran | kamera na Nest Hubie lub telewizorze: akcja `kamery_nvr.show` |
| Media | zdarzenia do przeglądania w „Mediach” Home Assistant |
| Panel | cały panel rejestratora w bocznym menu |

### Wymagania

- działający rejestrator Kamery NVR (nie jest częścią tego repozytorium),
- Home Assistant OS (aplikacja) lub Home Assistant z HACS (integracja),
- klucz dostępu z panelu rejestratora.

### Aplikacja w pasku bocznym (dla osób z licencją)

Wymaga Home Assistant OS, bo tylko tam są aplikacje.

1. Ustawienia, Aplikacje, sklep, menu z trzema kropkami, „Repozytoria”. Dodaj `https://github.com/patryk1312/kamery-nvr-ha`.
2. Otwórz „Kamery NVR” i kliknij „Zainstaluj”.
3. W „Konfiguracji” wpisz adres rejestratora i, żeby wchodzić bez hasła, klucz z pełnym dostępem.
4. Uruchom aplikację i włącz „Pokaż na pasku bocznym”.
5. Aplikacja wgra też integrację z kartami i czujnikami. Uruchom Home Assistant ponownie, a potem w Ustawienia, Urządzenia i usługi, „Wykryte” przy „Kamery NVR” kliknij „Utwórz”.

### Integracja z kartami i czujnikami przez HACS, bez aplikacji (dla osób z licencją)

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
| `custom:kamery-nvr-bramy` | bramy i furtki: stan, znaczek kamery, która go potwierdza, przyciski |
| `custom:kamery-nvr-wiersz` | wiersz do zwykłej karty „encje”: stan i ikonka z kamery |

### Licencja

Copyright © 2026 patryk1312. Wszelkie prawa zastrzeżone. O płatną licencję zapytasz w zakładce [Issues](https://github.com/patryk1312/kamery-nvr-ha/issues). Wyjątkiem jest odtwarzacz `video-rtc.js` z projektu [go2rtc](https://github.com/AlexxIT/go2rtc), na licencji MIT ([LICENSE-go2rtc](LICENSE-go2rtc)).

## English

The repository contains an **app** that adds the camera panel to the sidebar and an **integration** with cards and sensors. Each works on its own.

The integration connects Home Assistant to a Kamery NVR recorder on the local network. Live view, events and recordings are in one place, and state changes are pushed without polling. The interface is in Polish.

### Features

| Feature | Description |
|---|---|
| Ready-made dashboard | event strip, main cameras and a wall of all cameras |
| Live view | all cameras over one connection, with rewind, pause, snapshot and full screen |
| Events | people, vehicles and animals, with a photo or a short clip |
| Sensors | motion, person, vehicle, animal, last car, line crossing |
| Screen | a camera on a Nest Hub or TV: the `kamery_nvr.show` action |
| Media | events available in the Home Assistant media browser |
| Panel | the full recorder panel in the sidebar |

### Requirements

- a running Kamery NVR recorder (not part of this repository),
- Home Assistant OS (app) or Home Assistant with HACS (integration),
- an access key from the recorder panel.

### Sidebar app (for licence holders)

Requires Home Assistant OS, as apps are only available there.

1. Settings, Apps, store, three-dot menu, "Repositories". Add `https://github.com/patryk1312/kamery-nvr-ha`.
2. Open "Kamery NVR" and select "Install".
3. In "Configuration" enter the recorder address and, to skip the password, a full access key.
4. Start the app and turn on "Show in sidebar".
5. The app also installs the integration with cards and sensors. Restart Home Assistant, then add the discovered "Kamery NVR" in Settings, Devices & services.

### Integration with cards and sensors through HACS, without the app (for licence holders)

1. HACS, three-dot menu, "Custom repositories".
2. Add `https://github.com/patryk1312/kamery-nvr-ha`, type "Integration".
3. Download "Kamery NVR" and restart Home Assistant.
4. Settings, Devices & services, "Add integration", "Kamery NVR". Enter the recorder address and the key.

Never publish the key, including in issues.

### Licence

Copyright © 2026 patryk1312. All rights reserved. To ask about a paid licence, open an [issue](https://github.com/patryk1312/kamery-nvr-ha/issues). The `video-rtc.js` player comes from [go2rtc](https://github.com/AlexxIT/go2rtc) and is covered by the MIT licence ([LICENSE-go2rtc](LICENSE-go2rtc)).
