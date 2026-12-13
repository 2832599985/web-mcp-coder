import { SkeletonBlock, TableSkeleton } from '../../components/ui';
import { KPI_SKELETON_KEYS } from './boardConstants';

/** 看板页首次加载时的整页骨架屏。 */
export function BoardSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="wmc-card grid grid-cols-2 gap-4 p-4 sm:grid-cols-5">
        {KPI_SKELETON_KEYS.map((key) => (
          <div key={key} className="flex flex-col gap-2">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-6 w-24" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7">
          <TableSkeleton rows={5} cols={4} />
        </div>
        <div className="min-w-0 xl:col-span-5">
          <TableSkeleton rows={5} cols={2} />
        </div>
      </div>
    </div>
  );
}
