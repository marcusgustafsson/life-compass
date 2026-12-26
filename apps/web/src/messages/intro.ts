import { m } from '../overview/messages';
import { sv } from './sv';
import { guides, type Guide } from './help';
import type { IconName } from '../ui/icon';

export const intro = {
  title: 'Så fungerar ' + sv.brand,
  welcome: 'Vad vill du få mer tid för?',
  invitation:
    'Utforska vad du behöver och hur ni kan planera tillsammans i sex korta steg. Guiden finns också på överblicken.',
  about: (title: string) => 'Om ' + title,
  step: (index: number, count: number) => 'Steg ' + index + ' av ' + count,
  next: 'Nästa',
  previous: 'Tillbaka',
  close: 'Stäng guiden',
  done: 'Klar',
  example: 'Till exempel',
  tips: 'Visa korta sidtips',
  lifetime: 'Sidtipsen visas tills du laddar om eller loggar ut.',
  note: 'Sidtips',
  more: 'Läs mer',
  hide: 'Dölj sidtips',
};

export type Topic =
  'workspace' | 'together' | 'direction' | 'everyday' | 'progress' | 'settings';
type Chapter = {
  title: string;
  lead: string;
  example: string;
  items: [IconName, string | Guide, string][];
};
export const order: Topic[] = [
  'workspace',
  'together',
  'direction',
  'everyday',
  'progress',
  'settings',
];

export function chapters(group: boolean): Record<Topic, Chapter> {
  return {
    workspace: {
      title: 'Din arbetsyta',
      lead: 'Börja på egen hand eller planera tillsammans. Du växlar mellan arbetsytorna i menyn ”Visa arbetsyta”.',
      example:
        'Du kan ha en privat idé om en utflykt och senare planera själva turen i gruppen.',
      items: [
        [
          'overview',
          guides.overview,
          'Börja med en fråga och se vad som väntar i veckan.',
        ],
        [
          'lock',
          m.personal,
          'Här gör du egna planer. Gruppmedlemmar kan inte se dem.',
        ],
        [
          'people',
          'Vårt liv',
          'Här planerar ni tillsammans. Alla i gruppen kan läsa era gemensamma planer.',
        ],
        [
          'overview',
          sv.combined,
          'Se veckan från flera arbetsytor. Inget delas för att du tittar här.',
        ],
      ],
    },
    together: {
      title: m.togetherSection,
      lead: group
        ? 'Vad vill ni förstå bättre hos varandra? Skriv bara sådant som alla i gruppen får se.'
        : 'Hur har du det just nu? Börja med en egen reflektion. Du väljer själv om du vill dela något.',
      example:
        'En längtan efter mer tid ihop kan bli början på ett samtal om vad ni saknar.',
      items: [
        [
          'heart',
          guides.relationship,
          'Lyssna på varandra och välj en liten förändring tillsammans.',
        ],
        [
          'heart',
          group ? guides.sharedWellbeing : guides.wellbeing,
          'Beskriv hur du mår och välj om du vill dela med en person.',
        ],
        ['compass', guides.compass, 'Sätt ord på vad som betyder mest.'],
        [
          'wheel',
          group ? guides.groupWheel : guides.wheel,
          group
            ? 'Prata om hur ni har det och vad ni vill ändra tillsammans.'
            : 'Se vad som känns bra och vad du vill förändra.',
        ],
        [
          'home',
          guides.family,
          'Planera tid tillsammans och spara det ni vill minnas.',
        ],
        [
          'project',
          guides.exercises,
          'Utforska värderingar, tid och energi med hjälp av frågor.',
        ],
      ],
    },
    direction: {
      title: m.direction,
      lead: 'Vad vill du ge mer plats åt? Välj något du längtar efter och fundera på vad som behövs.',
      example:
        '”Jag vill vara mer ute” kan bli ett mål om en utflykt i månaden.',
      items: [
        [
          'compass',
          guides.dreams,
          'Samla idéer som ännu inte behöver ett datum.',
        ],
        ['calendar', guides.year, 'Låt årstider, planer och ledig tid mötas.'],
        [
          'goal',
          guides.goals,
          'Beskriv vad du vill uppnå och följ hur det går.',
        ],
        [
          'finance',
          guides.finance,
          'Följ dina saldon och planera sparande och utgifter.',
        ],
      ],
    },
    everyday: {
      title: m.everyday,
      lead: 'Vad får plats den här veckan? Ge också utrymme för vila och för varandra.',
      example:
        'Lägg utflykten i kalendern på lördag och skapa uppgiften ”Packa matsäck”.',
      items: [
        [
          'calendar',
          guides.week,
          'Välj vad som är viktigt och hur ni kan hjälpas åt.',
        ],
        ['calendar', guides.calendar, 'Boka tid och se när något händer.'],
        ['project', guides.projects, 'Samla uppgifter som hör ihop.'],
        [
          'tasks',
          guides.tasks,
          'Skriv upp sådant du vill komma ihåg och använd checklistor.',
        ],
        [
          'food',
          guides.food,
          'Gå från recept till middagsplan och inköpslista.',
        ],
        [
          'repeat',
          guides.recurrence,
          'Skapa flera tillfällen för en uppgift eller händelse.',
        ],
      ],
    },
    progress: {
      title: sv.progress,
      lead: 'Vad vill du ta med dig från veckan? Följ upp veckan i Veckoplanering och längre perioder i Årshjulet.',
      example:
        'Efter utflykten kan du fundera på vad du vill göra igen. Skriv en ny reflektion i Livshjulet.',
      items: [
        [
          'calendar',
          guides.history,
          'Se vad du tog med dig från en tidigare vecka, månad eller ett helt år.',
        ],
        [
          'shared',
          group ? guides.groupShared : guides.shared,
          group
            ? 'Läs det som medlemmar har valt att dela med gruppen.'
            : 'Se och återkalla kopior som du har delat med grupper.',
        ],
      ],
    },
    settings: {
      title: sv.settings,
      lead:
        'Välj hur ' +
        sv.brand +
        ' ska kännas för dig och se vilka som ingår i dina grupper.',
      example:
        'Du kan bjuda in någon till en grupp och ändå behålla dina egna planer i Mitt liv.',
      items: [
        [
          'lock',
          guides.account,
          'Ändra namn, meny och se hur delning fungerar.',
        ],
        ['people', guides.groups, 'Skapa en grupp eller hantera medlemskap.'],
        [
          'bell',
          guides.reminders,
          'Välj om du vill ha privata påminnelser i ' + sv.brand + '.',
        ],
      ],
    },
  };
}
