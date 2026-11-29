import { dateISO, moneyEn, moneyZh, multiple, pct } from '@/lib/format';
import { dict, type Locale } from '@/lib/i18n';
import { toneTextFor } from '@/lib/tokens';

interface Props {
  locale: Locale;
  name: string;
  symbol: string;
  ccy?: string;
  year: number;
  amount: number;
  finalValue: number;
  returnPct: number;
  multiple: number;
  values: number[];
  startDate: string;
  lastDate: string;
}

/** 首屏产品战报: 构建期真实数据的静态 SVG 快照, 不启动第二个回放循环。 */
export default function HeroProductMockup({
  locale,
  name,
  symbol,
  ccy,
  year,
  amount,
  finalValue,
  returnPct,
  multiple: mult,
  values,
  startDate,
  lastDate,
}: Props) {
  const t = dict(locale);
  const money = (v: number) => (locale === 'en' ? moneyEn(v, ccy) : moneyZh(v));
  const tone = toneTextFor(locale);
  const accent = returnPct >= 0 ? tone.up : tone.down;

  const W = 560;
  const H = 210;
  const left = 22;
  const right = W - 22;
  const top = 20;
  const bottom = H - 24;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(max - min, 1);
  const points = values.map((v, i) => {
    const x = left + (i / Math.max(1, values.length - 1)) * (right - left);
    const y = bottom - ((v - min) / range) * (bottom - top);
    return [x, y] as const;
  });
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const area = `${line} L${right},${bottom} L${left},${bottom} Z`;
  const head = points[points.length - 1] ?? [right, top];

  return (
    <figure className="relative mx-auto w-full max-w-[590px] pb-8 lg:mx-0 lg:max-w-none">
      <div className="overflow-hidden rounded-2xl border border-white/20 bg-brand-dark text-white shadow-[0_28px_70px_-28px_rgba(13,37,61,0.55)]">
        <div className="flex h-11 items-center border-b border-white/10 px-4 sm:px-5">
          <div className="flex gap-1.5" aria-hidden>
            <span className="h-2 w-2 rounded-full bg-ruby" />
            <span className="h-2 w-2 rounded-full bg-canvas-cream" />
            <span className="h-2 w-2 rounded-full bg-primary-subdued" />
          </div>
          <span className="mx-auto -translate-x-4 text-[10px] font-normal uppercase tracking-[0.1px] text-white/60">
            WhatIf / Replay
          </span>
          <span className="rounded-full border border-white/15 px-2 py-1 text-[9px] uppercase text-white/70">
            {symbol}
          </span>
        </div>

        <div className="flex">
          <div className="hidden w-14 shrink-0 flex-col items-center gap-5 border-r border-white/10 py-5 sm:flex" aria-hidden>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-lg font-light">?</span>
            <span className="h-2 w-5 rounded-full bg-white/30" />
            <span className="h-2 w-5 rounded-full bg-white/15" />
            <span className="h-2 w-5 rounded-full bg-white/15" />
          </div>

          <div className="min-w-0 flex-1 p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] text-white/55">{t.finalAssets}</p>
                <p className="wi-tabular mt-1 text-[30px] font-light leading-none tracking-[-0.8px] sm:text-[38px]">
                  {money(finalValue)}
                </p>
              </div>
              <span className="wi-tabular rounded-full bg-white px-3 py-1.5 text-xs font-normal" style={{ color: accent }}>
                {pct(returnPct)}
              </span>
            </div>

            <div className="mt-4 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-normal text-white">{name}</p>
                <p className="wi-tabular mt-1 text-[11px] text-white/50">
                  {year} · {money(amount)} {locale === 'zh' ? '本金' : 'invested'}
                </p>
              </div>
              <span className="wi-tabular shrink-0 text-lg font-light text-primary-subdued">{multiple(mult)}</span>
            </div>

            <div className="relative mt-4 overflow-hidden rounded-lg border border-white/10 bg-white/[0.045] px-2 pt-2">
              <svg className="block h-auto w-full" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.canvasAria(name, year)}>
                <defs>
                  <linearGradient id="hero-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#b9b9f9" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#b9b9f9" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[0.2, 0.5, 0.8].map((p) => (
                  <line
                    key={p}
                    x1={left}
                    x2={right}
                    y1={top + (bottom - top) * p}
                    y2={top + (bottom - top) * p}
                    stroke="rgba(255,255,255,0.09)"
                    strokeDasharray="3 7"
                  />
                ))}
                <path d={area} fill="url(#hero-area)" />
                <path d={line} fill="none" stroke="#b9b9f9" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                <line x1={head[0]} x2={head[0]} y1={head[1] + 8} y2={bottom} stroke="rgba(185,185,249,0.45)" strokeDasharray="3 5" />
                <circle cx={head[0]} cy={head[1]} r="7" fill="#533afd" stroke="#ffffff" strokeWidth="3" />
              </svg>
              <div className="wi-tabular flex justify-between px-1 pb-2 text-[9px] text-white/40">
                <span>{dateISO(startDate)}</span>
                <span>{dateISO(lastDate)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <figcaption className="absolute bottom-0 left-4 max-w-[calc(100%-2rem)] rounded-lg border border-white/70 bg-canvas-cream px-4 py-3 text-ink-950 shadow-float sm:left-8">
        <span className="block text-[10px] uppercase tracking-[0.1px] text-lemon">WhatIf / Time travel receipt</span>
        <span className="wi-tabular mt-1 block truncate text-xs font-normal">
          {year} → {lastDate.slice(0, 4)} · {name} · {multiple(mult)}
        </span>
      </figcaption>
    </figure>
  );
}
