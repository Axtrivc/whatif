import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import { computeStats } from '@/lib/engine';
import { moneyEn, moneyZh, multiple, pct } from '@/lib/format';
import { dict, lp, MARKET_LABEL_I18N, type Locale } from '@/lib/i18n';
import { startIndexForYear, STOCKS, type Series, type StockMeta } from '@/lib/stocks';
import { SITE_URL } from '@/lib/site';
import { CCY_ZH, ccyPrefix } from '@/lib/tokens';

interface Props {
  locale: Locale;
  meta: StockMeta;
  series: Series;
}

export default async function StockLandingContent({ locale, meta, series }: Props) {
  const t = dict(locale);
  const name = locale === 'zh' ? meta.zh : meta.en;
  const firstYear = Number(series.first.slice(0, 4));
  const lastYear = new Date().getFullYear() - 1;

  const prefix = ccyPrefix(meta.ccy);
  const moneyC = (v: number) => (locale === 'en' ? moneyEn(v, meta.ccy) : moneyZh(v));
  const principalLabel = locale === 'zh' ? `10 万${CCY_ZH[meta.ccy ?? 'USD']}` : `${prefix}100K`;

  const homeUrl = `${SITE_URL}${locale === 'en' ? '/en/' : '/'}`;
  const pageUrl = `${SITE_URL}${locale === 'en' ? `/en/p/${meta.key}/` : `/p/${meta.key}/`}`;
  const breadcrumbJsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.siteName, item: homeUrl },
      {
        '@type': 'ListItem',
        position: 2,
        name: locale === 'zh' ? `${name}（${meta.symbol}）` : `${name} (${meta.symbol})`,
        item: pageUrl,
      },
    ],
  }).replace(/</g, '\\u003c');

  const faqJsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      { '@type': 'Question', name: t.faq1Q, acceptedAnswer: { '@type': 'Answer', text: t.faq1A } },
      { '@type': 'Question', name: t.faq2Q, acceptedAnswer: { '@type': 'Answer', text: t.faq2A } },
    ],
  }).replace(/</g, '\\u003c');

  const anchors = new Set<number>([firstYear, lastYear]);
  for (let y = firstYear; y <= lastYear; y += 5) anchors.add(y);
  for (let y = lastYear - 2; y <= lastYear; y++) if (y > firstYear) anchors.add(y);
  const years = [...anchors].sort((a, b) => b - a);

  const rows = years.map((y) => {
    const start = series.dates.findIndex((d) => d.slice(0, 4) === String(y));
    if (start < 0) return null;
    const stats = computeStats({
      dates: series.dates,
      closes: series.closes,
      start,
      end: series.points - 1,
      amount: 100_000,
    });
    return { year: y, stats };
  });
  const table = rows.filter(Boolean) as { year: number; stats: ReturnType<typeof computeStats> }[];
  const best = table.reduce((a, b) => (b.stats.multiple > a.stats.multiple ? b : a), table[0]);
  const hl = table.find((r) => r.year === firstYear);

  const replayHref = (y: number) => `${lp(locale, '/replay')}?s=${meta.key}&y=${y}&a=100000`;
  const others = [
    ...STOCKS.filter((s) => s.key !== meta.key && s.market === meta.market).slice(0, 3),
    ...STOCKS.filter((s) => s.hot && s.key !== meta.key && s.market !== meta.market).slice(0, 2),
  ];

  // 小字金融语义保持原规则: 中文红涨绿跌, 英文绿涨红跌。
  const upTone = locale === 'en' ? 'text-loss-strong' : 'text-profit';
  const downTone = locale === 'en' ? 'text-gain' : 'text-loss-strong';
  const bestChip = best.stats.returnPct >= 0
    ? 'border-primary bg-primary font-normal text-white'
    : 'border-brand-dark bg-brand-dark font-normal text-white';

  return (
    <main className="min-h-dvh w-full overflow-hidden bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd }} />

      <section className="wi-mesh">
        <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
          <SiteHeader locale={locale} ctaHref={replayHref(firstYear)} ctaLabel={t.watchAnimation} />
          <div className="grid items-center gap-10 pb-16 pt-10 sm:pb-20 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-16">
            <div>
              <div className="inline-flex rounded-full bg-canvas/70 px-3 py-1.5 text-[10px] font-normal uppercase tracking-[0.1px] text-primary-deep shadow-sm">
                {MARKET_LABEL_I18N[locale][meta.market]} / {meta.symbol}
              </div>
              <h1 className="mt-5 max-w-3xl text-balance text-[36px] font-light leading-[1.08] tracking-[-0.96px] text-ink-950 sm:text-[48px]">
                {t.landingTitle(String(firstYear), name, meta.symbol)}
              </h1>
              <p className="mt-5 max-w-2xl text-[15px] font-light leading-7 text-ink-800">
                {t.landingIntro(
                  name,
                  meta.en,
                  MARKET_LABEL_I18N[locale][meta.market],
                  String(firstYear),
                  String(series.last.slice(0, 4)),
                  moneyC(hl?.stats.finalValue ?? 0),
                  Number(((hl?.stats.cagr ?? 0) * 100).toFixed(1)),
                  principalLabel
                )}
              </p>
            </div>

            {hl && (
              <aside
                className="rounded-xl border border-white/70 bg-canvas/85 p-6 shadow-float backdrop-blur-sm"
                aria-label={t.landingHl(moneyC(100_000), moneyC(hl.stats.finalValue), multiple(hl.stats.multiple), pct(hl.stats.returnPct, 0))}
              >
                <div className="wi-eyebrow">{t.finalAssets}</div>
                <div className={`wi-tabular mt-3 break-all text-[38px] font-light leading-none tracking-[-0.8px] ${hl.stats.returnPct >= 0 ? upTone : downTone}`}>
                  {moneyC(hl.stats.finalValue)}
                </div>
                <p className="wi-tabular mt-4 text-sm font-normal text-ink-800">
                  {moneyC(100_000)} → {multiple(hl.stats.multiple)} · {pct(hl.stats.returnPct, 0)}
                </p>
                <Link href={replayHref(firstYear)} prefetch={false} className="wi-btn-primary mt-6 w-full">
                  {t.watchAnimation}
                </Link>
              </aside>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
        <div className="mx-auto max-w-5xl">
          <section className="relative z-10 -mt-6 flex flex-wrap gap-2 rounded-lg border border-hairline bg-canvas p-4 shadow-card" aria-label={t.colYear}>
            {table.map((r) => (
              <Link
                key={r.year}
                href={replayHref(r.year)}
                prefetch={false}
                className={`wi-tabular inline-flex min-h-10 items-center rounded-full border px-4 py-2 text-sm font-light transition active:scale-[0.98] ${
                  r.year === best.year
                    ? bestChip
                    : 'border-hairline bg-canvas text-ink-800 hover:border-primary/40 hover:bg-primary/5 hover:text-primary'
                }`}
              >
                {r.year}
              </Link>
            ))}
          </section>

          <section className="mt-10 overflow-hidden rounded-lg border border-hairline bg-canvas shadow-card">
            <table className="w-full text-sm font-light">
              <caption className="sr-only">{t.landingTitle(String(firstYear), name, meta.symbol)}</caption>
              <thead>
                <tr className="bg-canvas-soft text-left text-xs font-normal uppercase tracking-[0.1px] text-ink-700">
                  <th className="px-4 py-4 font-normal sm:px-5">{t.colYear}</th>
                  <th className="px-4 py-4 text-right font-normal sm:px-5">{t.colResult(prefix)}</th>
                  <th className="px-4 py-4 text-right font-normal sm:px-5">{t.colMultiple}</th>
                  <th className="hidden px-4 py-4 text-right font-normal sm:table-cell sm:px-5">{t.colCagr}</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => (
                  <tr key={r.year} className="relative border-t border-hairline transition hover:bg-primary/[0.035]">
                    <td className="wi-tabular px-4 py-4 font-normal text-primary sm:px-5">
                      <Link href={replayHref(r.year)} prefetch={false} className="after:absolute after:inset-0 hover:text-primary-deep">
                        {r.year}
                      </Link>
                    </td>
                    <td className="wi-tabular px-4 py-4 text-right sm:px-5">{moneyC(r.stats.finalValue)}</td>
                    <td className={`wi-tabular px-4 py-4 text-right font-normal sm:px-5 ${r.stats.returnPct >= 0 ? upTone : downTone}`}>
                      {multiple(r.stats.multiple)}
                    </td>
                    <td className="wi-tabular hidden px-4 py-4 text-right text-ink-700 sm:table-cell sm:px-5">
                      {(r.stats.cagr * 100).toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <p className="mt-5 text-[13px] font-light leading-6 text-ink-700">
            {t.caliberNote}
            <span className="wi-tabular ml-2">{t.dataAsOf(series.last)}</span>
          </p>

          <section className="mt-12 rounded-xl bg-canvas-cream p-5 sm:p-8">
            <div className="wi-eyebrow text-lemon">WhatIf / DCA</div>
            <h2 className="mt-2 text-[26px] font-light leading-tight tracking-[-0.26px]">{t.dcaCompare}</h2>
            <p className="mt-2 text-[13px] font-light text-ink-800">{t.dcaCompareIntro}</p>
            {(() => {
              const TOTAL = 100_000;
              const monthlyAmt = 2_000;
              const start = startIndexForYear(series, firstYear);
              const lumpStats = computeStats({ dates: series.dates, closes: series.closes, start, end: series.points - 1, amount: TOTAL });
              const dcaStats = computeStats({ dates: series.dates, closes: series.closes, start, end: series.points - 1, amount: 10_000, monthly: monthlyAmt });
              const compareRows = [
                { mode: t.dcaModeLump, s: lumpStats, invested: TOTAL, dca: false },
                { mode: t.dcaModeDca, s: dcaStats, invested: dcaStats.invested ?? TOTAL, dca: true },
              ];
              return (
                <>
                  <div className="mt-5 overflow-hidden rounded-lg border border-hairline bg-canvas shadow-card">
                    <table className="w-full text-sm font-light">
                      <caption className="sr-only">{t.dcaCompare}</caption>
                      <thead>
                        <tr className="bg-canvas-soft text-left text-[11px] font-normal uppercase tracking-[0.1px] text-ink-700">
                          <th className="px-4 py-4 font-normal sm:px-5">{t.dcaColMode}</th>
                          <th className="hidden px-4 py-4 text-right font-normal sm:table-cell sm:px-5">{t.dcaColInvested}</th>
                          <th className="px-4 py-4 text-right font-normal sm:px-5">{t.dcaColFinal}</th>
                          <th className="px-4 py-4 text-right font-normal sm:px-5">{t.dcaColReturn}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {compareRows.map((r) => (
                          <tr key={r.mode} className="border-t border-hairline transition hover:bg-primary/[0.035]">
                            <td className="px-4 py-4 font-normal sm:px-5">
                              <span className={r.dca ? 'text-loss-strong' : 'text-primary'}>{r.mode}</span>
                              <span className="wi-tabular mt-0.5 block text-[10px] text-ink-700 sm:hidden">{moneyC(r.invested)}</span>
                            </td>
                            <td className="wi-tabular hidden px-4 py-4 text-right text-ink-700 sm:table-cell sm:px-5">{moneyC(r.invested)}</td>
                            <td className="wi-tabular px-4 py-4 text-right sm:px-5">{moneyC(r.s.finalValue)}</td>
                            <td className={`wi-tabular px-4 py-4 text-right font-normal sm:px-5 ${r.s.returnPct >= 0 ? upTone : downTone}`}>
                              {pct(r.s.returnPct, 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Link href={`${lp(locale, '/replay')}?s=${meta.key}&y=${firstYear}&a=10000&m=dca&monthly=${monthlyAmt}`} prefetch={false} className="wi-btn-primary">
                      {t.dcaTryIt}
                    </Link>
                    <Link href={`${lp(locale, '/replay')}?s=${meta.key}&y=${firstYear}&a=10000&m=dca&monthly=${monthlyAmt}&compare=1`} prefetch={false} className="wi-btn-ghost">
                      {t.dcaCompareSideBySide}
                    </Link>
                  </div>
                </>
              );
            })()}
          </section>

          <section className="mt-12">
            <div className="wi-eyebrow">WhatIf / Next replay</div>
            <h2 className="mt-2 text-[26px] font-light leading-tight tracking-[-0.26px]">{t.anotherIf}</h2>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {others.map((s) => (
                <Link key={s.key} href={lp(locale, `/p/${s.key}`)} prefetch={false} className="rounded-full border border-hairline bg-canvas-soft px-4 py-2 text-sm font-light text-ink-800 transition hover:border-primary/35 hover:text-primary">
                  {(locale === 'zh' ? s.zh : s.en) || s.en} {s.symbol}
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>

      <footer className="mt-16 border-t border-hairline">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap justify-between gap-3 px-5 py-12 text-[13px] font-normal text-ink-700 sm:px-8">
          <span>{t.footerNote}</span>
          <a href="https://toolhub.axtrivc.com" className="text-primary hover:text-primary-deep">toolhub.axtrivc.com</a>
        </div>
      </footer>
    </main>
  );
}
