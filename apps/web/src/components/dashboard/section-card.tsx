import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/**
 * The single card structure used by every page. Title and filters share one header row so a
 * table's filters never stack into a second band.
 */
export function SectionCard({
  title,
  description,
  actions,
  toolbar,
  footer,
  children,
  className,
  contentClassName,
  style,
}: {
  title?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  style?: React.CSSProperties;
}) {
  const hasHeader = Boolean(title || description || actions || toolbar);

  return (
    <Card className={cn('border-border/70 bg-card/60', className)} style={style}>
      {hasHeader ? (
        <CardHeader className="shrink-0">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0 space-y-1">
              {title ? <CardTitle>{title}</CardTitle> : null}
              {description ? <CardDescription>{description}</CardDescription> : null}
            </div>
            {actions || toolbar ? (
              <div className="flex min-w-0 flex-wrap items-center gap-2 xl:justify-end">
                {toolbar}
                {actions}
              </div>
            ) : null}
          </div>
        </CardHeader>
      ) : null}
      <CardContent className={contentClassName}>{children}</CardContent>
      {footer ? (
        <div className="border-border/70 border-t px-6 py-2">{footer}</div>
      ) : null}
    </Card>
  );
}
