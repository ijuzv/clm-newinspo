import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import { BookOpenIcon } from '@heroicons/react/24/outline';
import {
  Button,
  ErrorPage,
  Input,
  Select,
  ViewSwitcher,
} from '../../../components/ui/index.js';
import { useListViewMode } from '../../tenant-management/components/list-view-mode.js';
import { EmptyPanel, Page, PageHeader } from '../../tenant-management/components/ui.js';
import { listGuides } from '../api.js';
import { GuideListCollection } from '../components/guide-list-collection.js';
import { SyncGuidesDialog } from '../sync-guides-dialog.js';

export function GuidesListPage() {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useListViewMode();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [submittedQ, setSubmittedQ] = useState('');
  const [syncOpen, setSyncOpen] = useState(false);

  const list = useQuery({
    queryKey: ['guides', submittedQ, status],
    queryFn: () =>
      listGuides({ q: submittedQ, status: status === 'all' ? '' : status }),
  });

  const pendingTenants = list.data?.sync.pendingTenants ?? 0;
  const newCollection = () => void navigate({ to: '/guides/new' });

  return (
    <Page>
      <PageHeader
        icon={BookOpenIcon}
        eyebrow="Guide Management"
        title="Guides"
        description="Write a collection once, then sync the published ones to each tenant."
        actions={
          <div className="flex flex-wrap gap-2">
            {pendingTenants > 0 ? (
              <Button variant="secondary" onPress={() => setSyncOpen(true)}>
                Sync guides
              </Button>
            ) : null}
            <Button onPress={newCollection}>New collection</Button>
          </div>
        }
      />
      {pendingTenants > 0 ? (
        <div className="guide-banner" role="status">
          <p>
            Guides have changed. {pendingTenants} {pendingTenants === 1 ? 'tenant needs' : 'tenants need'} a
            sync.
          </p>
        </div>
      ) : null}
      <SyncGuidesDialog open={syncOpen} onOpenChange={setSyncOpen} />

      <div className="ui-toolbar">
        <div className="ui-toolbar-start">
          <Input
            aria-label="Search guides"
            placeholder="Search guides…"
            value={q}
            onChange={setQ}
            searchAction={{ label: 'Search', onPress: () => setSubmittedQ(q.trim()) }}
          />
        </div>
        <div className="ui-toolbar-end">
          <Select
            filter
            aria-label="Status filter"
            value={status}
            onChange={setStatus}
            options={[
              { id: 'all', label: 'All statuses' },
              { id: 'draft', label: 'Draft' },
              { id: 'published', label: 'Published' },
            ]}
          />
          <ViewSwitcher value={viewMode} onChange={setViewMode} />
        </div>
      </div>

      {list.isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      ) : list.isError ? (
        <ErrorPage compact error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.data?.items.length ? (
        <EmptyPanel
          title="No guide collections yet."
          description={submittedQ || status !== 'all' ? 'Try a different search or status.' : 'Create a collection to get started.'}
          action={
            <Button size="sm" onPress={newCollection}>
              New collection
            </Button>
          }
        />
      ) : (
        <GuideListCollection items={list.data.items} mode={viewMode} />
      )}
    </Page>
  );
}
