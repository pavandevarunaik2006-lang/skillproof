/** A cited figure: a number with its label underneath. Static; numbers do not count up. */
export function Stat({ label, value, decimals = 0, suffix = "" }: { label: string; value: number; decimals?: number; suffix?: string }) {
  return (
    <dl className="flex flex-col-reverse">
      <dt className="mt-1 text-sm text-muted">{label}</dt>
      <dd className="font-serif text-3xl font-semibold tabular text-ink">{value.toFixed(decimals) + suffix}</dd>
    </dl>
  );
}
