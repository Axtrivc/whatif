/**
 * OG 分享图共用层 — zh/en 两份 opengraph-image.tsx 的唯一来源
 *
 * 内容: 构建期倍数实算(ogMultiple) + 排版常量(OG_STYLE, 不许各写一套)
 *      + CJK 子集字体加载(satori 默认字体不含中文, 缺字形会渲染成空白方框)
 *
 * 字体: app/og-assets/og-zh.woff 由 scripts/build-og-font.mjs 产出并入库
 *      (仅文案变化时手工跑 npm run og-font)。是 .woff 而非 .woff2 —
 *      next/og 内置的 opentype 解析器不认 woff2 签名(无 brotli 解码)。
 */
import fs from 'node:fs';
import path from 'node:path';
import { GAIN } from './tokens';

/** OG 排版常量 — Stripi-inspired 柔色 mesh + 圆角数据卡片。
 *  标题理想字重为 300，但当前只注册 Noto 400；显式使用 400，避免 satori 字体匹配失败。 */
export const OG_STYLE = {
  pad: 48, // 卡片内部水平留白与底部站名的对齐基准
  titleSize: 76,
  titleWeight: 400,
  rowSize: 30,
  brandSize: 26,
  cardRadius: 32,
} as const;

/** OG 用色 — 品牌色与金融语义色分离，倍数仍沿用 GAIN。 */
export const OG_COLOR = {
  bg: '#f6f9fc',
  canvas: '#ffffff',
  soft: '#f6f9fc',
  cream: '#f5e9d4',
  ink: '#0d253d',
  navy: '#1c1e54',
  primary: '#533afd',
  muted: '#64748d',
  hairline: '#e3e8ee',
  gain: GAIN,
} as const;

/** Satori 安全 mesh: 只用绝对定位椭圆色块，不依赖渐变、filter 或 backdrop-filter。 */
export const OG_BLOBS = [
  { left: '-150px', top: '-210px', width: '620px', height: '480px', backgroundColor: 'rgba(245,233,212,0.98)', borderRadius: '50%' },
  { left: '190px', top: '-280px', width: '650px', height: '440px', backgroundColor: 'rgba(244,174,137,0.48)', borderRadius: '50%' },
  { left: '490px', top: '-300px', width: '630px', height: '480px', backgroundColor: 'rgba(203,187,249,0.66)', borderRadius: '50%' },
  { right: '-180px', top: '-160px', width: '610px', height: '520px', backgroundColor: 'rgba(83,58,253,0.30)', borderRadius: '50%' },
  { right: '-220px', bottom: '-300px', width: '640px', height: '520px', backgroundColor: 'rgba(234,34,97,0.12)', borderRadius: '50%' },
  { left: '-240px', bottom: '-340px', width: '580px', height: '500px', backgroundColor: 'rgba(83,58,253,0.10)', borderRadius: '50%' },
] as const;

/** 四张 OG 共用的主卡片；透明底色让边缘 mesh 轻微透出。 */
export const OG_CARD_STYLE = {
  position: 'absolute',
  top: '36px',
  left: '42px',
  right: '42px',
  bottom: '36px',
  display: 'flex',
  flexDirection: 'column',
  padding: '40px 48px 30px',
  backgroundColor: 'rgba(255,255,255,0.93)',
  border: `1px solid ${OG_COLOR.hairline}`,
  borderRadius: `${OG_STYLE.cardRadius}px`,
} as const;

/** 构建期读 public/data/{key}.json, 实算指定年份首日持有至今的倍数;
 *  文件缺失/找不到年份/非正价返回 null(数据行该项不渲染) */
export function ogMultiple(key: string, yearPrefix: string): number | null {
  try {
    const data = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'public', 'data', `${key}.json`), 'utf8')
    ) as { dates: string[]; closes: number[] };
    const i = data.dates.findIndex((d) => d.slice(0, 4) === yearPrefix);
    if (i < 0 || !(data.closes[i] > 0)) return null;
    return data.closes[data.closes.length - 1] / data.closes[i];
  } catch {
    return null;
  }
}

export const OG_FONT_FAMILY = 'Noto Sans SC';

/** 构建期读子集字体(读失败给出可操作的提示, 而非裸 ENOENT) */
export function ogFontData(): Buffer {
  try {
    return fs.readFileSync(path.join(process.cwd(), 'app', 'og-assets', 'og-zh.woff'));
  } catch {
    throw new Error('缺 app/og-assets/og-zh.woff — 先跑 npm run og-font 生成子集字体');
  }
}
