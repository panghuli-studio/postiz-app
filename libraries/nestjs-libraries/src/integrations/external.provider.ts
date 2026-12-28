import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { SocialAbstract } from './social.abstract';
import type { SocialProvider } from './social/social.integrations.interface';

const definition = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
    name: z.string().trim().min(1).max(40),
    editor: z.enum(['normal', 'markdown', 'html']),
    url: z
      .string()
      .max(512)
      .url()
      .refine((value) => {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password;
      }),
  })
  .strict();

const catalog = z
  .object({
    version: z.literal(1),
    providers: z.array(definition).max(64),
  })
  .strict()
  .refine(
    ({ providers }) =>
      new Set(providers.map((p) => p.id)).size === providers.length
  );

export class ExternalProvider extends SocialAbstract implements SocialProvider {
  identifier: string;
  name: string;
  editor: 'normal' | 'markdown' | 'html';
  handoffUrl?: string;
  isBetweenSteps = false;
  scopes: string[] = [];
  toolTip = 'Manual publishing. Scheduling creates a reminder.';

  constructor(id: string, entry?: z.infer<typeof definition>) {
    super();
    this.identifier = 'external-' + id;
    this.name = entry?.name ?? id;
    this.editor = entry?.editor ?? 'normal';
    this.handoffUrl = entry?.url;
  }

  maxLength() {
    return 100000;
  }
  stripLinks() {
    return false;
  }

  async generateAuthUrl() {
    const state = randomUUID();
    return { state, url: state, codeVerifier: randomUUID() };
  }

  async customFields() {
    return [
      {
        key: 'label',
        type: 'text' as const,
        label: 'Channel label',
        hint: 'Manual publishing only. Do not enter passwords or tokens.',
        validation: '/^.{1,48}$/',
      },
    ];
  }

  async authenticate({ code }: { code: string }) {
    if (!this.handoffUrl) return 'Platform unavailable';
    try {
      const { label } = JSON.parse(Buffer.from(code, 'base64').toString());
      const username = z.string().trim().min(1).max(48).parse(label);
      return {
        id: this.identifier + ':' + username,
        name: this.name + ' · ' + username,
        username,
        accessToken: 'manual',
        picture: '',
      };
    } catch {
      return 'Invalid channel label';
    }
  }

  async refreshToken(): Promise<never> {
    throw new Error('Manual channels do not have a platform token');
  }

  async post(): Promise<never> {
    throw new Error('Manual channels cannot publish automatically');
  }
}

export class ExternalCatalog {
  providers: ExternalProvider[] = [];
  private nextRead = 0;
  private reading?: Promise<void>;

  async refresh() {
    const url = process.env.EXTERNAL_PROVIDER_CATALOG_URL;
    if (!url) return;
    if (this.reading) return this.reading;
    if (Date.now() < this.nextRead) return;
    this.reading = this.load(url)
      .catch(() => {
        console.warn('External provider catalog unavailable or invalid');
      })
      .finally(() => {
        this.nextRead = Date.now() + 30000;
        this.reading = undefined;
      });
    return this.reading;
  }

  private async load(url: string) {
    const res = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok || !res.body) throw new Error('Catalog unavailable');
    const reader = res.body.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 65536) {
        await reader.cancel();
        throw new Error('Catalog too large');
      }
      chunks.push(Buffer.from(value));
    }
    const data = catalog.parse(JSON.parse(Buffer.concat(chunks).toString()));
    this.providers = data.providers.map((p) => new ExternalProvider(p.id, p));
  }
}
