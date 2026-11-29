/**
 * 分享海报 — 1080×1350 PNG (微信/小红书 竖版)
 * 纯 canvas 渲染, 输出 Blob; 货币与文案表达随语言切换(中文 万/亿 ↔ 英文 $K/M/B)
 */
import { computeStats, dcaSeries, type ReplayInput, type ReplayStats } from '@/lib/engine';
import { dateISO, fmtPrice, moneyEn, moneyZh, multiple, pct } from '@/lib/format';
import type { Locale } from '@/lib/i18n';
import { hexToRgb, toneFor } from '@/lib/tokens';
import { SITE_HOST } from '@/lib/site';
import type { StockMeta } from '@/lib/stocks';

const SANS = '"Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
const MONO = 'ui-monospace,"SF Mono","Cascadia Mono",Consolas,monospace';
const W = 1080;
const H = 1350;
const PRIMARY = '#533afd';
const INK = '#0d253d';
const NAVY = '#1c1e54';
const CANVAS_SOFT = '#f6f9fc';
const CREAM = '#f5e9d4';
const HAIRLINE = '#e3e8ee';
const MUTED = '#64748d';

interface ShareOpts {
  stock: StockMeta;
  input: ReplayInput;
  stats?: ReplayStats;
  rawCloses?: (number | null)[];
  locale?: Locale;
}

const COPY = {
  zh: {
    boughtIn: (y: string) => `假如你在 ${y}年 买入`,
    holding: '起一直持有 · 红利复投',
    dcaHolding: (m: string) => `起买入并每月再投 ${m} · 红利复投`,
    invested: '总投入',
    brand: '假如当时买了',
    disclaimer: '历史模拟 · 仅供参考 · 不构成投资建议',
    bought: '买入',
    now: '现价',
  },
  en: {
    boughtIn: (y: string) => `If you had bought in ${y}`,
    holding: ' · buy & hold · div. reinvested',
    dcaHolding: (m: string) => ` · plus ${m}/mo · div. reinvested`,
    invested: 'Total invested',
    brand: 'What If You Had Bought',
    disclaimer: 'Historical simulation · Not investment advice',
    bought: 'Bought',
    now: 'Last',
  },
} as const;

/** 单行文本自适应缩字号: 超出安全宽度时按比例缩小(下限 60%), 防长文案溢出海报 */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, maxW: number): number {
  let s = size;
  for (; s >= size * 0.6; s -= 2) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
  }
  return s;
}

/** 兼容式圆角路径: 不依赖较新的 CanvasRenderingContext2D.roundRect。 */
function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function drawCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  roundedRect(ctx, x, y + 8, w, h, r);
  ctx.fillStyle = 'rgba(0,55,112,0.045)';
  ctx.fill();
  roundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = 'rgba(255,255,255,0.93)';
  ctx.fill();
  ctx.strokeStyle = HAIRLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** 柔和有机色团: Canvas 原生径向渐变经椭圆变换，避免滤镜与位图素材。 */
