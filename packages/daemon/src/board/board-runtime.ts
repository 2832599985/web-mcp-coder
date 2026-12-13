import type { BoardSummary } from '@wmc/shared';
import { WmcError } from '@wmc/shared';
import type { ProjectService } from '../projects/index.js';
import type { BoardStore, DaemonEventBus } from '../storage/index.js';

/** 看板变更广播的原因分类，前端据此决定刷新哪一块。 */
export type BoardUpdateReason = 'board' | 'task' | 'message' | 'stall';

export interface BoardRuntimeOptions {
  readonly boardStore: BoardStore;
  readonly projectService: ProjectService;
  readonly eventBus?: DaemonEventBus | undefined;
  /** 可注入的时钟，单测用来模拟时间流逝。 */
  readonly now?: (() => number) | undefined;
}

/**
 * 看板各子模块共享的依赖与基础操作：取看板、定位项目当前看板、广播变更、读取当前时间。
 * 只承载通用能力，具体业务（任务、消息、路径锁、远端访问）放在各自文件里。
 */
export class BoardRuntime {
  public readonly store: BoardStore;
  public readonly projectService: ProjectService;
  private readonly eventBus?: DaemonEventBus | undefined;
  private readonly now: () => number;

  public constructor(options: BoardRuntimeOptions) {
    this.store = options.boardStore;
    this.projectService = options.projectService;
    this.eventBus = options.eventBus;
    this.now = options.now ?? (() => Date.now());
  }

  public nowMs(): number {
    return this.now();
  }

  public nowIso(): string {
    return new Date(this.now()).toISOString();
  }

  public requireBoard(boardId: string): BoardSummary {
    const board = this.store.getBoard(boardId);
    if (board === null) {
      throw new WmcError('BOARD_ERROR', `看板不存在：${boardId}`, { statusCode: 404 });
    }
    return board;
  }

  public requireActiveBoard(boardId: string): BoardSummary {
    const board = this.requireBoard(boardId);
    if (board.status !== 'active') {
      throw new WmcError('BOARD_ERROR', `看板 "${boardId}" 已归档，不能再修改`, {
        statusCode: 409,
      });
    }
    return board;
  }

  /**
   * 定位项目要操作的那块活跃看板：
   * - 传了 `boardId`：校验看板存在、属于该项目且仍活跃；
   * - 没传：项目恰好一块活跃看板时直接用它；一块都没有返回 404；两块及以上拒绝猜测，返回 409 `BOARD_AMBIGUOUS`。
   */
  public resolveTargetActiveBoard(projectAlias: string, boardId?: string): BoardSummary {
    const trimmedBoardId =
      boardId !== undefined && boardId.trim().length > 0 ? boardId.trim() : undefined;

    if (trimmedBoardId !== undefined) {
      const board = this.requireBoard(trimmedBoardId);
      if (board.projectAlias !== projectAlias) {
        throw new WmcError('BOARD_ERROR', `看板 "${trimmedBoardId}" 不属于项目 "${projectAlias}"`, {
          statusCode: 409,
          details: {
            reason: 'BOARD_PROJECT_MISMATCH',
            boardId: trimmedBoardId,
            projectAlias,
            boardProjectAlias: board.projectAlias,
          },
        });
      }
      if (board.status !== 'active') {
        throw new WmcError('BOARD_ERROR', `看板 "${trimmedBoardId}" 已归档，不能再修改`, {
          statusCode: 409,
          details: { reason: 'BOARD_NOT_ACTIVE', boardId: trimmedBoardId, status: board.status },
        });
      }
      return board;
    }

    const activeBoards = this.store.listActiveBoardsByProject(projectAlias);
    const single = activeBoards[0];
    if (single === undefined) {
      throw new WmcError('BOARD_ERROR', `项目 "${projectAlias}" 没有活跃看板`, {
        statusCode: 404,
        details: { projectAlias },
      });
    }
    if (activeBoards.length >= 2) {
      throw new WmcError(
        'BOARD_ERROR',
        `项目 "${projectAlias}" 同时有 ${activeBoards.length} 块活跃看板，请传入 boardId 指明要操作哪一块`,
        {
          statusCode: 409,
          details: {
            reason: 'BOARD_AMBIGUOUS',
            projectAlias,
            activeBoardIds: activeBoards.map((b) => b.id),
          },
        },
      );
    }
    return single;
  }

  public emitBoardUpdated(board: BoardSummary, reason: BoardUpdateReason): void {
    this.eventBus?.emit({
      type: 'board_updated',
      timestamp: this.nowIso(),
      data: {
        boardId: board.id,
        projectAlias: board.projectAlias,
        reason,
        lastSeq: Math.max(0, board.nextSeq - 1),
      },
    });
  }

  /** 先重新读取看板（拿到最新消息序号）再广播，供写操作结束时调用。 */
  public emitLatest(boardId: string, reason: BoardUpdateReason): void {
    this.emitBoardUpdated(this.requireBoard(boardId), reason);
  }
}
