import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { workspaceParams } from '@kompass/contracts/planning';
import {
  foodDashboard,
  shoppingCommand,
  shoppingList,
  mealCommand,
  mealWeek,
  recipeCreate,
  recipeDTO,
  recipeEdit,
  recipeList,
  recipeQuery,
  favoriteInput,
} from '@kompass/contracts/food';
import { weekDate } from '@kompass/contracts/weekly';
import {
  createShoppingStore,
  createMealStore,
  createFoodStore,
} from '@kompass/database/food';
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
const error = json(z.object({ code: z.string() }));
const responses = (schema: z.ZodType) => ({
  200: json(schema),
  400: error,
  401: error,
  403: error,
  404: error,
  409: error,
});
const params = workspaceParams.extend({ recipeId: z.uuid().toLowerCase() });
export function registerFoodRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createFoodStore(pool),
    root = '/api/workspaces/:id/food/recipes';
  app.get(
    root,
    {
      schema: {
        params: json(workspaceParams),
        querystring: json(recipeQuery),
        response: responses(recipeList),
      },
    },
    (req) =>
      store.list(
        actor(req),
        workspaceParams.parse(req.params).id,
        recipeQuery.parse(req.query),
      ),
  );
  function write(body: z.ZodType, path: z.ZodType = params) {
    return {
      preValidation: async (req: FastifyRequest) => {
        body.parse(req.body);
      },
      schema: {
        params: json(path),
        body: json(body),
        response: responses(recipeDTO),
      },
    };
  }
  app.post(root, write(recipeCreate, workspaceParams), (req) =>
    store.create(actor(req), workspaceParams.parse(req.params).id, req.body),
  );
  app.post(root + '/:recipeId/edit', write(recipeEdit), (req) => {
    const { id, recipeId } = params.parse(req.params);
    return store.edit(actor(req), id, recipeId, req.body);
  });
  app.post(root + '/:recipeId/favorite', write(favoriteInput), (req) => {
    const { id, recipeId } = params.parse(req.params);
    return store.favorite(
      actor(req),
      id,
      recipeId,
      favoriteInput.parse(req.body).favorite,
    );
  });

  const meals = createMealStore(pool),
    weeks = '/api/workspaces/:id/food/weeks/:week',
    weekParams = workspaceParams.extend({ week: weekDate });
  function weeklyResource(
    url: string,
    command: z.ZodType,
    view: z.ZodType,
    load: (actor: string, id: string, week: string) => Promise<unknown>,
    save: (
      actor: string,
      id: string,
      week: string,
      body: unknown,
    ) => Promise<unknown>,
  ) {
    const schema = { params: json(weekParams), response: responses(view) };
    app.get(url, { schema }, (req) => {
      const { id, week } = weekParams.parse(req.params);
      return load(actor(req), id, week);
    });
    app.post(
      url,
      {
        schema: { ...schema, body: json(command) }, // Ajv's default removeAdditional mutates strict union branches while probing them.
        validatorCompiler:
          ({ httpPart }) =>
          (input) => {
            const result = (
              httpPart === 'params' ? weekParams : command
            ).safeParse(input);
            return result.success
              ? { value: result.data }
              : { error: result.error };
          },
      },
      (req) => {
        const { id, week } = weekParams.parse(req.params);
        return save(actor(req), id, week, req.body);
      },
    );
  }
  weeklyResource(weeks, mealCommand, mealWeek, meals.read, meals.save);
  const shopping = createShoppingStore(pool);
  app.get(
    '/api/workspaces/:id/food/dashboard',
    {
      schema: {
        params: json(workspaceParams),
        response: responses(foodDashboard),
      },
    },
    (req) =>
      shopping.dashboard(actor(req), workspaceParams.parse(req.params).id),
  );
  weeklyResource(
    '/api/workspaces/:id/food/shopping/:week',
    shoppingCommand,
    shoppingList,
    shopping.list,
    shopping.save,
  );
}
