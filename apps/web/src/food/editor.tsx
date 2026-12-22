import { useEffect, useRef, useState } from 'react';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import { recipeCreate, unit, type Content } from '@kompass/contracts/food';
import { ApiError } from '../account/api';
import { SaveForm, styles } from '../planning/shared';
import { f } from './messages';
import css from './food.module.css';

type Input = Content & { id: string };
const labels = (s: string) => [
  ...new Set(
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
export function RecipeEditor({
  initial,
  save,
  cancel,
  reload,
}: {
  initial?: Input | undefined;
  save: (input: Input) => Promise<void>;
  cancel: () => void;
  reload?: (() => Promise<void>) | undefined;
}) {
  const title = useRef<HTMLInputElement>(null);
  const [id] = useState(() => initial?.id ?? crypto.randomUUID());
  const [rows, setRows] = useState(() =>
    (initial?.ingredients ?? [undefined]).map((row) => ({
      key: crypto.randomUUID(),
      row,
    })),
  );
  const [validation, message] = useState('');
  useEffect(() => {
    title.current?.focus();
  }, []);
  return (
    <div className={styles.card}>
      <SaveForm
        label={f.save}
        secondary={<Button onClick={cancel}>{f.cancel}</Button>}
        {...(reload ? { reload } : {})}
        messages={{
          INVALID_INPUT: validation || f.invalid,
          RANGE_TOO_LARGE: f.full,
        }}
        action={async (data) => {
          const read = (key: string) => String(data.get(key) ?? '').trim();
          const parsed = recipeCreate.safeParse({
            id,
            title: read('title'),
            description: read('description'),
            source: read('source'),
            prep: Number(read('prep')),
            cook: Number(read('cook')),
            servings: Number(read('servings')),
            categories: labels(read('categories')),
            tags: labels(read('tags')),
            steps: read('steps')
              .split(/\r?\n/)
              .map((x) => x.trim())
              .filter(Boolean),
            ingredients: rows.map(({ key }) => ({
              name: read(key + 'name'),
              ...(read(key + 'shoppingName')
                ? { shoppingName: read(key + 'shoppingName') }
                : {}),
              quantity: read(key + 'quantity').replace(',', '.') || null,
              unit: read(key + 'unit') || null,
              category: read(key + 'category'),
              preparation: read(key + 'prep'),
              note: read(key + 'note'),
              optional: data.has(key + 'optional'),
            })),
          });
          if (!parsed.success) {
            const field = parsed.error.issues[0]?.path;
            message(
              field?.[0] === 'ingredients' && typeof field[1] === 'number'
                ? f.invalidRow(field[1] + 1)
                : f.invalid,
            );
            throw new ApiError(400, 'INVALID_INPUT');
          }
          message('');
          await save(parsed.data);
        }}
      >
        <Field
          ref={title}
          label={f.name}
          name="title"
          defaultValue={initial?.title ?? ''}
          required
          maxLength={100}
        />
        <div className={css.fields}>
          <Field
            label={f.servings}
            name="servings"
            type="number"
            min={1}
            max={100}
            defaultValue={initial?.servings ?? 4}
            required
          />
          <Field
            label={f.prep}
            name="prep"
            type="number"
            min={0}
            max={1440}
            defaultValue={initial?.prep ?? 0}
            required
          />
          <Field
            label={f.cook}
            name="cook"
            type="number"
            min={0}
            max={1440}
            defaultValue={initial?.cook ?? 0}
            required
          />
        </div>
        <div className={css.fields}>
          <Field
            label={f.categories}
            name="categories"
            hint={f.labelsHint}
            defaultValue={initial?.categories.join(', ')}
          />
          <Field
            label={f.tags}
            name="tags"
            hint={f.labelsHint}
            defaultValue={initial?.tags.join(', ')}
          />
        </div>
        <details>
          <summary>{f.options}</summary>
          <Textarea
            name="description"
            label={f.description}
            maxLength={1000}
            defaultValue={initial?.description}
          />
          <Field
            name="source"
            label={f.source}
            maxLength={1500}
            defaultValue={initial?.source}
          />
        </details>
        <div>
          <h2>{f.ingredients}</h2>
          <p className={styles.meta}>{f.hint}</p>
        </div>
        {rows.map(({ row, key }, i) => (
          <div className={css.row} key={key}>
            <div className={css.line}>
              <Field
                label={f.ingredient(i + 1)}
                name={key + 'name'}
                defaultValue={row?.name}
                onChange={(event) => {
                  const identity = event.currentTarget.form?.elements.namedItem(
                    key + 'shoppingName',
                  );
                  if (identity instanceof HTMLInputElement) identity.value = '';
                }}
                required
                maxLength={100}
              />
              <Field
                label={f.quantity(i + 1)}
                name={key + 'quantity'}
                defaultValue={row?.quantity?.replace('.', ',')}
                inputMode="decimal"
                maxLength={11}
              />
              <Select
                label={f.unit(i + 1)}
                name={key + 'unit'}
                defaultValue={row?.unit ?? ''}
              >
                <option value="">{f.missing}</option>
                {unit.options.map((u) => (
                  <option key={u} value={u}>
                    {f.units[u]}
                  </option>
                ))}
              </Select>
            </div>
            <div className={css.bar}>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  name={key + 'optional'}
                  defaultChecked={row?.optional}
                />
                {f.optional(i + 1)}
              </label>
              {rows.length > 1 && (
                <button
                  type="button"
                  className={css.link}
                  onClick={() => setRows(rows.filter((r) => r.key !== key))}
                >
                  {f.remove(i + 1)}
                </button>
              )}
            </div>
            <details>
              <summary>{f.extra}</summary>
              <div className={css.fields}>
                <Field
                  label={f.shopping}
                  name={key + 'category'}
                  defaultValue={row?.category ?? f.other}
                  maxLength={60}
                />
                <Field
                  label={f.shoppingName(i + 1)}
                  name={key + 'shoppingName'}
                  defaultValue={row?.shoppingName}
                  maxLength={100}
                  hint={f.matchHint}
                />
                <Field
                  label={f.prepNote}
                  name={key + 'prep'}
                  defaultValue={row?.preparation}
                  maxLength={160}
                />
                <Field
                  label={f.note}
                  name={key + 'note'}
                  defaultValue={row?.note}
                  maxLength={160}
                />
              </div>
            </details>
          </div>
        ))}
        {rows.length < 50 && (
          <Button
            onClick={() =>
              setRows([...rows, { key: crypto.randomUUID(), row: undefined }])
            }
          >
            {f.add}
          </Button>
        )}
        <Textarea
          label={f.instructions}
          name="steps"
          defaultValue={initial?.steps.join('\n')}
          required
          hint={f.stepsHint}
        />
      </SaveForm>
    </div>
  );
}
