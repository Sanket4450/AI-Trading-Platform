import { PaginationSkeleton, TablePageSkeleton } from '@/components/dashboard/skeletons';

export default function Loading() {
  return (
    <TablePageSkeleton
      className="pt-6"
      summaryCount={4}
      columns={[
        { header: 'w-28', width: 'w-40', secondaryWidth: 'w-20', lines: 2 },
        { header: 'w-20', width: 'w-14', secondaryWidth: 'w-24', lines: 1 },
        { header: 'w-12', badge: true, width: 'w-12' },
        { header: 'w-24', width: 'w-32' },
        { header: 'w-16', badge: true, width: 'w-16' },
        { header: 'w-16', width: 'w-12' },
        { header: 'w-20', width: 'w-24' },
        { actions: true },
      ]}
      footer={<PaginationSkeleton mode="offset" />}
      rows={12}
    />
  );
}
