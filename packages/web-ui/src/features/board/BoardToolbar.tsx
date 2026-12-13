import type { BoardSnapshot, BoardSummary } from '@wmc/shared';
import { AlertTriangle, Lock, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { Button, Select } from '../../components/ui';
import { ArchiveControl } from './ArchiveControl';
import { BOARD_STATUS_LABELS } from './boardConstants';

export interface BoardToolbarProps {
  readonly boards: readonly BoardSummary[];
  readonly selectedBoardId: string;
  readonly snapshot: BoardSnapshot | null;
  readonly switchingBoard: boolean;
  readonly creatingSubmit: boolean;
  readonly checkingStall: boolean;
  readonly archiving: boolean;
  readonly confirmArchive: boolean;
  readonly onSelectBoard: (boardId: string) => void;
  readonly onToggleCreate: () => void;
  readonly onCheckStall: () => void;
  readonly onRequestArchive: () => void;
  readonly onCancelArchive: () => void;
  readonly onConfirmArchive: () => void;
}

/** 顶部工具栏：看板切换、新建入口、停滞检测、归档与只读标识。 */
export function BoardToolbar({
  boards,
  selectedBoardId,
  snapshot,
  switchingBoard,
  creatingSubmit,
  checkingStall,
  archiving,
  confirmArchive,
  onSelectBoard,
  onToggleCreate,
  onCheckStall,
  onRequestArchive,
  onCancelArchive,
  onConfirmArchive,
}: BoardToolbarProps) {
  const boardOptions = useMemo(
    () =>
      boards.map((b) => ({
        value: b.id,
        label: `[${b.projectAlias}] ${b.title} (${BOARD_STATUS_LABELS[b.status]})`,
      })),
    [boards],
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {boardOptions.length > 0 ? (
          <Select
            ariaLabel="选择协作看板"
            value={selectedBoardId}
            disabled={switchingBoard || archiving}
            onChange={onSelectBoard}
            options={boardOptions}
            className="min-w-[220px] max-w-full sm:max-w-[420px]"
          />
        ) : null}
        <Button
          variant="secondary"
          size="sm"
          disabled={creatingSubmit}
          icon={<Plus size={13} aria-hidden="true" />}
          onClick={onToggleCreate}
        >
          新建看板
        </Button>
      </div>

      {snapshot ? (
        <div className="flex flex-wrap items-center gap-2">
          {snapshot.board.status === 'active' ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                loading={checkingStall}
                disabled={checkingStall || archiving}
                icon={<AlertTriangle size={13} aria-hidden="true" />}
                onClick={onCheckStall}
              >
                停滞检测
              </Button>
              <ArchiveControl
                confirming={confirmArchive}
                archiving={archiving}
                onRequest={onRequestArchive}
                onCancel={onCancelArchive}
                onConfirm={onConfirmArchive}
              />
            </>
          ) : (
            <output className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-muted)]">
              <Lock size={12} aria-hidden="true" className="shrink-0" />
              已归档 · 只读模式
            </output>
          )}
        </div>
      ) : null}
    </div>
  );
}
