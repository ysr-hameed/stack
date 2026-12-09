/** API amounts are integer minor units, including zero-decimal currencies. */
export function formatMoney(
  amount: number,
  currency: string,
  locale?: string
): string {
  const format = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(amount / 10 ** digits);
}
