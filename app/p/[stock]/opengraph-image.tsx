import { ImageResponse } from 'next/og';
import { multiple } from '@/lib/format';
import { SITE_HOST } from '@/lib/site';
import { loadSeries, STOCK_MAP } from '@/lib/stocks';
import {
  OG_BLOBS,
  OG_CARD_STYLE,
  OG_COLOR,
  OG_FONT_FAMILY,
  OG_STYLE,
  ogFontData,
  ogMultiple,
} from '@/lib/og';

export const dynamic = 'force-static';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = '假如当时买了 · WhatIf 回测模拟报告';

/** 与同目录 page.tsx 的静态参数一致(动态段的图片路由须自带, 页面的不传导) */
export function generateStaticParams() {
  return Object.keys(STOCK_MAP).map((stock) => ({ stock }));
}

interface Props {
  params: Promise<{ stock: string }>;
}

/** 标的级 OG 分享图(zh) — 静态导出按页面 generateStaticParams 为每个标的各生成一张,
 *  布局复用 lib/og.ts 的 OG_STYLE 与 og-zh 子集字体(与站点级 OG 同源):
 *  标的名大字 + 「假如 {首年} 年买入 → ×N」数据行(构建期按 public/data 实算)
 *  + 底部站名; 分享图文与落地页一一对应, 取代旧的全站共用静态分享图。
 *  注意: alt 是模块级静态导出无法随 params 变化, 取站点级标题兜底。 */
export default async function OgImage({ params }: Props) {
  const { stock: key } = await params;
  const meta = STOCK_MAP[key];
  const series = await loadSeries(key);
  const firstYear = series ? series.first.slice(0, 4) : '';
  const name = meta?.zh ?? key;
  const x = firstYear ? ogMultiple(key, firstYear) : null;
  const rowBig = 44;

  return new ImageResponse(
    (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          overflow: 'hidden',
          backgroundColor: OG_COLOR.bg,
          color: OG_COLOR.ink,
          fontFamily: OG_FONT_FAMILY,
        }}
      >
        {OG_BLOBS.map((blob, index) => (
          <div key={index} style={{ position: 'absolute', ...blob }} />
        ))}

        <div style={OG_CARD_STYLE}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ width: '14px', height: '14px', borderRadius: '50%', backgroundColor: OG_COLOR.primary, marginRight: '14px' }} />
            <div style={{ display: 'flex', fontSize: '23px', letterSpacing: '5px', color: OG_COLOR.primary }}>WHATIF // 回测模拟报告</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', marginTop: '42px' }}>
            <div style={{ display: 'flex', fontSize: `${OG_STYLE.titleSize}px`, fontWeight: OG_STYLE.titleWeight, lineHeight: 1.1 }}>
              {name}
            </div>
            {meta && (
              <div
                style={{
                  display: 'flex',
                  fontSize: `${OG_STYLE.rowSize}px`,
                  color: OG_COLOR.primary,
                  letterSpacing: '2px',
                  marginLeft: '22px',
                  padding: '8px 14px',
                  backgroundColor: OG_COLOR.soft,
                  border: `1px solid ${OG_COLOR.hairline}`,
                  borderRadius: '12px',
                }}
              >
                {meta.symbol}
              </div>
            )}
          </div>

          {firstYear && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                alignSelf: 'flex-start',
                marginTop: '42px',
                padding: '20px 24px',
                backgroundColor: OG_COLOR.soft,
                border: `1px solid ${OG_COLOR.hairline}`,
                borderRadius: '18px',
              }}
            >
              <div style={{ display: 'flex', fontSize: `${rowBig}px`, color: OG_COLOR.ink }}>{`假如 ${firstYear} 年买入`}</div>
              {x != null && (
                <div
                  style={{
                    display: 'flex',
                    fontSize: `${rowBig}px`,
                    fontWeight: 400,
                    color: OG_COLOR.gain,
                    marginLeft: '22px',
                  }}
                >{`→ ${multiple(x)}`}</div>
              )}
            </div>
          )}

          <div
            style={{
              position: 'absolute',
              left: `${OG_STYLE.pad}px`,
              right: `${OG_STYLE.pad}px`,
              bottom: '26px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderTop: `1px solid ${OG_COLOR.hairline}`,
              paddingTop: '18px',
            }}
          >
            <div style={{ display: 'flex', fontSize: `${OG_STYLE.brandSize}px`, color: OG_COLOR.muted }}>{SITE_HOST}</div>
            <div style={{ width: '58px', height: '8px', borderRadius: '999px', backgroundColor: OG_COLOR.primary }} />
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: OG_FONT_FAMILY, data: ogFontData(), weight: 400, style: 'normal' }],
    }
  );
}
