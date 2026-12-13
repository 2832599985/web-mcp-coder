import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, Input } from '../../components/ui';
import type { AddTaskInput } from './useBoardActions';

export interface AddTaskFormProps {
  readonly submitting: boolean;
  readonly onSubmit: (input: AddTaskInput) => Promise<boolean>;
}

/** 任务表底部的新增任务表单（标题、线程、负责人、独占路径）。 */
export function AddTaskForm({ submitting, onSubmit }: AddTaskFormProps) {
  const [title, setTitle] = useState('');
  const [thread, setThread] = useState('core');
  const [assignee, setAssignee] = useState('');
  const [paths, setPaths] = useState('');

  const submit = async () => {
    const ok = await onSubmit({ title, thread, assignee, paths });
    if (ok) {
      setTitle('');
      setPaths('');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3 md:grid-cols-12">
      <Input
        aria-label="新任务标题"
        wrapperClassName="md:col-span-3"
        placeholder="新任务标题"
        disabled={submitting}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Input
        aria-label="任务所属线程"
        wrapperClassName="md:col-span-2"
        placeholder="线程"
        disabled={submitting}
        value={thread}
        onChange={(e) => setThread(e.target.value)}
      />
      <Input
        aria-label="任务负责人"
        wrapperClassName="md:col-span-2"
        placeholder="负责人（可选）"
        disabled={submitting}
        value={assignee}
        onChange={(e) => setAssignee(e.target.value)}
      />
      <Input
        aria-label="任务独占路径锁"
        wrapperClassName="md:col-span-3"
        placeholder="独占路径（逗号分隔）"
        disabled={submitting}
        value={paths}
        onChange={(e) => setPaths(e.target.value)}
      />
      <Button
        variant="primary"
        size="sm"
        loading={submitting}
        disabled={submitting}
        icon={<Plus size={13} aria-hidden="true" />}
        className="md:col-span-2"
        onClick={() => void submit()}
      >
        添加
      </Button>
    </div>
  );
}
