import { useFormGuard } from '../weekly/draft-guard';
import { useEffect, useId, useRef, useState } from 'react';
import { Button, Field, Select } from '@kompass/design-system';
import { grocery, unit, type Grocery } from '@kompass/contracts/food';
import { sm } from './shopping-messages';
import { f } from './messages';
import css from './shopping.module.css';

export function GroceryForm({
  initial,
  input,
  disabled,
  stale = false,
  save,
  cancel,
}: {
  input?: React.RefObject<HTMLInputElement | null> | undefined;
  initial?: Grocery | undefined;
  disabled: boolean;
  stale?: boolean;
  save: (item: Grocery) => Promise<boolean>;
  cancel: () => void;
}) {
  const { canReset, ...guard } = useFormGuard();
  const options = useId();
  const local = useRef<HTMLInputElement>(null);
  const name = input ?? local;
  const extra = useRef<HTMLDetailsElement>(null);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    if (initial) name.current?.focus();
  }, [initial, name]);
  return (
    <form
      {...guard}
      className={css.form}
      onSubmit={async (e) => {
        e.preventDefault();
        if (stale) return;
        const form = e.currentTarget;
        const data = new FormData(form);
        const text = (key: string) => String(data.get(key) ?? '').trim();
        const item = grocery.safeParse({
          name: text('name'),
          quantity: text('quantity').replace(',', '.') || null,
          unit: text('unit') || null,
          category: text('category') || f.other,
          ...(text('shoppingName')
            ? { shoppingName: text('shoppingName') }
            : {}),
        });
        setInvalid(!item.success);
        if (!item.success) {
          if (extra.current) extra.current.open = true;
          return;
        }
        if ((await save(item.data)) && !initial) {
          form.reset();
          if (extra.current) extra.current.open = false;
          name.current?.focus();
        }
      }}
    >
      <fieldset disabled={disabled}>
        <div className={css.add}>
          <Field
            ref={name}
            name="name"
            label={sm.name}
            required
            maxLength={100}
            placeholder={sm.placeholder}
            autoComplete="off"
            defaultValue={initial?.name}
            onChange={(event) => {
              const identity =
                event.currentTarget.form?.elements.namedItem('shoppingName');
              if (identity instanceof HTMLInputElement) identity.value = '';
            }}
          />
          <Button type="submit" disabled={stale}>
            {initial ? sm.save : sm.add}
          </Button>
          {canReset && !initial && (
            <Button
              type="reset"
              onClick={() => {
                setInvalid(false);
                name.current?.focus();
              }}
            >
              {sm.discard}
            </Button>
          )}
          {initial && <Button onClick={cancel}>{f.cancel}</Button>}
        </div>
        <details ref={extra} open={!!initial}>
          <summary>{sm.details}</summary>
          <div className={css.fields}>
            <Field
              name="quantity"
              label={sm.amount}
              maxLength={11}
              inputMode="decimal"
              defaultValue={initial?.quantity?.replace('.', ',')}
            />
            <Select
              label={sm.unit}
              name="unit"
              defaultValue={initial?.unit ?? ''}
            >
              <option value="">{f.missing}</option>
              {unit.options.map((k) => (
                <option key={k} value={k}>
                  {f.units[k]}
                </option>
              ))}
            </Select>
            <Field
              label={f.shopping}
              name="category"
              list={options}
              placeholder={f.other}
              defaultValue={initial?.category}
              maxLength={60}
            />
            <datalist id={options}>
              {sm.categories.map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>
          </div>
          <Field
            label={sm.match}
            name="shoppingName"
            maxLength={100}
            defaultValue={initial?.shoppingName}
            hint={sm.matchHint}
          />
        </details>
      </fieldset>
      {invalid && <p role="alert">{sm.validation}</p>}
    </form>
  );
}
