import { useCallback, useEffect, useRef } from 'react';
import {
  Bold,
  Eraser,
  Italic,
  Link2,
  List,
  Underline,
  Unlink,
} from '../features/form-builder/components/icons.js';
import { Button } from '../features/form-builder/ui/button.js';
import { Separator } from '../features/form-builder/ui/separator.js';
import { cn } from '../features/form-builder/lib/utils.js';

interface BannerTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}

export function BannerTextEditor({
  value,
  onChange,
  disabled,
  placeholder = 'Banner message…',
  className,
}: BannerTextEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const savedRange = useRef<Range | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const next = toEditorHtml(value);
    if (ref.current.innerHTML !== next) {
      ref.current.innerHTML = next;
    }
  }, [value]);

  const sync = useCallback(() => {
    if (!ref.current) return;
    const html = ref.current.innerHTML.trim();
    onChange(fromEditorHtml(html));
  }, [onChange]);

  const saveSelection = useCallback(() => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0)
      savedRange.current = sel.getRangeAt(0).cloneRange();
  }, []);

  const restoreSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || !savedRange.current) return;
    sel.removeAllRanges();
    sel.addRange(savedRange.current);
  }, []);

  const run = useCallback(
    (fn: () => void) => {
      if (disabled) return;
      ref.current?.focus();
      restoreSelection();
      fn();
      sync();
      saveSelection();
    },
    [disabled, restoreSelection, saveSelection, sync],
  );

  const exec = useCallback(
    (cmd: string, arg?: string) => {
      run(() => document.execCommand(cmd, false, arg));
    },
    [run],
  );

  const insertLink = useCallback(() => {
    const url = window.prompt('Enter URL (include https://)');
    if (!url) return;
    exec('createLink', url.startsWith('http') ? url : `https://${url}`);
  }, [exec]);

  const toolbarBtn = (
    icon: React.ReactNode,
    label: string,
    onAction: () => void,
  ) => (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className="h-7 w-7 shrink-0"
      title={label}
      disabled={disabled}
      onMouseDown={(e) => {
        e.preventDefault();
        saveSelection();
        onAction();
      }}
    >
      {icon}
    </Button>
  );

  return (
    <div
      className={cn(
        'overflow-hidden rounded-md border border-input bg-background',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/30 p-1">
        {toolbarBtn(<Bold className="h-3.5 w-3.5" />, 'Bold', () =>
          exec('bold'),
        )}
        {toolbarBtn(<Italic className="h-3.5 w-3.5" />, 'Italic', () =>
          exec('italic'),
        )}
        {toolbarBtn(<Underline className="h-3.5 w-3.5" />, 'Underline', () =>
          exec('underline'),
        )}
        <Separator className="mx-0.5 h-5" />
        {toolbarBtn(<List className="h-3.5 w-3.5" />, 'Bullet list', () =>
          exec('insertUnorderedList'),
        )}
        <Separator className="mx-0.5 h-5" />
        {toolbarBtn(
          <Link2 className="h-3.5 w-3.5" />,
          'Insert link',
          insertLink,
        )}
        {toolbarBtn(<Unlink className="h-3.5 w-3.5" />, 'Remove link', () =>
          exec('unlink'),
        )}
        {toolbarBtn(
          <Eraser className="h-3.5 w-3.5" />,
          'Clear formatting',
          () => exec('removeFormat'),
        )}
      </div>
      <div
        ref={ref}
        contentEditable={!disabled}
        suppressContentEditableWarning
        onInput={sync}
        onBlur={saveSelection}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        data-placeholder={placeholder}
        className={cn(
          'min-h-[4.5rem] max-h-32 overflow-y-auto px-3 py-2 text-xs outline-none',
          '[&[data-placeholder]:empty:before]:content-[attr(data-placeholder)]',
          '[&[data-placeholder]:empty:before]:text-muted-foreground',
          'prose prose-sm max-w-none dark:prose-invert',
          '[&_a]:text-primary [&_a]:underline',
          '[&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-4',
          '[&_strong]:font-semibold',
        )}
      />
    </div>
  );
}

/** Plain labels become a single paragraph in the editor. */
function toEditorHtml(value: string): string {
  if (!value?.trim()) return '';
  if (looksLikeHtml(value)) return value;
  return value;
}

/** Strip empty wrapper tags; keep plain text as-is for storage. */
function fromEditorHtml(html: string): string {
  if (!html) return '';
  const stripped = html
    .replace(/^<div><br><\/div>$/i, '')
    .replace(/^<p><br><\/p>$/i, '')
    .trim();
  return stripped;
}

function looksLikeHtml(value: string): boolean {
  return /<[a-z][\s\S]*>/i.test(value);
}

export function looksLikeBannerHtml(value: string): boolean {
  return looksLikeHtml(value);
}

/** Render banner label as HTML (plain text is escaped). */
export function bannerContentHtml(value: string): string {
  if (!value?.trim()) return '';
  if (looksLikeHtml(value)) return value;
  return escapeHtml(value);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
