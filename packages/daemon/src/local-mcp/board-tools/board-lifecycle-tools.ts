import {
  BoardActorSchema,
  BoardStatusSchema,
  BoardWorkflowKeySchema,
  ProjectAliasSchema,
} from '@wmc/shared';
import { z } from 'zod';
import {
  DEFAULT_BOARD_MESSAGE_LIMIT,
  DEFAULT_COMPACT_BODY_CHARS,
  compactBoardMessages,
} from '../../board/index.js';
import { defineLocalBoardTool } from './define.js';

const BOARD_ID_FIELD = z.string().trim().min(1).describe('看板 ID');
const RELATIVE_PATHS_FIELD = z.array(z.string().trim().min(1).max(260)).max(64);

/** 新建看板（每个项目最多同时 4 块活跃看板）。 */
export const boardCreateTool = defineLocalBoardTool({
  name: 'board_create',
  description: '为项目新建一块多代理协作看板（每个项目最多同时 4 块活跃看板）',
  inputSchema: {
    projectAlias: ProjectAliasSchema.describe('目标项目别名'),
    title: z.string().trim().min(1).max(160).describe('看板标题'),
    goal: z.string().trim().max(2000).optional().describe('整体协作目标'),
    workflowKey: BoardWorkflowKeySchema.optional().describe(
      '可选：工作流标识，同一标识同时只允许一块活跃看板，用来防止重复创建',
    ),
    scopePaths: RELATIVE_PATHS_FIELD.optional().describe('可选：本看板涉及的项目内相对目录'),
    threads: z
      .array(z.string().trim().min(1).max(64))
      .max(16)
      .optional()
      .describe('讨论与任务线程名称，例如 core、ui、review'),
  },
  audit: (args) => ({ projectAlias: args.projectAlias, targetSummary: args.title }),
  run: (args, boardService) => {
    const board = boardService.createBoard(args);
    return { value: { board }, resultSummary: `创建看板 ${board.id}` };
  },
});

/** 列出看板，可按项目、状态、工作流标识筛选。 */
export const boardListTool = defineLocalBoardTool({
  name: 'board_list',
  description: '列出多代理协作看板，可按项目、状态、工作流标识筛选',
  inputSchema: {
    projectAlias: ProjectAliasSchema.optional().describe('按项目别名筛选'),
    status: BoardStatusSchema.optional().describe('按状态筛选：active / archived'),
    workflowKey: BoardWorkflowKeySchema.optional().describe('按工作流标识筛选'),
  },
  audit: (args) => ({
    projectAlias: args.projectAlias ?? null,
    targetSummary: args.projectAlias ?? 'all',
  }),
  run: (args, boardService) => {
    const boards = boardService.listBoards(args);
    return {
      value: { boards, count: boards.length },
      resultSummary: `返回 ${boards.length} 块看板`,
    };
  },
});

/** 归档看板：看板转为只读，其上全部路径锁释放。 */
export const boardArchiveTool = defineLocalBoardTool({
  name: 'board_archive',
  description: '归档协作看板，看板转为只读并释放其上全部路径锁',
  inputSchema: { boardId: BOARD_ID_FIELD },
  audit: (args) => ({ projectAlias: null, targetSummary: args.boardId }),
  run: (args, boardService) => {
    const board = boardService.archiveBoard(args.boardId);
    return { value: { board }, resultSummary: `归档看板 ${board.id}` };
  },
});

/** 读取看板全貌：看板信息、任务、生效中的路径锁与增量消息。 */
export const boardReadTool = defineLocalBoardTool({
  name: 'board_read',
  description: '读取看板全貌：看板信息、任务、生效中的独占路径锁与按序号增量的消息',
  inputSchema: {
    boardId: BOARD_ID_FIELD,
    sinceSeq: z.number().int().nonnegative().optional().describe('只取序号大于该值的新消息'),
    channel: z.string().trim().min(1).max(64).optional().describe('按频道筛选'),
    mentionsFor: BoardActorSchema.optional().describe('只看 @ 了该身份的消息'),
    limit: z.number().int().min(1).max(200).optional().describe('最多返回的消息条数，默认 30'),
    compact: z.boolean().optional().describe('是否截断过长的消息正文，默认 true'),
    maxBodyChars: z
      .number()
      .int()
      .min(100)
      .max(16_000)
      .optional()
      .describe(`精简模式下单条消息正文的字数上限，默认 ${DEFAULT_COMPACT_BODY_CHARS}`),
  },
  audit: (args) => ({ projectAlias: null, targetSummary: args.boardId }),
  run: (args, boardService) => {
    const { boardId, compact, maxBodyChars, ...query } = args;
    const snapshot = boardService.getBoardSnapshot(boardId, {
      ...query,
      limit: query.limit ?? DEFAULT_BOARD_MESSAGE_LIMIT,
    });
    return {
      value: {
        ...snapshot,
        messages: compactBoardMessages(snapshot.messages, { compact, maxBodyChars }),
      },
      resultSummary: `读取看板 ${boardId}（${snapshot.tasks.length} 个任务，${snapshot.messages.length} 条消息）`,
    };
  },
});

/** 停滞检测：任务长时间没更新、@ 了人没回、所有任务都在等待。 */
export const boardStatusTool = defineLocalBoardTool({
  name: 'board_status',
  description: '检查看板是否停滞：任务长时间没更新、@ 了人一直没回、所有任务都在等待',
  inputSchema: {
    boardId: BOARD_ID_FIELD,
    thresholdSec: z
      .number()
      .int()
      .min(1)
      .max(86_400)
      .optional()
      .describe('多少秒没动静算停滞，默认 300'),
  },
  audit: (args) => ({ projectAlias: null, targetSummary: args.boardId }),
  run: (args, boardService) => {
    const report = boardService.detectStalls(args.boardId, args.thresholdSec);
    return {
      value: report,
      resultSummary: report.stalled ? '检测到停滞' : '未检测到停滞',
    };
  },
});
