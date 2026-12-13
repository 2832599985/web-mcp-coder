import { BoardActorSchema } from '@wmc/shared';
import { z } from 'zod';
import {
  DEFAULT_BOARD_MESSAGE_LIMIT,
  DEFAULT_REMOTE_BOARD_BODY_CHARS,
  compactBoardMessages,
} from '../../../board/index.js';
import { parseToolArgs, readOptionalStringArg } from '../../helpers/args.js';
import { type CodingMcpToolDescriptor, resolveToolSource } from '../../types.js';
import {
  BOARD_ID_FIELD,
  MESSAGE_PAGING_FIELDS,
  PROJECT_FIELD,
  requireBoardService,
} from './fields.js';

const BOARD_READ_MESSAGES_SCHEMA = {
  project: PROJECT_FIELD,
  boardId: BOARD_ID_FIELD,
  channel: z.string().trim().min(1).max(64).optional().describe('按频道筛选，例如 main'),
  mentionsFor: BoardActorSchema.optional().describe('只看 @ 了该身份的消息'),
  ...MESSAGE_PAGING_FIELDS,
};

/** 按序号增量读取看板消息，可按频道或被 @ 的身份筛选；代理轮询时只拉新消息，减少重复内容。 */
export const boardReadMessagesTool: CodingMcpToolDescriptor = {
  name: 'board_read_messages',
  description: '按序号增量读取项目协作看板的消息，可按频道或被 @ 的身份筛选',
  inputSchema: BOARD_READ_MESSAGES_SCHEMA,
  async execute(rawArgs, ctx) {
    const rawProject = readOptionalStringArg(rawArgs, 'project');
    return ctx.auditor.execute(
      {
        source: resolveToolSource(ctx),
        projectAlias: rawProject,
        toolName: 'board_read_messages',
        targetSummary: rawProject ?? 'board_messages',
        args: rawArgs,
      },
      async () => {
        const boardService = requireBoardService(ctx);
        const args = parseToolArgs(BOARD_READ_MESSAGES_SCHEMA, rawArgs);
        const result = boardService.readMessagesForRemote(
          args.project,
          {
            sinceSeq: args.sinceSeq,
            channel: args.channel,
            mentionsFor: args.mentionsFor,
            limit: args.limit ?? DEFAULT_BOARD_MESSAGE_LIMIT,
          },
          args.boardId,
        );
        return {
          value: {
            ...result,
            messages: compactBoardMessages(result.messages, {
              compact: args.compact,
              maxBodyChars: args.maxBodyChars ?? DEFAULT_REMOTE_BOARD_BODY_CHARS,
            }),
          },
          resultSummary: `读取 ${result.messages.length} 条看板消息（最新序号 #${result.lastSeq}）`,
        };
      },
    );
  },
};
