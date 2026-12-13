import type {
  BoardMessage,
  BoardMessageKind,
  BoardStatus,
  BoardSummary,
  BoardTask,
  BoardTaskStatus,
} from '@wmc/shared';
import { isSqlRecord, readSqlNullableString, readSqlNumber, readSqlString } from './sqlite-row.js';

/*
 * 协作看板三张表（boards / board_tasks / board_messages）的数据行到业务对象的转换。
 * 遇到脏数据（非法 JSON、未知状态）一律回落到安全默认值，保证读看板永不崩溃。
 */

function parseStringArrayJson(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    // Fall back to empty list on malformed JSON so reading the board never crashes
  }
  return [];
}

function toBoardStatus(raw: string): BoardStatus {
  return raw === 'archived' ? 'archived' : 'active';
}

function toTaskStatus(raw: string): BoardTaskStatus {
  switch (raw) {
    case 'pending':
    case 'in_progress':
    case 'review':
    case 'done':
    case 'blocked':
    case 'failed':
      return raw;
    default:
      return 'pending';
  }
}

function toMessageKind(raw: string): BoardMessageKind {
  switch (raw) {
    case 'brief':
    case 'update':
    case 'handoff':
    case 'review':
    case 'blocker':
    case 'stall':
    case 'done':
    case 'system':
      return raw;
    default:
      return 'update';
  }
}

export function mapBoardRow(raw: unknown): BoardSummary | null {
  if (!isSqlRecord(raw)) {
    return null;
  }
  const rawWorkflowKey = readSqlNullableString(raw, 'workflow_key');
  const workflowKey =
    rawWorkflowKey !== null && rawWorkflowKey.trim().length > 0 ? rawWorkflowKey.trim() : undefined;
  return {
    id: readSqlString(raw, 'id'),
    projectAlias: readSqlString(raw, 'project_alias'),
    title: readSqlString(raw, 'title'),
    goal: readSqlString(raw, 'goal'),
    ...(workflowKey !== undefined ? { workflowKey } : {}),
    scopePaths: parseStringArrayJson(readSqlString(raw, 'scope_paths_json')),
    threads: parseStringArrayJson(readSqlString(raw, 'threads_json')),
    status: toBoardStatus(readSqlString(raw, 'status')),
    nextSeq: Math.max(1, readSqlNumber(raw, 'next_seq')),
    createdAt: readSqlString(raw, 'created_at'),
    updatedAt: readSqlString(raw, 'updated_at'),
  };
}

export function mapTaskRow(raw: unknown): BoardTask | null {
  if (!isSqlRecord(raw)) {
    return null;
  }
  return {
    id: readSqlString(raw, 'id'),
    boardId: readSqlString(raw, 'board_id'),
    thread: readSqlString(raw, 'thread') || 'main',
    title: readSqlString(raw, 'title'),
    assignee: readSqlNullableString(raw, 'assignee'),
    status: toTaskStatus(readSqlString(raw, 'status')),
    exclusivePaths: parseStringArrayJson(readSqlString(raw, 'exclusive_paths_json')),
    summary: readSqlString(raw, 'summary'),
    reviewRounds: Math.max(0, Math.floor(readSqlNumber(raw, 'review_rounds'))),
    createdAt: readSqlString(raw, 'created_at'),
    updatedAt: readSqlString(raw, 'updated_at'),
  };
}

export function mapMessageRow(raw: unknown): BoardMessage | null {
  if (!isSqlRecord(raw)) {
    return null;
  }
  return {
    seq: readSqlNumber(raw, 'seq'),
    boardId: readSqlString(raw, 'board_id'),
    channel: readSqlString(raw, 'channel') || 'main',
    from: readSqlString(raw, 'sender'),
    mentions: parseStringArrayJson(readSqlString(raw, 'mentions_json')),
    kind: toMessageKind(readSqlString(raw, 'kind')),
    body: readSqlString(raw, 'body'),
    createdAt: readSqlString(raw, 'created_at'),
  };
}
