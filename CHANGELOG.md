# Historia zmian / Changelog

## 1.11.1
- Kamera na Nest Hubie pojawia się dużo szybciej, bo obraz idzie prosto z rejestratora. Wymaga rejestratora z tej samej aktualizacji. / Cameras appear much faster on a Nest Hub, as the picture comes straight from the recorder. Needs the matching recorder update.

## 1.11.0
- Akcja „Pokaż kamerę na ekranie” dla Nest Huba, telewizora i innych odtwarzaczy. Obraz sam znika po wybranym czasie i nie przerywa muzyki. / "Show camera on a screen" action for a Nest Hub, TV or another player. The picture closes by itself and does not interrupt music.
- Encje kamer mają obraz na żywo, a nie tylko zdjęcia. / Camera entities provide a live stream, not only stills.
- Po wgraniu nowszej wersji w Naprawach pojawia się przycisk ponownego uruchomienia. / After an update, Repairs offers a restart button.
- Integracja nie dodaje drugiej pozycji „Kamery” do menu w Home Assistant OS. / The integration no longer adds a second "Kamery" sidebar entry on Home Assistant OS.

## 1.10.2
- Jedna pozycja w bocznym menu: „Kamery” chowają się, gdy jest tam aplikacja Kamery NVR. / One sidebar entry: "Kamery" hides when the Kamery NVR app is already there.
- Karty dopisują się do zasobów pulpitu, więc działają też przy zapamiętanej starej stronie. / Cards are added to dashboard resources, so they also load when the browser keeps an old page.

## 1.10.1
- Duży podgląd mniej obciąża telefon i tablet: mały obraz pod spodem odpoczywa, gdy pełny już działa. / The large view is lighter on phones and tablets: the small stream rests while the full one plays.

## 1.10.0
- Integrację może wgrać aplikacja z paska bocznego, bez HACS. Home Assistant sam ją wtedy wykrywa. / The sidebar app can install the integration without HACS, and Home Assistant discovers it.
- Wiersz z przyciskami ma więcej miejsca na nazwę. / More room for the name in rows with buttons.

## 1.9.0
- Wiersz `custom:kamery-nvr-wiersz` do zwykłej karty „encje”: obok stanu bramy ikonka z tym, co widzi kamera, a przy garażu także auto albo przekreślone auto. / A row for the standard entities card: a camera icon beside the gate state, and a car or crossed-out car for the parking place.
- Czujniki miejsc zmieniają ikonę razem ze stanem. / Place sensors change their icon with the state.

## 1.8.0
- Nowa karta „bramy i furtki”: stan bramy lub zamka, a przy ikonie znaczek kamery, która go potwierdza. Gdy kamera widzi co innego niż sterownik, kafelek robi się czerwony. / New gates card: gate or lock state with a camera badge that confirms it. The tile turns red when the camera disagrees with the controller.
- Przyciski otwierania z potwierdzeniem drugim naciśnięciem. / Open and close buttons confirmed with a second press.

## 1.7.0
- Kamera na całym ekranie nie pokazuje już dwóch obrazów naraz. / A full screen camera no longer shows two pictures at once.
- Przycisk „wstecz” telefonu i przeglądarki oraz nowa strzałka: ze zdarzenia na żywo, z kamery na pulpit. / The phone and browser back button, and a new arrow, return from an event to live view and from a camera to the dashboard.
- Nowy wygląd dużego okna: zdarzenia obok obrazu, na telefonie pod nim, a przyciski same znikają. / New large view: events beside the picture, or below it on a phone, and controls that hide on their own.
- Kliknięcie obrazu na karcie kamery otwiera duże okno. / Clicking the picture on a camera card opens the large view.

## 1.6.1
- Opis po polsku i angielsku oraz licencja. / Polish and English description, licence.
- Formularz nie podpowiada adresu rejestratora. / The form no longer suggests a recorder address.

## 1.6.0
- Pierwsze wydanie w tym repozytorium. / First release in this repository.
