import { ImageResponse } from 'next/og';
import { multiple } from '@/lib/format';
import { SITE_HOST } from '@/lib/site';
import { STOCK_MAP } from '@/lib/stocks';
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
export const alt = '假如当时买了… — WhatIf 回测模拟报告';

/** 中文站根分享图(构建期生成, 取代手写数字已严重过期的旧静态分享图) —
 *  排版常量与 CJK 字体均取自 lib/og.ts(与英文站 OG 同源),
 *  标题两行镜像首页 hero「假如当时 / 买了…」(副行使用品牌主色),
 *  数据行三组构建期实算(微软 1996 / 比特币 2013 / 英伟达 2015),
 *  数字随 public/data 刷新自动正确 */
export default function OgImage() {
  const msftX = ogMultiple('msft', '1996');
  const btcX = ogMultiple('btc', '2013');
  const nvdaX = ogMultiple('nvda', '2015');
  const nameOf = (key: string): string => STOCK_MAP[key]?.zh ?? key;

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
            <div style={{ display: 'flex', fontSize: '23px', letterSpacing: '5px', color: OG_COLOR.primary }}>WHATIF // 回测模拟报告</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', marginTop: '24px' }}>
            <div style={{ display: 'flex', fontSize: `${OG_STYLE.titleSize}px`, fontWeight: OG_STYLE.titleWeight, lineHeight: 1.1 }}>
              假如当时
            </div>
            <div style={{ display: 'flex', fontSize: `${OG_STYLE.titleSize}px`, fontWeight: OG_STYLE.titleWeight, lineHeight: 1.1, color: OG_COLOR.primary }}>
              买了…
            </div>
          </div>

          {/* 数据行: 构建期实算, 随数据刷新自动正确 */}
          <div style={{ display: 'flex', marginTop: '30px' }}>
            {msftX != null && <div style={{ ...chip, marginRight: '14px' }}>{`${nameOf('msft')} 1996 ${multiple(msftX)}`}</div>}
            {btcX != null && <div style={{ ...chip, marginRight: '14px' }}>{`${nameOf('btc')} 2013 ${multiple(btcX)}`}</div>}
            {nvdaX != null && <div style={chip}>{`${nameOf('nvda')} 2015 ${multiple(nvdaX)}`}</div>}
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
