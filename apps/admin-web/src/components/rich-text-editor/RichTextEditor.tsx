import { useCallback, useEffect, useMemo, useRef } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { cn } from './cn.js';
import { RichTextToolbar } from './RichTextToolbar.js';
import { createRichTextExtensions } from './editor-extensions.js';
import {
  RICH_TEXT_EDITOR_CONTENT_CLASS,
  RICH_TEXT_SHELL_CLASS,
  RICH_TEXT_SHELL_DISABLED_CLASS,
  RICH_TEXT_SHELL_INTERACTIVE_CLASS,
} from './editor-content-classes.js';

interface Props {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
  maxHeight?: number | string;
}

export function RichTextEditor({
  value,
  onChange,
  disabled,
  placeholder,
  maxHeight = 360,
}: Props) {
  const placeholderRef = useRef(placeholder ?? '');
  placeholderRef.current = placeholder ?? '';
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const extensions = useMemo(
    () => createRichTextExtensions(() => placeholderRef.current),
    [],
  );

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions,
      content: value || '',
      editable: !disabled,
      onUpdate: ({ editor: ed }) => {
        onChangeRef.current(ed.isEmpty ? '' : ed.getHTML());
      },
      editorProps: { attributes: { class: RICH_TEXT_EDITOR_CONTENT_CLASS } },
    },
    [extensions],
  );

  const active = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      if (!ed) return null;
      return {
        bold: ed.isActive('bold'),
        italic: ed.isActive('italic'),
        underline: ed.isActive('underline'),
        strike: ed.isActive('strike'),
        h1: ed.isActive('heading', { level: 1 }),
        h2: ed.isActive('heading', { level: 2 }),
        h3: ed.isActive('heading', { level: 3 }),
        paragraph: ed.isActive('paragraph'),
        bulletList: ed.isActive('bulletList'),
        orderedList: ed.isActive('orderedList'),
        alignLeft:
          ed.isActive({ textAlign: 'left' }) ||
          (!ed.isActive({ textAlign: 'center' }) && !ed.isActive({ textAlign: 'right' })),
        alignCenter: ed.isActive({ textAlign: 'center' }),
        alignRight: ed.isActive({ textAlign: 'right' }),
        link: ed.isActive('link'),
        highlight: ed.isActive('highlight'),
        textColor: (ed.getAttributes('textStyle').color as string | undefined) ?? null,
      };
    },
  });

  useEffect(() => {
    if (!editor) return;
    const next = value || '';
    if (editor.getHTML() === next || (editor.isEmpty && !next)) return;
    editor.commands.setContent(next, { emitUpdate: false });
  }, [value, editor]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  const insertLink = useCallback(() => {
    if (!editor || disabled) return;
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Enter URL (include https://)', prev ?? 'https://');
    if (url === null) return;
    const trimmed = url.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      return;
    }
    const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    if (editor.state.selection.empty && !prev) {
      editor.chain().focus().insertContent(`<a href="${href}">${href}</a>`).run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
  }, [editor, disabled]);

  if (!editor) return null;

  return (
    <div
      className={cn(
        RICH_TEXT_SHELL_CLASS,
        disabled ? RICH_TEXT_SHELL_DISABLED_CLASS : RICH_TEXT_SHELL_INTERACTIVE_CLASS,
      )}
      style={{ maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight }}
    >
      <RichTextToolbar
        editor={editor}
        disabled={disabled}
        active={active}
        onInsertLink={insertLink}
      />
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden rounded-b-lg">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
