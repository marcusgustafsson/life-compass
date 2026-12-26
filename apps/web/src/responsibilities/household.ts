import { createContext, useContext } from 'react';
import { names, m } from './copy';
import { people } from './model';
type Household = {
  members: { id: string; name: string }[];
  weeks: string[];
  history: string[];
  live: boolean;
  error: string;
  pending: boolean;
  reload?: () => void;
};
const demoWeeks = ['v. 47', 'v. 48', 'v. 49', 'v. 50'];
export const HouseholdContext = createContext<Household>({
  members: people.map((id) => ({ id, name: names[id] })),
  weeks: demoWeeks,
  history: demoWeeks,
  live: false,
  error: '',
  pending: false,
});
export function useHousehold() {
  const context = useContext(HouseholdContext);
  const ids = context.members.map((member) => member.id);
  const options = ['both', 'rotate', 'later', 'skip'] as const;
  const label = (id: string) =>
    context.members.find((member) => member.id === id)?.name ??
    options.map((key) => (key === id ? names[key] : undefined)).find(Boolean) ??
    m.former;
  const tone = (id: string) =>
    ids.includes(id)
      ? ['alex', 'marcus', 'third', 'fourth'][ids.indexOf(id) % 4]
      : (options.find((key) => key === id) ?? 'later');
  return { ...context, ids, options: [...ids, ...options], label, tone };
}
