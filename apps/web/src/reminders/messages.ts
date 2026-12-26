export const nm = {
  title: 'Påminnelser',
  intro:
    'En vänlig påminnelse till dig själv, när du själv väljer det. Dina påminnelser är privata även i en grupp.',
  off: 'Dina påminnelser är avstängda.',
  on: 'Dina påminnelser är aktiverade i den här ytan.',
  enable: 'Aktivera mina påminnelser',
  disable: 'Stäng av mina påminnelser',
  disableHint:
    'När du stänger av avbryts alla väntande påminnelser. De startas inte igen om du aktiverar påminnelser senare. Redan levererade poster finns kvar i din inkorg.',
  create: 'Ny påminnelse',
  edit: 'Redigera',
  cancel: 'Avbryt påminnelse',
  retry: 'Försök leverera igen',
  refresh: 'Uppdatera påminnelser',
  pending: 'Väntande påminnelser',
  inbox: 'Min inkorg',
  empty: 'Du har inga väntande påminnelser.',
  emptyInbox: 'Det finns inga påminnelser att visa här.',
  titleField: 'Titel',
  date: 'Datum och tid',
  zone: (zone: string) => 'Tidszon: ' + zone,
  timingHint:
    'Välj en tid framåt, högst 366 dagar från nu. En ändrad tidszon för ytan flyttar inte en sparad påminnelse.',
  ambiguity: 'Om klockslaget inträffar två gånger',
  reject: 'Be mig välja vid tidsomställning',
  earlier: 'Det första klockslaget',
  later: 'Det andra klockslaget',
  week: 'Datum i veckan (valfritt)',
  weekHint: 'Länken öppnar veckoplaneringen för den valda veckan.',
  save: 'Spara påminnelse',
  close: 'Stäng formuläret',
  reload: 'Läs in senaste versionen',
  saved: 'Påminnelsen är sparad.',
  noLongerEditable:
    'Påminnelsen kan inte längre redigeras. Se dess aktuella status i listan eller skapa en ny.',
  saving: 'Sparar…',
  failed: 'Det gick inte att spara. Försök igen.',
  conflict:
    'Påminnelsen eller inställningen har ändrats. Läs in senaste versionen innan du försöker igen.',
  invalid:
    'Kontrollera titel, veckodatum och tid. Tiden behöver ligga framåt, högst 366 dagar från nu.',
  gap: 'Det klockslaget finns inte i den valda tidszonen. Välj ett annat klockslag.',
  ambiguous:
    'Det klockslaget inträffar två gånger. Välj det första eller det andra klockslaget.',
  limit:
    'Du kan ha högst 100 väntande påminnelser. Avbryt en innan du skapar fler.',
  dismiss: 'Avfärda',
  dismissed: 'Avfärdad',
  includeDismissed: 'Visa även avfärdade',
  older: 'Äldre påminnelser',
  newer: 'Nyare påminnelser',
  openWeek: 'Öppna veckan',
  delivered: (instant: string) =>
    'Levererad: ' + instant.replace('T', ' ').replace('Z', ' UTC'),
  pushTitle: 'Notiser på den här enheten',
  pushOff: 'Notiser är avstängda på den här enheten.',
  pushOn: 'Notiser är aktiverade på den här enheten.',
  pushEnable: 'Aktivera notiser på den här enheten',
  pushDisable: 'Stäng av notiser på den här enheten',
  pushHint:
    'Notisen visar bara att du har en påminnelse, aldrig vad den handlar om. Den gäller alla dina ytor och stängs av när du loggar ut.',
  pushInstall:
    'Den här webbläsaren kan inte visa notiser. På iPhone lägger du först till Samtid på hemskärmen (Dela och sedan Lägg till på hemskärmen) och öppnar appen därifrån.',
  pushDenied:
    'Notiser är blockerade för Samtid. Tillåt dem i enhetens inställningar för att kunna aktivera dem här.',
  pushError: 'Det gick inte att ändra notiserna. Försök igen.',
  states: {
    pending: 'Väntar på leverans',
    retry: 'Leveransen försöker igen automatiskt',
    failed: 'Leveransen kunde inte genomföras',
    delivered: 'Levererad',
    cancelled: 'Avbruten',
  },
} as const;
