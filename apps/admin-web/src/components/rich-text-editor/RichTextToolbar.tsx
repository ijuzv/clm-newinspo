import { useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  BoldIcon,
  ChevronDownIcon,
  ItalicIcon,
  LinkIcon,
  ListBulletIcon,
  NumberedListIcon,
  PaintBrushIcon,
  StrikethroughIcon,
  UnderlineIcon,
} from '@heroicons/react/24/outline';
import { Popover, PopoverContent, PopoverTrigger } from './toolbar-popover.js';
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
    mode === 'left' ? 'items-start' : mode === 'right' ? 'items-end' : 'items-center';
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
            kind === 'bg' && !c.value
              ? 'flex h-6 w-6 items-center justify-center rounded-md border border-black/10 bg-white bg-[linear-gradient(135deg,transparent_46%,#ef4444_48%,#ef4444_52%,transparent_54%)]'
              : 'flex h-6 w-6 items-center justify-center rounded-md border border-black/10 bg-white text-[11px] font-bold text-black'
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

const ICON = 'h-4 w-4';

export function RichTextToolbar({ editor, disabled, active, onInsertLink }: Props) {
  const [headingOpen, setHeadingOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [textColorOpen, setTextColorOpen] = useState(false);
  const [bgColorOpen, setBgColorOpen] = useState(false);

  const headingActive = Boolean(active?.h1 || active?.h2 || active?.h3);
  const listActive = Boolean(active?.bulletList || active?.orderedList);
  const currentTextColor = active?.textColor || '';
  const chain = () => editor.chain().focus();

  return (
    <div className={RICH_TEXT_TOOLBAR_CLASS} role="toolbar" aria-label="Text formatting">
      <ToolbarGroup>
        <ToolbarButton
          label="Undo"
          disabled={disabled || !editor.can().undo()}
          onAction={() => chain().undo().run()}
        >
          <ArrowUturnLeftIcon className={ICON} />
        </ToolbarButton>
        <ToolbarButton
          label="Redo"
          disabled={disabled || !editor.can().redo()}
          onAction={() => chain().redo().run()}
        >
          <ArrowUturnRightIcon className={ICON} />
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarDivider />

      <ToolbarGroup>
        <ToolbarButton label="Bold" disabled={disabled} active={active?.bold} onAction={() => chain().toggleBold().run()}>
          <BoldIcon className={ICON} />
        </ToolbarButton>
        <ToolbarButton label="Italic" disabled={disabled} active={active?.italic} onAction={() => chain().toggleItalic().run()}>
          <ItalicIcon className={ICON} />
        </ToolbarButton>
        <ToolbarButton label="Underline" disabled={disabled} active={active?.underline} onAction={() => chain().toggleUnderline().run()}>
          <UnderlineIcon className={ICON} />
        </ToolbarButton>
        <ToolbarButton label="Strikethrough" disabled={disabled} active={active?.strike} onAction={() => chain().toggleStrike().run()}>
          <StrikethroughIcon className={ICON} />
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarDivider />

      <ToolbarGroup>
        <Popover open={headingOpen} onOpenChange={setHeadingOpen}>
          <PopoverTrigger>
            <MenuTrigger label="Headings" active={headingActive} disabled={disabled}>
              <span className="text-xs font-bold leading-none tracking-tight">H</span>
              <ChevronDownIcon className="h-3 w-3 opacity-60" />
            </MenuTrigger>
          </PopoverTrigger>
          <PopoverContent className="min-w-[10rem]">
            <MenuRow
              label="Paragraph"
              active={active?.paragraph && !headingActive}
              onSelect={() => {
                chain().setParagraph().run();
                setHeadingOpen(false);
              }}
            />
            {([1, 2, 3] as const).map((level) => (
              <MenuRow
                key={level}
                label={`Heading ${level}`}
                active={active?.[`h${level}`]}
                leading={<span className="w-5 text-sm font-bold">H{level}</span>}
                onSelect={() => {
                  chain().setHeading({ level }).run();
                  setHeadingOpen(false);
                }}
              />
            ))}
          </PopoverContent>
        </Popover>

        <Popover open={listOpen} onOpenChange={setListOpen}>
          <PopoverTrigger>
            <MenuTrigger label="Lists" active={listActive} disabled={disabled}>
              <ListBulletIcon className={ICON} />
              <ChevronDownIcon className="h-3 w-3 opacity-60" />
            </MenuTrigger>
          </PopoverTrigger>
          <PopoverContent className="min-w-[10rem]">
            <MenuRow
              label="Bullet list"
              active={active?.bulletList}
              leading={<ListBulletIcon className={ICON} />}
              onSelect={() => {
                chain().toggleBulletList().run();
                setListOpen(false);
              }}
            />
            <MenuRow
              label="Numbered list"
              active={active?.orderedList}
              leading={<NumberedListIcon className={ICON} />}
              onSelect={() => {
                chain().toggleOrderedList().run();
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
            <MenuTrigger label="Text color" active={Boolean(currentTextColor)} disabled={disabled}>
              <span className="relative inline-flex h-4 w-4 items-center justify-center text-sm font-bold leading-none">
                A
                <span
                  className="absolute -bottom-0.5 left-0.5 right-0.5 h-0.5 rounded-full"
                  style={{ backgroundColor: currentTextColor || 'currentColor' }}
                />
              </span>
            </MenuTrigger>
          </PopoverTrigger>
          <PopoverContent className="w-[11.5rem] p-2.5">
            <p className="mb-1.5 text-[11px] font-medium text-black/50">Text color</p>
            <ColorSwatches
              colors={TEXT_COLORS}
              kind="text"
              onPick={(value) => {
                if (value) chain().setColor(value).run();
                else chain().unsetColor().run();
                setTextColorOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>

        <Popover open={bgColorOpen} onOpenChange={setBgColorOpen}>
          <PopoverTrigger>
            <MenuTrigger label="Background color" active={active?.highlight} disabled={disabled}>
              <PaintBrushIcon className={ICON} />
            </MenuTrigger>
          </PopoverTrigger>
          <PopoverContent className="w-[11.5rem] p-2.5">
            <p className="mb-1.5 text-[11px] font-medium text-black/50">Background</p>
            <ColorSwatches
              colors={HIGHLIGHT_COLORS}
              kind="bg"
              onPick={(value) => {
                if (value) chain().toggleHighlight({ color: value }).run();
                else chain().unsetHighlight().run();
                setBgColorOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>

        <ToolbarButton label="Link" disabled={disabled} active={active?.link} onAction={onInsertLink}>
          <LinkIcon className={ICON} />
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarDivider />

      <ToolbarGroup>
        {(['left', 'center', 'right'] as const).map((mode) => (
          <ToolbarButton
            key={mode}
            label={`Align ${mode}`}
            disabled={disabled}
            active={
              mode === 'left'
                ? active?.alignLeft
                : mode === 'center'
                  ? active?.alignCenter
                  : active?.alignRight
            }
            onAction={() => chain().setTextAlign(mode).run()}
          >
            <AlignIcon mode={mode} />
          </ToolbarButton>
        ))}
      </ToolbarGroup>
    </div>
  );
}
