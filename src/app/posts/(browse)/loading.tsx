const CARD_SKELETONS = [0, 1, 2, 3, 4, 5];

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8" aria-busy="true">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-neutral-200" />

      <div className="sticky top-16 z-30 -mx-4 mt-6 border-b border-neutral-200 bg-black/70 px-4 py-3 backdrop-blur-md">
        <div className="flex gap-2">
          <div className="h-8 w-14 animate-pulse rounded-lg bg-neutral-200" />
          <div className="h-8 w-16 animate-pulse rounded-lg bg-neutral-200" />
          <div className="h-8 w-16 animate-pulse rounded-lg bg-neutral-200" />
        </div>
        <div className="mt-3 flex gap-2">
          <div className="h-9 flex-1 animate-pulse rounded-lg bg-neutral-200" />
          <div className="h-9 w-36 animate-pulse rounded-lg bg-neutral-200" />
          <div className="h-9 w-44 animate-pulse rounded-lg bg-neutral-200" />
          <div className="h-9 w-20 animate-pulse rounded-lg bg-neutral-200" />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARD_SKELETONS.map((i) => (
          <div
            key={i}
            className="glass-card overflow-hidden"
          >
            <div className="aspect-[4/3] animate-pulse bg-neutral-200" />
            <div className="space-y-2 p-4">
              <div className="h-4 w-3/4 animate-pulse rounded bg-neutral-200" />
              <div className="h-3 w-full animate-pulse rounded bg-neutral-200" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-neutral-200" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
