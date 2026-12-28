import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannelType, type RenderedContent } from '@clm/notification-core';
import { getTemplate } from './template-registry.js';
import { interpolate } from './template-renderer.js';
import { wrapEmailHtml } from './wrap-email-html.js';

/** Generic, domain-agnostic template record format */
export interface GenericTemplateRecord {
  eventCode: string;
  subject: string;
  body: string;
  actionLabel?: string | null;
  actionUrlPattern?: string | null;
  metadata?: Record<string, unknown> | null;
  isDefault?: boolean;
}

/** Generic, domain-agnostic branding configuration */
export interface GenericBrandingConfig {
  logoUrl?: string | null;
  primaryColor?: string | null;
  companyName?: string | null;
  headerHtml?: string | null;
  footerHtml?: string | null;
}

/** Pluggable Template Provider interface */
export interface ITemplateProvider {
  /** Resolves template record for a given event code */
  getTemplate(eventCode: string, context?: Record<string, unknown>): Promise<GenericTemplateRecord | null>;
  /** Optional branding provider */
  getBranding?(): Promise<GenericBrandingConfig | null>;
}

/** Legacy DB Query target for backward compatibility */
export interface DbTemplateQueryTarget {
  findTemplate: (eventCode: string) => Promise<{
    subject: string;
    body: string;
    actionLabel?: string | null;
    actionUrlPattern?: string | null;
    isDefault: boolean;
  } | null>;
  findBranding?: () => Promise<{
    logoUrl?: string | null;
    primaryColor?: string | null;
    companyName?: string | null;
    headerHtml?: string | null;
    footerHtml?: string | null;
  } | null>;
}

@Injectable()
export class TemplateResolverService {
  private readonly logger = new Logger(TemplateResolverService.name);

  /**
   * Domain-agnostic 3-tier resolution engine:
   * Supports custom ITemplateProvider implementations or legacy DbTemplateQueryTarget.
   */
  async resolveTemplate(
    eventCode: string,
    channel: NotificationChannelType,
    context: Record<string, unknown>,
    providerOrDbTarget?: ITemplateProvider | DbTemplateQueryTarget,
  ): Promise<RenderedContent> {
    let resolvedSubject: string | undefined;
    let resolvedTitle: string | undefined;
    let resolvedBody: string | undefined;
    let actionLabel: string | undefined;
    let actionUrlPattern: string | undefined;

    // --- Tier 1 & 2: Pluggable Provider / Database Target Resolution ---
    if (providerOrDbTarget) {
      try {
        let record: GenericTemplateRecord | null = null;

        // Check if providerOrDbTarget implements ITemplateProvider
        if ('getTemplate' in providerOrDbTarget && typeof providerOrDbTarget.getTemplate === 'function') {
          record = await providerOrDbTarget.getTemplate(eventCode, context);
        } else if ('findTemplate' in providerOrDbTarget && typeof providerOrDbTarget.findTemplate === 'function') {
          // Legacy DbTemplateQueryTarget bridge
          const dbRow = await providerOrDbTarget.findTemplate(eventCode);
          if (dbRow) {
            record = {
              eventCode,
              subject: dbRow.subject,
              body: dbRow.body,
              actionLabel: dbRow.actionLabel,
              actionUrlPattern: dbRow.actionUrlPattern,
              isDefault: dbRow.isDefault,
            };
          }
        }

        if (record) {
          resolvedSubject = record.subject;
          resolvedTitle = record.subject;
          resolvedBody = record.body;
          actionLabel = record.actionLabel ?? undefined;
          actionUrlPattern = record.actionUrlPattern ?? undefined;
          this.logger.debug(
            `Resolved template for [${eventCode}] from Provider Tier (${record.isDefault ? 'System Default' : 'Custom Override'})`,
          );
        }
      } catch (err) {
        this.logger.warn(`Provider resolution failed for [${eventCode}], falling back to Codebase Catalog: ${(err as Error).message}`);
      }
    }

    // --- Tier 3: In-Code Preset Catalog Fallback ---
    if (!resolvedBody) {
      const presetKey = eventCode.includes('.') ? eventCode : `tenant.${eventCode}`;
      const preset = getTemplate(presetKey) ?? getTemplate(eventCode);

      if (preset) {
        resolvedSubject = preset.subject;
        resolvedTitle = preset.title;
        resolvedBody = preset.body;
        this.logger.debug(`Resolved template for [${eventCode}] from Codebase Catalog Tier`);
      } else {
        // Ultimate fallback if completely unregistered
        resolvedTitle = String(context['title'] ?? context['subject'] ?? eventCode);
        resolvedBody = String(context['body'] ?? '');
        resolvedSubject = String(context['subject'] ?? resolvedTitle);
      }
    }

    // --- Dynamic Handlebars Interpolation ---
    const finalSubject = interpolate(resolvedSubject ?? resolvedTitle ?? eventCode, context);
    const finalTitle = interpolate(resolvedTitle ?? eventCode, context);
    const finalBody = interpolate(resolvedBody, context);
    const finalActionLabel = actionLabel ? interpolate(actionLabel, context) : undefined;
    const finalActionUrl = actionUrlPattern ? interpolate(actionUrlPattern, context) : (context['action_link'] as string | undefined);

    // --- Fetch Independent Branding ---
    let brandingOptions: GenericBrandingConfig = {};
    if (providerOrDbTarget) {
      try {
        if ('getBranding' in providerOrDbTarget && typeof providerOrDbTarget.getBranding === 'function') {
          const b = await providerOrDbTarget.getBranding();
          if (b) brandingOptions = b;
        } else if ('findBranding' in providerOrDbTarget && typeof providerOrDbTarget.findBranding === 'function') {
          const b = await providerOrDbTarget.findBranding();
          if (b) {
            brandingOptions = {
              logoUrl: b.logoUrl,
              primaryColor: b.primaryColor,
              companyName: b.companyName,
              headerHtml: b.headerHtml,
              footerHtml: b.footerHtml,
            };
          }
        }
      } catch (e) {
        // ignore branding error
      }
    }

    // --- Channel Specific Presentation Formatting ---
    if (channel === NotificationChannelType.EMAIL) {
      return {
        subject: finalSubject,
        title: finalTitle,
        body: finalBody,
        html: wrapEmailHtml(finalBody, {
          title: finalTitle,
          brand: brandingOptions.companyName ?? undefined,
          actionLabel: finalActionLabel,
          actionUrl: finalActionUrl,
          logoUrl: brandingOptions.logoUrl ?? undefined,
          headerHtml: brandingOptions.headerHtml ?? undefined,
          footerHtml: brandingOptions.footerHtml ?? undefined,
        }),
        text: finalBody,
      };
    }

    return {
      subject: finalSubject,
      title: finalTitle,
      body: finalBody,
    };
  }
}
