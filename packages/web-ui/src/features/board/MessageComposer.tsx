import type { BoardMessageKind } from '@wmc/shared';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { Button, Input, Select } from '../../components/ui';
import { MESSAGE_KIND_OPTIONS } from './boardConstants';
import type { PostMessageInput } from './useBoardActions';

export interface MessageComposerProps {
  readonly channel: string;
  readonly posting: boolean;
  readonly onPost: (input: PostMessageInput) => Promise<boolean>;
}

/** 消息发送区：发送者、消息类型、正文输入（回车发送，输入法组词中不触发）。 */
export function MessageComposer({ channel, posting, onPost }: MessageComposerProps) {
  const [from, setFrom] = useState('coordinator');
  const [kind, setKind] = useState<BoardMessageKind>('update');
  const [body, setBody] = useState('');

  const send = async () => {
    const ok = await onPost({ from, channel, kind, body });
    if (ok) setBody('');
  };

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="消息发送者标识"
          wrapperClassName="w-[140px]"
          placeholder="发送者标识"
          disabled={posting}
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Select
          ariaLabel="消息类型"
          value={kind}
          disabled={posting}
          onChange={(val) => setKind(val as BoardMessageKind)}
          options={MESSAGE_KIND_OPTIONS}
        />
      </div>
      <div className="flex items-center gap-2">
        <Input
          aria-label="协作消息内容"
          wrapperClassName="min-w-0 flex-1"
          placeholder="输入消息（支持 @提及）"
          disabled={posting}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && !posting) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <Button
          variant="primary"
          size="sm"
          loading={posting}
          disabled={posting}
          icon={<Send size={13} aria-hidden="true" />}
          onClick={() => void send()}
        >
          发送
        </Button>
      </div>
    </div>
  );
}
