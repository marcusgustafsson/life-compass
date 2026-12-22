// Monthly planning assumptions, not a billing limit. See docs/deployment.md for sources.
const defaults = {
  ramGB: 1,
  snapshotGB: 10,
  backupGB: 1.5,
  uploads: 30,
  otherUSD: 0,
  sekPerUSD: 10,
  vat: 0.25,
};

export function estimatePilot(overrides: Partial<typeof defaults> = {}) {
  const inputs = { ...defaults, ...overrides };
  const { ramGB, snapshotGB, backupGB, uploads, otherUSD, sekPerUSD, vat } =
    inputs;
  if (
    Object.values(inputs).some((n) => !Number.isFinite(n) || n < 0) ||
    ![0.5, 1, 2].includes(ramGB) ||
    !Number.isInteger(uploads) ||
    !sekPerUSD
  ) {
    throw new Error('Invalid pilot cost assumptions');
  }
  const server = ramGB === 0.5 ? 5 : ramGB === 1 ? 7 : 12;
  const usd =
    server +
    snapshotGB * 0.05 +
    backupGB * 0.023 +
    (uploads * 0.005) / 1000 +
    otherUSD;
  const sek = usd * sekPerUSD * (1 + vat);
  return { usd, sek, underTarget: sek < 100 };
}

if (import.meta.main) {
  const sekPerUSD = Number(process.argv[2] ?? defaults.sekPerUSD);
  console.log('Monthly assumptions', { ...defaults, sekPerUSD });
  console.table(
    [
      { ramGB: 0.5, snapshotGB: 0 },
      { snapshotGB: 0 },
      {},
      { snapshotGB: 20 },
      { ramGB: 2 },
    ].map((change) => {
      const { ramGB, snapshotGB } = { ...defaults, ...change };
      const { usd, sek, underTarget } = estimatePilot({
        ramGB,
        snapshotGB,
        sekPerUSD,
      });
      return {
        ramGB,
        snapshotGB,
        usd: usd.toFixed(5),
        sek: sek.toFixed(2),
        underTarget,
      };
    }),
  );
}
