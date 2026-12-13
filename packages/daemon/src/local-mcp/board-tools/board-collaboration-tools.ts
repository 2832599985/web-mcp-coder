import { BoardActorSchema, BoardMessageKindSchema, BoardTaskStatusSchema } from '@wmc/shared';
import { z } from 'zod';
import { defineLocalBoardTool } from './define.js';

/** 新建或更新任务，可分配负责人与独占路径；设置独占路径时检查与其他任务是否重叠。 */
export const boardUpsertTaskTool = defineLocalBoardTool({
  name: 'board_upsert_task',
  description: '新建或更新看板任务，可分配负责人与独占路径（与其他任务的独占路径重叠时拒绝）',
  inputSchema: {
    boardId: z.string().trim().min(1).describe('看板 ID'),
    id: z.string().trim().min(1).max(64).optional().describe('要更新的任务 ID，不传则新建'),
    thread: z.string().trim().min(1).max(64).optional().describe('所属线程，默认 main'),
    title: z.string().trim().min(1).max(200).describe('任务标题'),
    assignee: BoardActorSchema.nullable().optional().describe('负责人身份标识'),
    status: BoardTaskStatusSchema.optional().describe('任务状态'),
    exclusivePaths: z
      .array(z.string().trim().min(1).max(260))
      .max(64)
      .optional()
      .describe('该任务独占的项目内相对路径，其他人写入这些路径会被拒绝'),
    summary: z.string().trim().max(4000).optional().describe('任务说明或进度摘要'),
    reviewRounds: z
      .number()
      .int()
      .nonnegative()
      .optional()
      .describe('复核打回次数，达到 2 次自动转为已阻塞'),
  },
  audit: (args) => ({ projectAlias: null, targetSummary: args.title }),
  run: (args, boardService) => {
    const { boardId, ...input } = args;
    const task = boardService.upsertTask(boardId, input);
    return { value: { task }, resultSummary: `保存任务 ${task.id}（${task.status}）` };
  },
});

/** 以协调者身份往看板发消息。 */
export const boardPostTool = defineLocalBoardTool({
  name: 'board_post',
  description: '往看板追加一条消息（自动分配递增序号并提取 @ 提及）',
  inputSchema: {
    boardId: z.string().trim().min(1).describe('看板 ID'),
    from: BoardActorSchema.optional().describe('发送者身份，默认 coordinator'),
    channel: z.string().trim().min(1).max(64).optional().describe('频道，默认 main'),
    mentions: z.array(BoardActorSchema).max(32).optional().describe('额外要 @ 的身份列表'),
    kind: BoardMessageKindSchema.optional().describe('消息类型'),
    body: z.string().trim().min(1).max(16000).describe('消息正文，支持 @身份 提及'),
  },
  audit: (args) => ({ projectAlias: null, targetSummary: args.boardId }),
  run: (args, boardService) => {
    const message = boardService.postMessage(args.boardId, {
      from: args.from ?? 'coordinator',
      channel: args.channel,
      mentions: args.mentions,
      kind: args.kind,
      body: args.body,
    });
    return { value: { message }, resultSummary: `发送消息 #${message.seq}` };
  },
});
