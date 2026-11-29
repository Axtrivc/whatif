'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function NotFound() {
  const pathname = usePathname();
  // mounted 门控: SSR 预渲染固定为中文按钮, 客户端按路径前缀切换, 避免水合文本冲突
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const isEn = mounted && (pathname?.startsWith('/en') ?? false);

  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-brand-dark px-5 pb-[max(3rem,env(safe-area-inset-bottom))] pt-12 text-center text-white">
      <div className="w-full max-w-lg rounded-xl border border-white/10 bg-white/[0.06] p-6 shadow-float sm:p-10">
        <div className="wi-tabular text-7xl font-light tracking-[-2px] text-white">
          404
        </div>
        <p className="mt-4 text-sm text-white/70">
          这个「假如」不存在 —— 也许历史里根本没有那一天。
          <span className="block text-white/60">This &quot;what if&quot; doesn&apos;t exist.</span>
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href={isEn ? '/en/' : '/'}
            prefetch={false}
            className="wi-btn-primary px-6"
          >
            {isEn ? 'Back home' : '回首页'}
          </Link>
          <Link
            href={isEn ? '/en/replay/?s=msft&y=1996&a=100000' : '/replay/?s=msft&y=1996&a=100000'}
            prefetch={false}
            className="wi-btn-on-dark px-6"
          >
            {isEn ? 'Watch Microsoft 1996' : '直接看微软 1996'}
          </Link>
        </div>
      </div>
    </main>
  );
}
