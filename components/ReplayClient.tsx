'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import ReplayExperience from '@/components/ReplayExperience';
import { dict, type Locale } from '@/lib/i18n';
import { STOCK_MAP, startIndexForYear, type Series } from '@/lib/stocks';

export default function ReplayClient({ locale = 'zh' }: { locale?: Locale }) {
  const t = dict(locale);
  const sp = useSearchParams();
  const key = sp.get('s') ?? 'msft';
  const year = Number(sp.get('y')) || 1996;
  const amount = Math.min(1e9, Math.max(100, Number(sp.get('a')) || 100_000));
  // 梗文案参数改为 mtext, 避免与定投模式 m=dca 冲突; 旧 m= 参数仅当非 dca 值时生效
  const memeRaw = sp.get('mtext') ?? sp.get('m');
  const meme = memeRaw && memeRaw !== 'dca' ? memeRaw : undefined;
  // 定投模式: m=dca 时启用, monthly 为每月追加额(默认本金的 1/10)
  const dca = sp.get('m') === 'dca' || sp.get('mode') === 'dca';
  const monthly = dca
    ? Math.min(1e8, Math.max(10, Number(sp.get('monthly')) || Math.round(amount / 10)))
    : undefined;
  // 对比模式(仅定投页有效): 同屏叠加同参数的一次性买入曲线
  const compare = dca && sp.get('compare') === '1';

  const stock = STOCK_MAP[key];
  const [series, setSeries] = useState<Series | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0); // 重试计数: 变更即重新拉取

  useEffect(() => {
    if (!stock) {
      setError('unknown');
      return;
    }
    let alive = true;
    setSeries(null);
    setError(null);
    // 首次加载与 HTML 早取脚本(wi-early.js)共享同一 promise(谁先执行谁创建),
    // 客户端导航/直开两种进入方式都只发一次请求; 失败(含 JSON 解析失败) resolve null → 错误态
    const earlyMap = ((window as { __wiData?: Record<string, Promise<Series | null>> }).__wiData ??=
      {});
    if (attempt === 0) {
      earlyMap[key] ??= fetch(`/data/${key}.json`)
        .then(
          (r) => (r.ok ? r.json() : null),
          () => null
        )
        .catch(() => null) as Promise<Series | null>;
      const timer = window.setTimeout(() => {
        if (alive) setError('load');
      }, 15_000);
      earlyMap[key].then((data) => {
        window.clearTimeout(timer);
        if (!alive) return;
        if (data) {
          setSeries(data);
          setError(null); // 慢网竞态: 15s timer 可能已置错, 数据迟到时清掉, 否则渲染门永卡失败态
        } else {
          delete earlyMap[key]; // 失败清缓存: 下次挂载 attempt===0 重新发起而非命中脏 promise
          setError('load');
        }
      });
      return () => {
        alive = false;
        window.clearTimeout(timer);
      };
    }
    // 重试(attempt>0): 全新可中止请求, 不复用已失败的早取 promise
    // 15s 超时兜底: 连接僵死时转入可重试的失败态, 不无限挂在「载入历史数据…」
    const ctl = new AbortController();
    const timer = window.setTimeout(() => ctl.abort(), 15_000);
    fetch(`/data/${key}.json`, { signal: ctl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: Series) => {
        if (alive) {
          setSeries(data);
          earlyMap[key] = Promise.resolve(data); // 重试成功回写早取缓存, 后续导航直接命中
        }
      })
      .catch(() => {
        // 失败(HTTP/网络/15s 超时)都转入可重试错误态; 组件已卸载时由 alive 拦截
        if (alive) setError('load');
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      alive = false;
      window.clearTimeout(timer);
      ctl.abort();
    };
  }, [key, stock, attempt]);

  const homeHref = locale === 'en' ? '/en/' : '/';
  if (!stock || error) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-brand-dark px-4 py-12 text-white">
        <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-xl border border-white/10 bg-white/[0.06] p-8 text-center shadow-float">
          <p className="text-sm text-white/70">{error === 'load' ? t.loadFailed : t.unknownStock}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {error === 'load' && (
              <button
                type="button"
                onClick={() => setAttempt((a) => a + 1)}
                className="wi-btn-primary px-5"
              >
                {t.retry}
              </button>
            )}
            <Link
              href={homeHref}
              prefetch={false}
              className="wi-btn-on-dark px-5"
            >
              {t.backHome}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!series) {
    // 骨架屏与真实布局同构: header(同款 grid 三列灰条, 左列含语言切换位) +
    // wi-frame 舞台 + 控制条高度占位 — 数据到达时 header 不再凭空出现把舞台推下
    return (
      <div className="min-h-dvh w-full bg-brand-dark font-light text-white">
        <div className="mx-auto w-full max-w-[1200px] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-7">
        <header className="grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-4 border-b border-white/10 pb-5 sm:grid-cols-[minmax(90px,auto)_1fr_minmax(150px,auto)] sm:gap-4">
          <div className="flex min-w-0 flex-col gap-2 self-start pt-1 sm:col-start-1 sm:row-start-1 sm:row-span-2">
            <div className="h-4 w-14 rounded-sm bg-white/10" />
            <div className="h-7 w-16 rounded-md bg-white/10" />
            <div className="h-4 w-20 rounded-sm bg-white/10" />
          </div>
          <div className="col-span-2 min-w-0 text-center sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <div className="mx-auto h-7 w-3/4 rounded-md bg-white/10 sm:h-9" />
            <div className="mx-auto mt-2 h-4 w-1/2 rounded-sm bg-white/10" />
          </div>
          <div className="col-start-2 row-start-1 w-[148px] rounded-xl border border-hairline bg-canvas p-3 shadow-card sm:col-start-3 sm:row-start-1 sm:w-[168px] sm:p-4">
            <div className="ml-auto h-2.5 w-16 rounded-sm bg-ink-950/10" />
            <div className="ml-auto mt-2 h-7 w-24 rounded-md bg-ink-950/10 sm:h-9" />
            <div className="ml-auto mt-2 h-3.5 w-28 rounded-sm bg-ink-950/10" />
          </div>
        </header>
        <div className="wi-frame relative mt-4 rounded-xl shadow-card">
          <div className="flex aspect-[16/9] w-full items-center justify-center overflow-hidden rounded-xl border border-hairline bg-[#fbfbfc] sm:aspect-[2.2/1]">
            <div className="flex flex-col items-center gap-3">
              <div className="h-1 w-40 overflow-hidden rounded-full bg-ink-950/10">
                <div className="wi-loading h-full w-1/3 rounded-full bg-primary/50" />
              </div>
              <div className="wi-tabular text-sm text-ink-950/60">{t.loadingData}</div>
            </div>
          </div>
        </div>
        <div className="mt-4 h-14 w-full rounded-xl border border-white/10 bg-white/[0.06] shadow-card sm:h-16" />
        </div>
      </div>
    );
  }

  const firstYear = Number(series.first.slice(0, 4));
  let effYear = Math.max(firstYear, Math.min(new Date().getFullYear() - 1, year));
  // 数据陈旧时请求年份可能没有任何交易日 → 逐级回退到数据存在的年份
  if (startIndexForYear(series, effYear) < 0) {
    const lastDataYear = Number(series.last.slice(0, 4));
    effYear = startIndexForYear(series, lastDataYear) >= 0 ? lastDataYear : firstYear;
  }

  return (
    <ReplayExperience
      key={`${key}-${effYear}-${amount}-${monthly ?? 0}-${compare ? 'c' : ''}`}
      series={series}
      stock={stock}
      year={effYear}
      amount={amount}
      meme={meme}
      monthly={monthly}
      compare={compare}
      locale={locale}
      homeHref={homeHref}
    />
  );
}
