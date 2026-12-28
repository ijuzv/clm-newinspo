import { useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../../features/form-builder/ui/popover.js';
import {
  Bold,
  ChevronDown,
  HighlightColor,
  Italic,
  Link2,
  List,
  ListOrdered,
  Strikethrough,
  TextColor,
  Underline as UnderlineIcon,
  Undo2,
  Redo2,
} from '../../features/form-builder/components/icons.js';
import { RICH_TEXT_TOOLBAR_CLASS } from './editor-content-classes.js';
import {
  MenuRow,
  MenuTrigger,
  ToolbarButton,
  ToolbarDivider,
  ToolbarGroup,
} from './toolbar-ui.js';

function AlignIcon({ mode }: { mode: 'left' | 'center' | 'right' }) {
  const widths =
    mode === 'left'
      ? ['100%', '70%', '90%', '60%']
      : mode === 'center'
        ? ['80%', '100%', '70%', '90%']
        : ['70%', '100%', '80%', '60%'];
  const align =
    mode === 'left'
      ? 'items-start'
      : mode === 'right'
        ? 'items-end'
        : 'items-center';
  return (
    <span className={`flex h-4 w-4 flex-col justify-center gap-[2.5px] ${align}`}>
      {widths.map((w, i) => (
        <span key={i} className="h-px bg-current" style={{ width: w }} />
      ))}
    </span>
  );
}

const HIGHLIGHT_COLORS = [
  { label: 'None', value: '' },
  { label: 'Yellow', value: '#fef08a' },
  { label: 'Green', value: '#bbf7d0' },
  { label: 'Blue', value: '#bfdbfe' },
  { label: 'Pink', value: '#fbcfe8' },
  { label: 'Orange', value: '#fed7aa' },
];

const TEXT_COLORS = [
  { label: 'Default', value: '' },
  { label: 'Navy', value: '#1e3a5f' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Green', value: '#16a34a' },
  { label: 'Red', value: '#dc2626' },
  { label: 'Amber', value: '#d97706' },
];

export type ToolbarActiveState = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  h1: boolean;
  h2: boolean;
  h3: boolean;
  paragraph: boolean;
  bulletList: boolean;
  orderedList: boolean;
  alignLeft: boolean;
  alignCenter: boolean;
  alignRight: boolean;
  link: boolean;
  highlight: boolean;
  textColor: string | null;
};

type Props = {
  editor: Editor;
  disabled?: boolean;
  active: ToolbarActiveState | null;
  onInsertLink: () => void;
};

function ColorSwatches({
  colors,
  kind,
  onPick,
}: {
  colors: { label: string; value: string }[];
  kind: 'text' | 'bg';
  onPick: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {colors.map((c) => (
        <button
          key={c.label}
          type="button"
          title={c.label}
          className={
            kind === 'text' && !c.value
              ? 'flex h-7 w-7 items-center justify-center rounded-md border border-brand-border bg-clm-surface text-[11px] font-bold text-foreground sm:h-6 sm:w-6 dark:border-brand-border'
              : kind === 'bg' && !c.value
                ? 'flex h-7 w-7 items-center justify-center rounded-md border border-brand-border bg-clm-surface bg-[linear-gradient(135deg,transparent_46%,#ef4444_48%,#ef4444_52%,transparent_54%)] sm:h-6 sm:w-6 dark:border-brand-border'
                : 'flex h-7 w-7 items-center justify-center rounded-md border border-brand-border sm:h-6 sm:w-6 dark:border-brand-border'
          }
          style={
            c.value
              ? kind === 'text'
                ? { color: c.value, backgroundColor: `${c.value}14` }
                : { backgroundColor: c.value }
              : undefined
          }
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(c.value);
          }}
        >
          {kind === 'text' ? 'A' : null}
        </button>
      ))}
    </div>
  );
}

