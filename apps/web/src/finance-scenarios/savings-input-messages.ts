export const sim = {
  open: 'Hämta från sparplaner',
  title: 'Välj sparplaner',
  month: 'Sparmånad',
  monthHint: 'ÅÅÅÅ-MM. Välj vilken månads planerade sparande du vill använda.',
  showMonth: 'Visa sparmånad',
  invalidMonth: 'Ange en giltig månad som ÅÅÅÅ-MM mellan 1900-01 och 2200-12.',
  intro:
    'Välj sparplaner från den här arbetsytan i kalkylens valuta. Beloppet kopieras en gång och ersätter månadssparandet.',
  constant:
    'Samma månadsbelopp används under hela kalkylperioden, även om en vald sparplan har ett slutdatum. Dina sparplaner och saldon ändras inte.',
  persistence:
    'Källkopplingen sparas inte med jämförelsen. Bara kalkylens antaganden sparas; framtida ändringar i sparplanerna uppdaterar inte kalkylen.',
  apply: 'Använd månadssparandet',
  cancel: 'Avbryt hämtning',
  retry: 'Försök igen',
  loading: 'Hämtar sparplaner…',
  checking: 'Kontrollerar underlaget…',
  failed:
    'Det gick inte att läsa sparplanerna. Kalkylen är oförändrad. Försök igen.',
  changed:
    'Underlaget har ändrats. Granska urvalet och beloppet och bekräfta igen.',
  limit:
    'Det valda månadssparandet är för stort för kalkylen. Välj färre sparplaner eller justera beloppen i planeringen.',
  invalid: 'Urvalet kan inte användas. Hämta underlaget igen.',
  empty:
    'Det finns inga sparplaner i den här arbetsytan. Skapa en under Sparande och utgifter.',
  choose: 'Markera minst en tillgänglig sparplan.',
  total: 'Nytt månadssparande',
  current: 'Nuvarande månadssparande',
  source: 'Kopierat underlag',
  applied:
    'Månadssparandet är ifyllt. Beräkna igen för att se resultatet. Ändringen är inte sparad.',
  period: (month: string, currency: string, timeZone: string) =>
    'Underlag för ' + month + ' · ' + currency + ' · ' + timeZone,
  sourcePeriod: (month: string) =>
    'Engångskopia av planerat sparande för ' + month + '.',
  range: (start: string, end: string | null) =>
    'Från ' + start + (end ? ' till ' + end : ' utan slutmånad'),
  exclusions: {
    archived: 'Arkiverad',
    paused: 'Pausad',
    currency: 'Annan valuta',
    future: 'Har inte börjat den här månaden',
    ended: 'Har avslutats före den här månaden',
  },
};
