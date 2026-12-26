import { sv } from '../messages/sv';
export const m = {
  privacy: 'Integritet och delning',
  privacyNote:
    'Se vilka reflektioner du har delat och återkalla delning när du vill.',
  preferences: 'Appinställningar',
  compact: 'Kompakt meny',
  device: 'Gäller i den här webbläsaren.',
  saveName: 'Spara namn',
  nameSaved: 'Namnet har sparats.',
  demoTitle: 'Utforska ' + sv.brand + ' med Alex Demo',
  demoNote:
    'Allt innehåll i demokontot är påhittat. Utforska ditt privata liv, en gemensam grupp och hur planerna hänger ihop. Du kan ändra och prova fritt.',
  demoOpen: 'Öppna demokontot',
  demoError: 'Demokontot kunde inte öppnas. Försök igen med knappen nedan.',
  account: 'Konto och grupper',
  groups: 'Dina grupper',
  personal: 'Ditt privata utrymme',
  personalNote:
    'Ditt personliga innehåll är privat. Medlemskap i en grupp delar inte din personliga arbetsyta.',
  personalStart:
    'Här kan du planera veckan och skriva egna reflektioner. Bara du har tillgång till Mitt liv.',
  personalOverview: 'Öppna Mitt liv',
  sharedNote:
    'Här hanterar ni medlemskap. I gruppens överblick kan ni planera tillsammans. Det du sparar i Mitt liv är fortfarande privat.',
  groupOverview: 'Öppna gruppens överblick',
  accountTitle: 'Ett eget konto. Plats för fler.',
  accountLead:
    'Samla familj, vänner eller andra som du vill planera tillsammans med. Du väljer själv vad ni delar.',
  development: 'Lokalt testkonto',
  developmentNote:
    'Förhandsvisning med påhittade konton. Använd en adress som slutar på .test. Inga lösenord eller riktiga e-postadresser behövs.',
  name: 'Namn',
  email: 'E-post för testkonto',
  continue: 'Fortsätt med testkonto',
  login: 'Logga in',
  signup: 'Skapa konto',
  emailAddress: 'E-postadress',
  createFromInvite: 'Du är inbjuden till Samtid',
  registerNote:
    'Använd mejladressen som din vän bjöd in. Den blir ditt användarnamn.',
  choosePassword: 'Välj lösenord',
  passwordHint:
    'Minst 14 tecken med stor och liten bokstav, en siffra och ett specialtecken.',
  verification: 'Bekräfta mejladress',
  verificationCode: 'Kod från mejlet',
  verificationNote: (email: string) =>
    'Vi skickade en kod till ' +
    email +
    '. Skriv in den här för att bekräfta din adress.',
  verified: 'Mejladressen är bekräftad',
  verifiedNote:
    'Logga in med lösenordet du valde. Sedan väljer du namn och ser vilken grupp du kan gå med i.',
  loginContinue: 'Logga in och fortsätt',
  existing: 'Har du redan ett konto?',
  resend: 'Skicka ny kod',
  resent: 'En ny kod har skickats.',
  codeError:
    'Koden stämmer inte eller har gått ut. Kontrollera mejlet eller be om en ny kod.',
  exists: 'Adressen är redan registrerad. Logga in för att fortsätta.',
  privateLogin:
    'Samtid är privat. Logga in med det konto som du har fått en inbjudan till.',
  loginOrRegister: 'Logga in eller skapa konto',
  required: 'Logga in för att fortsätta',
  requiredNote:
    'Du kan använda ' + sv.brand + ' på egen hand eller tillsammans med andra.',
  invitationSignIn:
    'Använd samma e-postadress som inbjudan är avsedd för. Länken finns kvar efter inloggningen.',
  disabled: 'Konton är inte aktiverade i den här förhandsvisningen ännu.',
  welcome: 'Välkommen till ' + sv.brand,
  welcomeNote:
    'Vad vill du bli kallad? Du kan också fortsätta med namnet från ditt konto.',
  save: 'Spara och fortsätt',
  skip: 'Hoppa över',
  groupName: 'Gruppens namn',
  create: 'Skapa grupp',
  createNote:
    'Börja på egen hand i Mitt liv eller skapa en grupp för att planera tillsammans.',
  empty: 'Du är inte med i någon grupp ännu.',
  back: 'Alla grupper',
  members: 'Medlemmar',
  owner: 'Ägare',
  member: 'Medlem',
  ownerNote: 'Du är gruppägare.',
  memberNote: 'Du är medlem.',
  invite: 'Bjud in någon',
  inviteNote:
    'Länken gäller i sju dagar och kan användas en gång av ett konto med den här verifierade e-postadressen.',
  recipient: 'Mottagarens e-post',
  createInvite: 'Skapa inbjudningslänk',
  link: 'Inbjudningslänk',
  copy: 'Kopiera länk',
  copied: 'Länken är kopierad.',
  copyFailed: 'Markera och kopiera länken i fältet.',
  linkNote: 'Dela länken med mottagaren. Den visas bara här när du skapar den.',
  invitations: 'Inbjudningar',
  noInvitations: 'Inga inbjudningar ännu.',
  pending: 'Väntar på svar',
  accepted: 'Accepterad',
  revoked: 'Återkallad',
  expired: 'Utgången',
  leave: 'Lämna gruppen',
  ownerLeave: 'Överlåt ägarskapet till en medlem innan du lämnar gruppen.',
  logout: 'Logga ut',
  invitation: 'Gruppinbjudan',
  joinNote:
    'När du accepterar blir du medlem i gruppen. Din personliga arbetsyta förblir privat.',
  accept: 'Acceptera inbjudan',
  loading: 'Hämtar…',
  working: 'Sparar…',
  retry: 'Försök igen',
  invalidInvitation:
    'Inbjudan går inte att använda. Den kan ha gått ut, återkallats, redan använts eller vara avsedd för en annan e-postadress.',
  noAccess: 'Du har inte tillgång till den här gruppen.',
  expiredSession:
    'Din inloggning har gått ut. Logga in igen för att fortsätta.',
  unavailable: 'Det gick inte att hämta eller spara just nu. Försök igen.',
  invalidInput: 'Kontrollera uppgifterna och försök igen.',
  forbidden: 'Sidan behöver uppdateras innan du fortsätter.',
  rateLimited: 'Vänta en stund och försök igen.',
  loginError:
    'Inloggningen kunde inte slutföras. Försök igen och kontrollera att din e-postadress är verifierad.',
  reload: 'Uppdatera sidan',
  missing: 'Sidan finns inte',
  join: (name: string) => `Gå med i ${name}`,
  remove: (name: string) => `Ta bort ${name}`,
  transfer: (name: string) => `Överlåt ägarskap till ${name}`,
  revoke: (email: string) => `Återkalla inbjudan till ${email}`,
} as const;
