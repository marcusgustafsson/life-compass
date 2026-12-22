import { useEffect, useRef, useState } from 'react';
import { Button, Field, Select } from '@kompass/design-system';
import {
  mealCommand,
  type Meal,
  type Recipe,
  type MealCommand,
} from '@kompass/contracts/food';
import { ApiError } from '../account/api';
import { SaveForm } from '../planning/shared';
import { f } from './messages';
import { mm } from './meal-messages';
import css from './meal.module.css';

export type Draft = {
  date: string;
  meal: Meal | undefined;
  recipes: Recipe[];
  preferred: Recipe | undefined;
  recent: string[];
};
export function MealEditor({
  draft,
  cancel,
  save,
  reload,
}: {
  draft: Draft;
  cancel: () => void;
  save: (command: MealCommand) => Promise<void>;
  reload: () => Promise<void>;
}) {
  const { date, meal, recipes, preferred, recent } = draft;
  const current = recipes.find((r) => r.id === meal?.recipeId);
  const [mode, setMode] = useState(
    meal ? (meal.snapshot ? 'servings' : 'edit') : 'replace',
  );
  const [kind, setKind] = useState<Meal['kind']>(
    meal?.kind ?? (recipes.length ? 'recipe' : 'text'),
  );
  const [filter, show] = useState('all');
  const [recipeId, pick] = useState(preferred?.id ?? '');
  const [portions, setPortions] = useState(
    String(meal?.servings ?? preferred?.servings ?? 4),
  );
  const [busy, saving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.querySelector('select')?.focus(), []);
  const choices =
    filter === 'recent'
      ? recent.flatMap((id) => recipes.filter((r) => r.id === id))
      : filter === 'favorites'
        ? recipes.filter((r) => r.favorite)
        : recipes;
  const selected = choices.find((r) => r.id === recipeId);
  const transfer = mode === 'move' || mode === 'copy';
  const choosing = mode === 'replace' || mode === 'edit';
  return (
    <div ref={ref} className={css.editor}>
      <SaveForm
        label={mode === 'remove' ? mm.remove : mm.save}
        secondary={
          <Button disabled={busy} onClick={cancel}>
            {f.cancel}
          </Button>
        }
        messages={{ CONFLICT: mm.conflict, INVALID_INPUT: mm.invalid }}
        reload={reload}
        action={async (data) => {
          const base = { date, expected: meal?.revision ?? null };
          const servings = Number(portions);
          const recipe = mode === 'refresh' ? current : selected;
          const parsed = mealCommand.safeParse({
            ...base,
            ...(transfer
              ? { action: mode, target: data.get('target') }
              : mode === 'remove'
                ? { action: mode }
                : mode === 'servings'
                  ? { action: mode, servings }
                  : mode === 'refresh' || kind === 'recipe'
                    ? {
                        action: 'recipe',
                        recipeId: recipe?.id,
                        recipeVersion: recipe?.version,
                        servings,
                      }
                    : { action: kind, title: data.get('title'), servings }),
          });
          if (!parsed.success) throw new ApiError(400, 'INVALID_INPUT');
          saving(true);
          try {
            await save(parsed.data);
          } finally {
            saving(false);
          }
        }}
      >
        {meal && (
          <Select
            label={mm.change}
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            {meal.snapshot ? (
              <option value="servings">{mm.adjust}</option>
            ) : (
              <option value="edit">{mm.edit}</option>
            )}
            {current && current.version !== meal.recipeVersion && (
              <option value="refresh">{mm.refresh}</option>
            )}
            <option value="replace">{mm.replace}</option>
            <option value="move">{mm.move}</option>
            <option value="copy">{mm.copy}</option>
            <option value="remove">{mm.remove}</option>
          </Select>
        )}
        {transfer ? (
          <Field
            name="target"
            type="date"
            label={mm.target}
            hint={mm.targetHint}
            required
            min="1900-01-01"
            max="2200-12-28"
          />
        ) : (
          mode !== 'remove' && (
            <>
              {mode === 'refresh' && current && (
                <p>{mm.fresh(current.title)}</p>
              )}
              {choosing && (
                <>
                  <Select
                    label={mm.kind}
                    value={kind}
                    onChange={(e) => setKind(e.target.value as Meal['kind'])}
                  >
                    {(['recipe', 'text', 'leftovers', 'out'] as const).map(
                      (k) => (
                        <option key={k} value={k}>
                          {mm[k]}
                        </option>
                      ),
                    )}
                  </Select>
                  {kind === 'recipe' ? (
                    <>
                      <Select
                        label={mm.filter}
                        value={filter}
                        onChange={(e) => {
                          show(e.target.value);
                          pick('');
                        }}
                      >
                        <option value="all">{f.all}</option>
                        <option value="favorites">{f.favorites}</option>
                        <option value="recent">{mm.recent}</option>
                      </Select>
                      <Select
                        label={mm.select}
                        required
                        value={recipeId}
                        onChange={(e) => {
                          pick(e.target.value);
                          const r = choices.find(
                            (r) => r.id === e.target.value,
                          );
                          if (r) setPortions(String(r.servings));
                        }}
                      >
                        <option value="">
                          {choices.length ? mm.empty : mm.none}
                        </option>
                        {choices.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                          </option>
                        ))}
                      </Select>
                      {selected && (
                        <p>
                          {f.minutes(selected.prep + selected.cook)} ·{' '}
                          {f.portions(selected.servings)}
                        </p>
                      )}
                    </>
                  ) : (
                    <Field
                      key={kind + mode}
                      label={kind === 'text' ? mm.dish : mm.note}
                      required={kind === 'text'}
                      maxLength={100}
                      name="title"
                      defaultValue={
                        mode === 'edit' && meal?.kind === kind ? meal.title : ''
                      }
                    />
                  )}
                </>
              )}
              <Field
                type="number"
                label={f.servings}
                min={1}
                max={100}
                required
                value={portions}
                onChange={(e) => setPortions(e.target.value)}
              />
            </>
          )
        )}
      </SaveForm>
    </div>
  );
}
