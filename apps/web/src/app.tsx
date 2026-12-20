import { useState, useRef, useEffect } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { fetchReadiness } from './api/readiness';
import { sv } from './messages/sv';
import styles from './app.module.css';
function Status() {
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
    <section className={styles.connection} aria-labelledby="connection-heading">
      <div>
        <p className={styles.label}>{sv.preview}</p>
        <h2 id="connection-heading">{sv.previewDescription}</h2>
      </div>
      <p role="status" aria-live="polite" className={styles.status}>
        <span
          aria-hidden="true"
          className={styles.indicator}
          data-state={query.isFetching ? 'loading' : failed ? 'error' : 'ready'}
        />
        {message}
      </p>
      <button
        ref={buttonRef}
        type="button"
        disabled={query.isFetching}
        onClick={() => {
          restoreFocus.current = true;
          void query.refetch({ cancelRefetch: false });
        }}
      >
        {failed ? sv.retry : sv.check}
      </button>
    </section>
  );
}
export function App() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <div className={styles.page}>
        <header className={styles.header}>
          <span aria-hidden="true" className={styles.mark}>
            ✳
          </span>
          <span>{sv.brand}</span>
        </header>
        <main>
          <div className={styles.intro}>
            <p className={styles.label}>{sv.eyebrow}</p>
            <h1>{sv.title}</h1>
            <p className={styles.lead}>{sv.introduction}</p>
          </div>
          <Status />
          <p className={styles.note}>{sv.note}</p>
        </main>
        <footer>{sv.footer}</footer>
      </div>
    </QueryClientProvider>
  );
}
