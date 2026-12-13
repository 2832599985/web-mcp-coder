import type { CodingMcpToolDescriptor } from '../../types.js';
import { boardClaimTaskTool } from './claim-task.js';
import { boardGetActiveTool } from './get-active.js';
import { boardPostMessageTool } from './post-message.js';
import { boardReadMessagesTool } from './read-messages.js';
import { boardUpdateTaskTool } from './update-task.js';

/**
 * 远端编程 MCP 上的协作看板工具（只在看板服务挂载时注册）。
 * 远端只能读看板、发消息、认领与推进自己的任务；建看板、归档、分配独占路径只在本机控制面开放。
 */
export const CODING_BOARD_TOOLS: readonly CodingMcpToolDescriptor[] = [
  boardGetActiveTool,
  boardReadMessagesTool,
  boardPostMessageTool,
  boardClaimTaskTool,
  boardUpdateTaskTool,
];
