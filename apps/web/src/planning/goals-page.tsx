import { PageHeading } from '../page-help';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import { goalView } from '@kompass/contracts/goal-history';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { WorkspaceFrame, ReadError, styles } from './shared';
import { GoalPanel } from './goal-panel';
import { MissionSummary } from './mission';
import { gm } from './goal-messages';
export function GoalsPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => <Goals key={id} id={id} session={session} />}
    </WorkspaceFrame>
  );
}
function Goals({ id, session }: { id: string; session: Session }) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['goals', session.user!.id, id],
    queryFn: ({ signal }) =>
      api('/api/workspaces/' + id + '/goals/view', goalView, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const refresh = async () => {
    const history = { queryKey: ['goal-history', session.user!.id, id] };
    await client.cancelQueries(history);
    const [result] = await Promise.all([
      query.refetch(),
      client.invalidateQueries(history),
    ]);
    if (result.error) {
      if (accessDenied(result.error))
        window.dispatchEvent(new Event(accessChanged));
      throw result.error;
    }
    return { allGoals: result.data!.goals };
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
      <PageHeading>{gm.title}</PageHeading>
      <MissionSummary
        actor={session.user!.id}
        workspace={id}
        personal={id === session.user!.personalWorkspaceId}
      />
      <p className={styles.lead}>{gm.intro}</p>
      <GoalPanel
        id={id}
        session={session}
        plan={null}
        goals={[]}
        allGoals={query.data.goals}
        areas={query.data.areas}
        assignees={query.data.assignees}
        refresh={refresh}
      />
    </Revalidation>
  );
}
