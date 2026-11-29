'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Locale } from '@/lib/i18n';

/** 语言切换: 保持当前路径与查询参数, 仅换 locale 前缀(中文无前缀 ↔ /en)
 *  查询参数(SSR 侧拿不到)在挂载后补上 — 回放页切语言不丢标的/年份/本金 */
export default function LangSwitch({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const target: Locale = locale === 'zh' ? 'en' : 'zh';

  const [search, setSearch] = useState('');
  useEffect(() => {
    setSearch(window.location.search);
  }, []);

  let href = pathname ?? '/';
  if (target === 'en') href = `/en${href === '/' ? '' : href}`;
  else href = href.replace(/^\/en/, '') || '/';

  return (
    <Link
      href={`${href}${search}`}
      prefetch={false}
      lang={target === 'en' ? 'en' : 'zh-CN'}
      aria-label={target === 'en' ? 'Switch to English' : '切换到中文'}
      className={`inline-flex min-h-10 items-center justify-center rounded-full border border-hairline bg-canvas/85 py-1.5 font-sans text-[11px] font-normal uppercase text-ink-800 shadow-sm transition hover:border-primary/40 hover:text-primary ${
        locale === 'en' ? 'px-2.5 sm:px-3.5' : 'px-3.5'
      }`}
    >
      {target === 'en' ? 'EN' : '中'}
    </Link>
  );
}
