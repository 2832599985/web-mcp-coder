import { BoardActorSchema, BoardMessageKindSchema } from '@wmc/shared';
import { z } from 'zod';
import { parseToolArgs, readOptionalStringArg } from '../../helpers/args.js';
import { type CodingMcpToolDescriptor, resolveToolSource } from '../../types.js';
import { ACTOR_ROLE_FIELD, BOARD_ID_FIELD, PROJECT_FIELD, requireBoardService } from './fields.js';

const BOARD_POST_MESSAGE_SCHEMA = {
  project: PROJECT_FIELD,
  boardId: BOARD_ID_FIELD,
  from: BoardActorSchema.describe('发送者身份标识，例如 worker-alpha'),
  actorRole: ACTOR_ROLE_FIELD,
  channel: z.string().trim().min(1).max(64).optional().describe('目标频道，默认 main'),
  mentions: z.array(BoardActorSchema).max(32).optional().describe('额外要 @ 的身份列表'),
  kind: BoardMessageKindSchema.exclude(['system'])
    .optional()
    .describe('消息类型：brief / update / handoff / review / blocker / stall / done'),
  body: z.string().trim().min(1).max(16000).describe('消息正文，支持 @身份 提及'),
};

/** 往项目协作看板发一条消息；只读角色只能往复核频道发复核意见或阻塞问题。 */
export const boardPostMessageTool: CodingMcpToolDescriptor = {
  name: 'board_post_message',
  description: '往项目协作看板发一条消息（自动分配递增序号并提取 @ 提及）',
  inputSchema: BOARD_POST_MESSAGE_SCHEMA,
  async execute(rawArgs, ctx) {
    return ctx.auditor.execute(
      {
        source: resolveToolSource(ctx),
        projectAlias: readOptionalStringArg(rawArgs, 'project'),
        toolName: 'board_post_message',
        targetSummary: readOptionalStringArg(rawArgs, 'from') ?? 'board_post',
        args: rawArgs,
      },
      async () => {
        const boardService = requireBoardService(ctx);
        const args = parseToolArgs(BOARD_POST_MESSAGE_SCHEMA, rawArgs);
        const message = boardService.postMessageForRemote(
          args.project,
          {
            from: args.from,
            actorRole: args.actorRole,
            channel: args.channel,
            mentions: args.mentions,
            kind: args.kind,
            body: args.body,
          },
          args.boardId,
        );
        return {
          value: message,
          resultSummary: `发送看板消息 #${message.seq}（${message.kind}）`,
        };
      },
    );
  },
};
