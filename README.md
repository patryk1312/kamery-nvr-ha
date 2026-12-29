# Kamery NVR dla Home Assistant

Integracja pokazuje w Home Assistant kamery z rejestratora Kamery NVR: obraz na żywo, zdarzenia i nagrania.
Wymaga działającego rejestratora w sieci lokalnej.

## Instalacja przez HACS

1. HACS, menu z trzema kropkami, „Niestandardowe repozytoria”.
2. Wklej `https://github.com/patryk1312/kamery-nvr-ha`, typ „Integracja”, i dodaj.
3. Znajdź „Kamery NVR”, wybierz „Pobierz” i uruchom Home Assistant ponownie.
4. Ustawienia, Urządzenia i usługi, „Dodaj integrację”, „Kamery NVR”. Podaj adres rejestratora i klucz.

Klucz tworzysz w panelu rejestratora: Ustawienia, Home Assistant. Nie wklejaj go nigdzie publicznie.

## Co daje

- pulpit z kamerami, paskiem zdarzeń i cofaniem obrazu (Ustawienia, Panele, „Dodaj panel”, „Kamery NVR”),
- karty `kamery-nvr-zdarzenia`, `kamery-nvr-kamera` i `kamery-nvr-card`, każda z edytorem,
- czujniki ruchu, osób, pojazdów i zwierząt oraz zdjęcie z ostatniego zdarzenia,
- zdarzenia w „Mediach” i cały panel rejestratora w bocznym menu.

Odtwarzacz `video-rtc.js` pochodzi z projektu go2rtc (MIT), zobacz `LICENSE-go2rtc`.
