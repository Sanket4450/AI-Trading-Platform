import {
  DetailHeaderSkeleton,
  KeyValueGridSkeleton,
  SectionSkeleton,
  StatGridSkeleton,
} from '@/components/dashboard/skeletons';
import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <div className="pt-6" aria-busy="true" aria-live="polite">
      <DetailHeaderSkeleton badges={3} links={1} actions={2} metaWidth="w-40" />
      <Skeleton className="mb-4 h-12 w-full rounded-lg" />
      <SectionSkeleton titleWidth="w-40" descriptionWidth="w-80">
        <KeyValueGridSkeleton columns={4} items={8} />
      </SectionSkeleton>
      <Skeleton className="mb-4 mt-4 h-9 w-full rounded-xl" />
      <StatGridSkeleton count={8} />
    </div>
  );
}
