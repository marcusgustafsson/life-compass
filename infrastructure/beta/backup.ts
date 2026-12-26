import { backup } from './database';
try {
  console.log('Säkerhetskopia sparad i kompass-beta-backups', await backup());
} catch {
  console.error(
    'Kunde inte skapa säkerhetskopian. Kontrollera att den lokala betan körs.',
  );
  process.exitCode = 1;
}
