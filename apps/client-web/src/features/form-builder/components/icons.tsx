import type { ComponentType, SVGProps } from 'react';
import {
  AdjustmentsHorizontalIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  ArrowUpTrayIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  ArrowsPointingOutIcon,
  ArrowsRightLeftIcon,
  ArrowsUpDownIcon,
  Bars3BottomLeftIcon,
  Bars3CenterLeftIcon,
  Bars3Icon,
  BoldIcon,
  BuildingOffice2Icon,
  CalculatorIcon,
  CalendarDaysIcon,
  CalendarIcon as HeroCalendarIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpDownIcon,
  CircleStackIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentIcon,
  ClockIcon,
  CodeBracketIcon,
  Cog6ToothIcon,
  CurrencyDollarIcon,
  DocumentTextIcon,
  EnvelopeIcon,
  ExclamationCircleIcon,
  EyeIcon,
  HashtagIcon,
  InformationCircleIcon,
  ItalicIcon,
  KeyIcon,
  LinkIcon,
  ListBulletIcon,
  MagnifyingGlassPlusIcon,
  MegaphoneIcon,
  MinusIcon,
  NumberedListIcon,
  PaperAirplaneIcon,
  PaintBrushIcon,
  PencilIcon,
  PencilSquareIcon,
  PhoneIcon,
  PlusIcon,
  PhotoIcon,
  QueueListIcon,
  RectangleGroupIcon,
  RectangleStackIcon,
  SparklesIcon,
  Squares2X2Icon,
  SwatchIcon,
  TrashIcon,
  UnderlineIcon,
  UserGroupIcon,
  UserIcon,
  UsersIcon,
  ViewColumnsIcon,
  XCircleIcon,
  XMarkIcon,
  FolderOpenIcon,
} from '@heroicons/react/24/outline';

type IconProps = SVGProps<SVGSVGElement> & { strokeWidth?: number };

function icon(Icon: ComponentType<SVGProps<SVGSVGElement>>) {
  return function LucideLike({
    className,
    strokeWidth: _strokeWidth,
    ...props
  }: IconProps) {
    return <Icon className={className} {...props} />;
  };
}

const LINEAR_SIDEBAR_FRAME =
  'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z';

/** Panel + vertical split only (no chevron). */
function linearSidebarSplitIcon(dividerX: number) {
  return function LinearSidebarSplitIcon({
    className,
    strokeWidth = 1.875,
    ...props
  }: IconProps) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden
        {...props}
      >
        <path d={LINEAR_SIDEBAR_FRAME} />
        <path d={`M${dividerX} 5v14`} />
      </svg>
    );
  };
}

/** Wider left panel — sidebar expanded. */
export const SidebarLeftCollapse = linearSidebarSplitIcon(9);
/** Narrower left panel — sidebar collapsed. */
export const SidebarLeftExpand = linearSidebarSplitIcon(7);
export const SidebarRightCollapse = linearSidebarSplitIcon(15);
export const SidebarRightExpand = linearSidebarSplitIcon(17);

