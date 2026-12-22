export const sm = {
  title: 'Kapitalscenarier',
  intro:
    'Utforska hur tid, sparande och olika antaganden kan påverka ditt kapital.',
  local:
    'Kalkylen sparas bara när du väljer att spara en jämförelse. Osparade ändringar försvinner när du lämnar sidan. Personliga jämförelser är privata; i en grupp kan medlemmarna läsa och redigera dem.',
  library: 'Sparade jämförelser',
  empty: 'Spara en jämförelse för att återkomma till dina antaganden.',
  saveTitle: 'Spara jämförelse',
  saveHint:
    'Sparar de beräknade antagandena i den här arbetsytan. Ingen automatisk sparning sker.',
  save: 'Spara scenario',
  update: 'Uppdatera jämförelse',
  copy: 'Spara som kopia',
  new: 'Ny kalkyl',
  name: 'Namn',
  noteLabel: 'Anteckning',
  cancelSave: 'Avbryt sparande',
  saving: 'Sparar…',
  saved: 'Sparad. Jämförelsen finns i arbetsytan.',
  opened:
    'Sparad jämförelse öppnad. Ändringar sparas först när du väljer att uppdatera.',
  archivedNotice:
    'Den här jämförelsen är arkiverad. Återställ den i arkivet eller spara en ny kopia.',
  uncertain:
    'Svaret saknas. Försök spara igen med samma uppgifter, eller avbryt och uppdatera listan för att kontrollera om jämförelsen sparades.',
  conflict:
    'Jämförelsen har ändrats. Dina uppgifter finns kvar. Hämta senaste version för att ersätta utkastet med det som är sparat.',
  reload: 'Hämta senaste version',
  failed: 'Det gick inte att slutföra åtgärden. Försök igen.',
  invalid: 'Kontrollera namn och anteckning.',
  limit:
    'Arbetsytan har plats för 100 aktiva jämförelser. Arkivera en för att skapa eller återställa fler.',
  open: 'Öppna',
  archive: 'Arkivera',
  restore: 'Återställ',
  archived: 'Arkiverade jämförelser',
  emptyArchive: 'Inga arkiverade jämförelser på den här sidan.',
  showArchive: 'Visa arkiv',
  hideArchive: 'Dölj arkiv',
  refresh: 'Uppdatera lista',
  older: 'Äldre jämförelser',
  newer: 'Nyare jämförelser',
  version: (version: number) => 'Version ' + version,
  summary: (years: number, currency: string) => years + ' år · ' + currency,
  unchanged: 'Kalkylen ändrar inga saldon, sparplaner eller mål.',
  back: 'Till ekonomin',
  planning: 'Sparande och utgifter',
  assumptions: 'Dina antaganden',
  labels: {
    start: 'Startkapital',
    monthly: 'Månadssparande',
    years: 'Antal år',
    rateA: 'Årsränta A (%)',
    rateB: 'Årsränta B (%)',
    inflation: 'Inflation per år (%)',
    currency: 'Valuta',
  },
  moneyHint: 'Belopp i vald valuta. Högst två decimaler.',
  rateHint: 'Nominell årsränta, −50 till 50 %. Högst två decimaler.',
  inflationHint: '0–20 %. Högst två decimaler.',
  yearsHint: '1–50 hela år.',
  currencyHint:
    'Valutabyte ändrar enheten för dina antaganden. Ingen valutaväxling görs.',
  errors: {
    start:
      'Ange ett belopp mellan 0 och 9999999999999,99 med högst två decimaler.',
    monthly:
      'Ange ett belopp mellan 0 och 9999999999999,99 med högst två decimaler.',
    years: 'Ange ett helt antal år mellan 1 och 50.',
    rateA:
      'Ange en nominell årsränta mellan −50 och 50 med högst två decimaler.',
    rateB:
      'Ange en nominell årsränta mellan −50 och 50 med högst två decimaler.',
    inflation: 'Ange inflation mellan 0 och 20 med högst två decimaler.',
    currency: 'Välj SEK, EUR eller USD.',
  },
  calculate: 'Beräkna scenarier',
  example: 'Fyll i fiktivt exempel',
  reset: 'Nollställ kalkylen',
  exampleNotice:
    'Fiktiva exempelvärden är ifyllda. De är inte en rekommendation eller dina faktiska uppgifter.',
  exampleHint:
    'Exemplet använder 100000 i startkapital, 1500 per månad, 10 år, 2 respektive 5 % nominell årsränta och 2 % inflation.',
  resetNotice: 'Kalkylen är nollställd.',
  dirty: 'Beräkna igen för att se resultatet av dina antaganden.',
  result: 'Jämförelse',
  a: 'Scenario A',
  b: 'Scenario B',
  contributed: 'Insatt kapital',
  nominal: 'Beräknat kapital',
  real: 'Köpkraft i dagens penningvärde',
  growth: 'Beräknad värdeförändring',
  after: (years: number) => 'Efter ' + years + ' år',
  warning:
    'Det här är räkneexempel, inte garanterade utfall. Avkastningen kan variera och kapital kan minska i värde.',
  method:
    'Nominell årsränta delas med 12. Ränta räknas på föregående månads kapital och avrundas till närmaste öre, med halva ören uppåt. Sparandet läggs till i slutet av varje månad. Inflation räknas årsvis. Antagandena är konstanta; skatt, avgifter och uttag ingår inte.',
  chart: 'Kapital över tid: scenario A, scenario B och insatt kapital',
  chartHint:
    'Grafen visar nominella belopp. A är heldragen, B streckad och insatt kapital prickat. Exakta belopp och inflationsjusterade värden finns i årsöversikten.',
  equal: 'Scenariernas nominella kapital är lika; linjerna överlappar.',
  table: 'Visa årsöversikt',
  caption: 'Årsöversikt i vald valuta',
  year: 'År',
  capital: 'Kapital',
  rateSummary: (a: string, b: string, inflation: string) =>
    'Nominell årsränta: A ' +
    a +
    ' %, B ' +
    b +
    ' %. Inflation: ' +
    inflation +
    ' % per år.',
};
