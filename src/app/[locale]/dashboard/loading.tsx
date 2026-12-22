/** Shown the instant a link is clicked, while the server reads the data. */
export default function Loading() {
  return (
    <div className="animate-pulse mx-auto max-w-7xl px-4 py-12" role="status" aria-busy="true">
      <span className="sr-only">Načítám… / Loading…</span>
      <div className="h-9 w-56 max-w-full rounded-lg bg-surface-2 mb-8" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-surface" />
        ))}
      </div>
      <div className="h-64 rounded-xl bg-surface" />
    </div>
  );
}
