export { assertWritableBoardActor } from './actor-guard.js';
export type { RemoteBoardMessagesResult, RemoteBoardSnapshotResult } from './board-remote.js';
export type { BoardUpdateReason } from './board-runtime.js';
export { BoardService, type BoardServiceOptions } from './board-service.js';
export {
  type CompactedBoardMessage,
  DEFAULT_BOARD_MESSAGE_LIMIT,
  DEFAULT_COMPACT_BODY_CHARS,
  DEFAULT_REMOTE_BOARD_BODY_CHARS,
  compactBoardMessages,
} from './message-compact.js';
export {
  type GlobalBoardLockEntry,
  type GlobalPathLockConflict,
  type PathLockConflict,
  doLockPathsOverlap,
  extractMentions,
  findGlobalPathLockConflicts,
  findPathLockConflicts,
  isTaskLockActive,
  normalizeExclusivePaths,
  normalizeRelativeLockPath,
  normalizeScopePaths,
  toCanonicalPhysicalLockPath,
} from './path-lock.js';
export { DEFAULT_STALL_THRESHOLD_SEC, computeStallReport } from './stall-detector.js';