export const Eye = icon(EyeIcon);
export const Grid3x3 = icon(Squares2X2Icon);
export const FolderOpen = icon(FolderOpenIcon);
export const LayoutTemplate = icon(RectangleGroupIcon);
export const Minus = icon(MinusIcon);
export const Move = icon(ArrowsPointingOutIcon);
export const PanelLeft = icon(ChevronDoubleLeftIcon);
export const PanelRight = icon(ChevronDoubleRightIcon);
export const Pencil = icon(PencilIcon);
export const Plus = icon(PlusIcon);
export const Save = icon(ArrowDownTrayIcon);
export const Settings2 = icon(Cog6ToothIcon);
export const ZoomIn = icon(MagnifyingGlassPlusIcon);
export const Type = icon(Bars3BottomLeftIcon);
export const AlignLeft = icon(Bars3Icon);
export const Pilcrow = icon(PencilSquareIcon);
export const Mail = icon(EnvelopeIcon);
export const Phone = icon(PhoneIcon);
export const Link2 = icon(LinkIcon);
export const Hash = icon(HashtagIcon);
export const DollarSign = icon(CurrencyDollarIcon);
export const Percent = icon(AdjustmentsHorizontalIcon);
export const Calendar = icon(HeroCalendarIcon);
export const CalendarRange = icon(CalendarDaysIcon);
export const CalendarClock = icon(ClockIcon);
export const ListChecks = icon(ChevronUpDownIcon);
export const ListPlus = icon(ListBulletIcon);
export const CircleDot = icon(CircleStackIcon);
export const CheckSquare = icon(CheckIcon);
export const ToggleLeft = icon(ArrowsRightLeftIcon);
export const User = icon(UserIcon);
export const Users = icon(UsersIcon);
export const UserGroup = icon(UserGroupIcon);
export const Building2 = icon(BuildingOffice2Icon);
export const Layers = icon(ViewColumnsIcon);
export const Heading = icon(Bars3CenterLeftIcon);
export const FormHeader = icon(PhotoIcon);
export const PanelTop = icon(RectangleStackIcon);
export const Megaphone = icon(MegaphoneIcon);
export const Calculator = icon(CalculatorIcon);
export const Sigma = icon(CalculatorIcon);
export const Send = icon(PaperAirplaneIcon);
export const XCircle = icon(XCircleIcon);
export const MousePointerClick = icon(SparklesIcon);
export const ChevronLeft = icon(ChevronLeftIcon);
export const KeyRound = icon(KeyIcon);
export const Trash2 = icon(TrashIcon);
export const Wand2 = icon(SparklesIcon);
export const X = icon(XMarkIcon);
export const Copy = icon(ClipboardDocumentIcon);
export const GripVertical = icon(Bars3Icon);
export const Maximize2 = icon(ArrowsPointingOutIcon);
export const ChevronRight = icon(ChevronRightIcon);
export const AlertCircle = icon(ExclamationCircleIcon);
export const CalendarIcon = icon(HeroCalendarIcon);
export const CheckCircle2 = icon(CheckCircleIcon);
export const ChevronDown = icon(ChevronDownIcon);
export const Info = icon(InformationCircleIcon);
export const Upload = icon(ArrowUpTrayIcon);
export const FileIcon = icon(ClipboardDocumentCheckIcon);
export const Terms = icon(ClipboardDocumentCheckIcon);
export const Stepper = icon(QueueListIcon);
export const AlignCenter = icon(Bars3Icon);
export const AlignRight = icon(Bars3Icon);
export const Bold = icon(BoldIcon);
export const Code = icon(CodeBracketIcon);
export const Eraser = icon(XMarkIcon);
export const Heading1 = icon(Bars3BottomLeftIcon);
export const Heading2 = icon(Bars3BottomLeftIcon);
export const Italic = icon(ItalicIcon);
export const List = icon(ListBulletIcon);
export const ListOrdered = icon(NumberedListIcon);
export const Quote = icon(DocumentTextIcon);
export const Redo2 = icon(ArrowUturnRightIcon);
export const Strikethrough = function StrikethroughIcon({
  className,
  ...props
}: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
      {...props}
    >
      <path d="M6 7.5c.6-1.8 2.3-3 4.5-3 2.7 0 4.5 1.4 4.5 3.4 0 1.1-.5 2-1.4 2.6" />
      <path d="M7.5 16.2c.7 1.5 2.2 2.3 4.2 2.3 2.6 0 4.3-1.3 4.3-3.2 0-1-.4-1.8-1.1-2.4" />
      <path d="M4.5 12h15" />
    </svg>
  );
};
export const Underline = icon(UnderlineIcon);
export const Undo2 = icon(ArrowUturnLeftIcon);
export const Unlink = icon(LinkIcon);
export const TextColor = icon(SwatchIcon);
export const HighlightColor = icon(PaintBrushIcon);
export const Check = icon(CheckIcon);
export const ChevronsUpDown = icon(ArrowsUpDownIcon);
export const HelpCircle = icon(InformationCircleIcon);
export const Clock = icon(ClockIcon);
export const RotateCcw = icon(ArrowPathIcon);
