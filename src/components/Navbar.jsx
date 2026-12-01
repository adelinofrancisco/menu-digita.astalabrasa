import { Flame, Phone } from 'lucide-react';
import { getWhatsAppUrl, RESTAURANT_INFO } from '../lib/formatters';

export default function Navbar() {
  return (
    <header className="relative overflow-hidden border-b border-orange-900/40 bg-gradient-to-b from-[#130805] via-[#1b0d07] to-[#160b06]/95">
      {/* Brilho quente de brasa */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-44 w-[32rem] -translate-x-1/2 rounded-full bg-orange-600/18 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-4xl px-4 pb-5 pt-5 sm:px-6 sm:pb-6 sm:pt-6">
        <div className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:items-center sm:text-left">
          {/* Logótipo oficial tratado AST'LABRASA DO GRILL */}
          <div className="flex items-center gap-3.5">
            <img
              src={RESTAURANT_INFO.logoIcon}
              alt=""
              aria-hidden="true"
              className="h-14 w-14 shrink-0 object-contain drop-shadow-[0_4px_14px_rgba(234,88,12,0.45)] sm:h-16 sm:w-16"
            />
            <div className="text-left">
              <h1 className="font-sans text-2xl font-black uppercase tracking-[0.08em] text-[#fdf8f3] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] sm:text-3xl">
                {RESTAURANT_INFO.name}
              </h1>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-[0.3em] text-orange-400">
                  {RESTAURANT_INFO.subtitle}
                </span>
                <span className="hidden h-1 w-1 rounded-full bg-amber-500/60 sm:inline-block" />
                <span className="hidden text-[11px] font-medium text-amber-200/75 sm:inline">
                  {RESTAURANT_INFO.tagline}
                </span>
              </div>
            </div>
          </div>

          {/* Badges de especialidade e reservas */}
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-stone-200 sm:justify-end">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-800/45 bg-[#231209]/85 px-3 py-1.5 text-amber-200/90 shadow-sm sm:hidden">
              <Flame className="h-3.5 w-3.5 shrink-0 text-orange-400" />
              <span>{RESTAURANT_INFO.tagline}</span>
            </span>

            <a
              href={getWhatsAppUrl()}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/45 bg-orange-600/15 px-3.5 py-1.5 text-amber-100 shadow-sm transition hover:border-orange-400 hover:bg-orange-600/25"
            >
              <Phone className="h-3.5 w-3.5 shrink-0 text-orange-400" />
              <span>Reservas: {RESTAURANT_INFO.reservationNumber}</span>
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}
