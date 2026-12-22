export const mm = {
  week: (n: number) => 'Vecka ' + n,
  title: 'Mat för veckan',
  recipes: 'Till recepten',
  plan: 'Planera middag',
  edit: 'Ändra middag',
  save: 'Spara middag',
  remove: 'Ta bort middag',
  cook: 'Laga middag',
  close: 'Stäng receptet',
  private: 'Bara du ser din veckomeny.',
  shared: 'Alla i gruppen kan planera middagar här.',
  planned: (count: number) => (count === 1 ? '1 middag' : count + ' middagar'),
  free: (count: number) =>
    count === 1 ? '1 ledig dag' : count + ' lediga dagar',
  today: 'I dag',
  open: 'Ingen middag planerad',
  continues: 'Fortsätter',
  sourceZone: (zone: string) => 'Ursprunglig tidszon · ' + zone,
  calendarError: 'Kalendern kunde inte läsas.',
  retry: 'Försök igen',
  change: 'Ändring',
  adjust: 'Ändra portioner',
  replace: 'Byt middag',
  move: 'Flytta',
  copy: 'Kopiera',
  refresh: 'Använd senaste receptet',
  fresh: (name: string) =>
    'Byt till ”' + name + '”. Övriga dagar behåller sina sparade recept.',
  target: 'Till datum',
  targetHint: 'Välj en ledig dag, även i en annan vecka.',
  kind: 'Typ av middag',
  recipe: 'Recept',
  text: 'Egen rätt',
  out: 'Äta ute',
  leftovers: 'Rester',
  dish: 'Maträtt',
  note: 'Kommentar (valfritt)',
  select: 'Välj recept',
  filter: 'Visa recept',
  recent: 'Senast planerade',
  none: 'Inga recept i det här urvalet.',
  empty: 'Välj ett recept',
  newer: 'Ny receptversion finns',
  archived: 'Sparat recept från arkivet',
  conflict:
    'Middagen eller receptet har ändrats, eller så är dagen redan upptagen. Hämta senaste version för att fortsätta.',
  invalid: 'Kontrollera val, datum och antal portioner.',
  saved: 'Veckomenyn är sparad.',
  targetSaved: (date: string) => 'Middagen är sparad den ' + date + '.',
  choose: (name: string) => 'Välj en dag för ' + name + '.',
  summary: 'Veckans ingredienser',
  help: 'Beräknat från sparade recept. Valfria ingredienser ingår inte.',
  hint: 'Lägg till en middag från ett recept så visas mängderna här.',
  allDay: 'Hela dagen',
};

export function mealTitle({
  kind,
  title,
}: {
  kind: 'recipe' | 'text' | 'leftovers' | 'out';
  title: string;
}) {
  return kind === 'recipe' || kind === 'text'
    ? title
    : [mm[kind], title].filter(Boolean).join(' · ');
}
