import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { TemplateInput } from '@kompass/contracts/everyday';
import { withActor } from './groups';
import { requireWorkspace } from './planning';
import { expectVersion } from './annual';
import { readTasks, readTemplates } from './everyday';
export function createChecklistStore(pool: pg.Pool) {
  return {
    list(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        return { templates: await readTemplates(c, w) };
      });
    },
    save(
      actor: string,
      w: string,
      input: TemplateInput,
      id?: string,
      expected?: number,
      archived = false,
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        if (id)
          expectVersion(
            (await readTemplates(c, w)).find((t) => t.id === id) ?? null,
            expected!,
          );
        const saved = (
          await c.query(
            id
              ? 'UPDATE kompass.checklist_templates SET title=$2,entries=$3,archived=$4,version=version+1 WHERE workspace_id=$1 AND id=$5 RETURNING id'
              : 'INSERT INTO kompass.checklist_templates(workspace_id,title,entries) VALUES($1,$2,$3) RETURNING id',
            id
              ? [w, input.title, input.entries, archived, id]
              : [w, input.title, input.entries],
          )
        ).rows[0];
        return (await readTemplates(c, w)).find((t) => t.id === saved.id)!;
      });
    },
    apply(
      actor: string,
      w: string,
      taskId: string,
      templateId: string,
      expected: number,
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const task = (await readTasks(c, w)).find((t) => t.id === taskId);
        expectVersion(task ?? null, expected);
        const template = (await readTemplates(c, w)).find(
          (t) => t.id === templateId && !t.archived,
        );
        if (!template || task!.checklist.length + template.entries.length > 30)
          throw new Error('INVALID_INPUT');
        const entries = [
          ...task!.checklist,
          ...template.entries.map((text) => ({
            id: randomUUID(),
            text,
            done: false,
          })),
        ];
        await c.query(
          'UPDATE kompass.tasks SET checklist=$3,version=version+1 WHERE workspace_id=$1 AND id=$2',
          [w, taskId, JSON.stringify(entries)],
        );
        return (await readTasks(c, w)).find((t) => t.id === taskId)!;
      });
    },
  };
}
