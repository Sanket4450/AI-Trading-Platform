'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/**
 * Text that fills the available width and truncates at the end. The full value is revealed in a
 * tooltip only when the rendered text actually overflows its box.
 */
export function TruncatedText({
  children,
  className,
  tooltip,
  side = 'top',
}: {
  children: ReactNode;
  className?: string;
  tooltip?: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setOverflowing(element.scrollWidth > element.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span ref={ref} className={cn('block min-w-0 truncate', className)}>
            {children}
          </span>
        </TooltipTrigger>
        {overflowing ? (
          <TooltipContent side={side} className="max-w-sm break-words">
            {tooltip ?? children}
          </TooltipContent>
        ) : null}
      </Tooltip>
    </TooltipProvider>
  );
}
