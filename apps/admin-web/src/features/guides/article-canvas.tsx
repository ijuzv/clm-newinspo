import { useState } from 'react';
import {
  GuideContentRenderer,
  type GuideBlockConfig,
  type GuideBlockType,
  type GuideFile,
} from '@clm/guide-content';
import { Button } from '../../components/ui/button.js';
import { Dialog } from '../../components/ui/dialog.js';
import { FileUpload } from '../../components/ui/file-upload.js';
import { Input } from '../../components/ui/input.js';
import { Select } from '../../components/ui/select.js';
import { TextArea } from '../../components/ui/textarea.js';
import type { UploadedFileMeta } from '../../components/ui/upload-api.js';
import type { GuideBlockDraft } from './api.js';
import { Bars3Icon, ChevronDownIcon, EyeIcon } from '@heroicons/react/24/outline';
import { RichTextEditor } from '../../components/rich-text-editor/RichTextEditor.js';

const PALETTE: { type: GuideBlockType; label: string }[] = [
  { type: 'richtext', label: 'Rich text' },
  { type: 'image', label: 'Image' },
  { type: 'video', label: 'Video' },
  { type: 'file', label: 'File' },
  { type: 'separator', label: 'Separator' },
  { type: 'callout', label: 'Callout' },
];

function freshBlock(type: GuideBlockType, sortOrder: number): GuideBlockDraft {
  const config: GuideBlockConfig = { width: 'full', align: 'left', spacing: 'md' };
  if (type === 'callout') config.tone = 'info';
  if (type === 'separator') config.style = 'line';
  if (type === 'video') config.source = 'file';
  if (type === 'file') config.files = [];
  return {
    id: crypto.randomUUID(),
    blockType: type,
    sortOrder,
    body: type === 'richtext' || type === 'callout' ? '<p></p>' : null,
    config,
  };
}

function toFile(meta: UploadedFileMeta & { url?: string | null }, label?: string): GuideFile {
  return {
    fileKey: meta.fileKey,
    originalFileName: meta.originalFileName,
    contentType: meta.contentType,
    sizeBytes: meta.sizeBytes,
    label,
    url: meta.previewUrl ?? meta.url,
  };
}

