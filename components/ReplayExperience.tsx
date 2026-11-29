'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { computeStats, dcaInvested, dcaSeries, durationFor, indexAtT, investedSeries, type ReplayInput } from '@/lib/engine';
import { dateYM, fmtPrice, money, pct, profit } from '@/lib/format';
import { dict, lp, type Locale } from '@/lib/i18n';
import { rawClosesOf, startIndexForYear, type Series, type StockMeta } from '@/lib/stocks';
import { renderFrame, type SmoothState } from '@/components/replay-render';
import { toneFor, toneTextFor } from '@/lib/tokens';
import { SITE_HOST } from '@/lib/site';
import { buildShareImage } from '@/components/ShareCard';
import { exportReplayVideo, videoExportSupported } from '@/lib/video-export';
import TickerTape from '@/components/TickerTape';
import LangSwitch from '@/components/LangSwitch';

interface Props {
  series: Series;
  stock: StockMeta;
  year: number;
  amount: number;
  meme?: string; // 副标题梗(可选), 缺省为模式说明
  monthly?: number; // 每月定投额(缺省=一次性买入)
  compare?: boolean; // 定投页叠加一次性买入对比曲线
  locale?: Locale;
  homeHref?: string;
}

const SPEEDS = [1, 2, 4] as const;

/** 结算数字滚动(ease-out cubic, 从 0 滚到目标值); reduced-motion 时直接显示终值。
 *  format 经 ref 取最新 — 结算卡可见期间的任何父级重渲染都不应让数字闪回 0 重滚 */
