import type { BoardSnapshot, BoardStallReport, BoardSummary } from '@wmc/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WebUiApiClient } from '../../api';
import { useToast } from '../../components/ui';
import { extractErrorMessage } from '../shared/format';

/** 看板数据加载：看板列表、当前看板快照、看板切换与外部刷新信号。 */
export function useBoardData(api: WebUiApiClient, refreshSignal: number, onBoardReset: () => void) {
  const { showToast } = useToast();
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [selectedBoardId, setSelectedBoardId] = useState<string>('');
  const [snapshot, setSnapshot] = useState<BoardSnapshot | null>(null);
  const [stallReport, setStallReport] = useState<BoardStallReport | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [switchingBoard, setSwitchingBoard] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedBoardIdRef = useRef<string>('');
  const hasLoadedRef = useRef(false);

  const loadSnapshot = useCallback(
    async (boardId: string) => {
      if (!boardId) {
        setSnapshot(null);
        setStallReport(null);
        return;
      }
      const nextSnapshot = await api.getBoardSnapshot(boardId, { limit: 100 });
      setSnapshot(nextSnapshot);
    },
    [api],
  );

  /** 切换当前看板指向，并清掉上一个看板遗留的停滞报告与归档确认态。 */
  const switchTo = useCallback(
    (boardId: string) => {
      selectedBoardIdRef.current = boardId;
      setSelectedBoardId(boardId);
      setStallReport(null);
      onBoardReset();
    },
    [onBoardReset],
  );

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) {
        setError(null);
      }
      try {
        const list = await api.listBoards();
        setBoards(list);
        const currentId = selectedBoardIdRef.current;
        const targetId =
          currentId && list.some((b) => b.id === currentId)
            ? currentId
            : (list.find((b) => b.status === 'active')?.id ?? list[0]?.id ?? '');
        if (targetId !== currentId) {
          switchTo(targetId);
        }
        await loadSnapshot(targetId);
        setError(null);
      } catch (err) {
        const message = extractErrorMessage(err, '加载协作看板失败');
        setError(message);
        if (!silent) {
          showToast(message, 'error');
        }
      } finally {
        hasLoadedRef.current = true;
        setInitialLoading(false);
      }
    },
    [api, loadSnapshot, showToast, switchTo],
  );

  useEffect(() => {
    if (refreshSignal >= 0) {
      void loadAll(hasLoadedRef.current);
    }
  }, [loadAll, refreshSignal]);

  const selectBoard = (boardId: string) => {
    if (boardId === selectedBoardIdRef.current && snapshot?.board.id === boardId) {
      return;
    }
    switchTo(boardId);
    setError(null);
    setSwitchingBoard(true);
    void loadSnapshot(boardId)
      .catch((err) => {
        const message = extractErrorMessage(err, '加载看板失败');
        setError(message);
        showToast(message, 'error');
      })
      .finally(() => {
        setSwitchingBoard(false);
      });
  };

  return {
    boards,
    selectedBoardId,
    snapshot,
    stallReport,
    setStallReport,
    initialLoading,
    switchingBoard,
    error,
    loadAll,
    loadSnapshot,
    switchTo,
    selectBoard,
  };
}
