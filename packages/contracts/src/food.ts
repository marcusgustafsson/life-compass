import { z } from 'zod';
import { calendarDate, dinnerSummary } from './calendar';
import { weekDate } from './weekly';
import { taskSchema } from './everyday';
const validText = (s: string) =>
  !s.includes(String.fromCharCode(0)) && !/[\uD800-\uDFFF]/u.test(s);
const line = (max: number) =>
  z.string().trim().min(1).max(max).refine(validText);
const optionalText = (max: number) =>
  z.string().trim().max(max).refine(validText);
export const unit = z.enum([
  'g',
  'kg',
  'ml',
  'dl',
  'l',
  'tsp',
  'tbsp',
  'piece',
  'package',
]);
export const quantity = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,5})(?:\.\d{1,4})?$/)
  .refine((v) => /[1-9]/.test(v));
export const ingredient = z
  .strictObject({
    name: line(100),
    shoppingName: line(100).optional(),
    quantity: quantity.nullable(),
    unit: unit.nullable(),
    category: line(60),
    preparation: optionalText(160),
    note: optionalText(160),
    optional: z.boolean(),
  })
  .refine((row) => (row.unit === null) === (row.quantity === null));
const labels = z.array(line(40)).max(12);
const minutes = z.number().int().min(0).max(1440);
export const recipeContent = z.strictObject({
  title: line(100),
  description: optionalText(1000),
  source: optionalText(1500).refine((value) => {
    if (!value) return true;
    if (!/^https:\/\/[^\s/@?#\\]+(?:[/?#]|$)/i.test(value)) return false;
    try {
      const u = new URL(value);
      return u.protocol === 'https:' && !u.username && !u.password;
    } catch {
      return false;
    }
  }),
  prep: minutes,
  cook: minutes,
  servings: z.number().int().min(1).max(100),
  categories: labels,
  tags: labels,
  ingredients: z.array(ingredient).min(1).max(50),
  steps: z.array(line(1000)).min(1).max(30),
});
const uuid = z.uuid().transform((id) => id.toLowerCase()),
  version = z.number().int().positive().max(2147483647);
export const recipeCreate = recipeContent.extend({ id: uuid });
export const recipeEdit = recipeCreate.extend({
  expectedVersion: version,
  archived: z.boolean(),
});
export const favoriteInput = z.strictObject({ favorite: z.boolean() });
export const recipeDTO = recipeCreate.extend({
  workspaceId: z.uuid(),
  version,
  archived: z.boolean(),
  favorite: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export const recipeQuery = z
  .strictObject({
    archive: z.literal('yes').optional(),
    after: uuid.optional(),
  })
  .refine((q) => !q.after || q.archive === 'yes');
export const recipeList = z.object({
  next: z.uuid().nullable(),
  items: z.array(recipeDTO).max(200),
});
export type Recipe = z.infer<typeof recipeDTO>;
export type Content = z.infer<typeof recipeContent>;
export type Ingredient = z.infer<typeof ingredient>;
export function contentOf(recipe: Content): Content {
  const {
    title,
    description,
    source,
    prep,
    cook,
    servings,
    categories,
    tags,
    ingredients,
    steps,
  } = recipe;
  return {
    title,
    description,
    source,
    prep,
    cook,
    servings,
    categories,
    tags,
    ingredients,
    steps,
  };
}

const mealDay = z.iso
  .date()
  .refine((day) => day >= '1900-01-01' && day <= '2200-12-28');
const dateAndRevision = { date: mealDay, expected: uuid };
const slot = {
  date: mealDay,
  expected: uuid.nullable(),
  servings: recipeContent.shape.servings,
};
export const mealCommand = z.discriminatedUnion('action', [
  z.strictObject({
    ...slot,
    action: z.literal('recipe'),
    recipeId: uuid,
    recipeVersion: version,
  }),
  z.strictObject({ ...slot, action: z.literal('text'), title: line(100) }),
  z.strictObject({
    ...slot,
    action: z.enum(['leftovers', 'out']),
    title: optionalText(100),
  }),
  z.strictObject({
    ...dateAndRevision,
    action: z.literal('servings'),
    servings: slot.servings,
  }),
  z.strictObject({ ...dateAndRevision, action: z.literal('remove') }),
  z.strictObject({
    ...dateAndRevision,
    action: z.enum(['move', 'copy']),
    target: mealDay,
  }),
]);
export const mealDTO = z.object({
  date: mealDay,
  revision: uuid,
  kind: dinnerSummary.shape.kind,
  title: optionalText(100),
  servings: slot.servings,
  recipeId: uuid.nullable(),
  recipeVersion: version.nullable(),
  snapshot: recipeContent.nullable(),
});
export const mealWeek = z.object({
  meals: z.array(mealDTO).max(7),
  recent: z.array(uuid).max(10),
});
export type Meal = z.infer<typeof mealDTO>;
export type MealCommand = z.infer<typeof mealCommand>;

export const grocery = z
  .strictObject({
    name: line(100),
    category: line(60),
    shoppingName: line(100).optional(),
    quantity: quantity.nullable(),
    unit: unit.nullable(),
  })
  .refine((row) => (row.unit === null) === (row.quantity === null));
const token = z.string().regex(/^[a-f0-9]{64}$/);
const ref = { id: token, expected: token };
const fulfillment = z.enum(['open', 'purchased', 'home']);
export const shoppingCommand = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('assign'),
    requestId: uuid,
    assigneeId: uuid,
    plannedDate: calendarDate,
    expectedVersion: version.nullable(),
  }),
  z.strictObject({ action: z.literal('add'), requestId: uuid, item: grocery }),
  z.strictObject({
    action: z.literal('recipe'),
    requestId: uuid,
    recipeId: uuid,
    recipeVersion: version,
    servings: recipeContent.shape.servings,
  }),
  z.strictObject({
    action: z.literal('edit'),
    requestId: uuid,
    id: uuid,
    expected: uuid,
    item: grocery,
  }),
  z.strictObject({
    action: z.literal('drop'),
    requestId: uuid,
    id: uuid,
    expected: uuid,
  }),
  z.strictObject({
    action: z.literal('mark'),
    requestId: uuid,
    ...ref,
    status: fulfillment,
  }),
  z.strictObject({
    action: z.literal('clear'),
    requestId: uuid,
    purchased: z.array(z.strictObject(ref)).min(1).max(850),
  }),
]);
const addition = z.object({
  id: uuid,
  revision: uuid,
  item: grocery.nullable(),
  title: z.string(),
  servings: recipeContent.shape.servings.nullable(),
});
const source = z.object({
  origin: z.enum(['manual', 'recipe', 'meal']),
  additionId: uuid.nullable(),
  date: z.string(),
  line: z.number().int().nonnegative(),
  name: z.string(),
  title: z.string(),
  amount: z.string(),
  unit: unit.nullable(),
});
export const shoppingItem = z.object({
  id: token,
  revision: token,
  name: z.string(),
  category: z.string(),
  amount: z.string(),
  unit: unit.nullable(),
  status: fulfillment,
  sources: z.array(source),
});
export const shoppingList = z.object({
  assignees: z.array(z.object({ id: z.uuid(), name: z.string() })),
  task: taskSchema
    .pick({
      id: true,
      title: true,
      assigneeId: true,
      assigneeName: true,
      plannedDate: true,
      archived: true,
      status: true,
      version: true,
    })
    .nullable(),
  items: z.array(shoppingItem).max(850),
  additions: z.array(addition).max(500),
});
export type Grocery = z.infer<typeof grocery>;
export type ShoppingCommand = z.infer<typeof shoppingCommand>;
export type ShoppingItem = z.infer<typeof shoppingItem>;
export type ShoppingList = z.infer<typeof shoppingList>;

export const foodDashboard = z.object({
  today: calendarDate,
  week: weekDate,
  meals: z
    .array(
      dinnerSummary.extend({
        revision: uuid,
        servings: recipeContent.shape.servings,
        prep: minutes,
        cook: minutes,
      }),
    )
    .max(7),
  shopping: z.object({
    total: z.number().int().nonnegative(),
    remaining: z.number().int().nonnegative(),
    assignee: z.string().nullable(),
    plannedDate: z.iso.date().nullable(),
    former: z.boolean(),
    items: z
      .array(
        shoppingItem.pick({
          id: true,
          revision: true,
          name: true,
          unit: true,
          amount: true,
        }),
      )
      .max(4),
  }),
});
export type FoodDashboard = z.infer<typeof foodDashboard>;