export function RichTextToolbar({
  editor,
  disabled,
  active,
  onInsertLink,
}: Props) {
  const [headingOpen, setHeadingOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [textColorOpen, setTextColorOpen] = useState(false);
  const [bgColorOpen, setBgColorOpen] = useState(false);

  const headingActive = Boolean(active?.h1 || active?.h2 || active?.h3);
  const listActive = Boolean(active?.bulletList || active?.orderedList);
  const currentTextColor = active?.textColor || '';

  const run = (fn: () => void) => {
    if (disabled) return;
    fn();
  };

  return (
    <div className={RICH_TEXT_TOOLBAR_CLASS}>
      <ToolbarGroup>
        <ToolbarButton
          label="Undo"
          disabled={disabled || !editor.can().undo()}
          onAction={() => run(() => editor.chain().focus().undo().run())}
        >
          <Undo2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Redo"
          disabled={disabled || !editor.can().redo()}
          onAction={() => run(() => editor.chain().focus().redo().run())}
        >
          <Redo2 className="h-4 w-4" />
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarDivider />

      <ToolbarGroup>
        <ToolbarButton
          label="Bold"
          disabled={disabled}
          active={active?.bold}
          onAction={() => run(() => editor.chain().focus().toggleBold().run())}
        >
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Italic"
          disabled={disabled}
          active={active?.italic}
          onAction={() => run(() => editor.chain().focus().toggleItalic().run())}
        >
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Underline"
          disabled={disabled}
          active={active?.underline}
          onAction={() => run(() => editor.chain().focus().toggleUnderline().run())}
        >
          <UnderlineIcon className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Strikethrough"
          disabled={disabled}
          active={active?.strike}
          onAction={() => run(() => editor.chain().focus().toggleStrike().run())}
        >
          <Strikethrough className="h-4 w-4" />
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarDivider />

      <ToolbarGroup>
        <Popover open={headingOpen} onOpenChange={setHeadingOpen}>
          <PopoverTrigger>
            <MenuTrigger label="Headings" active={headingActive} disabled={disabled}>
              <span className="text-xs font-bold leading-none tracking-tight">H</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </MenuTrigger>
          </PopoverTrigger>
          <PopoverContent
            className="min-w-[10rem] border-brand-border bg-clm-surface p-1 dark:bg-clm-surface"
            align="start"
          >
            <MenuRow
              label="Paragraph"
              active={active?.paragraph && !headingActive}
              onSelect={() => {
                editor.chain().focus().setParagraph().run();
                setHeadingOpen(false);
              }}
            />
            <MenuRow
              label="Heading 1"
              active={active?.h1}
              leading={<span className="w-5 text-sm font-bold">H1</span>}
              onSelect={() => {
                editor.chain().focus().setHeading({ level: 1 }).run();
                setHeadingOpen(false);
              }}
            />
            <MenuRow
              label="Heading 2"
              active={active?.h2}
              leading={<span className="w-5 text-sm font-semibold">H2</span>}
              onSelect={() => {
                editor.chain().focus().setHeading({ level: 2 }).run();
                setHeadingOpen(false);
              }}
            />
            <MenuRow
              label="Heading 3"
              active={active?.h3}
              leading={<span className="w-5 text-xs font-semibold">H3</span>}
              onSelect={() => {
                editor.chain().focus().setHeading({ level: 3 }).run();
                setHeadingOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>

        <Popover open={listOpen} onOpenChange={setListOpen}>
          <PopoverTrigger>
            <MenuTrigger label="Lists" active={listActive} disabled={disabled}>
              <List className="h-4 w-4" />
              <ChevronDown className="h-3 w-3 opacity-60" />
            </MenuTrigger>
          </PopoverTrigger>
          <PopoverContent
            className="min-w-[10rem] border-brand-border bg-clm-surface p-1 dark:bg-clm-surface"
            align="start"
          >
            <MenuRow
              label="Bullet list"
              active={active?.bulletList}
              leading={<List className="h-4 w-4" />}
              onSelect={() => {
                editor.chain().focus().toggleBulletList().run();
                setListOpen(false);
              }}
            />
            <MenuRow
              label="Numbered list"
              active={active?.orderedList}
              leading={<ListOrdered className="h-4 w-4" />}
              onSelect={() => {
                editor.chain().focus().toggleOrderedList().run();
                setListOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </ToolbarGroup>

      <ToolbarDivider />

      <ToolbarGroup>
        <Popover open={textColorOpen} onOpenChange={setTextColorOpen}>
          <PopoverTrigger>
            <MenuTrigger
              label="Text color"
              active={Boolean(currentTextColor)}
              disabled={disabled}
            >
              <span className="relative inline-flex h-4 w-4 items-center justify-center">
                <TextColor className="h-4 w-4" />
                <span
                  className="absolute bottom-0 left-0.5 right-0.5 h-0.5 rounded-full"
                  style={{ backgroundColor: currentTextColor || 'currentColor' }}
                />
              </span>
            </MenuTrigger>
          </PopoverTrigger>
          <PopoverContent
            className="w-[11.5rem] border-brand-border bg-clm-surface p-2.5 dark:bg-clm-surface"
            align="start"
          >
            <p className="mb-1.5 text-[11px] font-medium text-brand-muted">
              Text color
            </p>
            <ColorSwatches
              colors={TEXT_COLORS}
              kind="text"
              onPick={(value) => {
                if (value) editor.chain().focus().setColor(value).run();
                else editor.chain().focus().unsetColor().run();
                setTextColorOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>

        <Popover open={bgColorOpen} onOpenChange={setBgColorOpen}>
          <PopoverTrigger>
            <MenuTrigger
              label="Background color"
              active={active?.highlight}
              disabled={disabled}
            >
              <HighlightColor className="h-4 w-4" />
            </MenuTrigger>
          </PopoverTrigger>
          <PopoverContent
            className="w-[11.5rem] border-brand-border bg-clm-surface dark:bg-clm-surface p-2.5 dark:border-brand-border"
            align="start"
          >
            <p className="mb-1.5 text-[11px] font-medium text-brand-muted">
              Background
            </p>
            <ColorSwatches
              colors={HIGHLIGHT_COLORS}
              kind="bg"
              onPick={(value) => {
                if (value)
                  editor.chain().focus().toggleHighlight({ color: value }).run();
                else editor.chain().focus().unsetHighlight().run();
                setBgColorOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>

        <ToolbarButton
          label="Link"
          disabled={disabled}
          active={active?.link}
          onAction={() => run(onInsertLink)}
        >
          <Link2 className="h-4 w-4" />
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarDivider />

      <ToolbarGroup>
        <ToolbarButton
          label="Align left"
          disabled={disabled}
          active={active?.alignLeft}
          onAction={() => run(() => editor.chain().focus().setTextAlign('left').run())}
        >
          <AlignIcon mode="left" />
        </ToolbarButton>
        <ToolbarButton
          label="Align center"
          disabled={disabled}
          active={active?.alignCenter}
          onAction={() => run(() => editor.chain().focus().setTextAlign('center').run())}
        >
          <AlignIcon mode="center" />
        </ToolbarButton>
        <ToolbarButton
          label="Align right"
          disabled={disabled}
          active={active?.alignRight}
          onAction={() => run(() => editor.chain().focus().setTextAlign('right').run())}
        >
          <AlignIcon mode="right" />
        </ToolbarButton>
      </ToolbarGroup>
    </div>
  );
}
