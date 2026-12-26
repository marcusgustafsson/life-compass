export const m = {
  compass: 'Livskompass',
  exerciseMenu: 'Övningar',
  wheel: 'Livshjul',
  shared: 'Delade reflektioner',
  overview: 'Byt arbetsyta',
  personal: 'Mitt liv',
  intro:
    'Vad vill du ge plats i livet? Forma dina områden, värderingar och din riktning med egna ord.',
  empty:
    'Din kompass är tom. Börja gärna med ett livsområde som betyder något för dig.',
  create: 'Ny kompassdel',
  kind: 'Typ',
  title: 'Rubrik',
  description: 'Vad betyder det för dig?',
  desired: 'Önskad framtid',
  principles: 'Principer',
  save: 'Spara',
  cancel: 'Avbryt',
  edit: 'Redigera',
  archive: 'Arkivera',
  restore: 'Återställ',
  archived: 'Arkiverad',
  showArchived: 'Visa arkiverade',
  conflict:
    'Innehållet har ändrats av någon annan. Ditt utkast finns kvar. Hämta senaste version innan du fortsätter.',
  reload: 'Hämta senaste version',
  previewChanged:
    'Ett namn har ändrats. Hämta senaste version och förhandsvisa delningen igen.',
  failed: 'Det gick inte att spara. Ditt utkast finns kvar. Försök igen.',
  unavailable: 'Arbetsytan är inte tillgänglig.',
  saving: 'Sparar…',
  privacy: 'Personligt innehåll delas aldrig automatiskt med en grupp.',
  kinds: {
    area: 'Livsområde',
    role: 'Livsroll',
    mission: 'Livsuppdrag',
    value: 'Värdering',
    principle: 'Princip',
    boundary: 'Gräns',
    vision: 'Långsiktig riktning',
    more: 'Mer plats för',
    less: 'Mindre plats för',
  },
} as const;
export const wheelMessages = {
  privateAudience:
    'Bara du kan läsa det du sparar här. Du kan dela en kopia av valda delar senare.',
  groupAudience:
    'Alla i gruppen kan läsa hela reflektionen, även dina anteckningar. Välj Mitt liv om du vill skriva privat.',
  intro:
    'En stund att känna efter. Siffrorna beskriver din egen upplevelse, inte ett betyg på livet.',
  new: 'Ny reflektion',
  defaults: 'Använd nio startområden',
  manage: 'Anpassa områden i Livskompassen',
  order: 'Ordna livsområden',
  up: 'Flytta upp',
  down: 'Flytta ned',
  saveOrder: 'Spara ordning',
  orderSaved: 'Ordningen har sparats.',
  revise: 'Redigera som ny version',
  reviseNote:
    'Du arbetar med en kopia. Originalet ligger kvar i historiken. Aktuella namn och beskrivningar används.',
  excluded: 'Områden som inte längre är aktiva finns bara kvar i originalet.',
  requiredArea: 'Välj minst ett område och fyll i något för varje valt område.',
  dimensionHelp:
    'Nöjdhet handlar om hur det känns just nu. Betydelse handlar om hur viktigt området är för dig. Önskat läge är hur nöjd du vill känna dig framöver.',
  scale:
    '1 är lägst och 10 är högst. Lämna det du inte vill bedöma tomt. Du kan också skriva enbart text.',
  target: 'Önskat läge (1–10)',
  inactive:
    'Området är inte längre aktivt. Kopiera det du vill behålla och ta bort området ur utkastet för att fortsätta.',
  remove: 'Ta bort ur utkastet',
  working: 'Vad fungerar bra?',
  nextAction: 'Möjligt nästa steg',
  chartMode: 'Visa i diagrammet',
  modes: {
    satisfaction: 'Nöjdhet',
    importance: 'Betydelse',
    target: 'Önskat läge',
    currentTarget: 'Nöjdhet och önskat läge',
    currentImportance: 'Nöjdhet och betydelse',
  },
  prompts: 'Att fundera på',
  attention: 'Vad skulle ge det här viktiga området mer plats?',
  groupGap: 'Vilket litet steg skulle ta er närmare det läge ni önskar?',
  gap: 'Vilket litet steg skulle ta dig närmare det läge du önskar?',
  progress: 'Vad har hjälpt dig att känna dig mer nöjd sedan förra gången?',
  earlier: 'Tidigare namn',
  definition: 'Områdets betydelse för dig',
  latest: 'Senaste livshjulet',
  groupEmpty: 'Ni har inte sparat någon gemensam reflektion än.',
  groupNew: 'Ny gemensam reflektion',
  loading: 'Hämtar livshjulet…',
  unavailable: 'Livshjulet kunde inte hämtas.',
  openWheel: 'Öppna livshjulet',
  retry: 'Försök hämta livshjulet igen',
  blank: 'Ej angivet',
  historyHint:
    'Tabellen visar förändringen för alla tre värden. Välj en enda dimension för att visa jämförelsen i diagrammet.',
  noScore: 'Ett streck betyder att värdet saknas.',
  radarTitle: (name: string) =>
    'Livshjul – ' + name.toLocaleLowerCase('sv-SE') + ' per område',

  empty: 'Du har inte sparat någon reflektion än.',
  needAreas: 'Lägg till ett livsområde i din livskompass innan du reflekterar.',
  title: 'Rubrik',
  date: 'Reflektionsdatum',
  choose: 'Välj områden (högst 30)',
  save: 'Spara reflektion',
  immutable:
    'En sparad reflektion är en ögonblicksbild. Skapa en ny när du vill reflektera igen.',
  satisfaction: 'Nöjdhet (1–10)',
  importance: 'Betydelse (1–10)',
  desired: 'Önskad framtid',
  priority: 'Vad är viktigast nu?',
  reflection: 'Egna tankar',
  improvement: 'Vad vill du förändra?',
  show: 'Visa reflektion',
  compare: 'Jämför med',
  none: 'Ingen jämförelse',
  chart: 'Din upplevelse per livsområde',
  radial: 'Livshjul – nöjdhet per område',
  radialHint:
    'Skala 1–10. Siffrorna följer områdena i listan. Saknade jämförelsevärden ritas inte.',
  table: 'Värden och förändring',
  area: 'Område',
  current: 'Nu',
  previous: 'Före',
  change: 'Ändring',
  importanceShort: 'Betydelse',
  recorded: 'Sparad',
  missing: '—',
  selected: 'Valt område',
  rating: (name: string, value: number | null) =>
    value === null ? name + ': ej angivet' : `${name}: ${value} av 10`,
} as const;
export const sharingMessages = {
  defaultTitle: 'Delad reflektion',
  titleHint:
    'Välj en rubrik som mottagaren får se. Originalets rubrik stannar hos dig.',
  open: 'Dela valda delar',
  choose: 'Välj vad du vill dela',
  group: 'Grupp',
  chooseGroup: 'Välj grupp',
  audience: 'Vem får läsa?',
  chooseAudience: 'Välj mottagare',
  whole: 'Hela gruppen',
  within: 'I gruppen',
  only: (name: string) => 'Bara ' + name,
  directNotice:
    'Du och den valda personen kan läsa det som visas här. Kopian ändras inte med originalet. Du kan återkalla den under Delade reflektioner. Den försvinner om någon av er lämnar gruppen.',
  memberGone: 'Välj en aktuell mottagare innan du delar.',
  viewDirect: 'Se delningar mellan två personer',
  title: 'Rubrik för delningen',
  areas: 'Områden',
  fields: 'Fält att ta med',
  preview: 'Förhandsvisa delning',
  previewTitle: 'Förhandsvisning av delningen',
  confirm: 'Bekräfta och dela',
  back: 'Ändra urval',
  notice:
    'Alla i gruppen kan läsa kopian, även den som går med senare. Bara det som visas här delas. Kopian ändras inte med ditt original. Du kan återkalla den under Delade reflektioner.',
  noGroups:
    'Du behöver vara med i en grupp för att dela. Dina tankar stannar här tills du väljer att dela dem.',
  missing:
    'Välj en mottagare, minst ett område och minst ett fält per valt område.',
  success: 'Delningen är sparad.',
  readOnly: 'Läskopia',
  by: 'Delad av',
  date: 'Reflektionsdatum',
  to: 'Till',
  revoke: 'Återkalla delning',
  empty: 'Här finns inga delade reflektioner än.',
  startPrivate:
    'Skriv en reflektion i ditt livshjul. Du väljer sedan om du vill dela en kopia med en person eller hela gruppen.',
  startGroup:
    'Vill ni skriva en reflektion tillsammans? I gruppens livshjul kan alla medlemmar läsa det ni sparar.',
  privateWheel: 'Öppna mitt livshjul',
  groupWheel: 'Öppna gruppens livshjul',
  own: 'Här kan du återkalla dina delningar. En kopia till en person försvinner när någon av er lämnar gruppen. Kopior till hela gruppen ligger kvar tills du återkallar dem.',
  groupIntro:
    'Här visas bara det som någon uttryckligen har valt att dela med den här gruppen.',
} as const;
export const missionMessages = {
  context: 'Värderingar, roller och principer',
  loadingContext: 'Hämtar Livskompassen…',
  unavailableContext: 'Livskompassen kunde inte hämtas.',
  retryContext: 'Hämta Livskompassen igen',
  emptyContext:
    'I Livskompassen kan du lägga till värderingar, roller, principer och långsiktig riktning.',
  mine: 'Mitt livsuppdrag',
  ours: 'Vårt livsuppdrag',
  personalPrompt:
    'Vad vill du stå för i vardagen? Beskriv det med dina egna ord.',
  groupPrompt:
    'Vad vill ni ge plats åt tillsammans? Formulera er gemensamma riktning.',
  privacy: 'Bara du ser ditt livsuppdrag.',
  shared:
    'Alla i gruppen kan läsa och ändra er gemensamma riktning och se tidigare versioner.',
  expand: 'Visa hela livsuppdraget',
  create: 'Skriv livsuppdrag',
  edit: 'Redigera livsuppdrag',
  save: 'Spara livsuppdrag',
  saved: 'Livsuppdraget har sparats.',
  history: 'Versionshistorik',
  emptyHistory: 'Det finns inga sparade versioner än.',
  legacy: 'Befintlig text utan sparat datum',
  version: (n: number) => 'Version ' + n,
  loading: 'Hämtar livsuppdrag…',
  unavailable: 'Livsuppdraget kunde inte hämtas.',
  retry: 'Hämta livsuppdrag igen',
  retryHistory: 'Hämta historiken igen',
  occupied:
    'Det finns redan ett aktivt livsuppdrag. Arkivera det först om du vill ersätta det.',
  choose:
    'Du har tidigare livsuppdrag. Välj Visa arkiverade och återställ det du vill använda.',
  other: 'Övriga kompassdelar',
} as const;

