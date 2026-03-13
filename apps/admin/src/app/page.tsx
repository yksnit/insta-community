const checklist = [
  'Monitor Abu Dhabi hashtags and queue candidate posts',
  'Track permission states from requested to approved',
  'Review content before scheduling publish jobs',
  'Record consent and audit events for compliance',
];

export default function Index() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api';

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <section className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center gap-8 px-6 py-16">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-cyan-300">
          i.love.abudhabi
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Admin Dashboard Base
        </h1>
        <p className="text-lg leading-relaxed text-slate-300">
          Nx monorepo scaffold with Next.js admin and NestJS API. This is the
          base for your permission-first UGC workflow.
        </p>

        <ul className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          {checklist.map((item) => (
            <li key={item} className="flex items-start gap-3 text-slate-200">
              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-cyan-300" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-3">
          <a
            href={apiUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-cyan-400 px-4 py-2 font-medium text-slate-950 transition hover:bg-cyan-300"
          >
            Open API Endpoint
          </a>
          <a
            href="https://nx.dev"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-slate-700 px-4 py-2 font-medium text-slate-200 transition hover:border-slate-500 hover:text-white"
          >
            Nx Docs
          </a>
        </div>
      </section>
    </main>
  );
}
