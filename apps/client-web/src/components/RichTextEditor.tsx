import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { cn } from '../features/form-builder/lib/utils.js';
import { isRichTextEmpty } from '../features/form-builder/lib/rich-text-empty.js';
import { RichTextToolbar } from './rich-text-editor/RichTextToolbar.js';
import { createRichTextExtensions } from './rich-text-editor/editor-extensions.js';
import {
  RICH_TEXT_EDITOR_CONTENT_CLASS,
  RICH_TEXT_SHELL_CLASS,
  RICH_TEXT_SHELL_DISABLED_CLASS,
  RICH_TEXT_SHELL_INTERACTIVE_CLASS,
} from './rich-text-editor/editor-content-classes.js';

export type RichTextEditorHandle = {
  insertText: (text: string) => void;
  focus: () => void;
};

interface Props {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
  showToolbar?: boolean;
  fillHeight?: boolean;
  maxHeight?: number | string;
}

export const RichTextEditor = forwardRef<RichTextEditorHandle, Props>(
  function RichTextEditor(
    {
      value,
      onChange,
      disabled,
      placeholder,
      showToolbar = true,
      fillHeight = false,
      maxHeight = 220,
    },
    ref,
  ) {
    const resolvedMaxHeight =
      typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight;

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
        editorProps: {
          attributes: {
            class: RICH_TEXT_EDITOR_CONTENT_CLASS,
            'aria-disabled': disabled ? 'true' : 'false',
          },
        },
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
            (!ed.isActive({ textAlign: 'center' }) &&
              !ed.isActive({ textAlign: 'right' })),
          alignCenter: ed.isActive({ textAlign: 'center' }),
          alignRight: ed.isActive({ textAlign: 'right' }),
          link: ed.isActive('link'),
          highlight: ed.isActive('highlight'),
          textColor:
            (ed.getAttributes('textStyle').color as string | undefined) ?? null,
        };
      },
    });

    useEffect(() => {
      if (!editor) return;
      const current = editor.getHTML();
      const next = value || '';
      if (current === next) return;
      if (editor.isEmpty && isRichTextEmpty(next)) return;
      editor.commands.setContent(next, { emitUpdate: false });
    }, [value, editor]);

    useEffect(() => {
      editor?.setEditable(!disabled);
    }, [disabled, editor]);

    useImperativeHandle(
      ref,
      () => ({
        insertText: (text: string) => {
          if (!editor || disabled) return;
          editor.chain().focus().insertContent(text).run();
        },
        focus: () => {
          editor?.chain().focus().run();
        },
      }),
      [editor, disabled],
    );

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
      const { empty } = editor.state.selection;
      if (empty && !prev) {
        editor
          .chain()
          .focus()
          .insertContent(`<a href="${href}">${href}</a>`)
          .run();
        return;
      }
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    }, [editor, disabled]);

    if (!editor) return null;

    return (
      <div
        className={cn(
          RICH_TEXT_SHELL_CLASS,
          disabled
            ? RICH_TEXT_SHELL_DISABLED_CLASS
            : RICH_TEXT_SHELL_INTERACTIVE_CLASS,
          fillHeight ? 'h-full max-h-full min-h-0' : undefined,
        )}
        style={!fillHeight ? { maxHeight: resolvedMaxHeight } : undefined}
      >
        {showToolbar ? (
          <RichTextToolbar
            editor={editor}
            disabled={disabled}
            active={active}
            onInsertLink={insertLink}
          />
        ) : null}

        <div
          className={cn(
            'min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden rounded-b-lg',
            disabled ? 'bg-brand-hover' : 'bg-transparent',
            disabled &&
              '[&_.ProseMirror]:cursor-not-allowed [&_.ProseMirror]:text-brand-ink/45',
          )}
        >
          <EditorContent editor={editor} />
        </div>
      </div>
    );
  },
);
