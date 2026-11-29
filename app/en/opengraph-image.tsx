import { ImageResponse } from 'next/og';
import { multiple } from '@/lib/format';
import { SITE_HOST } from '@/lib/site';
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
export const alt = 'What if you had bought back then? — WhatIf';

/** 英文主页 OG 分享图(构建期生成) — 柔色 mesh + 圆角卡片 + 数据行。
 *  排版常量与 CJK 字体均取自 lib/og.ts(与中文站 OG 同源),
 *  数据行构建期从 public/data 实算, 随数据更新自动刷新 */
export default function OgImage() {
  const msftX = ogMultiple('msft', '1996');
  const btcX = ogMultiple('btc', '2013');
  const nvdaX = ogMultiple('nvda', '2015');

  const chip = {
    display: 'flex',
    fontSize: `${OG_STYLE.rowSize}px`,
    lineHeight: 1.25,
    padding: '12px 18px',
    backgroundColor: OG_COLOR.soft,
    border: `1px solid ${OG_COLOR.hairline}`,
    borderRadius: '16px',
    color: OG_COLOR.ink,
  } as const;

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
            <div style={{ display: 'flex', fontSize: '23px', letterSpacing: '5px', color: OG_COLOR.primary, textTransform: 'uppercase' }}>WhatIf // Replay Engine</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', marginTop: '24px' }}>
            <div style={{ display: 'flex', fontSize: `${OG_STYLE.titleSize}px`, fontWeight: OG_STYLE.titleWeight, lineHeight: 1.1 }}>
              What if you had bought
            </div>
            <div style={{ display: 'flex', fontSize: `${OG_STYLE.titleSize}px`, fontWeight: OG_STYLE.titleWeight, lineHeight: 1.1, color: OG_COLOR.primary }}>
              back then?
            </div>
          </div>

          <div style={{ display: 'flex', marginTop: '30px' }}>
            {msftX != null && <div style={{ ...chip, marginRight: '14px' }}>{`Microsoft 1996 ${multiple(msftX)}`}</div>}
            {btcX != null && <div style={{ ...chip, marginRight: '14px' }}>{`Bitcoin 2013 ${multiple(btcX)}`}</div>}
            {nvdaX != null && <div style={chip}>{`NVIDIA 2015 ${multiple(nvdaX)}`}</div>}
          </div>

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
