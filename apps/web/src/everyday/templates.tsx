import { useState } from 'react';
import { Button, Field, Textarea, Select } from '@kompass/design-system';
import {
  templateSchema,
  type Template,
  type EverydayView,
} from '@kompass/contracts/everyday';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { SaveForm, styles, useEditor } from '../planning/shared';
import { em } from './messages';
export function Templates({
  id,
  session,
  data,
  refresh,
}: {
  id: string;
  session: Session;
  data: EverydayView;
  refresh: () => Promise<EverydayView>;
}) {
  const editor = useEditor<Template | null>(),
    [showArchived, setShowArchived] = useState(false),
    endpoint = '/api/workspaces/' + id + '/checklist-templates';
  const write = (template: Template | null, input: object) =>
    api(
      endpoint + (template ? '/' + template.id + '/edit' : ''),
      templateSchema,
      {
        method: 'POST',
        csrf: session.csrfToken,
        body: template
          ? { ...input, expectedVersion: template.version }
          : input,
      },
    );
  return (
    <section aria-label={em.templates} className={styles.page}>
      <h2>{em.templates}</h2>
      <p>{em.templateHint}</p>
      {editor.value !== undefined ? (
        <section className={styles.card}>
          <SaveForm
            key={(editor.value?.id ?? 'new') + '-' + editor.value?.version}
            label={em.saveTemplate}
            secondary={
              <Button type="button" onClick={() => editor.open(undefined)}>
                {em.cancel}
              </Button>
            }
            reload={async () => {
              const fresh = await refresh();
              editor.open(
                fresh.templates.find((t) => t.id === editor.value?.id) ?? null,
              );
            }}
            action={async (d) => {
              const template = editor.value ?? null;
              await write(template, {
                title: String(d.get('title')),
                entries: String(d.get('entries'))
                  .split(/\r?\n/)
                  .map((x) => x.trim())
                  .filter(Boolean),
                ...(template ? { archived: template.archived } : {}),
              });
              editor.finish();
              await refresh();
            }}
          >
            <Field
              label={em.templateTitle}
              name="title"
              required
              maxLength={80}
              defaultValue={editor.value?.title ?? ''}
            />
            <Textarea
              label={em.templateEntries}
              name="entries"
              required
              maxLength={6030}
              defaultValue={editor.value?.entries.join('\n') ?? ''}
            />
          </SaveForm>
        </section>
      ) : (
        <Button onClick={() => editor.open(null)}>{em.newTemplate}</Button>
      )}
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
        />
        {em.showArchivedTemplates}
      </label>
      {!data.templates.length && <p>{em.emptyTemplates}</p>}
      <div className={styles.cards}>
        {data.templates
          .filter((t) => showArchived || !t.archived)
          .map((t) => (
            <article key={t.id} aria-label={t.title} className={styles.card}>
              <h3>{t.title}</h3>
              {t.archived && <p>{em.archived}</p>}
              <ol>
                {t.entries.map((entry, i) => (
                  <li className={styles.text} key={i}>
                    {entry}
                  </li>
                ))}
              </ol>
              <div className={styles.page}>
                <Button onClick={() => editor.open(t)}>
                  {em.editTemplate}
                </Button>
                <SaveForm
                  key={t.version}
                  label={t.archived ? em.restoreTemplate : em.archiveTemplate}
                  reload={async () => {
                    await refresh();
                  }}
                  action={async () => {
                    await write(t, { ...t, archived: !t.archived });
                    await refresh();
                  }}
                />
              </div>
            </article>
          ))}
      </div>
    </section>
  );
}
export function TemplateApply({
  templates,
  apply,
  reload,
}: {
  templates: Template[];
  apply: (id: string) => Promise<void>;
  reload: () => Promise<void>;
}) {
  const active = templates.filter((t) => !t.archived);
  if (!active.length) return null;
  return (
    <SaveForm
      label={em.applyTemplate}
      action={(d) => apply(String(d.get('templateId')))}
      reload={reload}
    >
      <Select label={em.template} name="templateId" required defaultValue="">
        <option value="">{em.chooseTemplate}</option>
        {active.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
          </option>
        ))}
      </Select>
    </SaveForm>
  );
}
