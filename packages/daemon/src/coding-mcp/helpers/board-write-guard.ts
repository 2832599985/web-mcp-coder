import { type BoardActorRole, BoardActorRoleSchema } from '@wmc/shared';
import { z } from 'zod';
import { assertWritableBoardActor } from '../../board/index.js';
import type { CodingToolContext } from '../types.js';

/**
 * 写文件、改文件、删除、移动四个工具共用的可选入参：用于协作看板的路径锁检查。
 * 不用看板时三个参数都不传，工具行为与原来一致。
 */
export const BOARD_WRITE_CONTEXT_SHAPE = {
  actor: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe('可选：协作看板里的身份标识，用于路径锁判断；分配给自己的独占路径需带上它才能写'),
  actorRole: BoardActorRoleSchema.optional().describe(
    '可选：协作角色，传 readonly 表示只读复核，此时禁止任何写操作',
  ),
  boardId: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .describe('可选：目标看板 ID，项目同时有多块活跃看板时必填'),
};

export interface BoardWriteContextArgs {
  readonly actor?: string | undefined;
  readonly actorRole?: BoardActorRole | undefined;
  readonly boardId?: string | undefined;
}

/** 解析入参后、校验项目权限前调用：声明了只读角色的调用方直接拒绝。 */
export function assertBoardWriterRole(args: BoardWriteContextArgs): void {
  assertWritableBoardActor(args.actor, args.actorRole);
}

/** 确定了项目内相对路径后、真正动磁盘前调用：路径被别人的任务独占时拒绝。 */
export function assertBoardPathWritable(
  ctx: CodingToolContext,
  projectAlias: string,
  relativePath: string,
  args: BoardWriteContextArgs,
): void {
  ctx.boardService?.assertPathUnlocked(
    projectAlias,
    relativePath,
    args.actor,
    args.boardId,
    args.actorRole,
  );
}
