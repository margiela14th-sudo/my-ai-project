export default function Loading() {
  return (
    <div aria-busy="true" aria-label="読み込み中" className="space-y-3">
      <div className="h-8 w-48 animate-pulse rounded bg-navy-100" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-white" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-white" />
    </div>
  );
}
