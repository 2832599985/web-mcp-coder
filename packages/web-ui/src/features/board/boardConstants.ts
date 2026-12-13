import type { BoardSummary, BoardTaskStatus } from '@wmc/shared';
import type { StatusDotTone } from '../../components/ui';

/** 看板页用到的状态色、文案与下拉选项常量。 */
export const TASK_STATUS_TONE: Record<BoardTaskStatus, StatusDotTone> = {
  pending: 'neutral',
  in_progress: 'success',
  review: 'warning',
  done: 'success',
  blocked: 'danger',
  failed: 'danger',
};

export const TASK_STATUS_LABELS: Record<BoardTaskStatus, string> = {
  pending: '待处理',
  in_progress: '进行中',
  review: '待复核',
  done: '已完成',
  blocked: '已阻塞',
  failed: '已失败',
};

export const TASK_STATUS_OPTIONS = [
  { value: 'pending', label: '待处理' },
  { value: 'in_progress', label: '进行中' },
  { value: 'review', label: '待复核' },
  { value: 'done', label: '已完成' },
  { value: 'blocked', label: '已阻塞' },
  { value: 'failed', label: '已失败' },
];

export const MESSAGE_KIND_OPTIONS = [
  { value: 'update', label: '进度同步' },
  { value: 'brief', label: '方案说明' },
  { value: 'handoff', label: '交接说明' },
  { value: 'review', label: '代码复核' },
  { value: 'blocker', label: '阻塞上报' },
  { value: 'done', label: '完工归档' },
];

export const BOARD_STATUS_LABELS: Record<BoardSummary['status'], string> = {
  active: '进行中',
  archived: '已归档',
};

export const KPI_SKELETON_KEYS = ['k1', 'k2', 'k3', 'k4', 'k5'] as const;
