export const rides = {
  title: 'Lämning och hämtning',
  empty:
    'Vem lämnar och vem hämtar? Planera en dag i taget eller fyll i hela veckan.',
  calendar: 'Öppna veckoschemat',
  more: 'Visa fyra veckor',
  less: 'Visa en vecka',
  edit: (n: number) => 'Ändra vecka ' + n,
  week: (n: number) => 'Vecka ' + n,
  day: 'Dag',
  dropoff: 'Lämning',
  pickup: 'Hämtning',
  time: (kind: 'dropoff' | 'pickup', day: string) =>
    'Tid för ' + (kind === 'dropoff' ? 'lämning' : 'hämtning') + ' ' + day,
  undecided: 'Ej bestämt',
  off: 'Behövs inte',
  save: 'Spara schema',
  cancel: 'Avbryt',
  audience: (zone: string) =>
    'Alla i arbetsytan kan se och ändra schemat. Tider är frivilliga och följer ' +
    zone +
    '.',
  copy: 'Fyll tomma rutor från förra veckan',
  copied:
    'Lediga rutor har fyllts i där det fanns ett val förra veckan. Kontrollera innan du sparar.',
  departed: 'Tidigare medlem',
  update:
    'Välj en nuvarande medlem, Ej bestämt eller Behövs inte innan du sparar.',
  saved: (week: number) => 'Schemat för vecka ' + week + ' är sparat.',
};
