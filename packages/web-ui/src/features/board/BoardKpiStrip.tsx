import type { BoardSnapshot } from '@wmc/shared';
import { useMemo } from 'react';
import { type KpiItem, KpiStrip } from '../../components/ui';

/** 看板概览指标条：任务总数、进行中、完成率、路径锁、最新序号。 */
export function BoardKpiStrip({ snapshot }: { readonly snapshot: BoardSnapshot }) {
  const items = useMemo<KpiItem[]>(() => {
    const total = snapshot.tasks.length;
    const active = snapshot.tasks.filter(
      (t) => t.status === 'in_progress' || t.status === 'review',
    ).length;
    const done = snapshot.tasks.filter((t) => t.status === 'done').length;
    return [
      { label: '任务总数', value: total },
      { label: '进行中 / 待复核', value: active, accent: active > 0 ? 'emerald' : 'default' },
      { label: '已完成', value: done, progressPercent: total > 0 ? (done / total) * 100 : 0 },
      {
        label: '活跃路径锁',
        value: snapshot.locks.length,
        accent: snapshot.locks.length > 0 ? 'warning' : 'default',
      },
      { label: '最新 #seq', value: `#${snapshot.lastSeq}` },
    ];
  }, [snapshot]);
  return <KpiStrip items={items} />;
}
