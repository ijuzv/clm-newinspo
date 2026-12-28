import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@heroui/react';
import {
  Bars3Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { Button } from '../../../components/ui/button.js';
import { Dialog } from '../../../components/ui/dialog.js';
import { Input } from '../../../components/ui/input.js';
import { ErrorPage } from '../../../components/ui/index.js';
import { TextArea } from '../../../components/ui/textarea.js';
import { getErrorMessage } from '../../../lib/api.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';
import { BackLink, Page } from '../../tenant-management/components/ui.js';
import { Select } from '../../../components/ui/select.js';
import {
  createGuide,
  deleteGuide,
  getGuide,
  listRelatedModules,
  publishGuide,
  unpublishGuide,
  updateGuide,
  type GuideArticleDraft,
  type GuideWrite,
} from '../api.js';
import { ArticleCanvas } from '../article-canvas.js';
import { reorderById } from '../reorder-by-id.js';

function blankArticle(): GuideArticleDraft {
  return {
    id: crypto.randomUUID(),
    title: 'Untitled article',
    summary: '',
    moduleCode: null,
    sortOrder: 0,
    blocks: [],
  };
}

export function GuideBuilderPage({ guideId }: { guideId?: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const existing = useQuery({
    queryKey: ['guide', guideId],
    queryFn: () => {
      if (!guideId) throw new Error('Missing guide');
      return getGuide(guideId);
    },
    enabled: Boolean(guideId),
  });
  const modules = useQuery({
    queryKey: ['guide-related-modules'],
    queryFn: listRelatedModules,
  });

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [articles, setArticles] = useState<GuideArticleDraft[]>([blankArticle()]);
  const [articleId, setArticleId] = useState<string | null>(null);
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [articlesOpen, setArticlesOpen] = useState(true);
  const [hydrated, setHydrated] = useState(!guideId);

  useEffect(() => {
    if (!existing.data || hydrated) return;
    setTitle(existing.data.title);
    setDescription(existing.data.description ?? '');
    const next =
      existing.data.articles.length > 0
        ? existing.data.articles.map((article) => ({
            ...article,
            moduleCode: article.moduleCode ?? null,
            summary: article.summary ?? '',
          }))
        : [blankArticle()];
    setArticles(next);
    setArticleId(next[0]?.id ?? null);
    setStatus(existing.data.status);
    setHydrated(true);
  }, [existing.data, hydrated]);

  useEffect(() => {
    if (!articleId && articles[0]) setArticleId(articles[0].id);
  }, [articleId, articles]);

  const selected = articles.find((article) => article.id === articleId) ?? articles[0];

  function payload(): GuideWrite {
    return {
      title,
      description: description.trim() || null,
      articles: articles.map((article, index) => ({ ...article, sortOrder: index })),
    };
  }

  async function saveDraft() {
    if (!title.trim()) throw new Error('Title is required.');
    return guideId ? updateGuide(guideId, payload()) : createGuide(payload());
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['guides'] });
    if (guideId) await queryClient.invalidateQueries({ queryKey: ['guide', guideId] });
  }

  const onError = (err: unknown) => toastError(getErrorMessage(err));

  const save = useMutation({
    mutationFn: saveDraft,
    onSuccess: async (saved) => {
      setStatus(saved.status);
      await refresh();
      toastSuccess(guideId ? 'Collection saved.' : 'Collection created.');
      if (!guideId) await navigate({ to: '/guides/$id', params: { id: saved.id }, replace: true });
    },
    onError,
  });

  const publish = useMutation({
    mutationFn: async () => {
      const missing = articles.filter((article) => !article.moduleCode?.trim());
      if (missing.length > 0) {
        throw new Error('Each article needs a related module before publish.');
      }
      return publishGuide((await saveDraft()).id);
    },
    onSuccess: async () => {
      await refresh();
      toastSuccess('Collection published. Sync it to tenants from the Guides list.');
      await navigate({ to: '/guides' });
    },
    onError,
  });

  const unpublish = useMutation({
    mutationFn: () => {
      if (!guideId) throw new Error('Missing guide');
      return unpublishGuide(guideId);
    },
    onSuccess: async () => {
      await refresh();
      toastSuccess('Collection moved to draft. Sync tenants to remove it.');
      await navigate({ to: '/guides' });
    },
    onError,
  });

  const remove = useMutation({
    mutationFn: () => {
      if (!guideId) throw new Error('Missing guide');
      return deleteGuide(guideId);
    },
    onSuccess: async () => {
      setConfirmDelete(false);
      await queryClient.invalidateQueries({ queryKey: ['guides'] });
      queryClient.removeQueries({ queryKey: ['guide', guideId] });
      toastSuccess('Collection deleted.');
      await navigate({ to: '/guides', replace: true });
    },
    onError,
  });

  const busy = save.isPending || publish.isPending || unpublish.isPending || remove.isPending;

  if (guideId && existing.isLoading) {
    return (
      <Page>
        <div className="flex justify-center py-16">
          <Spinner size="sm" />
        </div>
      </Page>
    );
  }
  if (guideId && existing.isError) {
    return (
      <Page>
        <ErrorPage compact error={existing.error} onRetry={() => void existing.refetch()} />
      </Page>
    );
  }

  function addArticle() {
    const article = blankArticle();
    article.sortOrder = articles.length;
    setArticles([...articles, article]);
    setArticleId(article.id);
    setArticlesOpen(true);
  }

  function deleteArticle(id: string) {
    if (articles.length < 2) return;
    const next = articles.filter((article) => article.id !== id);
    setArticles(next);
    if (selected?.id === id) setArticleId(next[0]?.id ?? null);
  }

  return (
    <Page className="guide-builder-page">
      <header className="guide-builder-header">
        <BackLink to="/guides" label="Guides" />
        <h1>{title.trim() || 'New collection'}</h1>
        <span className="guide-builder-status">{status === 'published' ? 'Published' : 'Draft'}</span>
        <div className="guide-builder-actions">
          <Button
            variant="secondary"
            onPress={() => save.mutate()}
            isPending={save.isPending}
            isDisabled={busy}
          >
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
          {status === 'published' ? (
            <Button
              variant="outline"
              onPress={() => unpublish.mutate()}
              isPending={unpublish.isPending}
              isDisabled={!guideId || busy}
            >
              {unpublish.isPending ? 'Unpublishing…' : 'Unpublish'}
            </Button>
          ) : (
            <Button onPress={() => publish.mutate()} isPending={publish.isPending} isDisabled={busy}>
              {publish.isPending ? 'Publishing…' : 'Publish'}
            </Button>
          )}
          {guideId ? (
            <Button variant="danger" onPress={() => setConfirmDelete(true)} isDisabled={busy}>
              Delete
            </Button>
          ) : null}
        </div>
      </header>
      <div className="guide-collection-fields">
        <Input label="Title" value={title} onChange={setTitle} required />
        <Input label="Description" value={description} onChange={setDescription} />
      </div>
      <div className="guide-workspace">
        <aside className={`guide-article-nav${articlesOpen ? '' : ' is-closed'}`}>
          <div className="guide-article-nav-panel" inert={!articlesOpen}>
            <div className="guide-article-nav-head">
              <h2>Articles</h2>
              <button type="button" className="guide-icon-btn" aria-label="Add article" onClick={addArticle}>
                <PlusIcon />
              </button>
            </div>
            <ul>
              {articles.map((article) => (
                <li
                  key={article.id}
                  className={article.id === selected?.id ? 'is-active' : undefined}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const sourceId = event.dataTransfer.getData('text/plain');
                    const next = reorderById(articles, sourceId, article.id);
                    if (next) setArticles(next);
                  }}
                >
                  <span
                    className="guide-article-drag"
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/plain', article.id);
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                    aria-label={`Drag to reorder ${article.title || 'article'}`}
                  >
                    <Bars3Icon />
                  </span>
                  <button type="button" className="guide-article-name" onClick={() => setArticleId(article.id)}>
                    {article.title || 'Untitled article'}
                  </button>
                  <button
                    type="button"
                    className="guide-icon-btn"
                    aria-label={`Delete ${article.title || 'article'}`}
                    disabled={articles.length < 2}
                    onClick={() => deleteArticle(article.id)}
                  >
                    <TrashIcon />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            className="guide-article-toggle"
            aria-expanded={articlesOpen}
            aria-label={articlesOpen ? 'Close articles' : 'Open articles'}
            onClick={() => setArticlesOpen((open) => !open)}
          >
            {articlesOpen ? <ChevronLeftIcon /> : <ChevronRightIcon />}
          </button>
        </aside>
        {selected ? (
          <div className="guide-workspace-main">
            <ArticleCanvas
              blocks={selected.blocks}
              onChange={(blocks) =>
                setArticles(
                  articles.map((article) =>
                    article.id === selected.id ? { ...article, blocks } : article,
                  ),
                )
              }
              header={
                <div className="guide-article-meta">
                  <div className="guide-article-title-row">
                    <Input
                      label="Article title"
                      value={selected.title}
                      onChange={(next) =>
                        setArticles(
                          articles.map((article) =>
                            article.id === selected.id ? { ...article, title: next } : article,
                          ),
                        )
                      }
                    />
                    <Select
                      label="Related module"
                      placeholder="Select module…"
                      placement="bottom end"
                      value={selected.moduleCode ?? ''}
                      onChange={(code) => {
                        setArticles(
                          articles.map((article) =>
                            article.id === selected.id
                              ? { ...article, moduleCode: code || null }
                              : article,
                          ),
                        );
                      }}
                      options={[...(modules.data?.items ?? [])]
                        .map((item) => ({ id: item.code, label: item.name }))
                        .sort((a, b) => {
                          if (a.id === 'others') return 1;
                          if (b.id === 'others') return -1;
                          return a.label.localeCompare(b.label, undefined, {
                            sensitivity: 'base',
                          });
                        })}
                    />
                  </div>
                  <TextArea
                    label="Summary"
                    rows={2}
                    value={selected.summary}
                    onChange={(next) =>
                      setArticles(
                        articles.map((article) =>
                          article.id === selected.id ? { ...article, summary: next } : article,
                        ),
                      )
                    }
                  />
                </div>
              }
            />
          </div>
        ) : null}
      </div>
      <Dialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this collection?"
        description="It stays out of the next sync and is removed from tenants when you sync."
        confirmLabel="Delete"
        confirmTone="danger"
        confirming={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </Page>
  );
}
