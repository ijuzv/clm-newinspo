import type { NotificationChannelType } from '@clm/notification-core';

export interface TemplateDefinition {
  key: string;
  subject?: string;
  title: string;
  body: string;
  channels?: NotificationChannelType[];
}

const templates = new Map<string, TemplateDefinition>();

export function registerTemplate(definition: TemplateDefinition): void {
  templates.set(definition.key, definition);
}

export function registerTemplates(definitions: TemplateDefinition[]): void {
  for (const def of definitions) {
    registerTemplate(def);
  }
}

export function getTemplate(key: string): TemplateDefinition | undefined {
  return templates.get(key);
}

export function listTemplates(): TemplateDefinition[] {
  return [...templates.values()];
}
