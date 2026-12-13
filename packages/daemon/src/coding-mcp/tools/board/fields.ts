import { BoardActorRoleSchema, ProjectAliasSchema, WmcError } from '@wmc/shared';
import { z } from 'zod';
import type { BoardService } from '../../../board/index.js';
import type { CodingToolContext } from '../../types.js';

/** 远端看板工具共用的入参字段。 */
export const PROJECT_FIELD = ProjectAliasSchema.describe('项目别名');

export const BOARD_ID_FIELD = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .optional()
  .describe('可选：目标看板 ID，项目同时有多块活跃看板时必填');

export const ACTOR_ROLE_FIELD = BoardActorRoleSchema.optional().describe(
  '可选：协作角色，member（默认）或 readonly（只读复核，只能发复核意见）',
);

/** 增量读取消息的分页与精简参数。 */
export const MESSAGE_PAGING_FIELDS = {
  sinceSeq: z.number().int().nonnegative().optional().describe('只取序号大于该值的新消息'),
  limit: z.number().int().min(1).max(200).optional().describe('最多返回的消息条数，默认 30'),
  compact: z.boolean().optional().describe('是否截断过长的消息正文，默认 true'),
  maxBodyChars: z
    .number()
    .int()
    .min(100)
    .max(16_000)
    .optional()
    .describe('精简模式下单条消息正文的字数上限，默认 3000'),
};

/** 看板工具只在看板服务挂载后注册，这里兜底防御。 */
export function requireBoardService(ctx: CodingToolContext): BoardService {
  if (ctx.boardService === undefined) {
    throw new WmcError('INTERNAL_ERROR', '协作看板服务未挂载');
  }
  return ctx.boardService;
}
