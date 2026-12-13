import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { BoardService } from '../../board/index.js';
import type { ToolAuditor } from '../../logging/index.js';
import { boardPostTool, boardUpsertTaskTool } from './board-collaboration-tools.js';
import {
  boardArchiveTool,
  boardCreateTool,
  boardListTool,
  boardReadTool,
  boardStatusTool,
} from './board-lifecycle-tools.js';
import type { LocalBoardTool } from './define.js';

/** 本地主控 MCP 上供协调者使用的看板工具：建看板、分配任务与独占路径、发消息、停滞检测、归档。 */
export const LOCAL_BOARD_TOOLS: readonly LocalBoardTool[] = [
  boardCreateTool,
  boardListTool,
  boardArchiveTool,
  boardUpsertTaskTool,
  boardReadTool,
  boardPostTool,
  boardStatusTool,
];

export function registerLocalBoardTools(
  server: McpServer,
  boardService: BoardService,
  auditor: ToolAuditor,
): void {
  for (const tool of LOCAL_BOARD_TOOLS) {
    server.registerTool(
      tool.name,
      { description: tool.description, inputSchema: tool.inputSchema },
      (rawArgs: Record<string, unknown>) => tool.handle(rawArgs, boardService, auditor),
    );
  }
}
