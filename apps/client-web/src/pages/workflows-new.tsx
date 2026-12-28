import { useSearch } from '@tanstack/react-router';
import { WorkflowBuilder } from '../components/workflow-builder/WorkflowBuilder.js';

export function WorkflowsNewPage() {
  const search = useSearch({ strict: false });
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <WorkflowBuilder initialFormId={search.formId} />
    </div>
  );
}
