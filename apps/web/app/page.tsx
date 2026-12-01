import { brand } from "@firstfifty/brand";

/** Placeholder landing page. Hero v2 ("The First Fifty") replaces it (docs/design/HERO-V2-PLAN.md). */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm tracking-widest text-white/60 uppercase">{brand.name}</p>
      <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">{brand.tagline}</h1>
      <p className="max-w-xl text-lg text-white/70">{brand.promise}</p>
    </main>
  );
}
