import type { BoardMessage } from '@wmc/shared';
import { describe, expect, it } from 'vitest';
import { compactBoardMessages } from '../message-compact.js';

function message(seq: number, body: string): BoardMessage {
  return {
    seq,
    boardId: 'brd_test',
    channel: 'main',
    from: 'worker-a',
    mentions: [],
    kind: 'update',
    body,
    createdAt: '2026-12-13T00:00:00.000Z',
  };
}

describe('compactBoardMessages', () => {
  it('keeps short bodies untouched and truncates long ones with the original length', () => {
    const [short, long] = compactBoardMessages([message(1, 'ok'), message(2, 'x'.repeat(150))], {
      maxBodyChars: 100,
    });
    expect(short?.body).toBe('ok');
    expect(short?.bodyTruncated).toBeUndefined();
    expect(long?.bodyTruncated).toBe(true);
    expect(long?.originalBodyChars).toBe(150);
    expect(long?.body.startsWith('x'.repeat(100))).toBe(true);
    expect(long?.body).toContain('原文 150 字');
  });

  it('never splits a surrogate pair at the cut point', () => {
    const body = `${'a'.repeat(99)}😀tail`;
    const [compacted] = compactBoardMessages([message(1, body)], { maxBodyChars: 100 });
    expect(compacted?.body.startsWith(`${'a'.repeat(99)}…`)).toBe(true);
  });

  it('returns full bodies when compact mode is disabled', () => {
    const body = 'y'.repeat(5_000);
    const [full] = compactBoardMessages([message(1, body)], { compact: false });
    expect(full?.body).toBe(body);
  });
});
