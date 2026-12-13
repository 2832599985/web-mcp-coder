import { Archive } from 'lucide-react';
import { Button } from '../../components/ui';

export interface ArchiveControlProps {
  readonly confirming: boolean;
  readonly archiving: boolean;
  readonly onRequest: () => void;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

/** 归档看板按钮及其二次确认。 */
export function ArchiveControl({
  confirming,
  archiving,
  onRequest,
  onCancel,
  onConfirm,
}: ArchiveControlProps) {
  if (!confirming) {
    return (
      <Button
        variant="secondary"
        size="sm"
        disabled={archiving}
        icon={<Archive size={13} aria-hidden="true" />}
        onClick={onRequest}
      >
        归档看板
      </Button>
    );
  }
  return (
    <fieldset
      aria-label="归档看板二次确认"
      className="m-0 flex flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--status-warning)] bg-[var(--bg-surface)] px-2 py-1"
    >
      <span className="text-[12px] text-[var(--status-warning)]">确认归档为只读？</span>
      <Button
        variant="danger"
        size="sm"
        loading={archiving}
        disabled={archiving}
        onClick={onConfirm}
      >
        确认归档
      </Button>
      <Button variant="ghost" size="sm" disabled={archiving} onClick={onCancel}>
        取消
      </Button>
    </fieldset>
  );
}
