/**
 * ponytail: reproduces double-replace; fails if second call leaves stale FK.
 * Run: pnpm exec tsx apps/client-api/src/app/form-submissions/file-attachments.avatar.check.ts
 */
import type { Prisma } from '@clm/client-database';
import { replaceUserProfileAvatar } from './file-attachments.helper.js';

type Row = { id: string; isActive: boolean; kind: string; sourceId: string };

function main(): void {
  const profileId = '11111111-1111-1111-1111-111111111111';
  const attachments: Row[] = [];
  let avatarAttachmentId: string | null = null;
  let seq = 0;

  const tx = {
    fileAttachments: {
      updateMany: async ({
        where,
        data,
      }: {
        where: { isActive?: boolean; sourceId?: string; kind?: string };
        data: { isActive: boolean };
      }) => {
        for (const row of attachments) {
          if (
            row.sourceId === where.sourceId &&
            row.kind === where.kind &&
            row.isActive === where.isActive
          ) {
            row.isActive = data.isActive;
          }
        }
      },
      create: async ({
        data,
      }: {
        data: { kind: string; sourceId: string };
        select: { id: true };
      }) => {
        const id = `att-${++seq}`;
        attachments.push({
          id,
          isActive: true,
          kind: data.kind,
          sourceId: data.sourceId,
        });
        return { id };
      },
    },
    userProfile: {
      update: async ({
        data,
      }: {
        where: { id: string };
        data: Prisma.UserProfileUncheckedUpdateInput;
      }) => {
        if (typeof data.avatarAttachmentId === 'string') {
          avatarAttachmentId = data.avatarAttachmentId;
        }
      },
    },
  };

  const run = async () => {
    const first = await replaceUserProfileAvatar(
      tx as never,
      profileId,
      { fileKey: 'acme/avatar/one.png' },
      profileId,
    );
    if (avatarAttachmentId !== first) {
      throw new Error(`first FK want ${first}, got ${avatarAttachmentId}`);
    }
    const second = await replaceUserProfileAvatar(
      tx as never,
      profileId,
      { fileKey: 'acme/avatar/two.png' },
      profileId,
    );
    if (avatarAttachmentId !== second) {
      throw new Error(`second FK want ${second}, got ${avatarAttachmentId}`);
    }
    const active = attachments.filter((a) => a.isActive);
    if (active.length !== 1 || active[0]?.id !== second) {
      throw new Error(`active mismatch: ${JSON.stringify(active)}`);
    }
    console.log('file-attachments.avatar.check: ok');
  };

  void run();
}

main();
