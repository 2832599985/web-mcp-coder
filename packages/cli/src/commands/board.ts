import {
  type BoardMessageKind,
  BoardMessageKindSchema,
  type BoardSnapshot,
  type BoardStallReport,
  type BoardStatus,
  BoardStatusSchema,
  type BoardTaskStatus,
  BoardTaskStatusSchema,
  WmcError,
} from '@wmc/shared';
import type { Command } from 'commander';
import { formatKeyValue, formatTable, printJsonOrText } from '../formatters/output.js';
import { connectDaemon, isJsonOutput, parsePositiveIntOption } from './context.js';

function parseCsvList(raw: string | undefined): string[] | undefined {
  if (raw === undefined || raw.trim().length === 0) {
    return undefined;
  }
  const items = raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return items.length > 0 ? items : undefined;
}

function parseTaskStatus(raw: string | undefined): BoardTaskStatus | undefined {
  if (raw === undefined || raw.trim().length === 0) {
    return undefined;
  }
  const parsed = BoardTaskStatusSchema.safeParse(raw.trim().toLowerCase());
  if (!parsed.success) {
    throw new WmcError(
      'INVALID_ARGUMENT',
      `--status 只能是 pending/in_progress/review/done/blocked/failed，收到 "${raw}"`,
    );
  }
  return parsed.data;
}

function parseMessageKind(raw: string | undefined): BoardMessageKind | undefined {
  if (raw === undefined || raw.trim().length === 0) {
    return undefined;
  }
  const parsed = BoardMessageKindSchema.safeParse(raw.trim().toLowerCase());
  if (!parsed.success) {
    throw new WmcError('INVALID_ARGUMENT', `无效的消息类型："${raw}"`);
  }
  return parsed.data;
}

function parseBoardStatus(raw: string | undefined): BoardStatus | undefined {
  if (raw === undefined || raw.trim().length === 0) {
    return undefined;
  }
  const parsed = BoardStatusSchema.safeParse(raw.trim().toLowerCase());
  if (!parsed.success) {
    throw new WmcError('INVALID_ARGUMENT', `--status 只能是 active 或 archived，收到 "${raw}"`);
  }
  return parsed.data;
}

function renderBoardSnapshot(snapshot: BoardSnapshot): string {
  const header = formatKeyValue([
    ['看板 ID', snapshot.board.id],
    ['项目', snapshot.board.projectAlias],
    ['工作流标识', snapshot.board.workflowKey ?? '-'],
    ['涉及目录', snapshot.board.scopePaths.join(', ') || '-'],
    ['标题', snapshot.board.title],
    ['目标', snapshot.board.goal || '-'],
    ['状态', snapshot.board.status],
    ['最新序号', String(snapshot.lastSeq)],
  ]);

  const taskBlock =
    snapshot.tasks.length === 0
      ? '暂无任务'
      : formatTable(
          ['任务 ID', '线程', '负责人', '状态', '打回次数', '独占路径', '标题'],
          snapshot.tasks.map((t) => [
            t.id,
            t.thread,
            t.assignee ?? '-',
            t.status,
            String(t.reviewRounds ?? 0),
            t.exclusivePaths.join(', ') || '-',
            t.title,
          ]),
        );

  const msgBlock =
    snapshot.messages.length === 0
      ? '暂无消息'
      : snapshot.messages
          .map(
            (m) =>
              `#${m.seq} [${m.channel}] ${m.from} (${m.kind})${m.mentions.length > 0 ? ` -> @${m.mentions.join(' @')}` : ''}: ${m.body}`,
          )
          .join('\n');

  return `${header}\n\n[任务与路径锁]\n${taskBlock}\n\n[消息]\n${msgBlock}`;
}

function renderStallReport(report: BoardStallReport): string {
  return formatKeyValue([
    ['看板 ID', report.boardId],
    ['是否停滞', report.stalled ? '是' : '否'],
    ['阈值（秒）', String(report.thresholdSec)],
    ['超时任务', String(report.staleTasks.length)],
    ['未回复的 @提及', String(report.unansweredMentions.length)],
    ['全员等待', report.allWaiting ? '是' : '否'],
  ]);
}

