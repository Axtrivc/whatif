import Link from 'next/link';
import LangSwitch from '@/components/LangSwitch';
import { dict, lp, type Locale } from '@/lib/i18n';

interface Props {
  locale: Locale;
  /** 右侧主行动: 链接与文案由调用方决定(首页=直接开玩, 落地页=看该标的动画) */
  ctaHref: string;
  ctaLabel: string;
}

/** 营销页共享站头: 白底内容浮于渐变 mesh, 英文窄屏沿用紧凑档。 */
export default function SiteHeader({ locale, ctaHref, ctaLabel }: Props) {
  const t = dict(locale);
  const compact = locale === 'en';
  return (
    <header className="flex items-center justify-between gap-3 py-5 sm:py-6">
      <Link
        href={lp(locale, '/')}
        prefetch={false}
        className="flex min-w-0 items-center gap-2.5 rounded-full"
        aria-label={t.siteName}
      >
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-xl font-light text-white shadow-sm"
        >
          ?
        </span>
        <span>
          <span
            className={`block font-light leading-tight tracking-[-0.2px] min-[360px]:whitespace-nowrap ${
              compact ? 'text-[13px] sm:text-xl' : 'text-lg sm:text-xl'
            }`}
          >
            {compact ? (
              <>
                <span className="sm:hidden">WhatIf</span>
                <span className="hidden sm:inline">{t.siteName}</span>
              </>
            ) : t.siteName}
          </span>
          <span className="mt-0.5 block text-[10px] font-normal uppercase leading-none tracking-[0.1px] text-ink-800/65">
            {t.brandSub}
          </span>
        </span>
      </Link>
      <div className={`flex shrink-0 items-center ${compact ? 'gap-1.5 sm:gap-2' : 'gap-2'}`}>
        <LangSwitch locale={locale} />
        <Link
          href={ctaHref}
          prefetch={false}
          className={`wi-btn-primary ${compact ? 'px-3 text-[11px] sm:px-4 sm:text-sm' : 'text-xs sm:text-sm'}`}
        >
          {ctaLabel}
        </Link>
      </div>
    </header>
  );
}
