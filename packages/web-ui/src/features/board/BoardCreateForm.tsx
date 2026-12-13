import type { ProjectConfig } from '@wmc/shared';
import { useEffect, useState } from 'react';
import { Button, Input, Select } from '../../components/ui';
import type { CreateBoardInput } from './useBoardActions';

export interface BoardCreateFormProps {
  readonly open: boolean;
  readonly projects: readonly ProjectConfig[];
  readonly submitting: boolean;
  readonly onClose: () => void;
  readonly onSubmit: (input: CreateBoardInput) => Promise<boolean>;
}

/** 新建看板表单；关闭时仍保持挂载，未提交的输入不会丢。 */
export function BoardCreateForm({
  open,
  projects,
  submitting,
  onClose,
  onSubmit,
}: BoardCreateFormProps) {
  const [project, setProject] = useState('');
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState('');
  const [threads, setThreads] = useState('core,ui,review');

  useEffect(() => {
    if (project === '' && projects.length > 0 && projects[0]) {
      setProject(projects[0].alias);
    }
  }, [project, projects]);

  if (!open) return null;

  const submit = async () => {
    const ok = await onSubmit({ project, title, goal, threads });
    if (ok) {
      setTitle('');
      setGoal('');
      onClose();
    }
  };

  return (
    <section className="wmc-card flex flex-col gap-3 p-4">
      <div className="text-[13px] font-semibold text-[var(--text-primary)]">新建看板</div>
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-4">
        <Select
          ariaLabel="选择目标项目"
          value={project}
          disabled={submitting}
          onChange={setProject}
          options={projects.map((p) => ({ value: p.alias, label: p.alias }))}
        />
        <Input
          aria-label="看板标题"
          placeholder="看板标题（如 v0.2 并行重构）"
          disabled={submitting}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Input
          aria-label="工作线程列表"
          placeholder="线程列表（逗号分隔，如 core,ui,review）"
          disabled={submitting}
          value={threads}
          onChange={(e) => setThreads(e.target.value)}
        />
        <Input
          aria-label="协作目标摘要"
          placeholder="协作目标摘要（可选）"
          disabled={submitting}
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={submitting} onClick={onClose}>
          取消
        </Button>
        <Button
          variant="primary"
          size="sm"
          loading={submitting}
          disabled={submitting}
          onClick={() => void submit()}
        >
          创建看板
        </Button>
      </div>
    </section>
  );
}