export function registerBoardCommand(program: Command): void {
  const board = program.command('board').description('管理多代理协作看板与独占路径锁');

  board
    .command('list')
    .description('列出协作看板')
    .option('--project <alias>', '按项目别名筛选')
    .option('--status <status>', '按状态筛选（active/archived）')
    .option('--workflow-key <key>', '按工作流标识筛选')
    .action(
      async (
        options: { project?: string; status?: string; workflowKey?: string },
        command: Command,
      ) => {
        const asJson = isJsonOutput(command);
        const { client } = await connectDaemon();
        const boards = await client.listBoards({
          projectAlias: options.project?.trim() || undefined,
          status: parseBoardStatus(options.status),
          workflowKey: options.workflowKey?.trim() || undefined,
        });
        printJsonOrText(boards, asJson, () =>
          boards.length === 0
            ? '暂无协作看板'
            : formatTable(
                ['看板 ID', '项目', '工作流标识', '状态', '最新序号', '标题'],
                boards.map((b) => [
                  b.id,
                  b.projectAlias,
                  b.workflowKey ?? '-',
                  b.status,
                  String(b.nextSeq - 1),
                  b.title,
                ]),
              ),
        );
      },
    );

  board
    .command('create <projectAlias> <title>')
    .description('为项目新建协作看板')
    .option('--goal <text>', '整体协作目标')
    .option('--workflow-key <key>', '工作流标识，同一标识同时只允许一块活跃看板')
    .option(
      '--scope-paths <list>',
      '涉及的项目内相对目录，逗号分隔，例如 packages/shared,packages/daemon',
    )
    .option('--threads <list>', '线程名称，逗号分隔，例如 core,ui,review')
    .action(
      async (
        projectAlias: string,
        title: string,
        options: {
          goal?: string;
          workflowKey?: string;
          scopePaths?: string;
          threads?: string;
        },
        command: Command,
      ) => {
        const asJson = isJsonOutput(command);
        const { client } = await connectDaemon();
        const created = await client.createBoard({
          projectAlias,
          title,
          goal: options.goal,
          workflowKey: options.workflowKey?.trim() || undefined,
          scopePaths: parseCsvList(options.scopePaths),
          threads: parseCsvList(options.threads),
        });
        printJsonOrText(created, asJson, () =>
          formatKeyValue([
            ['看板 ID', created.id],
            ['项目', created.projectAlias],
            ['工作流标识', created.workflowKey ?? '-'],
            ['涉及目录', created.scopePaths.join(', ') || '-'],
            ['标题', created.title],
            ['状态', created.status],
          ]),
        );
      },
    );

  board
    .command('show <boardId>')
    .description('查看看板任务、生效中的路径锁与消息')
    .option('--since <seq>', '只显示序号大于该值的消息')
    .option('--channel <name>', '按频道筛选')
    .option('--mentions <actor>', '只看 @ 了该身份的消息')
    .option('--limit <n>', '最多返回的消息条数')
    .action(
      async (
        boardId: string,
        options: { since?: string; channel?: string; mentions?: string; limit?: string },
        command: Command,
      ) => {
        const asJson = isJsonOutput(command);
        const sinceSeq =
          options.since !== undefined
            ? parsePositiveIntOption(options.since, '--since', { min: 0 })
            : undefined;
        const limit =
          options.limit !== undefined
            ? parsePositiveIntOption(options.limit, '--limit', { min: 1, max: 200 })
            : undefined;
        const { client } = await connectDaemon();
        const snapshot = await client.getBoardSnapshot(boardId, {
          sinceSeq,
          channel: options.channel?.trim() || undefined,
          mentionsFor: options.mentions?.trim() || undefined,
          limit,
        });
        printJsonOrText(snapshot, asJson, () => renderBoardSnapshot(snapshot));
      },
    );

  board
    .command('status <boardId>')
    .description('检查看板是否停滞（任务长时间没更新、@ 了人没回）')
    .option('--threshold <sec>', '多少秒没动静算停滞，默认 300')
    .action(async (boardId: string, options: { threshold?: string }, command: Command) => {
      const asJson = isJsonOutput(command);
      const thresholdSec =
        options.threshold !== undefined
          ? parsePositiveIntOption(options.threshold, '--threshold', { min: 1, max: 86_400 })
          : undefined;
      const { client } = await connectDaemon();
      const report = await client.getBoardStallStatus(boardId, thresholdSec);
      printJsonOrText(report, asJson, () => renderStallReport(report));
    });

  board
    .command('archive <boardId>')
    .description('归档协作看板并释放其路径锁')
    .action(async (boardId: string, _options: unknown, command: Command) => {
      const asJson = isJsonOutput(command);
      const { client } = await connectDaemon();
      const archived = await client.archiveBoard(boardId);
      printJsonOrText(archived, asJson, () => `已归档看板 ${archived.id}`);
    });

  board
    .command('post <boardId> <body>')
    .description('往看板发一条消息')
    .option('--from <actor>', '发送者身份', 'coordinator')
    .option('--channel <name>', '频道', 'main')
    .option('--kind <kind>', '消息类型（brief/update/handoff/review/blocker/stall/done/system）')
    .option('--mentions <list>', '额外要 @ 的身份，逗号分隔')
    .action(
      async (
        boardId: string,
        body: string,
        options: { from?: string; channel?: string; kind?: string; mentions?: string },
        command: Command,
      ) => {
        const asJson = isJsonOutput(command);
        const { client } = await connectDaemon();
        const message = await client.postBoardMessage(boardId, {
          from: options.from?.trim() || 'coordinator',
          channel: options.channel?.trim() || 'main',
          kind: parseMessageKind(options.kind),
          mentions: parseCsvList(options.mentions),
          body,
        });
        printJsonOrText(
          message,
          asJson,
          () => `#${message.seq} [${message.channel}] ${message.from}: ${message.body}`,
        );
      },
    );

  const task = board.command('task').description('管理看板任务与独占路径');

  task
    .command('add <boardId> <title>')
    .description('新建或更新看板任务')
    .option('--id <taskId>', '指定任务 ID（已存在则更新）')
    .option('--thread <name>', '所属线程')
    .option('--assignee <actor>', '负责人身份')
    .option('--status <status>', '任务状态')
    .option('--paths <list>', '独占的项目内相对路径，逗号分隔')
    .option('--summary <text>', '任务说明')
    .option('--review-rounds <n>', '复核打回次数，达到 2 次自动转为已阻塞')
    .action(
      async (
        boardId: string,
        title: string,
        options: {
          id?: string;
          thread?: string;
          assignee?: string;
          status?: string;
          paths?: string;
          summary?: string;
          reviewRounds?: string;
        },
        command: Command,
      ) => {
        const asJson = isJsonOutput(command);
        const reviewRounds =
          options.reviewRounds !== undefined
            ? parsePositiveIntOption(options.reviewRounds, '--review-rounds', { min: 0 })
            : undefined;
        const { client } = await connectDaemon();
        const saved = await client.upsertBoardTask(boardId, {
          id: options.id,
          thread: options.thread,
          title,
          assignee: options.assignee,
          status: parseTaskStatus(options.status),
          exclusivePaths: parseCsvList(options.paths),
          summary: options.summary,
          reviewRounds,
        });
        printJsonOrText(
          saved,
          asJson,
          () => `任务 ${saved.id}（${saved.status}）负责人 ${saved.assignee ?? '-'}`,
        );
      },
    );

  task
    .command('claim <boardId> <taskId> <actor>')
    .description('认领一个还没人负责的任务')
    .action(
      async (boardId: string, taskId: string, actor: string, _opts: unknown, command: Command) => {
        const asJson = isJsonOutput(command);
        const { client } = await connectDaemon();
        const updated = await client.claimBoardTask(boardId, taskId, actor);
        printJsonOrText(
          updated,
          asJson,
          () => `${actor} 已认领任务 ${updated.id}（${updated.status}）`,
        );
      },
    );

  task
    .command('update <boardId> <taskId>')
    .description('更新任务状态、负责人或独占路径')
    .option('--status <status>', '任务状态')
    .option('--assignee <actor>', '新的负责人身份')
    .option('--paths <list>', '独占的项目内相对路径，逗号分隔')
    .option('--summary <text>', '进度或完成说明')
    .option('--review-rounds <n>', '复核打回次数，达到 2 次自动转为已阻塞')
    .action(
      async (
        boardId: string,
        taskId: string,
        options: {
          status?: string;
          assignee?: string;
          paths?: string;
          summary?: string;
          reviewRounds?: string;
        },
        command: Command,
      ) => {
        const asJson = isJsonOutput(command);
        const reviewRounds =
          options.reviewRounds !== undefined
            ? parsePositiveIntOption(options.reviewRounds, '--review-rounds', { min: 0 })
            : undefined;
        const { client } = await connectDaemon();
        const updated = await client.updateBoardTask(boardId, taskId, {
          status: parseTaskStatus(options.status),
          assignee: options.assignee,
          exclusivePaths: parseCsvList(options.paths),
          summary: options.summary,
          reviewRounds,
        });
        printJsonOrText(updated, asJson, () => `任务 ${updated.id} 已更新为 ${updated.status}`);
      },
    );
}
