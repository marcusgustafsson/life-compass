import { Templates } from './templates';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { Field } from '@kompass/design-system';
import { everydayView, planningSettings } from '@kompass/contracts/everyday';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import {
  WorkspaceFrame,
  ReadError,
  SaveForm,
  styles,
} from '../planning/shared';
import { Tasks } from './tasks';
import { Projects } from './projects';
import { em } from './messages';
export function EverydayPage({
  session,
  mode,
}: {
  session: Session;
  mode: 'tasks' | 'projects';
}) {
  const { projectId } = useParams();
  return (
    <WorkspaceFrame session={session}>
      {(id) => (
        <Everyday
          key={id + mode + projectId}
          id={id}
          session={session}
          mode={mode}
          projectId={projectId}
        />
      )}
    </WorkspaceFrame>
  );
}
function Everyday({
  id,
  session,
  mode,
  projectId,
}: {
  id: string;
  session: Session;
  mode: 'tasks' | 'projects';
  projectId?: string | undefined;
}) {
  const root = '/api/workspaces/' + id,
    query = useQuery({
      queryKey: ['everyday', session.user!.id, id],
      queryFn: ({ signal }) =>
        api(root + '/everyday/view', everydayView, undefined, signal),
      retry: false,
      networkMode: 'always',
      refetchOnReconnect: 'always',
    });
  const refresh = async () => {
    const result = await query.refetch();
    if (result.error) {
      if (accessDenied(result.error))
        window.dispatchEvent(new Event(accessChanged));
      throw result.error;
    }
    return result.data!;
  };
  if (query.error && !query.data)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      fallback={
        query.error ? (
          <ReadError error={query.error} retry={() => void query.refetch()} />
        ) : undefined
      }
    >
      {mode === 'tasks' ? (
        <Tasks id={id} session={session} data={query.data} refresh={refresh} />
      ) : (
        <Projects
          id={id}
          session={session}
          data={query.data}
          refresh={refresh}
          projectId={projectId}
        />
      )}
      {mode === 'tasks' && (
        <Templates
          id={id}
          session={session}
          data={query.data}
          refresh={refresh}
        />
      )}
      <section className={styles.card}>
        <SaveForm
          key={query.data.timeZone}
          label={em.saveSettings}
          action={async (d) => {
            await api(root + '/planning-settings', planningSettings, {
              method: 'POST',
              csrf: session.csrfToken,
              body: { timeZone: String(d.get('timeZone')) },
            });
            await refresh();
          }}
        >
          <Field
            label={em.timeZone}
            name="timeZone"
            required
            maxLength={80}
            defaultValue={query.data.timeZone}
          />
        </SaveForm>
      </section>
    </Revalidation>
  );
}
