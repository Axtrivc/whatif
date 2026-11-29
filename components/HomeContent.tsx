import Link from 'next/link';
import HomePicker from '@/components/HomePicker';
import HeroProductMockup from '@/components/HeroProductMockup';
import SiteHeader from '@/components/SiteHeader';
import TickerTape from '@/components/TickerTape';
import { computeStats } from '@/lib/engine';
import { dict, lp, type Locale } from '@/lib/i18n';
import { dateISO, moneyEn, moneyZh, multiple } from '@/lib/format';
import { toneCls } from '@/lib/tokens';
import { loadSeries, startIndexForYear, STOCKS } from '@/lib/stocks';

const PRESETS: { key: string; year: number; amount: number }[] = [
  { key: 'msft', year: 1996, amount: 100_000 },
  { key: 'aapl', year: 2005, amount: 100_000 },
  { key: 'nvda', year: 2015, amount: 100_000 },
  { key: 'amzn', year: 2002, amount: 100_000 },
  { key: 'btc', year: 2013, amount: 10_000 },
  { key: 'spx', year: 1990, amount: 100_000 },
  { key: 'gold', year: 2004, amount: 100_000 },
  { key: 'brkb', year: 2011, amount: 100_000 },
  { key: 'nflx', year: 2007, amount: 100_000 },
  { key: 'amd', year: 2015, amount: 100_000 },
  { key: 'tsm', year: 2005, amount: 100_000 },
  { key: 'tencent', year: 2008, amount: 100_000 },
  { key: 'moutai', year: 2003, amount: 100_000 },
];

/** 定投变体参数: 首笔 = amount/10, 每月追加 = amount/100 (10 万 → 首笔 1 万 + 每月 1000) */
const DCA_MONTHLY_FACTOR = 100;

interface PresetVariant {
  multText: string;
  up: boolean;
}

interface PresetCard {
  key: string;
  name: string;
  symbol: string;
  year: number;
  amount: number;
  monthly: number;
  lump: PresetVariant;
  dca: PresetVariant;
  dcaFinal: string;
  years: number;
}

