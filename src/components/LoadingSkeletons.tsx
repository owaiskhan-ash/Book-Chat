export function AppBootSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Opening Book Store"
      className="flex min-h-screen flex-col bg-[#FBFBFB] text-[#18181B]"
    >
      <div className="border-b border-zinc-200/80 bg-[#FBFBFB]">
        <div className="mx-auto flex h-12 md:h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-8">
          <div className="aire-shimmer h-5 w-44 rounded-md" />
          <div className="hidden sm:flex items-center gap-5">
            <div className="aire-shimmer h-4 w-16 rounded-md" />
            <div className="aire-shimmer h-4 w-16 rounded-md" />
          </div>
          <div className="aire-shimmer h-8 w-20 rounded-lg" />
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-12 sm:px-8">
        <div className="max-w-md space-y-3">
          <div className="aire-shimmer h-3 w-40 rounded-md" />
          <div className="aire-shimmer h-9 w-64 rounded-lg" />
          <div className="aire-shimmer h-4 w-full rounded-md" />
        </div>
        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-zinc-200/80 bg-white p-6 sm:p-8 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="aire-shimmer h-4 w-20 rounded-md" />
                <div className="aire-shimmer h-3.5 w-24 rounded-md" />
              </div>
              <div className="aire-shimmer h-7 w-40 rounded-md" />
              <div className="aire-shimmer h-4 w-48 rounded-md" />
              <div className="pt-4 border-t border-zinc-100">
                <div className="aire-shimmer h-11 w-full rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function FeedLoadingSkeleton({ groupName }: { groupName: string }) {
  return (
    <div
      aria-busy="true"
      aria-label={`Loading ${groupName}`}
      data-testid="feed-loading-skeleton"
      className="space-y-5 py-2"
    >
      {/* Simulated book drop card skeleton */}
      <div className="max-w-xl overflow-hidden rounded-xl border border-zinc-200/85 bg-white shadow-[0_1px_3px_rgba(24,24,27,0.04)]">
        <div className="aire-shimmer h-48 sm:h-56 w-full" />
        <div className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <div className="aire-shimmer h-3 w-16 rounded" />
            <div className="aire-shimmer h-3 w-20 rounded" />
            <div className="aire-shimmer h-3 w-14 rounded" />
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <div className="aire-shimmer h-6 w-56 rounded-md" />
            <div className="aire-shimmer h-5 w-14 rounded-md" />
          </div>
          <div className="aire-shimmer h-4 w-3/4 rounded" />
          <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-4">
            <div className="aire-shimmer h-3.5 w-36 rounded" />
            <div className="aire-shimmer h-10 w-24 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Simulated chat message skeletons */}
      <div className="max-w-sm space-y-1.5">
        <div className="aire-shimmer h-3 w-28 rounded" />
        <div className="aire-shimmer h-10 w-64 rounded-2xl rounded-tl-sm" />
      </div>

      <div className="ml-auto flex max-w-sm flex-col items-end space-y-1.5">
        <div className="aire-shimmer h-3 w-24 rounded" />
        <div className="aire-shimmer h-10 w-52 rounded-2xl rounded-tr-sm" />
      </div>
    </div>
  );
}

export function ModalListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" className="space-y-3 py-2">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-zinc-200/80 bg-white px-4 py-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="aire-shimmer h-4 w-40 rounded-md" />
            <div className="aire-shimmer h-4 w-14 rounded-md" />
          </div>
          <div className="flex items-center gap-2">
            <div className="aire-shimmer h-3 w-24 rounded" />
            <div className="aire-shimmer h-3 w-20 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessagesThreadSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4 py-3">
      <div className="flex flex-col items-start space-y-1.5">
        <div className="aire-shimmer h-3 w-20 rounded" />
        <div className="aire-shimmer h-11 w-56 rounded-2xl rounded-tl-sm" />
      </div>
      <div className="flex flex-col items-end space-y-1.5">
        <div className="aire-shimmer h-3 w-16 rounded" />
        <div className="aire-shimmer h-14 w-64 rounded-2xl rounded-tr-sm" />
      </div>
      <div className="flex flex-col items-start space-y-1.5">
        <div className="aire-shimmer h-3 w-24 rounded" />
        <div className="aire-shimmer h-10 w-44 rounded-2xl rounded-tl-sm" />
      </div>
    </div>
  );
}
