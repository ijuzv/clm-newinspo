import type { ComponentType, SVGProps } from 'react';
import {
  BanknotesIcon,
  BellIcon,
  BuildingOffice2Icon,
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentCheckIcon,
  Cog6ToothIcon,
  DocumentDuplicateIcon,
  DocumentMagnifyingGlassIcon,
  DocumentTextIcon,
  FolderOpenIcon,
  HomeIcon,
  InboxIcon,
  QueueListIcon,
  RectangleGroupIcon,
  ShoppingCartIcon,
  SparklesIcon,
  Squares2X2Icon,
  UsersIcon,
  PuzzlePieceIcon,
  ReceiptRefundIcon,
  PresentationChartLineIcon,
  LinkIcon
} from '@heroicons/react/24/outline';

/** Map DB `modules.logoUrl` Heroicon export names → components. */
const HEROICON_BY_NAME: Record<
  string,
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  BanknotesIcon,
  BellIcon,
  BuildingOffice2Icon,
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  ClipboardDocumentCheckIcon,
  Cog6ToothIcon,
  DocumentDuplicateIcon,
  DocumentMagnifyingGlassIcon,
  DocumentTextIcon,
  FolderOpenIcon,
  HomeIcon,
  InboxIcon,
  QueueListIcon,
  RectangleGroupIcon,
  ShoppingCartIcon,
  SparklesIcon,
  Squares2X2Icon,
  UsersIcon,
  PuzzlePieceIcon,
  ReceiptRefundIcon,
  PresentationChartLineIcon,
  LinkIcon
};

/**
 * Resolve sidebar icon from DB `logoUrl` (Heroicon component name).
 * Falls back to Squares2X2Icon when missing/unknown.
 */
export function moduleIcon(
  logoUrl: string | null | undefined,
): ComponentType<SVGProps<SVGSVGElement>> {
  if (!logoUrl) return Squares2X2Icon;
  return HEROICON_BY_NAME[logoUrl] ?? Squares2X2Icon;
}
