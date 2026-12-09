import { authLabels } from '../authLabels'

/** Copy of the page opened from account emails, as in the approved mock (design lab email-v2, 9.12.2026). */
export const emailActionLabels = {
  pageTitle: 'Link z wiadomości',
  goToApp: 'Przejdź do aplikacji',
  signIn: authLabels.login,
  goToLogin: 'Przejdź do logowania',
  sendNewLink: 'Wyślij nowy link',
  retry: 'Spróbuj ponownie',
  newPassword: 'Nowe hasło',
  savePassword: 'Zapisz nowe hasło',
  showPassword: 'Pokaż',
  hidePassword: 'Ukryj',
  showPasswordLabel: 'Pokaż hasło',
  hidePasswordLabel: 'Ukryj hasło',
  passwordRule: 'Co najmniej 8 znaków',
  passwordRuleMet: 'spełnione',
  screens: {
    checking: { badge: 'Sprawdzanie', eyebrow: 'Link z wiadomości', title: 'Sprawdzamy link…', description: 'To zajmie tylko chwilę.' },
    verified: {
      badge: 'Adres potwierdzony', eyebrow: 'Konto aktywne', title: 'Konto gotowe do treningu.',
      description: (email: string) => ({ before: 'Adres ', email, after: ' jest potwierdzony. Możesz układać plany i prowadzić rundy stoperem.' }),
      descriptionWithoutEmail: 'Adres e-mail jest potwierdzony. Możesz układać plany i prowadzić rundy stoperem.',
      elsewhere: 'Konto zakładane w innej karcie lub na innym urządzeniu? Wróć tam — aplikacja sama wykryje potwierdzenie.',
    },
    expired: {
      badge: 'Link nieaktywny', eyebrow: 'Potwierdzenie adresu', title: 'Ten link już nie działa.',
      description: 'Link wygasł albo został już użyty. Wyślij nowy — przyjdzie na ten sam adres.',
      descriptionSignedOut: 'Link wygasł albo został już użyty. Zaloguj się, a aplikacja pozwoli wysłać nowy.',
    },
    reset: { badge: 'Nowe hasło', eyebrow: 'Reset hasła', title: 'Ustaw nowe hasło.', description: (email: string) => ({ before: 'Dla konta ', email, after: '.' }) },
    resetDone: { badge: 'Hasło zmienione', eyebrow: 'Reset hasła', title: 'Hasło zmienione.', description: 'Zaloguj się nowym hasłem — adres e-mail wpiszemy za Ciebie.' },
    resetExpired: {
      badge: 'Link nieaktywny', eyebrow: 'Reset hasła', title: 'Link do zmiany hasła wygasł.',
      description: 'Taki link działa przez ograniczony czas i tylko raz. Poproś o nowy.',
    },
    offline: { badge: 'Brak połączenia', eyebrow: 'Link z wiadomości', title: 'Brak połączenia.', description: 'Link nadal jest ważny. Połącz się z internetem i spróbuj ponownie.' },
    failed: { badge: 'Błąd', eyebrow: 'Link z wiadomości', title: 'Nie udało się sprawdzić linku.', description: 'Spróbuj ponownie za chwilę. Jeśli to nie pomoże, poproś o nowy link.' },
    unsupported: { badge: 'Nieznany link', eyebrow: 'Link z wiadomości', title: 'Nie rozpoznajemy tego linku.', description: 'Ten adres nie pochodzi z wiadomości o potwierdzeniu adresu ani o resecie hasła.' },
  },
} as const
