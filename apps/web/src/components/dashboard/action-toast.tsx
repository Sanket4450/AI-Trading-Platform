'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { TOAST_FLAGS, TOAST_SUCCESS_FLAGS } from '@ai-trading/contracts';
import { toast } from 'sonner';


export function ActionToast() {
  const searchParams = useSearchParams();
  const pathname = usePathname();

  useEffect(() => {
    const error = searchParams.get('error');
    const successes = Object.entries(TOAST_SUCCESS_FLAGS)
      .filter(([flag]) => searchParams.has(flag))
      .map(([, message]) => message);

    if (error) toast.error(error, { id: `error:${error}` });
    if (successes.length > 0) {
      const message = successes.join(' ');
      toast.success(message, { id: `success:${message}` });
    }

    if (!error && successes.length === 0) return;

    const next = new URLSearchParams(searchParams.toString());
    for (const flag of TOAST_FLAGS) next.delete(flag);
    const query = next.toString();
    window.history.replaceState(null, '', query ? `${pathname}?${query}` : pathname);
  }, [searchParams, pathname]);

  return null;
}