export function ArticleCanvas({
  blocks,
  onChange,
  header,
}: {
  blocks: GuideBlockDraft[];
  onChange: (blocks: GuideBlockDraft[]) => void;
  header?: React.ReactNode;
}) {
  const [openId, setOpenId] = useState<string | null>(blocks[0]?.id ?? null);
  const [showPreview, setShowPreview] = useState(false);
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);

  function update(id: string, patch: Partial<GuideBlockDraft>) {
    onChange(blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)));
  }

  function updateConfig(id: string, patch: GuideBlockConfig) {
    onChange(
      blocks.map((block) =>
        block.id === id ? { ...block, config: { ...block.config, ...patch } } : block,
      ),
    );
  }

  function remove(id: string) {
    onChange(
      blocks
        .filter((item) => item.id !== id)
        .map((item, order) => ({ ...item, sortOrder: order })),
    );
    setOpenId(null);
  }

  function onDragStart(event: React.DragEvent, id: string) {
    event.dataTransfer.setData('text/plain', id);
  }

  function onDrop(event: React.DragEvent, targetId: string) {
    event.preventDefault();
    const sourceId = event.dataTransfer.getData('text/plain');
    if (!sourceId || sourceId === targetId) return;
    const copy = [...blocks];
    const from = copy.findIndex((block) => block.id === sourceId);
    const to = copy.findIndex((block) => block.id === targetId);
    if (from < 0 || to < 0) return;
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    onChange(copy.map((block, order) => ({ ...block, sortOrder: order })));
  }

  const preview = (
    <aside className="guide-preview-pane" aria-label="Article preview">
      <div className="guide-preview-head">
        <p className="guide-preview-label">Preview</p>
        <button
          type="button"
          className="guide-icon-btn"
          aria-label="Open full preview"
          title="Full preview"
          onClick={() => setFullPreviewOpen(true)}
        >
          <EyeIcon />
        </button>
      </div>
      <div className="guide-preview-sheet">
        <GuideContentRenderer blocks={blocks} />
      </div>
    </aside>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 lg:hidden">
        <Button variant={showPreview ? 'secondary' : 'primary'} onPress={() => setShowPreview(false)}>
          Builder
        </Button>
        <Button variant={showPreview ? 'primary' : 'secondary'} onPress={() => setShowPreview(true)}>
          Preview
        </Button>
      </div>
      <div className="guide-canvas-grid">
        <div className={showPreview ? 'hidden lg:flex lg:flex-col lg:gap-3' : 'flex flex-col gap-3'}>
          {header}
          <div className="flex flex-wrap gap-2" role="list" aria-label="Add a block">
            {PALETTE.map((item) => (
              <Button
                key={item.type}
                variant="outline"
                onPress={() => {
                  const block = freshBlock(item.type, blocks.length);
                  onChange([...blocks, block]);
                  setOpenId(block.id);
                }}
              >
                {item.label}
              </Button>
            ))}
          </div>
          {blocks.length === 0 ? (
            <p className="rounded-lg border border-dashed border-black/15 p-6 text-sm text-black/60">
              Add a block to start this article.
            </p>
          ) : (
            <ol className="flex flex-col gap-2">
              {blocks.map((block, index) => {
                const open = openId === block.id;
                return (
                  <li
                    key={block.id}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => onDrop(event, block.id)}
                    className={`rounded-lg border bg-white ${open ? 'border-black/40 shadow-sm' : 'border-black/10'}`}
                  >
                    <div
                      draggable
                      onDragStart={(event) => onDragStart(event, block.id)}
                      className="flex items-center gap-2 px-2 py-2"
                    >
                      <Bars3Icon
                        className="h-4 w-4 shrink-0 cursor-grab text-black/40"
                        aria-label="Drag to reorder"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {PALETTE.find((item) => item.type === block.blockType)?.label ?? block.blockType}
                        <span className="sr-only"> block {index + 1}</span>
                      </span>
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-label={open ? 'Collapse block settings' : 'Expand block settings'}
                        className="rounded-md p-1 text-black/60 hover:bg-black/5 hover:text-black"
                        onClick={() => setOpenId(open ? null : block.id)}
                      >
                        <ChevronDownIcon
                          className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`}
                        />
                      </button>
                    </div>
                    {open ? (
                      <div className="border-t border-black/10 p-3">
                        <BlockSettings
                          block={block}
                          onBody={(body) => update(block.id, { body })}
                          onConfig={(patch) => updateConfig(block.id, patch)}
                          onRemove={() => remove(block.id)}
                        />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        <div className={showPreview ? 'block' : 'hidden lg:block'}>{preview}</div>
      </div>
      <Dialog
        open={fullPreviewOpen}
        onOpenChange={setFullPreviewOpen}
        title="Article preview"
        size="cover"
        placement="center"
        dialogClassName="guide-preview-dialog"
        hideConfirm
        hideFooter={false}
        cancelLabel="Close"
      >
        <div className="guide-preview-full-sheet">
          <GuideContentRenderer blocks={blocks} />
        </div>
      </Dialog>
    </div>
  );
}

function BlockSettings({
  block,
  onBody,
  onConfig,
  onRemove,
}: {
  block: GuideBlockDraft;
  onBody: (body: string) => void;
  onConfig: (patch: GuideBlockConfig) => void;
  onRemove: () => void;
}) {
  const config = block.config;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Select
          label="Width"
          value={config.width ?? 'full'}
          onChange={(width) => onConfig({ width: width as GuideBlockConfig['width'] })}
          options={[
            { id: 'full', label: 'Full' },
            { id: 'half', label: 'Half' },
          ]}
        />
        <Select
          label="Align"
          value={config.align ?? 'left'}
          onChange={(align) => onConfig({ align: align as GuideBlockConfig['align'] })}
          options={[
            { id: 'left', label: 'Left' },
            { id: 'center', label: 'Center' },
            { id: 'right', label: 'Right' },
          ]}
        />
        <Select
          label="Spacing"
          value={config.spacing ?? 'md'}
          onChange={(spacing) => onConfig({ spacing: spacing as GuideBlockConfig['spacing'] })}
          options={[
            { id: 'sm', label: 'Tight' },
            { id: 'md', label: 'Normal' },
            { id: 'lg', label: 'Loose' },
          ]}
        />
      </div>
      {block.blockType === 'richtext' || block.blockType === 'callout' ? (
        <RichTextEditor
          key={block.id}
          value={block.body ?? ''}
          onChange={onBody}
          placeholder={block.blockType === 'callout' ? 'Callout text' : 'Write something'}
        />
      ) : null}
      {block.blockType === 'callout' ? (
        <Select
          label="Tone"
          value={config.tone ?? 'info'}
          onChange={(tone) => onConfig({ tone: tone as GuideBlockConfig['tone'] })}
          options={[
            { id: 'info', label: 'Info' },
            { id: 'tip', label: 'Tip' },
            { id: 'warning', label: 'Warning' },
          ]}
        />
      ) : null}
      {block.blockType === 'separator' ? (
        <Select
          label="Style"
          value={config.style ?? 'line'}
          onChange={(style) => onConfig({ style: style as GuideBlockConfig['style'] })}
          options={[
            { id: 'line', label: 'Line' },
            { id: 'space', label: 'Space' },
            { id: 'both', label: 'Line and space' },
          ]}
        />
      ) : null}
      {block.blockType === 'image' ? (
        <>
          <FileUpload
            label="Image"
            presignPath="/guides/presign-upload"
            purpose="document"
            accept="image/png,image/jpeg,image/webp,image/gif"
            maxFiles={1}
            value={config.file ? [config.file as UploadedFileMeta] : []}
            onChange={(files) => onConfig({ file: files[0] ? toFile(files[0]) : undefined })}
          />
          <Input label="Alt text" value={config.alt ?? ''} onChange={(alt) => onConfig({ alt })} required />
          <Input label="Caption" value={config.caption ?? ''} onChange={(caption) => onConfig({ caption })} />
          <Input label="Link" value={config.href ?? ''} onChange={(href) => onConfig({ href })} />
          <TextArea
            label="Description"
            rows={3}
            value={config.description ?? ''}
            onChange={(description) => onConfig({ description })}
            placeholder="If this image is a flowchart, paste the Mermaid code here. Otherwise, describe the image."
          />
        </>
      ) : null}
      {block.blockType === 'video' ? (
        <>
          <Select
            label="Source"
            value={config.source ?? 'file'}
            onChange={(source) => onConfig({ source: source as GuideBlockConfig['source'] })}
            options={[
              { id: 'file', label: 'Upload' },
              { id: 'url', label: 'YouTube or Vimeo' },
            ]}
          />
          {config.source === 'url' ? (
            <Input label="URL" value={config.url ?? ''} onChange={(url) => onConfig({ url })} />
          ) : (
            <FileUpload
              label="Video"
              presignPath="/guides/presign-upload"
              accept="video/mp4,video/webm"
              maxFiles={1}
              maxSizeMb={100}
              value={config.file ? [config.file as UploadedFileMeta] : []}
              onChange={(files) => onConfig({ file: files[0] ? toFile(files[0]) : undefined })}
            />
          )}
          <Input label="Caption" value={config.caption ?? ''} onChange={(caption) => onConfig({ caption })} />
        </>
      ) : null}
      {block.blockType === 'file' ? (
        <>
          <FileUpload
            label="Files"
            presignPath="/guides/presign-upload"
            multiple
            maxFiles={8}
            maxSizeMb={25}
            value={(config.files ?? []) as UploadedFileMeta[]}
            onChange={(files) => {
              const labels = new Map((config.files ?? []).map((file) => [file.fileKey, file.label]));
              onConfig({
                files: files.map((file) =>
                  toFile(file, labels.get(file.fileKey) || file.originalFileName),
                ),
              });
            }}
          />
          {(config.files ?? []).map((file, index) => (
            <Input
              key={file.fileKey}
              label={`Label for ${file.originalFileName}`}
              value={file.label ?? ''}
              onChange={(label) => {
                const files = [...(config.files ?? [])];
                files[index] = { ...file, label };
                onConfig({ files });
              }}
            />
          ))}
        </>
      ) : null}
      <Button variant="danger" onPress={onRemove}>
        Remove block
      </Button>
    </div>
  );
}
