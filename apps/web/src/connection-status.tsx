import { useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, StatusMessage } from '@kompass/design-system';
import { fetchReadiness } from './api/readiness';
import { sv } from './messages/sv';
import styles from './app.module.css';
export function ConnectionStatus() {
  const query = useQuery({
    queryKey: ['readiness'],
    queryFn: ({ signal }) => fetchReadiness(signal),
    retry: false,
    networkMode: 'always',
    refetchOnWindowFocus: false,
  });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!query.isFetching && restoreFocus.current) {
      if (document.activeElement === document.body) buttonRef.current?.focus();
      restoreFocus.current = false;
    }
  }, [query.isFetching]);
  const failed =
    query.isError || (query.isSuccess && query.data?.status !== 'ready');
  const message = query.isFetching ? sv.loading : failed ? sv.error : sv.ready;
  return (
    <section
      id="connection"
      tabIndex={-1}
      className={styles.connection}
      aria-labelledby="connection-heading"
    >
      <div>
        <p className={styles.label}>{sv.preview}</p>
        <h2 id="connection-heading">{sv.previewDescription}</h2>
      </div>
      <StatusMessage
        state={query.isFetching ? 'loading' : failed ? 'error' : 'ready'}
      >
        {message}
      </StatusMessage>
      <Button
        ref={buttonRef}
        type="button"
        disabled={query.isFetching}
        onClick={() => {
          restoreFocus.current = true;
          void query.refetch({ cancelRefetch: false });
        }}
      >
        {failed ? sv.retry : sv.check}
      </Button>
    </section>
  );
}
