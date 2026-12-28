import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import {
  bootstrapGoogleCredentialsEnv,
  getConfiguredCredentialsEnvPath,
  loadGeminiConfig,
} from './gemini.config.js';

@Injectable()
export class GeminiService implements OnModuleInit {
  private readonly logger = new Logger(GeminiService.name);
  private config = loadGeminiConfig();
  private client: GoogleGenAI | null = null;

  onModuleInit(): void {
    this.reloadConfig();
    const creds = bootstrapGoogleCredentialsEnv();
    if (this.config.mode === 'vertex' && this.config.vertex) {
      this.logger.log(
        `Gemini Vertex ready (project=${this.config.vertex.project}, location=${this.config.vertex.location}, credentials=${creds ?? 'ADC'})`,
      );
    } else if (this.config.mode === 'api_key') {
      this.logger.log('Gemini AI Studio ready (api_key)');
    } else {
      this.logger.warn('Gemini disabled — deterministic fallback only');
    }
  }

  isEnabled(): boolean {
    this.reloadConfig();
    return this.config.enabled;
  }

  getModelId(): string {
    return this.config.model;
  }

  private getClient(): GoogleGenAI | null {
    if (!this.config.enabled) return null;
    if (this.client) return this.client;

    if (this.config.mode === 'api_key' && this.config.apiKey) {
      this.client = new GoogleGenAI({ apiKey: this.config.apiKey });
      return this.client;
    }

    if (this.config.mode === 'vertex' && this.config.vertex) {
      const expectedPath = getConfiguredCredentialsEnvPath();
      const credPath = bootstrapGoogleCredentialsEnv();
      if (expectedPath && !credPath) {
        throw new Error(
          `Service account JSON not found (${expectedPath}). Download from GCP Console: IAM → Service Accounts → Keys → Add key (JSON). Then run: pwsh scripts/place-gemini-credentials.ps1 <path-to-downloaded.json> and restart client-api.`,
        );
      }
      this.client = new GoogleGenAI({
        vertexai: true,
        project: this.config.vertex.project,
        location: this.config.vertex.location,
      });
      return this.client;
    }

    return null;
  }

  async analyzeOrganizationFeedback(input: {
    system: string;
    bundle: unknown;
  }): Promise<Record<string, unknown>> {
    try {
      this.reloadConfig();
      const ai = this.getClient();
      if (!ai) {
        throw new Error(
          `Gemini is not configured (enabled=${this.config.enabled}, mode=${this.config.mode}). Set GOOGLE_CLOUD_PROJECT + GOOGLE_APPLICATION_CREDENTIALS for Vertex (GCP credits), or GEMINI_API_KEY for AI Studio, then restart client-api.`,
        );
      }

      const payload = JSON.stringify(input.bundle);

      const response = await ai.models.generateContent({
        model: this.config.model,
        contents: `${input.system}\n\nInput:\n${payload}`,
        config: {
          temperature: 0.2,
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
        },
      });

      const parsed = this.parseJsonObject(response.text ?? '');
      if (!parsed) {
        throw new Error(
          `Gemini returned non-JSON enrichment: ${(response.text ?? '').slice(0, 200)}`,
        );
      }
      return parsed;
    } catch (err) {
      const message = this.formatGeminiError(err);
      this.logger.warn(
        `Gemini organization feedback analysis failed: ${message}`,
      );
      throw new Error(message);
    }
  }

  private formatGeminiError(err: unknown): string {
    if (!(err instanceof Error)) return String(err);
    const raw = err.message;
    try {
      const parsed = JSON.parse(raw) as {
        error?: { code?: number; message?: string; status?: string };
      };
      const api = parsed.error;
      if (api?.message) {
        if (api.code === 429 || api.status === 'RESOURCE_EXHAUSTED') {
          return `Gemini quota/credits exhausted (429): ${api.message}`;
        }
        return `Gemini API error (${api.code ?? api.status ?? 'unknown'}): ${api.message}`;
      }
    } catch {
      // keep original
    }
    return raw;
  }

  private reloadConfig(): void {
    const next = loadGeminiConfig();
    this.config.enabled = next.enabled;
    this.config.model = next.model;
    this.config.mode = next.mode;
    this.config.apiKey = next.apiKey;
    this.config.vertex = next.vertex;
    this.client = null;
  }

  private parseJsonObject(text: string): Record<string, unknown> | null {
    const trimmed = text.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      const match = trimmed.match(/\{[\s\S]*\}/);
      if (!match) return null;
      try {
        return JSON.parse(match[0]) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
  }

}
