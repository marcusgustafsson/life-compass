import { m as responsibility } from '../responsibilities/copy';
import { sv } from './sv';
import { family } from '../family/messages';
import { r } from '../planning/reflection-messages';
import { t } from '../check-ins/messages';
export const helpLabels = {
  name: (title: string) => 'Hjälp med ' + title,
  start: 'Börja här',
  showFirst: 'Visa första steget',
  tip: 'Bra att veta',
};

export interface Guide {
  title: string;
  purpose: string;
  start: string;
  tip: string;
}

export const guides = {
  responsibilities: {
    title: responsibility.title,
    purpose: responsibility.intro,
    start: responsibility.guideStart,
    tip: responsibility.guideTip,
  },
  family: {
    title: family.title,
    purpose:
      'Samla det ni vill ge plats åt i familjen, från vardagsstunder till semester och traditioner.',
    start:
      'Välj en grupp och skriv en mening om hur ni vill ha det. Planera sedan något litet i kalendern eller välj en aktivitet som redan finns.',
    tip: 'Alla i gruppen kan läsa och ändra familjens minnen. Tar ni bort kopplingen här finns aktiviteten kvar i kalendern.',
  },
  relationship: {
    title: r.title,
    purpose:
      'Se hur ni upplever relationen och hitta något ni vill ge tid tillsammans.',
    start:
      'Börja i Mitt liv med ett eget relationshjul. Dela valda svar med en person om du vill. I Vårt liv kan ni skriva en separat reflektion.',
    tip: 'Delade perspektiv visas först när du öppnar dem. Alla i gruppen kan läsa den gemensamma reflektionen och dess utkast.',
  },
  wellbeing: {
    title: t.title,
    purpose:
      'Stanna upp och sätt ord på hur du mår, din energi och vad du behöver.',
    start:
      'Välj Gör en check-in i Mitt liv. Du kan hoppa över allt utom hur du mår och vilket datum det gäller.',
    tip: 'Du väljer själv om du vill dela med en person. Din anteckning är alltid privat. I Min historik kan du återkalla en delning.',
  },
  sharedWellbeing: {
    title: t.title,
    purpose:
      'Här kan du se check-ins som du och en annan person i den här gruppen har delat med varandra.',
    start:
      'Välj Visa delade check-ins om det passar att visa svaren på din skärm.',
    tip: 'Bara avsändaren och mottagaren kan se delningen. Skriv egna svar i Mitt liv.',
  },
  combined: {
    title: 'Samlad översikt',
    purpose:
      'Samlad vy ger plats för egen reflektion och gemensamma planer. Vid varje prioritering ser du vilken arbetsyta den hör till.',
    start:
      'Välj Mitt liv under Visa arbetsyta om du vill planera privat. Välj en grupp för att planera tillsammans.',
    tip: 'Kontrollera arbetsytan vid checklistan innan du lägger till något. Att titta på den samlade vyn delar ingenting.',
  },
  overview: {
    title: 'Överblick',
    purpose:
      'Börja med en fråga om hur du eller ni har det. Läs livsuppdraget och se veckans prioriteringar, kalender och uppgifter.',
    start:
      'Under Kommande ser du dagens kalender. Välj Planerade aktiviteter för att se hela veckan. Fäll ut uppgifterna för en dag eller välj datumet för att öppna dagsvyn.',
    tip: 'Veckans överblick räknar uppgifter som är planerade den här veckan. Pausade uppgifter räknas inte. I Veckoplanering väljer du vad som får plats.',
  },
  week: {
    title: 'Veckoplanering',
    purpose: 'Välj vad som är viktigast den här veckan utifrån tiden du har.',
    start:
      'Titta på kalendern. Skriv en prioritering och varför den är viktig. Lämna gärna plats för återhämtning.',
    tip: 'I Vårt liv kan ni starta Vår veckostund. Era gemensamma anteckningar sparas automatiskt. I sista steget väljer ni om planen ska sparas i gruppens historik.',
  },
  calendar: {
    title: 'Kalender',
    purpose: 'Se när händelser, planerade uppgifter och milstolpar infaller.',
    start:
      'Välj Ny händelse för att boka en tid. Om något bara behöver bli gjort kan du i stället skriva en uppgift.',
    tip: 'I Vårt liv ser alla i gruppen kalendern. Öppna Vecka för att fördela lämning och hämtning och se fyra veckor framåt. Välj Ny återkommande syssla för att ange en ansvarig och bocka av varje tillfälle separat.',
  },
  tasks: {
    title: 'Uppgifter',
    purpose:
      'En uppgift är något du kan göra och sedan bocka av, till exempel ”Boka tågbiljetter”.',
    start:
      'Skriv uppgiften och lägg den i inkorgen. Du kan lägga till datum och detaljer senare.',
    tip: 'Samla flera uppgifter kring ett resultat i ett projekt, till exempel ”Sommarresan”. En enskild uppgift kan också stå för sig själv.',
  },
  projects: {
    title: 'Projekt',
    purpose:
      'Ett projekt samlar flera uppgifter som leder till samma resultat.',
    start:
      'Välj Nytt projekt och beskriv vad som ska vara klart. Koppla sedan uppgifter till projektet när du skapar eller redigerar dem.',
    tip: '”Flytta till nytt boende” kan vara ett projekt. ”Boka flyttbil” och ”Packa köket” är två uppgifter i det.',
  },
  reminders: {
    title: 'Påminnelser',
    purpose:
      'Få en påminnelse i din inkorg i ' + sv.brand + ' vid en tid du väljer.',
    start:
      'Aktivera påminnelser i arbetsytan. Välj Ny påminnelse och ange vad du vill komma ihåg och när.',
    tip: 'Påminnelser är privata även i en grupp. Använd Återkommande om du vill skapa en serie uppgifter eller händelser.',
  },
  recurrence: {
    title: 'Återkommande',
    purpose:
      'Skapa flera tillfällen på en gång, till exempel en promenad varje söndag.',
    start:
      'Välj Ny serie och ange uppgift eller kalenderhändelse. Välj första och sista dag och granska tillfällena innan du sparar.',
    tip: 'En uppgift går att bocka av. En händelse reserverar tid i kalendern. Du kan ändra ett enskilt tillfälle senare.',
  },
  compass: {
    title: 'Livskompassen',
    purpose:
      'Din kompass beskriver vad som är viktigt för dig och hjälper dig att välja mellan olika planer.',
    start:
      'Formulera ett kort livsuppdrag, till exempel ”Jag vill ha tid för nära relationer”. Lägg till ett livsområde som Familj.',
    tip: 'Övningar hjälper dig att hitta orden. I Livshjulet kan du sedan fundera över hur nöjd du är med varje livsområde.',
  },
  exercises: {
    title: 'Övningar',
    purpose: 'Få hjälp att sätta ord på vad du vill och hur din vardag ser ut.',
    start:
      'Välj Tidskollen om du undrar vart tiden tar vägen. Välj Spara och pausa för att fortsätta med ditt utkast senare.',
    tip: 'Välj Mitt liv för egna svar. I en grupp kan alla medlemmar läsa och fortsätta på utkastet.',
  },
  wheel: {
    title: 'Livshjulet',
    purpose:
      'Jämför hur viktigt ett område är för dig, hur nöjd du är i dag och hur du önskar att det vore.',
    start:
      'Välj ett livsområde i en ny reflektion. Skriv gärna ett möjligt nästa steg. Efter att du sparat kan du välja Planera nästa steg i området.',
    tip: 'Bara du ser din reflektion. Med Dela valda delar kan du dela en kopia med en person eller hela gruppen.',
  },
  groupWheel: {
    title: 'Livshjulet',
    purpose:
      'Här beskriver ni tillsammans hur ni har det. Gruppens livshjul bygger på era gemensamma svar.',
    start:
      'Välj ett område och prata om vad som fungerar och vad ni vill ändra. Skriv det ni är överens om.',
    tip: 'Alla i gruppen kan läsa hela reflektionen. Välj Mitt liv för att skriva privat eller Partnerns delade livshjul för att se delade kopior.',
  },
  partner: {
    title: 'Partnerns delade livshjul',
    purpose:
      'Läs de delar av ett personligt livshjul som någon annan har valt att visa för dig eller hela gruppen.',
    start:
      'Välj en delning. Om personen har delat flera gånger kan du välja en tidigare delning för att se förändringar.',
    tip: 'Välj Mellan två personer för att se kopior avsedda bara för dig. Personen som delat den kan återkalla den.',
  },
  compare: {
    title: 'Jämför våra livshjul',
    purpose:
      'Se var era upplevelser liknar varandra och var ni kan vilja prata vidare.',
    start:
      'Välj en delad kopia från var och en av er. Koppla ihop områden som betyder samma sak för er.',
    tip: 'Ett streck betyder att ett värde saknas. Under Mellan två personer ser du bara kopior ni delat med varandra.',
  },
  year: {
    title: 'Årshjulet',
    purpose:
      'Se hur årets riktning, mål och milstolpar fördelar sig över månaderna.',
    start:
      'Välj år och skriv ett tema i årsplanen. Koppla ett mål till året och lägg in en milstolpe med ett datum.',
    tip: 'Ett mål kan löpa över flera år. En sparad uppföljning visar läget när du sparade den, även om planen sedan ändras.',
  },
  dreams: {
    title: 'Drömmar & vision',
    purpose:
      'Här får en längtan finnas innan du vet hur eller när den kan bli verklighet.',
    start:
      'Välj Ny dröm och skriv vad du längtar efter. Koppla ett sparmål om det hjälper.',
    tip: 'När du vill gå vidare kan du göra drömmen till ett mål eller använda den som inspiration i Årshjulet.',
  },
  history: {
    title: 'Historik',
    purpose:
      'Här hittar du sparade uppföljningar och överenskommelser i den valda arbetsytan.',
    start:
      'Välj ett år och öppna ett tillfälle. Markera Jämför på två tillfällen för att läsa dem tillsammans.',
    tip: 'En vecka över nyår visas under båda åren. Sparade svar ändras inte när du ändrar planen.',
  },
  goals: {
    title: 'Mål',
    purpose:
      'Ett mål beskriver ett resultat du vill nå. Uppgifterna är stegen på vägen.',
    start:
      'Välj Nytt mål. Använd ett kvalitativt mål om du vill beskriva utvecklingen i ord, eller ett numeriskt om du vill följa ett värde.',
    tip: 'Du kan börja utan en årsplan och koppla målet till ett år senare i Årshjulet.',
  },
  shared: {
    title: 'Delade reflektioner',
    purpose:
      'Här kan du se och återkalla kopior av livshjulet som du har delat med en person eller en grupp.',
    start:
      'Vill du skriva en ny reflektion? Öppna Livshjulet. När du har sparat kan du välja Dela valda delar och granska kopian.',
    tip: 'När du återkallar en delning försvinner kopian för mottagarna. Din egen reflektion finns kvar i Livshjulet.',
  },
  groupShared: {
    title: 'Delade reflektioner',
    purpose:
      'Här finns kopior av personliga reflektioner som medlemmar har valt att dela med gruppen.',
    start:
      'Läs vad personen valt att visa. För att jämföra två delningar, öppna Livshjulet och välj Jämför våra livshjul.',
    tip: 'Kopiorna kan läsas av alla i gruppen. Skriv en egen gemensam reflektion i gruppens Livshjul.',
  },
  food: {
    title: 'Mat & inköp',
    purpose:
      'Samla recept och använd dem för att planera veckans middagar och inköp.',
    start:
      'Spara ett recept med ingredienser och antal portioner. Öppna Mat för veckan och välj en dag för middagen.',
    tip: 'Ingredienser från planerade recept hamnar på veckans inköpslista. Dina favoritmarkeringar är privata även i en grupp.',
  },
  meals: {
    title: 'Mat för veckan',
    purpose: 'Planera middagar utifrån vad som redan händer under veckan.',
    start:
      'Välj en dag och ett recept. Justera antalet portioner eller skriv in en egen rätt.',
    tip: 'Inköpslistan räknar mängder från recept. Skriv själv upp det du behöver för en rätt utan recept.',
  },
  shopping: {
    title: 'Inköpslista',
    purpose:
      'Här samlas ingredienser till veckans middagar och varor du lägger till själv.',
    start: 'Markera det som finns hemma. Bocka av resten medan du handlar.',
    tip: 'Med Planera inköp kan du välja vem som handlar och när. Inköpet sparas som en uppgift och syns i kalendern.',
  },
  finance: {
    title: 'Ekonomi',
    purpose:
      'Följ dina tillgångar och skulder över tid. Du fyller själv i beloppen.',
    start:
      'Välj Ny post och ange ett belopp och en valuta. Välj Spara historik för att kunna jämföra med ett senare datum.',
    tip: 'Sparande och utgifter visar din plan. Kapitalscenarier låter dig prova olika antaganden utan att ändra dina saldon.',
  },
  planning: {
    title: 'Sparande och utgifter',
    purpose:
      'Se vilket sparande och vilka större utgifter du planerar för en viss månad.',
    start: 'Välj månad och lägg till en sparplan eller en utgift med datum.',
    tip: 'Beloppen är planer. Dina saldon och framstegen i dina mål ändras bara när du uppdaterar dem.',
  },
  scenarios: {
    title: 'Kapitalscenarier',
    purpose:
      'Jämför två möjliga utvecklingar för ett sparande utifrån dina egna antaganden.',
    start:
      'Ange startbelopp, månadssparande och antal år. Prova två olika räntor och jämför resultaten.',
    tip: 'Resultaten är räkneexempel. Välj Spara jämförelse om du vill behålla dina antaganden.',
  },
  account: {
    title: 'Profil och inställningar',
    purpose: 'Här väljer du vilket namn som visas och hur menyn ser ut.',
    start:
      'Ändra namnet och välj Spara namn. Prova Kompakt meny om du vill få plats med fler val på skärmen.',
    tip: 'Menyvalet gäller i den här webbläsaren. Under Integritet och delning kan du granska dina delade reflektioner.',
  },
  groups: {
    title: 'Grupper och medlemskap',
    purpose: 'En grupp har en egen arbetsyta där ni kan planera tillsammans.',
    start:
      'Öppna en grupp eller ge en ny grupp ett namn. Gruppägaren kan skapa en inbjudningslänk och skicka den till rätt person.',
    tip: 'Ditt innehåll i Mitt liv förblir privat. Du väljer själv om du vill dela en kopia av en reflektion.',
  },
  members: {
    title: 'Medlemmar',
    purpose:
      'Se vilka som har tillgång till gruppen och vem som är gruppägare.',
    start:
      'Välj Öppna gruppens överblick för att börja planera. Som ägare kan du bjuda in fler och hantera medlemmar här.',
    tip: 'Även nya medlemmar kan läsa gruppens innehåll och de kopior som fortfarande delas med gruppen.',
  },
  join: {
    title: 'Gruppinbjudan',
    purpose: 'Du har fått en inbjudan att planera tillsammans i en grupp.',
    start:
      'Kontrollera gruppnamnet och att du är inloggad med rätt konto innan du accepterar.',
    tip: 'Du behåller din privata arbetsyta när du går med.',
  },
} satisfies Record<string, Guide>;
