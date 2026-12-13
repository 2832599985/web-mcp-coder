import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { isWmcError } from '@wmc/shared';

export function readOptionalStringArg(args: Record<string, unknown>, key: string): string | null {
  const value = args[key];
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function toSuccessToolResult(result: unknown): CallToolResult {
  const serialized = JSON.stringify(result, null, 2) ?? 'null';
  return {
    content: [{ type: 'text', text: serialized }],
  };
}

/** 统一错误返回：业务错误带上错误码与附加信息（如路径锁冲突详情），其余归为内部错误。 */
export function toErrorToolResult(err: unknown): CallToolResult {
  const code = isWmcError(err) ? err.code : 'INTERNAL_ERROR';
  const message = err instanceof Error ? err.message : String(err);
  const details = isWmcError(err) ? err.details : undefined;
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify({
          error: code,
          message,
          ...(details !== undefined ? { details } : {}),
        }),
      },
    ],
  };
}
