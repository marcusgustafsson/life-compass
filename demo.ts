import { seedDemo } from './apps/api/src/demo/seed';
const origin = process.env.DEMO_ORIGIN ?? 'http://localhost:5173';
try {
  await seedDemo(origin, (message) => console.log(message));
  console.log(
    'Öppna: ' + new URL('/account?demo=1&returnTo=/overview', origin).href,
  );
  console.log(
    'Fiktivt testkonto: alex.demo@kompass.test · Alex Demo · inget lösenord i lokalt utvecklingsläge.',
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Demo setup failed');
  process.exitCode = 1;
}
