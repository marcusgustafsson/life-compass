export const pm = {
  title: 'Sparande och utgifter',
  intro:
    'Ge dina planer plats i ekonomin. Här samlar du månadssparande och kommande utgifter, för dig själv eller tillsammans.',
  planningOnly:
    'Planering, inte transaktioner. Belopp och status ändrar inte dina saldon, din sparade historik eller framstegen i dina mål.',
  back: 'Till ekonomin',
  goals: 'Öppna ekonomiska mål',
  month: 'Visa månad',
  monthHint:
    'Välj en månad eller skriv ÅÅÅÅ-MM. Sammanställningen uppdateras när en giltig månad är vald.',
  monthInvalid:
    'Ange en giltig månad mellan 1900-01 och 2200-12, i formatet ÅÅÅÅ-MM.',
  refresh: 'Uppdatera planering',
  savings: 'Sparplaner',
  expenses: 'Utgifter',
  newSavings: 'Ny sparplan',
  newExpense: 'Ny utgift',
  edit: 'Redigera',
  name: 'Namn',
  amount: 'Belopp',
  currency: 'Valuta',
  note: 'Anteckning',
  start: 'Från månad',
  end: 'Till månad',
  endHint: 'Lämna tomt för ett löpande sparande. Båda månaderna ingår.',
  date: 'Datum',
  amountHint:
    'Ange noll eller ett positivt belopp med högst två decimaler. Komma eller punkt går bra.',
  currencyHint:
    'Valutan är låst. Skapa en ny plan om du vill använda en annan valuta.',
  save: 'Spara planering',
  close: 'Stäng formuläret',
  saving: 'Sparar…',
  saved: 'Planeringen är sparad.',
  pause: 'Pausa',
  resume: 'Återuppta',
  complete: 'Markera klar',
  reopen: 'Markera öppen',
  paused: 'Pausad',
  completed: 'Klar',
  active: 'Aktiv',
  open: 'Öppen',
  archive: 'Arkivera',
  restore: 'Återställ',
  showArchive: 'Visa arkiverade',
  hideArchive: 'Dölj arkiverade',
  older: 'Äldre poster',
  newer: 'Nyare poster',
  archiveTitle: (name: string) => 'Arkiv – ' + name,
  emptySavings: 'Vad vill du lägga undan till? Lägg till din första sparplan.',
  emptyExpenses: 'Inga utgifter är planerade ännu.',
  emptyArchive: 'Det finns inga arkiverade poster att visa.',
  monthlySavings: 'Månadens sparande',
  plannedExpenses: 'Månadens öppna utgifter',
  overdueExpenses: 'Förfallna före idag',
  overdue: 'Förfallna utgifter',
  noOverdue: 'Inga öppna utgifter har passerat sitt datum.',
  overdueHint: (today: string) =>
    'Öppna utgifter före ' +
    today +
    ', oavsett vald månad. De kan också ingå i en tidigare månads summa; summera inte de två beloppen.',
  allRecords:
    'Alla oarkiverade planer visas nedan. Sammanställningen ovan avser vald månad.',
  ongoing: 'Tills vidare',
  perMonth: 'per månad',
  total: (currency: string) => 'Planering ' + currency,
  failed: 'Det gick inte att spara. Försök igen.',
  conflict:
    'Uppgifterna har ändrats. Ditt utkast är kvar. Läs in senaste versionen för att fortsätta.',
  reload: 'Läs in senaste versionen',
  invalid:
    'Kontrollera namn, belopp och datum. Slutmånaden får inte vara före startmånaden.',
  limit:
    'Du kan ha högst 100 oarkiverade poster av varje sort, även pausade och klara. Arkivera en innan du skapar eller återställer fler.',
  uncertain:
    'Planen kan redan vara sparad. Försök spara samma uppgifter igen för att få besked. Fälten behålls tills försöket är avgjort eller du stänger formuläret.',
  noLongerEditable: 'Posten är arkiverad. Du kan återställa den i arkivet.',
} as const;
