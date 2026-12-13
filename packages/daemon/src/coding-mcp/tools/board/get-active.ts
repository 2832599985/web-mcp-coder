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

const BOARD_GET_ACTIVE_SCHEMA = {
  project: PROJECT_FIELD,
  boardId: BOARD_ID_FIELD,
  ...MESSAGE_PAGING_FIELDS,
};

/** 读取项目当前活跃看板的全貌：目标、任务、独占路径锁和最近的消息。项目没有看板时返回 active=false。 */
export const boardGetActiveTool: CodingMcpToolDescriptor = {
  name: 'board_get_active',
  description: '读取项目当前协作看板的全貌：目标、任务、独占路径锁与增量消息',
  inputSchema: BOARD_GET_ACTIVE_SCHEMA,
  async execute(rawArgs, ctx) {
    const rawProject = readOptionalStringArg(rawArgs, 'project');
    return ctx.auditor.execute(
      {
        source: resolveToolSource(ctx),
        projectAlias: rawProject,
        toolName: 'board_get_active',
        targetSummary: rawProject ?? 'board',
        args: rawArgs,
      },
      async () => {
        const boardService = requireBoardService(ctx);
        const args = parseToolArgs(BOARD_GET_ACTIVE_SCHEMA, rawArgs);
        const result = boardService.getActiveBoardForRemote(
          args.project,
          { sinceSeq: args.sinceSeq, limit: args.limit ?? DEFAULT_BOARD_MESSAGE_LIMIT },
          args.boardId,
        );
        const value =
          result.snapshot === null
            ? result
            : {
                ...result,
                snapshot: {
                  ...result.snapshot,
                  messages: compactBoardMessages(result.snapshot.messages, {
                    compact: args.compact,
                    maxBodyChars: args.maxBodyChars ?? DEFAULT_REMOTE_BOARD_BODY_CHARS,
                  }),
                },
              };
        return {
          value,
          resultSummary:
            result.snapshot !== null
              ? `读取看板 ${result.snapshot.board.id}（${result.snapshot.tasks.length} 个任务）`
              : `项目 ${args.project} 没有活跃看板`,
        };
      },
    );
  },
};
