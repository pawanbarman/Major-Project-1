import Link from "next/link";

// Landing content that sits over the global particle backdrop (rendered once in
// the root layout). No canvas of its own: the same interactive field is already
// behind every page.
export default function ParticleHero() {
  return (
    <section className="relative flex min-h-[calc(100dvh-4rem)] w-full items-center justify-center px-4 text-center">
      <div className="max-w-2xl space-y-6">
        <span className="inline-block rounded-full border border-white/20 bg-white/5 px-3 py-1 font-mono text-xs uppercase tracking-[0.2em] text-white/60 backdrop-blur-sm">
          Smart Lost &amp; Found
        </span>

        <h1 className="bg-gradient-to-b from-white to-white/40 bg-clip-text text-5xl font-semibold leading-[0.95] tracking-tight text-transparent sm:text-7xl">
          Lost &amp; Found
        </h1>

        <p className="mx-auto max-w-xl text-base font-light leading-relaxed text-white/60 sm:text-lg">
          We Help Lost Things Find Their Way Back.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/posts/new?type=lost"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-white to-white/40 px-6 py-3 text-sm font-semibold text-black transition-transform hover:scale-105 active:scale-95"
          >
            Something Lost
          </Link>
          <Link
            href="/posts/new?type=found"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-white to-white/40 px-6 py-3 text-sm font-semibold text-black transition-transform hover:scale-105 active:scale-95"
          >
            Something Found
          </Link>
        </div>
      </div>
    </section>
  );
}
