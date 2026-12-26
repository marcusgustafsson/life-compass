import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { z } from 'zod';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { ReadError } from '../planning/shared';
export type Scope = { actor: string; workspace: string };
export function ScopedData<T>({
  scope,
  path,
  schema,
  children,
}: {
  scope: Scope;
  path: string;
  schema: z.ZodType<T>;
  children: (data: T, refresh: () => Promise<T>) => ReactNode;
}) {
  const query = useQuery({
    queryKey: ['direction', scope.actor, scope.workspace, path],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + scope.workspace + '/' + path,
        schema,
        undefined,
        signal,
      ),
    retry: false,
    gcTime: 0,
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
  const fallback = query.error ? (
    <ReadError error={query.error} retry={() => void query.refetch()} />
  ) : undefined;
  if (!query.data) return fallback ?? <Loading />;
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      fallback={fallback}
    >
      {children(query.data, refresh)}
    </Revalidation>
  );
}
