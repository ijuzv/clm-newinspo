import type { ComponentType, SVGProps } from 'react';
import {
  BookOpenIcon,
  BuildingOffice2Icon,
  ClipboardDocumentCheckIcon,
  Cog6ToothIcon,
  HomeIcon,
  LifebuoyIcon,
  QueueListIcon,
  RocketLaunchIcon,
  SparklesIcon,
  Squares2X2Icon,
  UsersIcon,
} from '@heroicons/react/24/outline';

/** Map DB `modules.logoUrl` Heroicon export names → components. */
const HEROICON_BY_NAME: Record<
  string,
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  BookOpenIcon,
  BuildingOffice2Icon,
  ClipboardDocumentCheckIcon,
  Cog6ToothIcon,
  HomeIcon,
  LifebuoyIcon,
  QueueListIcon,
  RocketLaunchIcon,
  SparklesIcon,
  Squares2X2Icon,
  UsersIcon,
};

/**
 * Resolve sidebar/page icon from DB `logoUrl` (Heroicon component name).
 * Falls back to Squares2X2Icon when missing/unknown (same as client-web).
 */
export function moduleIcon(
  logoUrl: string | null | undefined,
): ComponentType<SVGProps<SVGSVGElement>> {
  if (!logoUrl) return Squares2X2Icon;
  return HEROICON_BY_NAME[logoUrl] ?? Squares2X2Icon;
}
