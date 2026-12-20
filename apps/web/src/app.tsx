import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@kompass/design-tokens/theme.css';
import { Shell } from './shell';
import { ConnectionStatus } from './connection-status';
import { sv } from './messages/sv';
import styles from './app.module.css';
export function App() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Shell>
        <div className={styles.intro}>
          <p className={styles.label}>{sv.eyebrow}</p>
          <h1>{sv.title}</h1>
          <p className={styles.lead}>{sv.introduction}</p>
        </div>
        <ConnectionStatus />
      </Shell>
    </QueryClientProvider>
  );
}
