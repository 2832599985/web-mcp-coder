import type {
  BoardMessageKind,
  BoardSnapshot,
  BoardStallReport,
  BoardTaskStatus,
} from '@wmc/shared';
import { useState } from 'react';
import type { WebUiApiClient } from '../../api';
import { useToast } from '../../components/ui';
import { extractErrorMessage } from '../shared/format';

export interface CreateBoardInput {
  readonly project: string;
  readonly title: string;
  readonly goal: string;
  readonly threads: string;
}

export interface AddTaskInput {
  readonly title: string;
  readonly thread: string;
  readonly assignee: string;
  readonly paths: string;
}

export interface PostMessageInput {
  readonly from: string;
  readonly channel: string;
  readonly kind: BoardMessageKind;
  readonly body: string;
}

export interface BoardActionsDeps {
  readonly api: WebUiApiClient;
  readonly snapshot: BoardSnapshot | null;
  readonly loadAll: (silent?: boolean) => Promise<void>;
  readonly loadSnapshot: (boardId: string) => Promise<void>;
  readonly switchTo: (boardId: string) => void;
  readonly setStallReport: (report: BoardStallReport | null) => void;
  readonly onBoardReset: () => void;
}

function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 看板写操作：创建、归档、停滞检测、任务增改、发消息；各自带防重复提交。写入类方法成功返回 true。 */
export function useBoardActions({
  api,
  snapshot,
  loadAll,
  loadSnapshot,
  switchTo,
  setStallReport,
  onBoardReset,
}: BoardActionsDeps) {
  const { showToast } = useToast();
  const [creatingSubmit, setCreatingSubmit] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [checkingStall, setCheckingStall] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [postingMessage, setPostingMessage] = useState(false);

  const createBoard = async (input: CreateBoardInput): Promise<boolean> => {
    if (creatingSubmit) return false;
    if (!input.project.trim() || !input.title.trim()) {
      showToast('请选择项目并填写看板标题', 'error');
      return false;
    }
    setCreatingSubmit(true);
    try {
      const created = await api.createBoard({
        projectAlias: input.project.trim(),
        title: input.title.trim(),
        goal: input.goal.trim() || undefined,
        threads: splitCsv(input.threads),
      });
      switchTo(created.id);
      showToast('看板已创建', 'success');
      await loadAll(true);
      return true;
    } catch (err) {
      showToast(extractErrorMessage(err, '创建看板失败'), 'error');
      return false;
    } finally {
      setCreatingSubmit(false);
    }
  };

  const archiveBoard = async () => {
    if (!snapshot || archiving) return;
    setArchiving(true);
    try {
      await api.archiveBoard(snapshot.board.id);
      onBoardReset();
      setStallReport(null);
      showToast('看板已归档', 'success');
      await loadAll(true);
    } catch (err) {
      showToast(extractErrorMessage(err, '归档看板失败'), 'error');
    } finally {
      setArchiving(false);
    }
  };

  const checkStall = async () => {
    if (!snapshot || snapshot.board.status !== 'active' || checkingStall) return;
    setCheckingStall(true);
    try {
      const report = await api.getBoardStallStatus(snapshot.board.id, 300);
      setStallReport(report);
      // 停滞时由告警横幅展示详情；未停滞时给一句结果，让用户知道检测已执行
      if (!report.stalled) {
        showToast('未发现停滞', 'success');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, '停滞检测失败'), 'error');
    } finally {
      setCheckingStall(false);
    }
  };

  const addTask = async (input: AddTaskInput): Promise<boolean> => {
    if (!snapshot || snapshot.board.status !== 'active' || addingTask) return false;
    if (!input.title.trim()) {
      showToast('请输入任务标题', 'error');
      return false;
    }
    setAddingTask(true);
    try {
      await api.upsertBoardTask(snapshot.board.id, {
        title: input.title.trim(),
        thread: input.thread.trim() || 'main',
        assignee: input.assignee.trim() || null,
        exclusivePaths: splitCsv(input.paths),
      });
      showToast('任务已保存', 'success');
      await loadSnapshot(snapshot.board.id);
      return true;
    } catch (err) {
      showToast(extractErrorMessage(err, '保存任务失败'), 'error');
      return false;
    } finally {
      setAddingTask(false);
    }
  };

  const changeTaskStatus = async (taskId: string, status: string) => {
    if (!snapshot || snapshot.board.status !== 'active' || updatingTaskId !== null) return;
    setUpdatingTaskId(taskId);
    try {
      await api.updateBoardTask(snapshot.board.id, taskId, {
        status: status as BoardTaskStatus,
      });
      await loadSnapshot(snapshot.board.id);
    } catch (err) {
      showToast(extractErrorMessage(err, '更新任务状态失败'), 'error');
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const postMessage = async (input: PostMessageInput): Promise<boolean> => {
    if (!snapshot || snapshot.board.status !== 'active' || postingMessage) return false;
    if (!input.body.trim()) {
      showToast('请输入消息内容', 'error');
      return false;
    }
    setPostingMessage(true);
    try {
      await api.postBoardMessage(snapshot.board.id, {
        from: input.from.trim() || 'coordinator',
        channel: input.channel === 'all' ? 'main' : input.channel,
        kind: input.kind,
        body: input.body.trim(),
      });
      await loadSnapshot(snapshot.board.id);
      return true;
    } catch (err) {
      showToast(extractErrorMessage(err, '发送消息失败'), 'error');
      return false;
    } finally {
      setPostingMessage(false);
    }
  };

  return {
    creatingSubmit,
    archiving,
    checkingStall,
    addingTask,
    updatingTaskId,
    postingMessage,
    createBoard,
    archiveBoard,
    checkStall,
    addTask,
    changeTaskStatus,
    postMessage,
  };
}