/** 主页正文(中英共用): 构建期读取数据算出首屏战报与预设案例的真实结果。 */
export default async function HomeContent({ locale }: { locale: Locale }) {
  const t = dict(locale);
  const multTone = toneCls(locale);
  const nameOf = (k: string) => {
    const s = STOCKS.find((x) => x.key === k);
    return s ? (locale === 'zh' ? s.zh : s.en) : k;
  };

  const ranges: Record<string, { first: number; last: number; years?: number[] }> = {};
  let latestData = '';
  let earliestData = '99991231';
  const loaded = await Promise.all(STOCKS.map(async (s) => [s, await loadSeries(s.key)] as const));
  for (const [s, series] of loaded) {
    if (!series) continue;
    ranges[s.key] = {
      first: Number(series.first.slice(0, 4)),
      last: new Date().getFullYear() - 1,
      years: [...new Set(series.dates.map((d) => d.slice(0, 4)))].map(Number),
    };
    if (series.last > latestData) latestData = series.last;
    if (series.first < earliestData) earliestData = series.first;
  }
  const spanYears =
    earliestData === '99991231'
      ? 0
      : Math.max(0, Number(latestData.slice(0, 4)) - Number(earliestData.slice(0, 4)));

  const cards: PresetCard[] = [];
  for (const p of PRESETS) {
    const meta = STOCKS.find((s) => s.key === p.key);
    if (!meta) continue;
    const series = await loadSeries(p.key);
    if (!series) continue;
    if (Number(series.first.slice(0, 4)) > p.year) continue;
    let effYear = p.year;
    let start = series.dates.findIndex((d) => d.slice(0, 4) === String(p.year));
    if (start < 0) {
      start = startIndexForYear(series, p.year);
      if (start < 0) continue;
      effYear = Number(series.dates[start].slice(0, 4));
    }
    const base = { dates: series.dates, closes: series.closes, start, end: series.points - 1 };
    const monthly = p.amount / DCA_MONTHLY_FACTOR;
    const lumpStats = computeStats({ ...base, amount: p.amount });
    const dcaStats = computeStats({ ...base, amount: p.amount / 10, monthly });
    cards.push({
      key: meta.key,
      name: locale === 'zh' ? meta.zh : meta.en,
      symbol: meta.symbol,
      year: effYear,
      amount: p.amount,
      monthly,
      lump: { multText: multiple(lumpStats.multiple), up: lumpStats.multiple >= 1 },
      dca: { multText: multiple(dcaStats.multiple), up: dcaStats.multiple >= 1 },
      dcaFinal: locale === 'zh' ? moneyZh(dcaStats.finalValue) : moneyEn(dcaStats.finalValue, meta.ccy),
      years: Math.round(lumpStats.years),
    });
  }

  const allAssets = STOCKS.filter((s) => ranges[s.key]);
  const heroStock = STOCKS.find((s) => s.key === 'msft');
  const heroSeries = loaded.find(([s]) => s.key === 'msft')?.[1];
  const heroStart = heroSeries ? startIndexForYear(heroSeries, 1996) : -1;
  const heroStats = heroSeries && heroStart >= 0
    ? computeStats({
        dates: heroSeries.dates,
        closes: heroSeries.closes,
        start: heroStart,
        end: heroSeries.points - 1,
        amount: 100_000,
      })
    : null;
  const heroValues = heroSeries && heroStart >= 0
    ? Array.from({ length: 72 }, (_, i) => {
        const index = Math.round(heroStart + (i / 71) * (heroSeries.points - 1 - heroStart));
        return heroSeries.closes[index];
      }).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    : [];

  return (
    <main className="min-h-dvh w-full overflow-hidden bg-canvas">
      <section className="wi-mesh">
        <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
          <SiteHeader locale={locale} ctaHref={lp(locale, '/replay')} ctaLabel={t.playNow} />
          <div className="grid items-center gap-12 pb-20 pt-10 sm:pb-24 sm:pt-16 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-16 lg:pb-28">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-canvas/70 px-3 py-1.5 text-[10px] font-normal uppercase tracking-[0.1px] text-primary-deep shadow-sm">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-primary" />
                WhatIf / Replay engine
              </div>
              <h1 className="mt-6 max-w-[620px] text-[42px] font-light leading-[1.03] tracking-[-1.4px] text-ink-950 sm:text-[56px]">
                {locale === 'en' ? (
                  <>
                    What if you had bought <span className="text-primary">back then</span>?
                  </>
                ) : (
                  <>
                    假如<span className="text-primary">当时</span>买了…
                  </>
                )}
              </h1>
              <p className="mt-6 max-w-[480px] text-base font-light leading-7 text-ink-800">
                {t.heroSub}
                <br />
                {t.heroSub2}
              </p>
              <Link href="#configure" className="wi-btn-primary mt-8 px-5 py-3 text-base">
                {t.startReplay}
              </Link>

              <dl className="mt-10 grid max-w-[520px] grid-cols-2 gap-x-5 gap-y-5 border-t border-ink-950/10 pt-5 min-[420px]:grid-cols-4">
                {[
                  { v: String(allAssets.length), l: t.trustAssets },
                  { v: earliestData === '99991231' ? '—' : earliestData.slice(0, 4), l: t.trustSince },
                  { v: `${spanYears}+`, l: t.trustSpan },
                  { v: latestData ? dateISO(latestData) : '—', l: t.dataAsOfLabel },
                ].map((s) => (
                  <div key={s.l}>
                    <dt className="text-[10px] uppercase leading-[1.15] tracking-[0.1px] text-ink-800/65">{s.l}</dt>
                    <dd className="wi-tabular mt-1.5 whitespace-nowrap text-lg font-light leading-none text-ink-950">
                      {s.v}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {heroStock && heroSeries && heroStats && heroValues.length > 1 && (
              <HeroProductMockup
                locale={locale}
                name={nameOf(heroStock.key)}
                symbol={heroStock.symbol}
                ccy={heroStock.ccy}
                year={1996}
                amount={100_000}
                finalValue={heroStats.finalValue}
                returnPct={heroStats.returnPct}
                multiple={heroStats.multiple}
                values={heroValues}
                startDate={heroStats.startDate}
                lastDate={heroStats.endDate}
              />
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
        <div className="-mt-5 relative z-10">
          <TickerTape />
        </div>
      </div>

      <section className="mt-12 bg-canvas-soft py-16 sm:mt-16 sm:py-24">
        <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
          <HomePicker stocks={STOCKS} ranges={ranges} locale={locale} />
        </div>
      </section>

      <section id="popular" className="mx-auto w-full max-w-[1200px] scroll-mt-6 px-5 py-16 sm:px-8 sm:py-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="wi-eyebrow">WhatIf / Real history</div>
            <h2 className="mt-2 text-[32px] font-light leading-[1.1] tracking-[-0.64px]">{t.hotPicks}</h2>
          </div>
          <span className="text-[13px] text-ink-700">{allAssets.length} · {latestData && dateISO(latestData)}</span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((p) => (
            <div
              key={p.key}
              className="group relative overflow-hidden rounded-lg border border-hairline bg-canvas p-5 shadow-card transition duration-200 hover:-translate-y-1 hover:border-primary-subdued hover:shadow-float"
            >
              <Link
                href={`${lp(locale, '/replay')}?s=${p.key}&y=${p.year}&a=${p.amount}`}
                prefetch={false}
                className="absolute inset-0 z-0 rounded-lg"
                aria-label={locale === 'zh' ? `${p.name} ${p.year} 一次性买入回放` : `${p.name} ${p.year} lump-sum replay`}
              />
              <div className="flex items-center justify-between gap-2 text-[10px] font-normal uppercase tracking-[0.1px] text-ink-700">
                <span className="wi-tabular">{p.year}</span>
                <span className="rounded-full bg-canvas-soft px-2 py-1">{p.symbol}</span>
              </div>
              <div className="mt-2 break-words text-lg font-light leading-snug tracking-[-0.2px]">{p.name}</div>

              <div className="mt-5 flex items-end justify-between gap-2">
                <span className={`wi-tabular text-[32px] font-light leading-none tracking-[-0.64px] ${p.lump.up ? multTone.up : multTone.down}`}>
                  {p.lump.multText}
                </span>
                <span className="shrink-0 rounded-full bg-primary-subdued/55 px-2.5 py-1 text-[10px] font-normal text-primary-deep">
                  {t.presetLumpTag}
                </span>
              </div>
              <div className="mt-2 min-h-5 text-[13px] leading-5 text-ink-700">
                {locale === 'zh' ? (
                  <>{`本金 ${moneyZh(p.amount)} → `}<span className="whitespace-nowrap">{`${p.years} 年后`}</span></>
                ) : (
                  <>{`${t.presetPrincipal} ${moneyEn(p.amount)} → `}<span className="whitespace-nowrap">{`${p.years} ${t.yearsLater(0)}`}</span></>
                )}
              </div>

              <Link
                href={`${lp(locale, '/replay')}?s=${p.key}&y=${p.year}&a=${p.amount / 10}&m=dca&monthly=${p.monthly}`}
                prefetch={false}
                className="relative z-10 -mx-2 mt-5 flex items-end justify-between gap-2 rounded-lg bg-canvas-soft px-3 py-3 transition hover:bg-primary-subdued/25"
                aria-label={locale === 'zh' ? `${p.name} ${p.year} 定投回放` : `${p.name} ${p.year} DCA replay`}
              >
                <span className="wi-tabular text-[26px] font-light leading-none tracking-[-0.4px] text-dca">{p.dca.multText}</span>
                <span className="shrink-0 rounded-full bg-dca/10 px-2.5 py-1 text-[10px] font-normal text-loss-strong">{t.presetDcaTag}</span>
              </Link>
              <div className="mt-2 min-h-10 text-[12px] leading-5 text-ink-700">
                {locale === 'zh' ? (
                  <>{`首笔 ${moneyZh(p.amount / 10)} + 每月 ${moneyZh(p.monthly)} → `}<span className="whitespace-nowrap">{`${p.years} 年`}</span>{` · ${p.dcaFinal}`}</>
                ) : (
                  <>{`${moneyEn(p.amount / 10)} + ${moneyEn(p.monthly)}/mo → `}<span className="whitespace-nowrap">{`${p.years} ${t.yearsLater(0)}`}</span>{` · ${p.dcaFinal}`}</>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-canvas-cream py-16 sm:py-24">
        <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
          <div className="wi-eyebrow text-lemon">WhatIf / Method</div>
          <h2 className="mt-2 text-[32px] font-light leading-[1.1] tracking-[-0.64px]">{t.howItWorks}</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              { n: '01', title: t.how1Title, body: t.how1Body },
              { n: '02', title: t.how2Title, body: t.how2Body },
              { n: '03', title: t.how3Title, body: t.how3Body },
            ].map((f) => (
              <div key={f.n} className="rounded-lg border border-white/70 bg-canvas/65 p-6 shadow-card sm:p-8">
                <div className="wi-tabular text-xs font-normal text-primary">{f.n}</div>
                <div className="mt-5 text-[22px] font-light leading-tight tracking-[-0.22px] text-ink-950">{f.title}</div>
                <p className="mt-3 text-[15px] font-light leading-6 text-ink-800">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-5 py-16 sm:px-8 sm:py-24">
        <div className="wi-eyebrow">WhatIf / Assets</div>
        <h2 className="mt-2 text-[32px] font-light leading-[1.1] tracking-[-0.64px]">{t.allAssets}</h2>
        <div className="mt-8 flex flex-wrap gap-2.5">
          {allAssets.map((s) => (
            <Link
              key={s.key}
              href={lp(locale, `/p/${s.key}`)}
              prefetch={false}
              className="rounded-full border border-hairline bg-canvas-soft px-4 py-2 text-sm font-light text-ink-800 transition hover:border-primary/35 hover:bg-primary/5 hover:text-primary"
            >
              {locale === 'zh' ? s.zh : s.en}{' '}
              <span className="wi-tabular text-xs text-ink-700">{s.symbol}</span>
            </Link>
          ))}
        </div>
      </section>

      <footer className="border-t border-hairline bg-canvas">
        <div className="mx-auto grid w-full max-w-[1200px] gap-5 px-5 py-12 text-[13px] font-normal leading-6 text-ink-700 sm:grid-cols-[1fr_auto] sm:px-8 sm:py-16">
          <p className="max-w-3xl">{t.disclaimer}</p>
          <p className="wi-tabular sm:text-right">
            {t.footerNote}
            {latestData && <span className="mt-1 block opacity-80">{t.dataAsOf(latestData)}</span>}
          </p>
        </div>
      </footer>
    </main>
  );
}
