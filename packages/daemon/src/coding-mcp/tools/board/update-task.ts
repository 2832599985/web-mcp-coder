import { BoardActorSchema, BoardTaskStatusSchema } from '@wmc/shared';
import { z } from 'zod';
import { assertWritableBoardActor } from '../../../board/index.js';
import { parseToolArgs, readOptionalStringArg } from '../../helpers/args.js';
import { type CodingMcpToolDescriptor, resolveToolSource } from '../../types.js';
import { ACTOR_ROLE_FIELD, BOARD_ID_FIELD, PROJECT_FIELD, requireBoardService } from './fields.js';

const BOARD_UPDATE_TASK_SCHEMA = {
  project: PROJECT_FIELD,
  boardId: BOARD_ID_FIELD,
  taskId: z.string().trim().min(1).max(64).describe('要更新的任务 ID'),
  actor: BoardActorSchema.describe('调用者身份标识，必须是该任务的负责人'),
  actorRole: ACTOR_ROLE_FIELD,
  status: BoardTaskStatusSchema.describe(
    '目标状态：pending / in_progress / review / done / blocked / failed',
  ),
  summary: z.string().trim().max(4000).optional().describe('进度说明、改动文件清单或阻塞原因'),
};

/** 更新分配给自己的任务的状态和进度说明（不能改独占路径）。需要项目开启「写」权限。 */
export const boardUpdateTaskTool: CodingMcpToolDescriptor = {
  name: 'board_update_task',
  description: '更新分配给自己的看板任务的状态与进度说明（不能修改独占路径）',
  inputSchema: BOARD_UPDATE_TASK_SCHEMA,
  async execute(rawArgs, ctx) {
    return ctx.auditor.execute(
      {
        source: resolveToolSource(ctx),
        projectAlias: readOptionalStringArg(rawArgs, 'project'),
        toolName: 'board_update_task',
        targetSummary: readOptionalStringArg(rawArgs, 'taskId') ?? 'update_task',
        args: rawArgs,
      },
      async () => {
        const boardService = requireBoardService(ctx);
        const args = parseToolArgs(BOARD_UPDATE_TASK_SCHEMA, rawArgs);
        assertWritableBoardActor(args.actor, args.actorRole);
        const task = boardService.updateTaskForRemote(
          args.project,
          args.taskId,
          args.actor,
          args.status,
          args.summary,
          args.boardId,
          args.actorRole,
        );
        return {
          value: task,
          resultSummary: `任务 ${task.id} 更新为 ${task.status}`,
        };
      },
    );
  },
};