function CountUp({
  target,
  format,
  duration = 1100,
  reduced = false,
}: {
  target: number;
  format: (v: number) => string;
  duration?: number;
  reduced?: boolean;
}) {
  const [text, setText] = useState(() => format(reduced ? target : 0));
  const fmtRef = useRef(format);
  fmtRef.current = format;
  useEffect(() => {
    if (reduced) {
      setText(fmtRef.current(target));
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min((now - t0) / duration, 1);
      setText(fmtRef.current(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, reduced]);
  return <>{text}</>;
}

export default function ReplayExperience({
  series,
  stock,
  year,
  amount,
  meme,
  monthly,
  compare = false,
  locale = 'zh',
  homeHref = '/',
}: Props) {
  const t = dict(locale);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const scrubRef = useRef<HTMLInputElement>(null);
  const pctRef = useRef<HTMLDivElement>(null);
  const plRef = useRef<HTMLSpanElement>(null);
  const dateRef = useRef<HTMLSpanElement>(null);
  const priceRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef(0);
  const startTsRef = useRef<number | null>(null);
  const accRef = useRef(0);
  const tRef = useRef(0);
  const smoothRef = useRef<SmoothState>({});
  const finaleTimerRef = useRef(0); // 终点停留计时器
  const maxMultRef = useRef(1); // 里程碑检测: 历史最高倍数
  const underRef = useRef(false); // 里程碑检测: 曾跌破本金
  const ariaDateRef = useRef(''); // aria-valuetext 上次日期(月粒度变化才写, 免每帧刷无障碍树)

  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [done, setDone] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [posterMsg, setPosterMsg] = useState<'ok' | 'fail' | null>(null); // 海报生成结果反馈
  const wasPlayingRef = useRef(false); // 拖动进度条前是否在播(松手自动恢复)
  const draggingRef = useRef(false); // 进度条拖动进行中: 播放期滑杆 value/--p 同步只看拖动状态, 不看焦点
  const titleRef = useRef(0); // 标签页标题上次更新时刻(500ms 节流)
  const [videoPct, setVideoPct] = useState<number | null>(null); // null=空闲, 0-100=导出中
  const [videoSupported, setVideoSupported] = useState(false); // 异步探测, 完成前不渲染入口
  const [videoFail, setVideoFail] = useState(false); // 导出失败反馈(用户取消保持静默)
  const videoAbortRef = useRef<AbortController | null>(null); // 卸载时中止编码
  const finaleRef = useRef<HTMLDivElement>(null); // 结算卡: 出现即承接焦点
  const playBtnRef = useRef<HTMLButtonElement>(null); // Esc 关闭结算卡后焦点回到播放键
  const prevDoneRef = useRef(done); // 上一渲染的 done: 焦点只在用户可见的 false→true 转场移入卡片

  // 视频导出能力异步探测(isConfigSupported, 会话级缓存): 探测完成前按钮不出现,
  // 避免不可编码环境(如 Firefox 部分版本)闪现必然失败的死入口
  useEffect(() => {
    let alive = true;
    videoExportSupported().then((ok) => {
      if (alive) setVideoSupported(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  const input = useMemo<ReplayInput>(() => {
    const start = startIndexForYear(series, year);
    return {
      dates: series.dates,
      closes: series.closes,
      start,
      end: series.points - 1,
      amount,
      monthly,
    };
  }, [series, year, amount, monthly]);

  const duration = useMemo(() => durationFor(input.end - input.start), [input]);
  const stats = useMemo(() => (done ? computeStats(input) : null), [done, input]);
  // 对比曲线与对比终值合并一个 useMemo: 同一 lump 对象只跑一遍 dcaSeries(引用稳定,
  // WeakMap 缓存可共享); final 取序列末元素, 与 computeStats(lump).finalValue 恒等
  // (结构恒等: computeStats 的 finalValue 同取该序列的 [end-start] 元素), 不再对第二个对象全量跑 computeStats
  const lumpCompare = useMemo(() => {
    if (!compare || !monthly) return null;
    const invested = dcaInvested(input);
    const series = dcaSeries({ ...input, amount: invested, monthly: undefined });
    return { series, final: series[input.end - input.start] };
  }, [compare, monthly, input]);
  // 下游引用名不变; 注意组件 prop 名 compare 是布尔, 勿混淆
  const compareSeries = lumpCompare?.series;
  const lumpFinal = lumpCompare?.final;
  // 结算卡收益率大数字按最终文案长度选字号档: 万倍级(≥11 字符)text-4xl/5xl、
  // 千倍级(≥9)text-5xl/6xl, 防 BTC 2013 这类 +627523% 在 ≤390px 屏横向溢出;
  // 常规数字(≤8 字符)保持原 6xl/7xl 档, 视觉不变
  const pctText = stats ? pct(stats.returnPct) : '';
  const pctSize =
    pctText.length >= 11
      ? 'text-4xl sm:text-5xl'
      : pctText.length >= 9
        ? 'text-5xl sm:text-6xl'
        : 'text-6xl sm:text-7xl';
  // prefers-reduced-motion: 关脉冲/闪光/CSS 动画, 自动播放直跳终点;
  // matchMedia 订阅 change — 中途切系统设置不用刷新即刻生效
  const [reduced, setReduced] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const amountLabel = money(amount, locale, stock.ccy);
  const monthlyLabel = monthly ? money(monthly, locale, stock.ccy) : '';
  const stockName = locale === 'zh' ? stock.zh : stock.en;
  // 结算卡盈亏括号随 locale: 英文站用半角, 不再出现全角（）
  const pb = locale === 'zh' ? '（' : '(';
  const pe = locale === 'zh' ? '）' : ')';
  // 盈亏双色与 canvas/海报同源(设计令牌), 分两档: 图形档 UP/DOWN(toneFor) —
  // 大字(≥18.66px bold: pctRef 27px/结算卡 6xl-7xl)与 canvas 曲线/海报同色;
  // 文本档 UP_TEXT/DOWN_TEXT(toneTextFor) — 小字(plRef 12px/profit 14px bold)
  // 的绿换 #0B7A5C(白底 ≈5.1:1 AA)。en 分支与 en-tone-unify 批结果逐字节一致;
  // zh 侧差异仅 DOWN_TEXT 绿换文本安全档(a11y-focus-contrast 批, 对比度即目的)
  const { up: UP, down: DOWN } = toneFor(locale);
  const { up: UP_TEXT, down: DOWN_TEXT } = toneTextFor(locale);
  const title = monthly
    ? t.titleBuyDca(year, amountLabel, monthlyLabel, stockName)
    : t.titleBuyIn(year, amountLabel, stockName);

  // ── 每帧: 画 canvas + 直写 DOM 指标(ref 直写绕过 React 重渲染, 保 60fps) ──
  const draw = useCallback(
    (tt: number) => {
      const cv = canvasRef.current;
      const box = boxRef.current;
      if (!cv || !box) return;
      const w = box.clientWidth;
      const h = box.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
        cv.style.width = `${w}px`;
        cv.style.height = `${h}px`;
      }
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      renderFrame(ctx, {
        w,
        h,
        dpr,
        t: tt,
        ts: performance.now(),
        input,
        smooth: smoothRef.current,
        watermark: SITE_HOST,
        reduced,
        locale,
        ccy: stock.ccy,
        compareSeries,
      });

      // 右上角战报 + 底部价格直写
      const i0 = input.start;
      const i = indexAtT(input, tt);
      // DCA 模式: 资产与累计投入都查引擎缓存序列; lump-sum 用比值法
      let value: number;
      let putIn: number;
      if (input.monthly) {
        const j = i - i0;
        value = dcaSeries(input)[j];
        putIn = investedSeries(input)[j];
      } else {
        value = (amount * input.closes[i]) / input.closes[i0];
        putIn = amount;
      }
      const gain = value - putIn;
      const upNow = gain >= 0;
      if (pctRef.current) {
        pctRef.current.textContent = pct(gain / putIn);
        pctRef.current.style.color = upNow ? UP : DOWN;
        // 标签页标题同步实时收益率(切去别的标签页也能瞟到, 500ms 节流;
        // 终点帧 tt>=1 强制放行, 避免抽查/快进后标题停在半路旧值)
        const nowMs = performance.now();
        if (tt >= 1 || nowMs - titleRef.current > 500) {
          titleRef.current = nowMs;
          document.title = `${pct(gain / putIn)} ${stockName} · WhatIf`;
        }
      }
      if (plRef.current) {
        plRef.current.textContent = input.monthly
          ? `${profit(gain, locale, stock.ccy)} / ${money(putIn, locale, stock.ccy)}`
          : profit(gain, locale, stock.ccy);
      }
      if (plRef.current) plRef.current.style.color = upNow ? UP_TEXT : DOWN_TEXT;
      if (dateRef.current) dateRef.current.textContent = dateYM(series.dates[i]);
      if (priceRef.current) {
        const rc = rawClosesOf(series);
        const buy = rc[i0] ?? null;
        const cur = rc[i] ?? null;
        priceRef.current.textContent = t.buyPriceNowPrice(
          fmtPrice(buy, stock.ccy),
          fmtPrice(cur, stock.ccy)
        );
      }
      if (scrubRef.current) {
        if (!draggingRef.current) {
          scrubRef.current.value = String(tt);
          // --p 驱动滑杆已播放段填充(时间轴游标语言), 与拖动手感一致
          scrubRef.current.style.setProperty('--p', tt.toFixed(4));
        }
        // 读屏用户实时获知当前回放日期(月粒度去重, 避免每帧 setAttribute 刷无障碍树)
        const ariaDate = dateYM(series.dates[i]);
        if (ariaDate !== ariaDateRef.current) {
          ariaDateRef.current = ariaDate;
          scrubRef.current.setAttribute('aria-valuetext', ariaDate);
        }
      }
    },
    [input, series, reduced, locale, t, compareSeries]
  );

  useEffect(() => {
    draw(tRef.current);
  }, [draw]);

  // ── rAF 驱动 ──
  useEffect(() => {
    if (!playing) {
      startTsRef.current = null;
      return;
    }
    // 首尾变速: 开场 4.5% 慢启动, 结尾 7% 减速撞线(acc 始终线性, 滑块与内容不错位)
    const ss = (x: number) => {
      const c = Math.min(Math.max(x, 0), 1);
      return c * c * (3 - 2 * c);
    };
    const paceMod = (p: number) => 0.3 + 0.7 * Math.min(ss(p / 0.045), ss((1 - p) / 0.07));
    const tick = (ts: number) => {
      if (startTsRef.current == null) startTsRef.current = ts;
      // 切后台回来首帧 delta 会是整段隐藏时长, 限幅防内容时间一次性跳变
      const rawMs = Math.min(ts - startTsRef.current, 100);
      startTsRef.current = ts;
      const dt = (rawMs / 1000) * speed * paceMod(accRef.current / duration);
      accRef.current = Math.min(duration, accRef.current + dt);
      const nt = accRef.current / duration;
      tRef.current = nt;
      // 离屏帧丢弃: 后台标签 rAF 降频时, 只推进内容时间, 跳过重绘与 DOM 直写;
      // 里程碑检测同步跳过(无渲染则闪光无意义), 回到前台后由下一帧恢复
      if (document.hidden) {
        if (nt >= 1) {
          setPlaying(false);
          finaleTimerRef.current = window.setTimeout(() => setDone(true), 0);
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      // 里程碑检测(回本 / 首破整数倍) → 渲染层闪光; DCA 相对累计投入
      const i = indexAtT(input, nt);
      let m: number;
      if (input.monthly) {
        const j = i - input.start;
        m = dcaSeries(input)[j] / investedSeries(input)[j];
      } else {
        m = input.closes[i] / input.closes[input.start];
      }
      if (m < 1) {
        underRef.current = true;
      } else if (underRef.current) {
        underRef.current = false;
        smoothRef.current.flashTs = ts;
      }
      if (m > maxMultRef.current) {
        if (m >= 2 && Math.floor(m) > Math.floor(maxMultRef.current)) smoothRef.current.flashTs = ts;
        maxMultRef.current = m;
      }
      draw(nt);
      if (nt >= 1) {
        setPlaying(false);
        // 终点停留 0.9s(定格终值 + 光标脉冲)再弹结算卡
        finaleTimerRef.current = window.setTimeout(() => setDone(true), 900);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      startTsRef.current = null;
    };
  }, [playing, speed, duration, draw, input]);

  // 标签页标题: 进入时记下原标题, 离开回放(含切结算重播)时恢复
  useEffect(() => {
    const prev = document.title;
    return () => {
      document.title = prev;
    };
  }, []);

  // 结算卡出现即把焦点移入卡片(小屏 fixed 全屏弹层, 不让焦点残留在背景控件);
  // 只在用户可见的 done false→true 转场(回放终点/拖到终点)移焦 — reduced-motion
  // 挂载即 scrub(1) 的自动开卡不算转场, 不抢焦点
  useEffect(() => {
    if (done && !prevDoneRef.current) finaleRef.current?.focus();
    prevDoneRef.current = done;
  }, [done]);

  // Esc 关闭结算卡: window 级监听(焦点 Tab 出卡也生效); 关卡前清掉在途的
  // 900ms setDone(true) 终点定时器, 否则卡会在关闭后复活, 焦点回到播放键。
  // reduced-motion 自动开卡仍不主动抢焦点; 但用户按 Tab 时若焦点还在背景,
  // 先把首个/末个操作接入卡片, 再交给卡内既有循环, 避免 aria-modal 下焦点游离。
  useEffect(() => {
    if (!stats) return;
    const onModalKeys = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        const card = finaleRef.current;
        if (!card || card.contains(document.activeElement)) return;
        const focusables = card.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea'
        );
        e.preventDefault();
        if (focusables.length === 0) card.focus();
        else (e.shiftKey ? focusables[focusables.length - 1] : focusables[0]).focus();
        return;
      }
      if (e.key !== 'Escape') return;
      window.clearTimeout(finaleTimerRef.current);
      setDone(false);
      playBtnRef.current?.focus();
    };
    window.addEventListener('keydown', onModalKeys);
    return () => window.removeEventListener('keydown', onModalKeys);
  }, [stats]);

  // 结算卡关闭(Esc/重播/拖离终点)即中止在途视频导出: 进度/取消控件随卡消失,
  // 不中止会在数分钟后突然弹出下载; abort → 既有 AbortError 静默路径, 按钮自动复位
  // (与移动端切后台中止同款语义: 用户主动关掉承载界面 = 放弃导出)
  useEffect(() => {
    if (!done && videoPct != null) videoAbortRef.current?.abort();
  }, [done, videoPct]);

  // 视频导出进行中: 关闭/刷新页面前提醒, 防误触丢掉几分钟的编码
  useEffect(() => {
    if (videoPct == null) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    // 移动端切后台: rAF 停转 + 系统随时回收页面, 几分钟编码必白费 → 主动中止
    // (abort → AbortError → 静默路径, 按钮自动复位); 桌面切标签页继续编码的既有
    // 行为不变, 故限定 pointer:coarse
    const onVis = () => {
      if (document.visibilityState === 'hidden' && window.matchMedia('(pointer: coarse)').matches)
        videoAbortRef.current?.abort();
    };
    window.addEventListener('beforeunload', guard);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('beforeunload', guard);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [videoPct]);

  // 卸载时清理终点计时器 + 中止进行中的视频导出
  useEffect(
    () => () => {
      window.clearTimeout(finaleTimerRef.current);
      videoAbortRef.current?.abort();
    },
    []
  );

  const restart = useCallback(() => {
    draggingRef.current = false; // 键盘/重播非拖动路径, 顺手复位(手势打断兜底)
    window.clearTimeout(finaleTimerRef.current);
    accRef.current = 0;
    tRef.current = 0;
    smoothRef.current = {};
    maxMultRef.current = 1;
    underRef.current = false;
    setDone(false);
    setPosterMsg(null);
    setPlaying(true);
    draw(0); // 立即回到起点帧, 不等下一个 rAF(避免残留终局画面一闪)
  }, [draw]);

  const scrub = useCallback(
    (v: number) => {
      draggingRef.current = false; // 键盘跳播/全局快捷键非拖动路径, 顺手复位(手势打断兜底)
      window.clearTimeout(finaleTimerRef.current);
      setPlaying(false);
      accRef.current = v * duration;
      tRef.current = v;
      smoothRef.current = {};
      maxMultRef.current = 1;
      underRef.current = false;
      setDone(v >= 1);
      setPosterMsg(null);
      draw(v);
    },
    [duration, draw]
  );

  // reduced-motion: 首次自动播放改为直接定格终点出结算卡
  useEffect(() => {
    if (reduced) {
      // 挂载自动开卡非用户转场: 先标 prevDone, 让上面的焦点 effect 不把焦点抢进卡
      prevDoneRef.current = true;
      scrub(1);
    }
  }, [reduced, scrub]);

  // ── 快捷键: 空格=播放/暂停(终点重播) ←/→=快退/快进5s R=重播 ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 结算卡打开时全局播放快捷键全部让位: 空格回归浏览器默认(激活卡内聚焦按钮),
      // ←/→ 不再经全局 scrub 意外关卡
      if (stats) return;
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable)
      )
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // 空格/R 长按连发会造成播放状态抖动, 只放行方向键的重复
      if (e.repeat && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.key === ' ') {
        e.preventDefault();
        if (tRef.current >= 1) restart();
        else setPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const step = (e.key === 'ArrowRight' ? 5 : -5) / duration;
        scrub(Math.min(1, Math.max(0, tRef.current + step)));
      } else if (['1', '2', '4'].includes(e.key)) {
        // 数字键切倍速(键位=档位值: 1x/2x/4x)
        setSpeed(Number(e.key) as (typeof SPEEDS)[number]);
      } else if (e.key === 'r' || e.key === 'R') {
        restart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duration, restart, scrub, stats]);

  /** 进度条拖动: 按下先暂停(看清单帧), 松手恢复原播放状态 — 手感与主流播放器一致 */
  const scrubStart = () => {
    draggingRef.current = true;
    wasPlayingRef.current = playing && tRef.current < 1;
    if (tRef.current < 1) setPlaying(false);
  };
  const scrubEnd = () => {
    draggingRef.current = false;
    if (wasPlayingRef.current && tRef.current < 1) {
      wasPlayingRef.current = false;
      setPlaying(true);
    }
  };

  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    // 延迟吊销: 同步 revoke 在部分浏览器(尤其大文件/慢盘)会截断刚发起的下载
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const shareImage = async () => {
    if (!stats || shareBusy) return;
    setShareBusy(true);
    setPosterMsg(null);
    const fileName = `whatif-${stock.key}-${year}${monthly ? '-dca' : ''}.png`;
    try {
      const blob = await buildShareImage({ stock, input, stats, rawCloses: rawClosesOf(series), locale });
      const file = new File([blob], fileName, { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title } as ShareData);
        } catch (err) {
          if ((err as DOMException)?.name === 'AbortError') return; // 用户关掉分享面板: 海报已生成, 不算失败
          downloadBlob(blob, fileName); // 分享通道实际不可用(权限/环境) → 降级为下载, 别浪费已生成的海报
        }
      } else {
        downloadBlob(blob, fileName);
      }
      setPosterMsg('ok');
      setTimeout(() => setPosterMsg(null), 2000);
    } catch {
      setPosterMsg('fail'); // 生成环节失败才可见反馈, 按钮本身即重试入口
      setTimeout(() => setPosterMsg(null), 2600);
    } finally {
      setShareBusy(false);
    }
  };

  const shareLink = async () => {
    const base = lp(locale, '/replay');
    const dcaQ = monthly ? `&m=dca&monthly=${monthly}${compare ? '&compare=1' : ''}` : '';
    const memeQ = meme ? `&mtext=${encodeURIComponent(meme)}` : ''; // 梗文案随链接传播, 分享出去的回放不丢副标题
    const url = `${location.origin}${base}?s=${stock.key}&y=${year}&a=${amount}${dcaQ}${memeQ}`;
    const fallbackCopy = () => {
      // 非安全上下文/剪贴板权限被拒: 退回隐藏 textarea + execCommand 方案
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        return document.execCommand('copy');
      } finally {
        ta.remove();
      }
    };
    let copiedOk = false;
    try {
      await navigator.clipboard.writeText(url);
      copiedOk = true;
    } catch {
      copiedOk = fallbackCopy();
    }
    if (copiedOk) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const exportVideo = async () => {
    if (!stats) return;
    if (videoPct != null) {
      videoAbortRef.current?.abort(); // 导出中再次点击 = 取消编码
      return;
    }
    setVideoPct(0);
    const ctl = new AbortController();
    videoAbortRef.current = ctl;
    try {
      const blob = await exportReplayVideo({
        input,
        locale,
        ccy: stock.ccy,
        compareSeries,
        onProgress: (p) => setVideoPct(Math.round(p * 100)),
        signal: ctl.signal,
      });
      if (ctl.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `whatif-${stock.key}-${year}${monthly ? '-dca' : ''}.mp4`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      /* 用户取消(AbortError)保持静默; 真失败可见反馈, 按钮本身即重试入口(与海报路径一致) */
      if ((err as DOMException | null)?.name !== 'AbortError') {
        setVideoFail(true);
        setTimeout(() => setVideoFail(false), 2600);
      }
    } finally {
      videoAbortRef.current = null;
      setVideoPct(null);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-brand-dark font-light text-white">
      <div className="mx-auto w-full max-w-[1200px] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-7">
      {/* ════════ 顶部状态栏(HUD 分区): 桌面三栏 左(返回+本金)/中(大标题+梗)/右(战报区);
          移动端两行 — 首行[返回+本金 | 战报], 标题独占次行全宽, 不再被两侧挤压截断 ════════ */}
      <header className="grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-4 border-b border-white/10 pb-5 sm:grid-cols-[minmax(90px,auto)_1fr_minmax(150px,auto)] sm:gap-4">
        <div className="flex min-w-0 flex-col gap-2 self-start pt-1 sm:col-start-1 sm:row-start-1 sm:row-span-2">
          <Link
            href={homeHref}
            prefetch={false}
            className="inline-flex items-center gap-1 text-xs text-white/60 transition hover:text-white"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10 3 5 8l5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {t.back}
          </Link>
          {/* 回放页是分享落地页, 就地提供语言切换(query 保留由 LangSwitch 自理) */}
          <div className="self-start">
            <LangSwitch locale={locale} />
          </div>
          <span className="wi-tabular text-xs font-normal text-white/60">
            {monthly
              ? locale === 'zh'
                ? `${amountLabel} + 每月 ${monthlyLabel}`
                : `${amountLabel} + ${monthlyLabel}/mo`
              : t.principal(amountLabel)}
          </span>
        </div>

        <div className="col-span-2 min-w-0 text-center sm:col-span-1 sm:col-start-2 sm:row-start-1">
          <h1 className="line-clamp-2 text-balance text-xl font-light leading-snug tracking-[-0.26px] text-white sm:line-clamp-none sm:text-[32px] sm:leading-[1.1] sm:tracking-[-0.64px]">
            {locale === 'zh' ? (
              monthly ? (
                <>
                  假如你在 {year}年 买入 {amountLabel}{' '}
                  <span className="text-white/60">{stock.zh}</span>
                  ，每月再投 {monthlyLabel}
                </>
              ) : (
                <>
                  假如你在 {year}年 买入 {amountLabel}{' '}
                  <span className="text-white/60">{stock.zh}</span>
                </>
              )
            ) : monthly ? (
              <>
                {amountLabel} of{' '}
                <span className="text-white/60">{stock.en}</span> in{' '}
                {year}, plus {monthlyLabel}/mo
              </>
            ) : (
              <>
                If you bought {amountLabel} of{' '}
                <span className="text-white/60">{stock.en}</span> in{' '}
                {year}
              </>
            )}
          </h1>
          <p className="mt-1.5 truncate text-sm font-normal text-white/60">
            {meme || (monthly ? t.dcaSubtitle : t.holdForever)}
          </p>
        </div>

        <div className="col-start-2 row-start-1 rounded-xl border border-hairline bg-canvas px-3 py-3 text-right text-ink-950 shadow-card sm:col-start-3 sm:row-start-1 sm:px-4">
          <div className="wi-tabular text-[10px] uppercase tracking-[0.2em] text-ink-950/60">
            {t.returnRate}
          </div>
          <div
            ref={pctRef}
            className="mt-1 text-[27px] font-light leading-none tracking-tight tabular-nums sm:text-4xl"
            style={{ color: UP }}
          >
            +0.00%
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline justify-end gap-x-2 gap-y-1 wi-tabular text-xs">
            <span ref={plRef} className="tabular-nums">
              {profit(0, locale, stock.ccy)}
            </span>
            <span ref={dateRef} className="text-ink-950/60 tabular-nums">
              {series.dates[input.start].slice(0, 4)}-
              {series.dates[input.start].slice(4, 6)}
            </span>
          </div>
        </div>
      </header>

      {/* ════════ 图表舞台(宽幅画布 + 四角 HUD 角括号) ════════ */}
      <div className="wi-frame relative mt-4 rounded-xl shadow-card">
        <div
          ref={boxRef}
          className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-hairline bg-[#fbfbfc] sm:aspect-[2.2/1]"
        >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          role="img"
          aria-label={t.canvasAria(stockName, year)}
        />
        <button
          type="button"
          aria-label={playing ? t.pause : t.play}
          className="absolute inset-0 h-full w-full cursor-pointer touch-manipulation"
          onClick={() => {
            if (tRef.current >= 1) restart();
            else setPlaying((p) => !p);
          }}
        />

        {/* ════════ 终局结算战报: 背景压暗 + 弹簧卡 ════════
            移动/平板画布(16/9 ≈ 200px)装不下整卡会裁掉按钮 → 小屏升级为全屏弹层,
            lg+(宽画布)回到画布内嵌; 卡身限高可滚, 兜底超矮视口(折叠屏外屏/横屏) */}
        {stats && (
          <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-brand-dark/75 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm lg:absolute lg:z-auto lg:p-4 lg:pb-4">
            {/* aria-modal: 主要形态是小屏 fixed 全屏遮罩(真模态); lg 画布内嵌形态一并声明,
                读屏统一按模态对话框播报上下文切换, 避免两种形态播报不一致 */}
            <div
              ref={finaleRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label={t.finalReturn}
              onKeyDown={(e) => {
                // 焦点圈闭: aria-modal 已声明模态, Tab 不得穿出到遮罩下的背景控件
                if (e.key !== 'Tab') return;
                const card = finaleRef.current;
                if (!card) return;
                const focusables = card.querySelectorAll<HTMLElement>(
                  'button, a[href], input, select, textarea'
                );
                if (focusables.length === 0) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                const active = document.activeElement;
                if (e.shiftKey && (active === first || active === card)) {
                  e.preventDefault();
                  last.focus();
                } else if (!e.shiftKey && active === last) {
                  e.preventDefault();
                  first.focus();
                }
              }}
              className="wi-pop max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-xl border border-hairline bg-canvas p-5 text-center text-ink-950 shadow-float lg:max-h-none lg:overflow-visible lg:px-5 lg:py-7"
            >
              <div className="mx-auto inline-flex rounded-full border border-hairline bg-canvas-soft px-4 py-1.5 wi-tabular text-[11px] uppercase tracking-[0.2em] text-ink-950/60">
                {t.finalReturn}
              </div>
              <div
                className={`mt-4 break-all wi-tabular font-light tabular-nums ${pctSize}`}
                style={{ color: stats.returnPct >= 0 ? UP : DOWN }}
              >
                <CountUp target={stats.returnPct} format={pct} reduced={reduced} />
              </div>
              <p className="mt-3 text-sm text-ink-950/60">
                {t.finalAssets}{' '}
                <span className="font-normal text-ink-950">
                  <CountUp target={stats.finalValue} format={(v) => money(v, locale, stock.ccy)} duration={1300} reduced={reduced} />
                </span>
                {locale === 'en' ? ' ' : ''}{pb}{stats.profit >= 0 ? t.profit : t.loss}{' '}
                <span
                  className="font-normal"
                  style={{ color: stats.profit >= 0 ? UP_TEXT : DOWN_TEXT }}
                >
                  {profit(stats.profit, locale, stock.ccy)}
                </span>
                {pe}
              </p>
              {stats.invested != null && (
                <p className="mt-1 text-xs text-ink-950/60">
                  {t.invested} {money(stats.invested, locale, stock.ccy)}
                  {lumpFinal != null && (
                    <>
                      {' · '}
                      {locale === 'zh' ? '同期一次性' : 'Lump sum'}{' '}
                      <span className="wi-tabular">{money(lumpFinal, locale, stock.ccy)}</span>
                    </>
                  )}
                </p>
              )}
              <p className="mt-1 wi-tabular text-[11px] text-ink-950/60">
                {t.statsLine(
                  Number(stats.years.toFixed(1)),
                  Number((stats.cagr * 100).toFixed(1)),
                  Number((stats.maxDrawdown * 100).toFixed(0))
                )}
                {/* 定投年化口径标注: dca 的 cagr 是资金加权 IRR, 与 lump-sum 几何口径不同 */}
                {monthly && (
                  <span className="ml-1.5 text-[10px]">{t.cagrIrrNote}</span>
                )}
              </p>
              <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-1.5">
                <button
                  type="button"
                  onClick={shareImage}
                  disabled={shareBusy}
                  aria-label={shareBusy ? t.generating : posterMsg === 'fail' ? t.posterFail : t.genPoster}
                  className={`wi-rise whitespace-nowrap px-2 py-2.5 text-[13px] font-normal sm:px-1.5 ${
                    posterMsg === 'fail'
                      ? 'wi-btn-ghost border-gain/50 text-gain'
                      : posterMsg === 'ok'
                        ? 'wi-btn-ghost border-dca/50 text-dca'
                        : 'wi-btn-primary'
                  }`}
                >
                  {shareBusy ? t.generating : posterMsg === 'ok' ? t.posterDone : posterMsg === 'fail' ? t.posterFailShort : t.genPoster}
                </button>
                {videoSupported && (
                  <button
                    type="button"
                    onClick={exportVideo}
                    aria-label={videoPct != null ? `${t.exporting(videoPct)} · ${t.cancelExport}` : videoFail ? t.posterFail : t.exportVideo}
                    className="wi-btn-ghost wi-rise whitespace-nowrap px-2 py-2.5 text-[13px] font-normal sm:px-1.5"
                    style={{ animationDelay: '60ms' }}
                  >
                    {videoPct != null ? `${videoPct}% · ${t.cancelExport}` : videoFail ? t.posterFailShort : t.exportVideo}
                  </button>
                )}
                <button
                  type="button"
                  onClick={shareLink}
                  className="wi-btn-ghost wi-rise whitespace-nowrap px-2 py-2.5 text-[13px] font-normal sm:px-1.5"
                  style={{ animationDelay: '120ms' }}
                >
                  {copied ? t.copied : t.copyLink}
                </button>
                <button
                  type="button"
                  onClick={restart}
                  className="wi-btn-ghost wi-rise whitespace-nowrap px-2 py-2.5 text-[13px] font-normal sm:px-1.5"
                  style={{ animationDelay: '180ms' }}
                >
                  {t.replayAgain}
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* ════════ 行情走马灯 ════════ */}
      <TickerTape />

      {/* ════════ 底部状态信息 ════════ */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-white/60">{t.simNote}</span>
        <span ref={priceRef} className="wi-tabular text-white/60 tabular-nums">
          {(() => {
            const rc = rawClosesOf(series);
            return t.buyPriceNowPrice(
              fmtPrice(rc[input.start] ?? null, stock.ccy),
              fmtPrice(rc[input.start] ?? null, stock.ccy)
            );
          })()}
        </span>
      </div>

      {/* ════════ 播放控制(时间轴控制台; 移动端收窄间距/隐重播键, 给进度条让出拖拽宽度) ════════ */}
      <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] p-2 shadow-card sm:gap-3 sm:p-3">
        <button
          ref={playBtnRef}
          type="button"
          onClick={() => (tRef.current >= 1 ? restart() : setPlaying((p) => !p))}
          className="wi-btn-primary h-10 w-10 px-0 py-0"
          aria-label={playing ? t.pause : t.play}
        >
          {tRef.current >= 1 || !playing ? (
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
              <path d="M3 2.5v11l10-5.5-10-5.5z" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
              <rect x="3" y="2" width="3.5" height="12" rx="1" />
              <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
            </svg>
          )}
        </button>
        <input
          ref={scrubRef}
          type="range"
          min={0}
          max={1}
          step={0.001}
          defaultValue={0}
          onChange={(e) => scrub(Number(e.target.value))}
          onPointerDown={scrubStart}
          onPointerUp={scrubEnd}
          onPointerCancel={scrubEnd}
          onTouchStart={scrubStart}
          onTouchEnd={scrubEnd}
          onTouchCancel={scrubEnd}
          onKeyDown={(e) => {
            // 聚焦滑杆时方向键与全局键处理同口径 ±5s(原生 step=0.001 只挪 0.1%,
            // 且 INPUT 豁免让全局 ±5s 对聚焦滑杆不生效)
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            const step = (e.key === 'ArrowRight' ? 5 : -5) / duration;
            scrub(Math.min(1, Math.max(0, tRef.current + step)));
          }}
          className="wi-range min-w-0 flex-1 cursor-pointer touch-manipulation"
          aria-label={t.progressAria}
        />
        <div
          className="wi-btn-on-dark shrink-0 gap-0 overflow-hidden p-0"
          role="group"
          aria-label={t.speedGroup}
        >
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              aria-pressed={speed === s}
              className={`border-r border-white/10 px-2.5 py-2.5 wi-tabular text-xs font-normal transition last:border-r-0 sm:px-3 sm:py-2 ${
                speed === s ? 'bg-primary text-white' : 'text-white/60 hover:bg-white/10 hover:text-white'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
        {/* 重播键: 桌面专属(移动端播放键在终点即重播, 结算卡也有再测一次, 让位给进度条) */}
        <button
          type="button"
          onClick={restart}
          className="wi-btn-on-dark hidden h-10 w-10 px-0 py-0 sm:flex"
          aria-label={t.replayBtn}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" strokeLinecap="round" />
            <path d="M13.5 1.5v3h-3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <p className="mt-3 hidden text-center text-[10px] text-white/50 sm:block">{t.kbdHint}</p>
      </div>
    </div>
  );
}
