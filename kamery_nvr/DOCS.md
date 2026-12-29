# Kamery NVR

## Uruchomienie

1. W zakładce **Konfiguracja** wpisz adres rejestratora, np. `http://192.168.1.10:8088`.
2. Żeby nie wpisywać hasła, wklej też klucz. Utworzysz go w panelu rejestratora: Ustawienia, Home Assistant,
   „Pełny dostęp”, „Utwórz klucz”. Pole klucza może być ukryte pod „Pokaż nieużywane opcjonalne opcje konfiguracji”.
3. Zapisz i uruchom aplikację.
4. W zakładce **Informacje** włącz „Pokaż na pasku bocznym”.

Panel widzą tylko administratorzy Home Assistant. Z pełnym kluczem wchodzą bez hasła i mogą zmieniać ustawienia rejestratora.

## Czujniki i karty na pulpit

Aplikacja wgrywa też integrację do `custom_components/kamery_nvr` i aktualizuje ją razem z sobą. Innych plików Home Assistant nie zmienia.

1. Po instalacji albo aktualizacji aplikacji uruchom Home Assistant ponownie.
2. Otwórz Ustawienia → Urządzenia i usługi. W „Wykryte” przy **Kamery NVR** naciśnij **Utwórz**. Bez klucza w konfiguracji aplikacji trzeba go tu wkleić.

Wyłączysz to w **Konfiguracji** opcją „Integracja z czujnikami i kartami”.

## Gdy coś nie działa

- **Brak połączenia z rejestratorem**: sprawdź adres i port. HTTP to `8088`, HTTPS to `8443`.
- **Pojawia się logowanie mimo klucza**: klucz jest błędny albo pozwala tylko oglądać. Powód jest w zakładce **Dziennik**.
- Po zmianie konfiguracji uruchom aplikację ponownie.

## English

1. In **Configuration** enter the recorder address, for example `http://192.168.1.10:8088`.
2. To skip the password, paste an access key created in the recorder panel with "Pełny dostęp" (full access).
3. Save, start the app and turn on "Show in sidebar".

4. For sensors and dashboard cards restart Home Assistant, then add the discovered **Kamery NVR** in Devices & services.

Only Home Assistant administrators see the panel. With a full key they can also change recorder settings.
