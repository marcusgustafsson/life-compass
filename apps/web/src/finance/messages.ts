export const fm = {
  title: 'Ekonomi',
  intro:
    'Manuella uppgifter för den här ytan. Tillgångar och skulder summeras var för sig i varje valuta.',
  accounts: 'Tillgångar och skulder',
  newAccount: 'Ny post',
  edit: 'Redigera',
  name: 'Namn',
  kind: 'Typ',
  asset: 'Tillgång',
  liability: 'Skuld',
  amount: 'Belopp',
  currency: 'Valuta',
  note: 'Anteckning',
  amountHint:
    'Ange ett positivt belopp eller noll, med högst två decimaler. Komma eller punkt går bra.',
  currencyHint:
    'Valutan är låst för en sparad post. Arkivera och skapa en ny post om valutan behöver ändras.',
  save: 'Spara post',
  close: 'Stäng formuläret',
  archive: 'Arkivera',
  restore: 'Återställ',
  showArchive: 'Visa arkiverade',
  hideArchive: 'Dölj arkiverade',
  archived: 'Arkiverade poster',
  empty:
    'Du har inga aktiva poster. Lägg till de tillgångar och skulder du vill följa.',
  emptyArchive: 'Det finns inga arkiverade poster att visa.',
  olderAccounts: 'Äldre poster',
  newerAccounts: 'Nyare poster',
  refresh: 'Uppdatera ekonomi',
  assets: 'Tillgångar',
  liabilities: 'Skulder',
  net: 'Netto',
  balance: (currency: string) => 'Saldo ' + currency,
  history: 'Sparad historik',
  newSnapshot: 'Spara historik',
  asOf: 'Avser datum',
  asOfHint:
    'Datumet beskriver dina manuella uppgifter. Sparandetid registreras separat.',
  snapshotNote: 'Anteckning till historiken',
  preview: 'Förhandsgranska historik',
  previewTitle: 'Förhandsgranskning',
  previewHint:
    'Det här är uppgifterna som sparas. Senare ändringar skriver inte om historiken.',
  confirm: 'Spara denna historik',
  refreshHistory: 'Uppdatera historik',
  emptyHistory: 'Ingen historik är sparad ännu.',
  details: 'Visa detaljer',
  emptySnapshot: 'Inga aktiva poster ingick vid sparandet.',
  olderHistory: 'Äldre historik',
  newerHistory: 'Nyare historik',
  version: (n: number) => 'Version ' + n,
  recorded: (time: string, name: string) =>
    'Sparad ' + time.replace('T', ' ').replace('Z', ' UTC') + ' av ' + name,
  historyLabel: (day: string, version: number) =>
    'Historik ' + day + ', version ' + version,
  goals: 'Ekonomiska mål',
  goalHint:
    'Målen har egna valutor och framsteg. De räknas inte in i saldot och ändras inte när du uppdaterar en post.',
  openGoal: 'Öppna mål',
  noGoals: 'Inga ekonomiska mål finns i den här ytan.',
  saved: 'Posten är sparad.',
  captured: 'Historiken är sparad.',
  saving: 'Sparar…',
  failed: 'Det gick inte att spara. Försök igen.',
  uncertainCapture:
    'Historiken kan redan vara sparad. Försök spara samma bild igen för att få besked. Datum, anteckning och förhandsgranskning behålls tills försöket är avgjort eller du stänger formuläret.',
  conflict:
    'Uppgifterna har ändrats. Läs in senaste versionen innan du försöker igen.',
  previewChanged:
    'Underlaget har ändrats. Förhandsgranska historiken igen innan du sparar.',
  reload: 'Läs in senaste versionen',
  invalid:
    'Kontrollera namn, belopp, valuta och datum. Använd högst två decimaler och ett datum som inte ligger framåt.',
  limit:
    'Du kan ha högst 100 aktiva poster. Arkivera en innan du skapar eller återställer fler.',
  noLongerEditable:
    'Posten är inte längre aktiv. Du kan återställa den bland arkiverade poster.',
} as const;
