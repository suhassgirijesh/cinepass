const SEAT_SKELETON_ROWS = [
  { row: "H", split: 5 },
  { row: "G", split: 5 },
  { row: "F", split: 5 },
  { row: "E", split: 5 },
  { row: "D", split: 5 },
  { row: "C", count: 12 },
  { row: "B", count: 12 },
  { row: "A", count: 12 },
];

export function SkeletonBlock({ className = "" }) {
  return <div aria-hidden="true" className={`cinepass-skeleton rounded ${className}`} />;
}

export function PageSkeleton() {
  return (
    <main aria-busy="true" aria-label="Loading page" className="min-h-[75vh] bg-black px-5 py-10 sm:px-8 lg:px-10">
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="grid items-center gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="order-2 space-y-4 lg:order-1">
            <SkeletonBlock className="h-3 w-36" />
            <SkeletonBlock className="h-14 w-64 sm:h-20 sm:w-80" />
            <SkeletonBlock className="h-4 w-72" />
            <SkeletonBlock className="h-4 w-full max-w-md" />
            <SkeletonBlock className="h-4 w-4/5 max-w-md" />
            <SkeletonBlock className="mt-4 h-12 w-44 rounded-none" />
          </div>
          <div className="order-1 flex justify-center lg:order-2">
            <SkeletonBlock className="h-[250px] w-[167px] sm:h-[320px] sm:w-[214px] lg:h-[370px] lg:w-[247px]" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:gap-9">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="space-y-3">
              <SkeletonBlock className="aspect-[2/3] w-full" />
              <SkeletonBlock className="h-6 w-3/4" />
              <SkeletonBlock className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

export function HomeHeroSkeleton() {
  return (
    <section aria-busy="true" aria-label="Loading current screenings" className="border-b border-white/10 bg-black">
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 sm:px-8 sm:py-14 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12 lg:px-10 lg:py-16">
        <div className="order-2 space-y-4 lg:order-1">
          <SkeletonBlock className="h-3 w-40" />
          <SkeletonBlock className="h-14 w-56 sm:h-20 sm:w-72" />
          <SkeletonBlock className="h-4 w-64" />
          <SkeletonBlock className="h-4 w-full max-w-lg" />
          <SkeletonBlock className="h-4 w-4/5 max-w-md" />
          <div className="flex gap-4 pt-2">
            <SkeletonBlock className="h-4 w-28" />
            <SkeletonBlock className="h-4 w-36" />
          </div>
          <SkeletonBlock className="mt-4 h-12 w-44 rounded-none" />
        </div>
        <div className="order-1 flex h-[320px] items-center justify-center sm:h-[410px] lg:order-2 lg:h-[470px]">
          <SkeletonBlock className="h-[250px] w-[167px] border border-white/10 sm:h-[320px] sm:w-[214px] lg:h-[370px] lg:w-[247px]" />
        </div>
      </div>
    </section>
  );
}

export function HomeGridSkeleton() {
  return (
    <div aria-busy="true" className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 sm:gap-x-7 lg:gap-x-9">
      {Array.from({ length: 3 }).map((_, idx) => (
        <div key={idx} className="space-y-3">
          <SkeletonBlock className="aspect-[2/3] w-full rounded-none border border-white/10" />
          <SkeletonBlock className="h-6 w-2/3" />
          <SkeletonBlock className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function ShowtimesSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="space-y-2.5">
            <SkeletonBlock className="h-5 w-48" />
            <SkeletonBlock className="h-3.5 w-60" />
            <SkeletonBlock className="h-3.5 w-44" />
          </div>
          <div className="flex flex-wrap gap-3">
            <SkeletonBlock className="h-14 w-32 rounded-xl" />
            <SkeletonBlock className="h-14 w-32 rounded-xl" />
            <SkeletonBlock className="h-14 w-32 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function SeatMapSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading seat layout" className="w-full max-w-full overflow-x-auto pb-4">
      <div className="min-w-max space-y-2.5">
        {SEAT_SKELETON_ROWS.map((rowConfig) => (
          <div key={rowConfig.row} className="mx-auto flex w-max items-center gap-2.5">
            <span className="w-5 text-right text-xs font-bold text-zinc-700">{rowConfig.row}</span>
            {rowConfig.count ? (
              <div className="flex gap-1.5">
                {Array.from({ length: rowConfig.count }).map((_, idx) => (
                  <SkeletonBlock key={idx} className="h-8 w-8 rounded" />
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {Array.from({ length: rowConfig.split }).map((_, idx) => (
                  <SkeletonBlock key={`l-${idx}`} className="h-8 w-8 rounded" />
                ))}
                <div className="mx-0.5 h-7 w-14 rounded border border-white/5 bg-zinc-950" />
                {Array.from({ length: rowConfig.split }).map((_, idx) => (
                  <SkeletonBlock key={`r-${idx}`} className="h-8 w-8 rounded" />
                ))}
              </div>
            )}
            <span className="w-5 text-left text-xs font-bold text-zinc-700">{rowConfig.row}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MyBookingsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your tickets" className="space-y-5">
      {Array.from({ length: 2 }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 sm:flex-row"
        >
          <SkeletonBlock className="aspect-[2/3] w-36 shrink-0 self-center rounded-none sm:self-auto" />
          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
            <div className="flex justify-between gap-4">
              <div className="space-y-2">
                <SkeletonBlock className="h-3 w-28" />
                <SkeletonBlock className="h-6 w-44" />
                <SkeletonBlock className="h-3 w-36" />
              </div>
              <SkeletonBlock className="h-8 w-32" />
            </div>
            <SkeletonBlock className="h-14 w-full rounded-xl" />
            <div className="flex items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
              <SkeletonBlock className="h-24 w-24 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2">
                <SkeletonBlock className="h-5 w-32 rounded-full" />
                <SkeletonBlock className="h-4 w-48" />
                <SkeletonBlock className="h-3 w-56" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
