export const m = {
  overview: 'Översikt',
  combined: 'Samlad översikt',
  personal: 'Mitt liv',
  selector: 'Visa arbetsyta',
  selectorHint: 'Välj en personlig eller gemensam arbetsyta.',
  loadingChoices: 'Hämtar arbetsytor…',
  combinedLead:
    'Ditt eget utrymme och grupperna du valt att vara del av. Varje arbetsyta är fristående.',
  personalLead:
    'Här får din egen riktning ta plats. Din personliga arbetsyta är bara din.',
  groupLead:
    'Ett gemensamt utrymme för er grupp. Personliga arbetsytor delas inte automatiskt.',
  privateLabel: 'Bara du',
  groupLabel: 'Gemensam arbetsyta',
  owner: 'Ägare',
  member: 'Medlem',
  privateNote:
    'Ditt personliga innehåll är privat, även när du är med i en grupp.',
  groupNote: 'Gruppens medlemmar har tillgång till den gemensamma arbetsytan.',
  workspaces: 'Arbetsytor',
  open: 'Öppna arbetsytan',
  account: 'Ditt konto',
  members: 'Hantera medlemskap',
  nextTitle: 'Plats för er riktning',
  next: 'Livskompass, mål och planering kommer i kommande steg. Här kan du redan nu välja arbetsyta och se vilka utrymmen du har tillgång till.',
  manageGroups: 'Dina grupper',
  back: 'Till samlad översikt',
  unavailable: 'Du har inte tillgång till den här arbetsytan.',
  deniedTitle: 'Arbetsytan är inte tillgänglig',
  errorTitle: 'Översikten kunde inte hämtas',
  people: (count: number) => `${count} ${count === 1 ? 'medlem' : 'medlemmar'}`,
} as const;
