# Historia zmian / Changelog

## 1.2.1
- Integracja 1.11.1: kamera na Nest Hubie pojawia się dużo szybciej, bo obraz idzie prosto z rejestratora. Wymaga rejestratora z tej samej aktualizacji. / Integration 1.11.1: cameras appear much faster on a Nest Hub, as the picture comes straight from the recorder. Needs the matching recorder update.

## 1.2.0
- Integracja 1.11.0: kamera na Nest Hubie i telewizorze, obraz na żywo w encjach kamer, restart po aktualizacji jednym przyciskiem w Naprawach. Wymaga rejestratora z tej samej aktualizacji. / Integration 1.11.0: cameras on a Nest Hub or TV, live streams in camera entities, one-click restart in Repairs after an update. Needs the matching recorder update.
- Integracja nie dodaje drugiej pozycji „Kamery” do menu w Home Assistant OS. / The integration no longer adds a second "Kamery" sidebar entry on Home Assistant OS.
- Opcja nocnego restartu po aktualizacji, domyślnie wyłączona. / Optional night restart after an update, off by default.

## 1.1.2
- Integracja 1.10.2: jedna pozycja w menu i pewniejsze wczytywanie kart. / Integration 1.10.2: one menu entry and more reliable card loading.

## 1.1.1
- Integracja 1.10.1: płynniejszy duży podgląd na telefonie i tablecie. / Integration 1.10.1: smoother large view on phones and tablets.

## 1.1.0
- Aplikacja sama wgrywa integrację (czujniki, kamery, karty na pulpit) i podaje jej adres rejestratora. HACS nie jest potrzebny. Zapisuje tylko w `custom_components/kamery_nvr`, można to wyłączyć w Konfiguracji. / The app installs the integration (sensors, cameras, cards) and passes the recorder address to it. HACS is not needed. It writes only to `custom_components/kamery_nvr` and can be turned off in Configuration.

## 1.0.0
- Pierwsze wydanie: panel rejestratora w bocznym pasku. / First release: recorder panel in the sidebar.
