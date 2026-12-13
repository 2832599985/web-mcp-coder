import type { BoardMessage } from '@wmc/shared';

/** 单次读取消息的默认条数。 */
export const DEFAULT_BOARD_MESSAGE_LIMIT = 30;
/** 本地主控 MCP 精简模式下单条消息正文的默认字数上限。 */
export const DEFAULT_COMPACT_BODY_CHARS = 600;
/** 远端编程 MCP 精简模式下单条消息正文的默认字数上限（远端代理常需读完整交接说明，放宽一些）。 */
export const DEFAULT_REMOTE_BOARD_BODY_CHARS = 3_000;

export interface CompactedBoardMessage extends BoardMessage {
  readonly bodyTruncated?: boolean;
  readonly originalBodyChars?: number;
}

/** 截断到指定长度，避免把 emoji 等双字节字符切成半个。 */
function sliceSafeCodePoints(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }
  const sliced = text.slice(0, maxChars);
  const lastCode = sliced.charCodeAt(sliced.length - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    return sliced.slice(0, -1);
  }
  return sliced;
}

/**
 * 精简模式（默认开启）下截断过长的消息正文，减少返回给代理的内容量；传 `compact: false` 取完整正文。
 */
export function compactBoardMessages(
  messages: readonly BoardMessage[],
  options?: { readonly compact?: boolean | undefined; readonly maxBodyChars?: number | undefined },
): readonly CompactedBoardMessage[] {
  if (options?.compact === false) {
    return messages;
  }
  const maxBodyChars = options?.maxBodyChars ?? DEFAULT_COMPACT_BODY_CHARS;
  return messages.map((msg) => {
    if (msg.body.length <= maxBodyChars) {
      return msg;
    }
    const clipped = sliceSafeCodePoints(msg.body, maxBodyChars);
    return {
      ...msg,
      body: `${clipped}…[已截断，原文 ${msg.body.length} 字]`,
      bodyTruncated: true,
      originalBodyChars: msg.body.length,
    };
  });
}
