# ADR 0024 — Ustawienia aplikacji na koncie

Status: zaakceptowane, 13 grudnia 2026.

Motyw, długość przygotowania, sygnały końca rundy i przerwy oraz domyślną dyscyplinę synchronizujemy między urządzeniami. Jeden dokument `users/{uid}/settings/app` działa również na koncie bez dokumentu profilu i zgód. Wersja 1 używa liczb całkowitych w sekundach, a wartość `null` wyłącza sygnał lub oznacza brak domyślnej dyscypliny. Reguły zezwalają na dostęp zweryfikowanemu właścicielowi. Dokument należy do eksportu JSON i usuwania konta.

Nasłuch Firestore jest wspólny dla sesji. Pusta migawka z pamięci podręcznej nie uruchamia automatycznej migracji. Jeśli serwer potwierdzi brak dokumentu, pierwsze urządzenie zapisuje poprawne ustawienia zastane w `localStorage`, uzupełniając braki domyślnymi wartościami. Automatyczny import to transakcja serwerowa poza kolejką jawnych edycji, więc sam import nie wywołuje ostrzeżenia przy wylogowaniu. Stare liczby zapisane jako tekst są konwertowane przy tym odczycie. Pierwsze utworzenie na serwerze wygrywa. Inicjalizacja zapisuje równe `createdAt` i `updatedAt`, a reguły aktualizacji wymagają zachowania `createdAt` i czasu edycji różnego od czasu utworzenia. Dlatego spóźniona próba inicjalizacji zostaje odrzucona bez komunikatu dla sportowca.

Po zmianie ustawienia nasłuch od razu pokazuje wynik lokalnego zapisu, a Firestore wysyła go po odzyskaniu połączenia. Każda edycja aktualizuje tylko zmienione pola. Gdy urządzenie nie zna dokumentu, pierwsza edycja kolejkuje próbę utworzenia i osobny zapis zmienionych pól, który może dojść do skutku również po odrzuceniu próby utworzenia. Brak możliwości odczytu pozostawia aplikację na wartościach z urządzenia. Jedynie motyw jest zapisywany także do `localStorage`, bo ekran logowania i pierwszy render korzystają z odczytu przed uruchomieniem Reacta. Animacja powitalna nadal ma własny znacznik na urządzeniu.

Domyślna dyscyplina podpowiada wybór w nowym planie, ręcznym wpisie i szybkim stoperze. Danymi wyjściowymi edycji pozostają zapisane wartości, a ręczny wpis otwarty z zajęć zachowuje dyscyplinę z planu tygodnia.
