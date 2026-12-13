import { BoardActorSchema } from '@wmc/shared';
import { z } from 'zod';
import { assertWritableBoardActor } from '../../../board/index.js';
import { parseToolArgs, readOptionalStringArg } from '../../helpers/args.js';
import { type CodingMcpToolDescriptor, resolveToolSource } from '../../types.js';
import { ACTOR_ROLE_FIELD, BOARD_ID_FIELD, PROJECT_FIELD, requireBoardService } from './fields.js';

const BOARD_CLAIM_TASK_SCHEMA = {
  project: PROJECT_FIELD,
  boardId: BOARD_ID_FIELD,
  taskId: z.string().trim().min(1).max(64).describe('要认领的任务 ID'),
  actor: BoardActorSchema.describe('认领者身份标识'),
  actorRole: ACTOR_ROLE_FIELD,
};

/** 认领一个还没人负责的任务，认领后该任务的独占路径只有自己能写。需要项目开启「写」权限。 */
export const boardClaimTaskTool: CodingMcpToolDescriptor = {
  name: 'board_claim_task',
  description: '认领项目协作看板上一个还没人负责的任务，认领后其独占路径只允许自己写入',
  inputSchema: BOARD_CLAIM_TASK_SCHEMA,
  async execute(rawArgs, ctx) {
    return ctx.auditor.execute(
      {
        source: resolveToolSource(ctx),
        projectAlias: readOptionalStringArg(rawArgs, 'project'),
        toolName: 'board_claim_task',
        targetSummary: readOptionalStringArg(rawArgs, 'taskId') ?? 'claim_task',
        args: rawArgs,
      },
      async () => {
        const boardService = requireBoardService(ctx);
        const args = parseToolArgs(BOARD_CLAIM_TASK_SCHEMA, rawArgs);
        assertWritableBoardActor(args.actor, args.actorRole);
        const task = boardService.claimTaskForRemote(
          args.project,
          args.taskId,
          args.actor,
          args.boardId,
          args.actorRole,
        );
        return {
          value: task,
          resultSummary: `${args.actor} 认领任务 ${task.id}（${task.status}）`,
        };
      },
    );
  },
};
