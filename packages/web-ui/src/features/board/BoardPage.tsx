import type { ProjectConfig } from '@wmc/shared';
import { Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import type { WebUiApiClient } from '../../api';
import { Button, EmptyState, TableSkeleton } from '../../components/ui';
import { BoardCreateForm } from './BoardCreateForm';
import { BoardKpiStrip } from './BoardKpiStrip';
import { BoardSkeleton } from './BoardSkeleton';
import { BoardToolbar } from './BoardToolbar';
import { MessagePanel } from './MessagePanel';
import { StallBanner } from './StallBanner';
import { TaskPanel } from './TaskPanel';
import { useBoardActions } from './useBoardActions';
import { useBoardData } from './useBoardData';

export interface BoardPageProps {
  readonly api: WebUiApiClient;
  readonly projects: readonly ProjectConfig[];
  readonly refreshSignal: number;
}

/** 多智能体协作看板页：串联数据加载、写操作与各区块布局。 */
export function BoardPage({ api, projects, refreshSignal }: BoardPageProps) {
  const [creatingBoard, setCreatingBoard] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const onBoardReset = useCallback(() => setConfirmArchive(false), []);

  const data = useBoardData(api, refreshSignal, onBoardReset);
  const { snapshot, boards, error, initialLoading, switchingBoard } = data;
  const actions = useBoardActions({
    api,
    snapshot,
    loadAll: data.loadAll,
    loadSnapshot: data.loadSnapshot,
    switchTo: data.switchTo,
    setStallReport: data.setStallReport,
    onBoardReset,
  });

  const isBoardActive = snapshot?.board.status === 'active';

  if (initialLoading && snapshot === null && boards.length === 0) {
    return <BoardSkeleton />;
  }

  return (
    <div className="flex flex-col gap-4">
      <BoardToolbar
        boards={boards}
        selectedBoardId={data.selectedBoardId}
        snapshot={snapshot}
        switchingBoard={switchingBoard}
        creatingSubmit={actions.creatingSubmit}
        checkingStall={actions.checkingStall}
        archiving={actions.archiving}
        confirmArchive={confirmArchive}
        onSelectBoard={data.selectBoard}
        onToggleCreate={() => setCreatingBoard((prev) => !prev)}
        onCheckStall={() => void actions.checkStall()}
        onRequestArchive={() => setConfirmArchive(true)}
        onCancelArchive={() => setConfirmArchive(false)}
        onConfirmArchive={() => void actions.archiveBoard()}
      />

      {error !== null ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3.5 py-2 text-[12px] text-[var(--status-danger)]"
        >
          <span className="min-w-0 flex-1 break-words">{error}</span>
          <Button variant="secondary" size="sm" onClick={() => void data.loadAll(false)}>
            重试
          </Button>
        </div>
      ) : null}

      <BoardCreateForm
        open={creatingBoard}
        projects={projects}
        submitting={actions.creatingSubmit}
        onClose={() => setCreatingBoard(false)}
        onSubmit={actions.createBoard}
      />

      <StallBanner report={data.stallReport} />

      {switchingBoard && !snapshot ? <TableSkeleton rows={5} cols={4} /> : null}

      {!initialLoading && !switchingBoard && error === null && !snapshot ? (
        <section className="wmc-card">
          <EmptyState
            message="暂无协作看板"
            action={
              <Button
                variant="primary"
                size="sm"
                icon={<Plus size={13} aria-hidden="true" />}
                onClick={() => setCreatingBoard(true)}
              >
                新建看板
              </Button>
            }
          />
        </section>
      ) : null}

      {snapshot ? (
        <>
          <BoardKpiStrip snapshot={snapshot} />

          {snapshot.board.goal ? (
            <section className="wmc-card flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[12px]">
              <div className="min-w-0 flex-1 break-words">
                <span className="font-semibold text-[var(--text-primary)]">协作目标：</span>
                <span className="text-[var(--text-secondary)]">{snapshot.board.goal}</span>
              </div>
              <span className="max-w-full break-all font-mono text-[11px] text-[var(--text-muted)]">
                {snapshot.board.id} · {snapshot.board.projectAlias}
              </span>
            </section>
          ) : null}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <TaskPanel
              snapshot={snapshot}
              isBoardActive={isBoardActive}
              addingTask={actions.addingTask}
              updatingTaskId={actions.updatingTaskId}
              onAddTask={actions.addTask}
              onChangeStatus={(taskId, status) => void actions.changeTaskStatus(taskId, status)}
            />
            <MessagePanel
              snapshot={snapshot}
              isBoardActive={isBoardActive}
              postingMessage={actions.postingMessage}
              onPost={actions.postMessage}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
