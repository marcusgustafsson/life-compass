export const rm = {
  intervalShort: 'Intervall',
  rhythm: (frequency: 'daily' | 'weekly' | 'monthly', interval: number) => {
    const [unit, plural] = (
      {
        daily: ['dag', 'dagar'],
        weekly: ['vecka', 'veckor'],
        monthly: ['månad', 'månader'],
      } as const
    )[frequency];
    if (interval === 1) return 'Varje ' + unit;
    if (interval === 2) return 'Varannan ' + unit;
    return 'Upprepas med ' + interval + ' ' + plural + ' mellan tillfällena';
  },
  owner: 'Ansvarig',
  chore: 'Ny återkommande syssla',
  choreHint:
    'Välj vem som tar hand om sysslan och hur ofta den återkommer. Varje tillfälle kan bockas av i kalendern eller bland uppgifterna.',
  shared:
    'Alla i den här arbetsytan kan se och bocka av sysslan. En person är ansvarig åt gången.',
  calendar: 'Visa i kalendern',
  unassigned: 'Ingen ansvarig',
  checkFailed:
    'Ändringen kunde inte bekräftas. Kontrollera tillfället och försök igen.',
  title: 'Återkommande',
  intro:
    'Skapa en rytm för uppgifter och händelser. Varje tillfälle kan ändras separat.',
  limit:
    'Välj ett slutdatum. En serie omfattar högst 366 dagar. Veckovis följer startdagens veckodag; månadsvis följer samma datum och hoppar över månader där datumet saknas.',
  new: 'Ny serie',
  saved: (title: string) => 'Serien har sparats: ' + title,
  empty: 'Inga återkommande serier ännu.',
  name: 'Seriens namn',
  content: 'Innehåll',
  task: 'Uppgift',
  event: 'Kalenderhändelse',
  first: 'Första tillfället',
  until: 'Upprepa till och med',
  frequency: 'Upprepning',
  interval: 'Varje antal dagar, veckor eller månader',
  frequencies: { daily: 'Dagligen', weekly: 'Veckovis', monthly: 'Månadsvis' },
  noLink: 'Ingen koppling',
  checklist: 'Checklista – en punkt per rad',
  checklistHint:
    'Högst 30 punkter. Varje nytt tillfälle får en egen, omarkerad checklista.',
  preview: 'Förhandsgranska',
  previewTitle: 'Förhandsgranskning',
  create: 'Skapa tillfällen',
  apply: 'Bekräfta ändring',
  stopApply: 'Bekräfta stopp',
  change: 'Ändra framtida tillfällen',
  stop: 'Stoppa framtida tillfällen',
  from: 'Ändra från och med',
  cancel: 'Avbryt',
  history:
    'Avslutade, ändrade och redan påbörjade tillfällen bevaras. Ett flyttat eller inställt undantag behåller sin ursprungliga plats i serien.',
  stopHint:
    'Stopp ställer bara in orörda framtida tillfällen. Du kan senare skapa en ny fortsättning genom att ändra serien.',
  generated: (n: number) => `${n} nya tillfällen`,
  preserved: (n: number) => `${n} tillfällen bevaras`,
  cancelled: (n: number) => `${n} tillfällen ställs in`,
  skipped: 'Överhoppade datum',
  reasons: {
    missing_month_day: 'Datumet finns inte i månaden',
    nonexistent_time: 'Klockslaget finns inte',
  },
  preservedReasons: {
    past: 'Redan påbörjat eller genom dagens datum',
    completed: 'Avslutad uppgift',
    edited: 'Eget undantag',
  },
  stopped: (date: string) => 'Stoppad från ' + date,
  show: 'Visa tillfällen',
  seriesLink: 'Till serien',
  all: 'Visa alla serier',
  invalidFilter: 'Serien kunde inte hittas i den här arbetsytan.',
  unavailable: 'Inte längre tillgänglig – välj på nytt eller ta bort valet.',
  invalid:
    'Kontrollera datum, slutdatum, tidszon och valda kopplingar. För nya tillfällen krävs aktuella val; ändringar kan börja tidigast i morgon.',
  ambiguous:
    'Klockslaget inträffar två gånger. Välj det tidigare eller senare klockslaget och förhandsgranska igen.',
  overlap: 'När klockslaget inträffar två gånger',
  emptyPreview:
    'Inga nya tillfällen kan skapas med de här datumen. Justera datum eller klockslag.',
  conflict:
    'Serien eller ett tillfälle har ändrats. Läs in aktuell serie innan du förhandsgranskar igen. Ditt utkast visas tills dess.',
  reload: 'Läs in aktuell serie',
  changed:
    'Förutsättningarna har ändrats. Förhandsgranska igen innan du bekräftar.',
  failed:
    'Det gick inte att slutföra. Försök igen; samma bekräftelse skapar inga dubbla tillfällen.',
  busy: 'Arbetar…',
  tooLarge:
    'För många framtida tillfällen att jämföra. Välj ett senare datum för ändringen.',
};
