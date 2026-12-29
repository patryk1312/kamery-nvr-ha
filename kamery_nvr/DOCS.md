# Kamery NVR

## Uruchomienie

1. W zakładce **Konfiguracja** wpisz adres rejestratora, np. `http://192.168.1.10:8088`.
2. Żeby nie wpisywać hasła, wklej też klucz. Utworzysz go w panelu rejestratora: Ustawienia, Home Assistant,
   „Pełny dostęp”, „Utwórz klucz”. Pole klucza może być ukryte pod „Pokaż nieużywane opcjonalne opcje konfiguracji”.
3. Zapisz i uruchom aplikację.
4. W zakładce **Informacje** włącz „Pokaż na pasku bocznym”.

Panel widzą tylko administratorzy Home Assistant. Z pełnym kluczem wchodzą bez hasła i mogą zmieniać ustawienia rejestratora.

## Gdy coś nie działa

- **Brak połączenia z rejestratorem**: sprawdź adres i port. HTTP to `8088`, HTTPS to `8443`.
- **Pojawia się logowanie mimo klucza**: klucz jest błędny albo pozwala tylko oglądać. Powód jest w zakładce **Dziennik**.
- Po zmianie konfiguracji uruchom aplikację ponownie.

## English

1. In **Configuration** enter the recorder address, for example `http://192.168.1.10:8088`.
2. To skip the password, paste an access key created in the recorder panel with "Pełny dostęp" (full access).
3. Save, start the app and turn on "Show in sidebar".

Only Home Assistant administrators see the panel. With a full key they can also change recorder settings.
