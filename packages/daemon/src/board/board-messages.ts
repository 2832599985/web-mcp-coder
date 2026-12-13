import type { BoardMessage, PostBoardMessageInput } from '@wmc/shared';
import type { BoardRuntime } from './board-runtime.js';
import { extractMentions } from './path-lock.js';

/** 往看板追加一条消息：存储层在事务里分配严格递增的 `#seq`，正文里的 @身份 会被提取为提及。 */
export function postMessage(
  rt: BoardRuntime,
  boardId: string,
  input: PostBoardMessageInput,
): BoardMessage {
  const board = rt.requireActiveBoard(boardId);
  const message = rt.store.appendMessage({
    boardId: board.id,
    channel: input.channel?.trim() || 'main',
    from: input.from,
    mentions: extractMentions(input.body, input.mentions),
    kind: input.kind ?? 'update',
    body: input.body,
    createdAt: rt.nowIso(),
  });
  rt.emitLatest(board.id, 'message');
  return message;
}
