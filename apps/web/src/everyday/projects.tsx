import { PageHeading } from '../page-help';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@kompass/design-system';
import {
  projectSchema,
  type EverydayView,
  type Project,
} from '@kompass/contracts/everyday';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { SaveForm, styles, useEditor } from '../planning/shared';
import { ProjectForm } from './forms';
import { em } from './messages';
export function Projects({
  id,
  session,
  data,
  refresh,
  projectId,
}: {
  id: string;
  session: Session;
  data: EverydayView;
  refresh: () => Promise<EverydayView>;
  projectId?: string | undefined;
}) {
  const editor = useEditor<Project | null>(),
    [showArchived, setShowArchived] = useState(false),
    endpoint = '/api/workspaces/' + id + '/projects';
  const current = data.projects.find((p) => p.id === projectId);
  const write = (project: Project | null, input: object) =>
    api(endpoint + (project ? '/' + project.id + '/edit' : ''), projectSchema, {
      method: 'POST',
      csrf: session.csrfToken,
      body: project
        ? {
            ...input,
            archived: project.archived,
            expectedVersion: project.version,
          }
        : input,
    });
  if (projectId && !current) return <p role="alert">{em.unavailable}</p>;
  const rows = current
    ? [current]
    : data.projects.filter((p) => showArchived || !p.archived);
  return (
    <>
      <PageHeading>{current?.title ?? em.projects}</PageHeading>
      {!current && <p className={styles.lead}>{em.projectIntro}</p>}
      {editor.value !== undefined &&
        session.user!.personalWorkspaceId !== id && <p>{em.sharedProject}</p>}
      {editor.value !== undefined ? (
        <ProjectForm
          key={(editor.value?.id ?? 'new') + '-' + editor.value?.version}
          project={editor.value}
          data={data}
          cancel={() => editor.open(undefined)}
          reload={async () => {
            const fresh = await refresh();
            editor.open(
              fresh.projects.find((p) => p.id === editor.value?.id) ?? null,
            );
          }}
          save={async (input) => {
            await write(editor.value ?? null, input);
            editor.finish();
            await refresh();
          }}
        />
      ) : (
        !current && (
          <Button onClick={() => editor.open(null)}>{em.newProject}</Button>
        )
      )}
      {!current && (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          {em.showArchived}
        </label>
      )}
      {!rows.length && <p>{em.emptyProjects}</p>}
      <div className={styles.cards}>
        {rows.map((p) => (
          <article key={p.id} aria-label={p.title} className={styles.card}>
            <h2>{p.title}</h2>
            {data.projectProgress
              .filter((x) => x.id === p.id)
              .map((x) => (
                <p key={x.id}>
                  {em.progress(x.completed, x.eligible, x.paused)}
                </p>
              ))}
            <p>
              {em.statuses[p.status]}
              {p.archived ? ' · ' + em.archived : ''}
            </p>
            {(['purpose', 'nextStep'] as const).map(
              (field) =>
                p[field] && (
                  <div key={field}>
                    <h3>{em[field]}</h3>
                    <p className={styles.text}>{p[field]}</p>
                  </div>
                ),
            )}
            {current &&
              (['notes', 'decisions'] as const).map(
                (field) =>
                  p[field] && (
                    <div key={field}>
                      <h3>{em[field]}</h3>
                      <p className={styles.text}>{p[field]}</p>
                    </div>
                  ),
              )}
            {current && p.goalId && (
              <div>
                <h3>{em.goal}</h3>
                <Link to={'/workspaces/' + id + '/tasks?goal=' + p.goalId}>
                  {data.goals.find((g) => g.id === p.goalId)?.title ??
                    em.linkedTasks}
                </Link>
              </div>
            )}
            {p.description && <p className={styles.text}>{p.description}</p>}
            {p.outcome && <p className={styles.text}>{p.outcome}</p>}
            {p.assigneeName && (
              <p>
                {em.assignee}: {p.assigneeName}
              </p>
            )}
            {p.startDate && (
              <p>
                {em.startDate}: {p.startDate}
              </p>
            )}
            {p.targetDate && (
              <p>
                {em.targetDate}: {p.targetDate}
              </p>
            )}
            <div className={styles.page}>
              {!current && (
                <Link to={'/workspaces/' + id + '/projects/' + p.id}>
                  {em.openProject}
                </Link>
              )}
              <Link to={'/workspaces/' + id + '/tasks?project=' + p.id}>
                {em.projectTasks}
              </Link>
              <Button onClick={() => editor.open(p)}>{em.editProject}</Button>
              <SaveForm
                key={p.version}
                label={p.archived ? em.restoreProject : em.archiveProject}
                reload={async () => {
                  await refresh();
                }}
                action={async () => {
                  await write({ ...p, archived: !p.archived }, p);
                  await refresh();
                }}
              />
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
