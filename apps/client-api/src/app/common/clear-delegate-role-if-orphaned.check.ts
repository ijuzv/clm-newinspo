import { clearDelegateRoleIfOrphaned } from './clear-delegate-role-if-orphaned.js';

async function main(): Promise<void> {
  const calls: string[] = [];
  const tx = {
    delegateUserMapping: {
      count: async ({ where }: { where: { isActive: boolean } }) => {
        calls.push(`count:${where.isActive}`);
        return 0;
      },
    },
    role: {
      findFirst: async () => ({ id: 'role_delegate' }),
    },
    userMapping: {
      updateMany: async () => {
        calls.push('userMapping.off');
        return { count: 1 };
      },
    },
    userProfile: {
      update: async () => {
        calls.push('profile.isDelegateUser.off');
        return {};
      },
    },
  };

  const cleared = await clearDelegateRoleIfOrphaned(tx as never, {
    delegateUserId: 'sam',
  });
  if (!cleared) throw new Error('expected orphan clear');
  if (!calls.includes('userMapping.off')) {
    throw new Error('expected role update');
  }
  if (!calls.includes('profile.isDelegateUser.off')) {
    throw new Error('expected isDelegateUser clear');
  }

  const txKeep = {
    ...tx,
    delegateUserMapping: {
      count: async () => 1,
    },
    userMapping: {
      updateMany: async () => {
        throw new Error('should not deactivate role');
      },
    },
  };
  const kept = await clearDelegateRoleIfOrphaned(txKeep as never, {
    delegateUserId: 'sam',
  });
  if (kept) throw new Error('expected keep when active remain');

  console.log('clear-delegate-role-if-orphaned.check: ok');
}

void main();