export const stepMessages = {
  start: 'Planera nästa steg',
  choose: 'Skapa som',
  placeholder: 'Välj hur du vill gå vidare',
  private: 'Bara du kan se det du skapar här.',
  group: (name: string) =>
    'Alla i ' +
    name +
    ' kan läsa och ändra det du skapar, även de som går med senare.',
  confirm: (name: string) => 'Dela rubriken med hela gruppen ' + name,
  hint: 'Bara rubriken följer med. Reflektionen är kvar som den var.',
  long: 'Korta rubriken till högst 80 tecken.',
  full: 'Veckan har redan sju prioriteringar.',
  check:
    'Det gick inte att bekräfta att det sparades. Kontrollera innan du försöker igen.',
  kinds: {
    tasks: {
      label: 'Uppgift',
      save: 'Skapa uppgift',
      done: 'Uppgiften finns nu i inkorgen.',
      link: 'Öppna uppgifter',
    },
    goals: {
      label: 'Mål',
      save: 'Skapa mål',
      done: 'Målet är sparat som ett planerat kvalitativt mål.',
      link: 'Öppna mål',
    },
    week: {
      label: 'Veckoprioritering',
      save: 'Lägg till prioritering',
      done: 'Prioriteringen finns nu i veckoplanen.',
      link: 'Öppna veckoplanering',
    },
  },
} as const;
