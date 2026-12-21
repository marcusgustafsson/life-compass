export const historyMessages = {
  title: 'Ekonomin över tid',
  scope:
    'Visar sparat netto på den här historiksidan, med den senaste inlästa versionen per datum. Valutor visas var för sig. Luckor betyder att uppgift saknas.',
  values: 'Visa diagrammets värden',
  missing: 'Uppgift saknas',
  version: 'Version',
  net: (currency: string) => 'Sparat netto i ' + currency,
};
