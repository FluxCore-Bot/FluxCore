interface StatLineProps {
  stats: { label: string; value: string | number }[];
}

/** The page's key numbers on one line, so the list below starts higher up. */
export function StatLine({ stats }: StatLineProps) {
  return (
    <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
      {stats.map(({ label, value }) => (
        <div key={label} className="flex flex-row-reverse items-baseline gap-1.5">
          <dt className="text-text-muted">{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
