import type { BoardSnapshot } from '@wmc/shared';
import { useMemo, useState } from 'react';
import { Select } from '../../components/ui';
import { formatDateTime } from '../shared/format';
import { MessageComposer } from './MessageComposer';
import type { PostMessageInput } from './useBoardActions';

export interface MessagePanelProps {
  readonly snapshot: BoardSnapshot;
  readonly isBoardActive: boolean;
  readonly postingMessage: boolean;
  readonly onPost: (input: PostMessageInput) => Promise<boolean>;
}

/** 消息流面板：按频道筛选的 #seq 消息列表，加上发送区。 */
export function MessagePanel({
  snapshot,
  isBoardActive,
  postingMessage,
  onPost,
}: MessagePanelProps) {
  const [channel, setChannel] = useState('all');

  const messages = useMemo(
    () =>
      channel === 'all'
        ? snapshot.messages
        : snapshot.messages.filter((m) => m.channel === channel),
    [channel, snapshot.messages],
  );

  const channelOptions = useMemo(() => {
    const channels = new Set<string>(['main']);
    for (const t of snapshot.board.threads) channels.add(t);
    for (const m of snapshot.messages) channels.add(m.channel);
    return [
      { value: 'all', label: '全部频道' },
      ...[...channels].map((ch) => ({ value: ch, label: `#${ch}` })),
    ];
  }, [snapshot]);

  return (
    <section className="wmc-card flex min-w-0 flex-col overflow-hidden xl:col-span-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
        <h2 className="m-0 text-[13px] font-semibold text-[var(--text-primary)]">消息流 (#seq)</h2>
        <Select
          ariaLabel="按频道筛选消息"
          value={channel}
          onChange={setChannel}
          options={channelOptions}
        />
      </div>

      <div className="flex max-h-[380px] flex-1 flex-col gap-2 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="py-10 text-center text-[12px] text-[var(--text-muted)]">暂无消息</div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.seq}
              className="min-w-0 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 px-3 py-2 text-[12px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="min-w-0 break-all font-mono font-semibold text-[var(--text-primary)]">
                  #{msg.seq} · {msg.from} · [{msg.channel}/{msg.kind}]
                </span>
                <span className="shrink-0 font-mono">{formatDateTime(msg.createdAt)}</span>
              </div>
              <p className="mt-1 mb-0 whitespace-pre-wrap break-words text-[var(--text-secondary)]">
                {msg.body}
              </p>
              {msg.mentions.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {msg.mentions.map((target) => (
                    <span
                      key={target}
                      className="max-w-full break-all rounded bg-[var(--accent-primary)]/12 px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-primary)]"
                    >
                      @{target}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>

      {isBoardActive ? (
        <MessageComposer channel={channel} posting={postingMessage} onPost={onPost} />
      ) : null}
    </section>
  );
}
