import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type { BoardService } from '../../board/index.js';
import type { ToolAuditor } from '../../logging/index.js';
import { toErrorToolResult, toSuccessToolResult } from '../tool-result.js';

export interface LocalBoardToolDefinition<T extends z.ZodRawShape> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: T;
  /** 审计日志里记录的项目别名与操作对象摘要。 */
  audit(args: z.infer<z.ZodObject<T>>): {
    readonly projectAlias: string | null;
    readonly targetSummary: string;
  };
  run(
    args: z.infer<z.ZodObject<T>>,
    boardService: BoardService,
  ): { readonly value: unknown; readonly resultSummary: string };
}

/** 抹掉入参类型后的工具，便于放进同一个列表统一注册。 */
export interface LocalBoardTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: z.ZodRawShape;
  handle(
    rawArgs: Record<string, unknown>,
    boardService: BoardService,
    auditor: ToolAuditor,
  ): Promise<CallToolResult>;
}

/**
 * 定义一个本地主控看板工具：入参校验、审计记录、错误包装统一在这里做，各工具只写业务部分。
 */
export function defineLocalBoardTool<T extends z.ZodRawShape>(
  definition: LocalBoardToolDefinition<T>,
): LocalBoardTool {
  return {
    name: definition.name,
    description: definition.description,
    inputSchema: definition.inputSchema,
    async handle(rawArgs, boardService, auditor) {
      try {
        const args = z.object(definition.inputSchema).parse(rawArgs);
        const { projectAlias, targetSummary } = definition.audit(args);
        const result = await auditor.execute(
          {
            source: 'local-control-mcp',
            projectAlias,
            toolName: definition.name,
            targetSummary,
            args: rawArgs,
          },
          async () => definition.run(args, boardService),
        );
        return toSuccessToolResult(result);
      } catch (err: unknown) {
        return toErrorToolResult(err);
      }
    },
  };
}
