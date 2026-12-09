export function GlassSkeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-glass-shimmer rounded-glass-sm border border-white/60 ${className}`}
    />
  );
}

export function StatCardSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="glass-surface rounded-glass p-5">
          <GlassSkeleton className="h-3.5 w-24" />
          <GlassSkeleton className="mt-3.5 h-8 w-36" />
          <GlassSkeleton className="mt-3 h-3 w-28" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="glass-surface-strong overflow-hidden rounded-glass">
      <div className="border-b border-slate-200/70 px-5 py-3.5">
        <GlassSkeleton className="h-4 w-48" />
      </div>
      <div className="divide-y divide-slate-200/60">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 px-5 py-4">
            <GlassSkeleton className="h-4 w-28" />
            <GlassSkeleton className="hidden h-4 w-40 sm:block" />
            <GlassSkeleton className="hidden h-4 w-24 md:block" />
            <GlassSkeleton className="h-6 w-20 rounded-full" />
            <GlassSkeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
