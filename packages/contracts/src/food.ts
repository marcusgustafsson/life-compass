import { z } from 'zod';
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
  version = z.number().int().positive();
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
