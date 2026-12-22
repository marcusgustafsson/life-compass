/** Display canonical projection decimals without rounding through Number. */
export function scenarioMoney(value: string, currency: string): string {
  const [whole, fraction] = value.split('.');
  return (
    whole!.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') +
    ',' +
    fraction +
    ' ' +
    currency
  );
}