function meshBlob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, alpha: number) {
  const [r, g, b] = hexToRgb(color);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
  gradient.addColorStop(0.58, `rgba(${r},${g},${b},${alpha * 0.72})`);
  gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export async function buildShareImage(opts: ShareOpts): Promise<Blob> {
  const { stock, input } = opts;
  const locale: Locale = opts.locale ?? 'zh';
  const c = COPY[locale];
  const money = locale === 'en' ? (v: number) => moneyEn(v, stock.ccy) : moneyZh;
  const stockName = locale === 'zh' ? stock.zh : stock.en;
  const stats = opts.stats ?? computeStats(input);
  const year = input.dates[input.start].slice(0, 4);
  const up = stats.returnPct >= 0;
  // 涨跌语义色随 locale 翻转(标准档, 与 canvas/DOM 大字同源): en 绿涨红跌, zh 红涨绿跌
  const { up: upC, down: downC } = toneFor(locale);
  const accent = up ? upC : downC;

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;

  // Stripi-inspired 柔色 mesh 基底; 主色与暖色形成连贯色带，不使用点阵或 HUD 装饰。
  ctx.fillStyle = CANVAS_SOFT;
  ctx.fillRect(0, 0, W, H);
  meshBlob(ctx, 60, 40, 450, 350, CREAM, 0.98);
  meshBlob(ctx, 360, 10, 440, 300, '#f4ae89', 0.5);
  meshBlob(ctx, 720, 30, 480, 360, '#cbbbf9', 0.72);
  meshBlob(ctx, 1050, 110, 390, 410, PRIMARY, 0.3);
  meshBlob(ctx, -40, 1240, 360, 360, '#cbbbf9', 0.26);
  meshBlob(ctx, 1100, 1280, 350, 320, NAVY, 0.09);

  const P = 88;
  drawCard(ctx, 48, 42, W - 96, 696, 32);
  drawCard(ctx, 48, 770, W - 96, 412, 28);

  // 顶部品牌行
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = PRIMARY;
  ctx.beginPath();
  ctx.arc(P + 7, 88, 7, 0, Math.PI * 2);
  ctx.fill();
  const spacedCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  spacedCtx.letterSpacing = '4px';
  ctx.font = `500 20px ${SANS}`;
  ctx.fillText(locale === 'en' ? 'WHATIF // SIMULATION REPORT' : 'WHATIF // 回测模拟报告', P + 26, 77);
  spacedCtx.letterSpacing = '0px';

  // 标题(与回放页一致): 300 字重搭配深墨色，长标的名仍按原逻辑自适应。
  ctx.font = `400 34px ${SANS}`;
  ctx.fillStyle = MUTED;
  ctx.fillText(c.boughtIn(year), P, 132);

  const titleText = `${money(input.amount)} ${stockName}`;
  fitFont(ctx, titleText, 300, 76, SANS, W - P * 2);
  ctx.fillStyle = INK;
  ctx.fillText(titleText, P, 184);

  const holdText = input.monthly
    ? `${dateISO(stats.startDate)} ${c.dcaHolding(money(input.monthly))}`
    : `${dateISO(stats.startDate)} ${c.holding}`;
  fitFont(ctx, holdText, 400, 34, SANS, W - P * 2);
  ctx.fillStyle = '#273951';
  ctx.fillText(holdText, P, 292);

  // DCA 模式: 副标题下补一行总投入
  if (stats.invested != null) {
    ctx.font = `400 28px ${MONO}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(`${c.invested} ${money(stats.invested)}`, P, 344);
  }

  // 巨幅结果与指标仍使用 locale 对应的涨跌语义色。
  const valueY = 414;
  fitFont(ctx, money(stats.finalValue), 700, 142, MONO, W - P * 2);
  ctx.fillStyle = accent;
  ctx.fillText(money(stats.finalValue), P, valueY);

  ctx.font = `600 46px ${MONO}`;
  ctx.fillText(pct(stats.returnPct), P, valueY + 190);
  const pw = ctx.measureText(pct(stats.returnPct)).width;
  ctx.font = `400 36px ${MONO}`;
  ctx.fillStyle = INK;
  const cagrLabel = locale === 'en' ? `CAGR ${((stats.cagr * 100).toFixed(1))}%` : `年化 ${(stats.cagr * 100).toFixed(1)}%`;
  ctx.fillText(
    `${multiple(stats.multiple)} · ${cagrLabel}`,
    P + pw + 36,
    valueY + 198
  );

  // 迷你走势线(全程): 用资产序列(份额法)而非原始价 —— 一次性买入两者形状一致,
  // 定投海报则与头部最终市值同口径(曲线含每月追加的阶梯增长)
  const cTop = 830;
  const cBottom = 1060;
  const cW = W - P * 2;
  const vs = dcaSeries(input);
  const nPts = vs.length - 1;
  let mn = Infinity;
  let mx = -Infinity;
  for (let j = 0; j <= nPts; j++) {
    const v = vs[j];
    if (v < mn) mn = v;
    if (v > mx) mx = v;
  }
  const step = Math.max(1, Math.floor(nPts / 1200));
  const xOf = (j: number) => P + (j / nPts) * cW;
  const yOf = (v: number) => cBottom - ((v - mn) / (mx - mn)) * (cBottom - cTop);
  const drawPath = () => {
    ctx.beginPath();
    for (let j = 0; j <= nPts; j += step) {
      const x = xOf(j);
      const y = yOf(vs[j]);
      j === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.lineTo(xOf(nPts), yOf(vs[nPts]));
  };
  // 淡渐变面积: 底色由 accent 同源派生, locale 翻转自动跟随
  drawPath();
  const area = ctx.createLinearGradient(0, cTop, 0, cBottom);
  const [ar, ag, ab] = hexToRgb(accent);
  area.addColorStop(0, `rgba(${ar},${ag},${ab},0.13)`);
  area.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.lineTo(xOf(nPts), cBottom);
  ctx.lineTo(P, cBottom);
  ctx.closePath();
  ctx.fillStyle = area;
  ctx.fill();
  drawPath();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(xOf(nPts), yOf(vs[nPts]), 7, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accent;
  ctx.stroke();

  // 端点日期 + 价格(不复权真实价)
  ctx.font = `400 26px ${MONO}`;
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'left';
  ctx.fillText(dateISO(stats.startDate), P, cBottom + 22);
  ctx.textAlign = 'right';
  ctx.fillText(dateISO(stats.endDate), W - P, cBottom + 22);
  if (opts.rawCloses) {
    ctx.textAlign = 'center';
    ctx.fillStyle = MUTED;
    ctx.fillText(
      `${c.bought} ${fmtPrice(opts.rawCloses[input.start], stock.ccy)} → ${c.now} ${fmtPrice(opts.rawCloses[input.end], stock.ccy)}`,
      W / 2,
      cBottom + 66
    );
  }

  // 底部品牌: hairline + 左名称+免责, 右域名
  ctx.strokeStyle = HAIRLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(P, H - 140);
  ctx.lineTo(W - P, H - 140);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = `600 42px ${SANS}`;
  ctx.fillStyle = INK;
  ctx.fillText(c.brand, P, H - 108);
  ctx.font = `400 24px ${SANS}`;
  ctx.fillStyle = MUTED;
  ctx.fillText(c.disclaimer, P, H - 54);
  ctx.textAlign = 'right';
  ctx.font = `500 32px ${MONO}`;
  ctx.fillStyle = PRIMARY;
  ctx.fillText(SITE_HOST, W - P, H - 108);

  return new Promise((resolve, reject) => {
    cv.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png', 0.95);
  });
}
