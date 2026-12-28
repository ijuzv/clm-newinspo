import assert from 'node:assert/strict';
import {
  RfpCategoriesService,
  categoryNameAndCode,
} from './rfp-categories.service.js';

async function main() {
  assert.equal(categoryNameAndCode('IT & Software').code, 'it_software');
  assert.throws(() => categoryNameAndCode('Category 2'));

  const row = {
    id: 'category-10',
    name: 'IT Hardware',
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };
  let findManyArgs: Record<string, unknown> | undefined;
  let countArgs: Record<string, unknown> | undefined;
  const listService = new RfpCategoriesService({
    rfpCategoryOption: {
      findMany: async (args: Record<string, unknown>) => {
        findManyArgs = args;
        return [row];
      },
      count: async (args: Record<string, unknown>) => {
        countArgs = args;
        return 16;
      },
    },
  } as never);

  const page = await listService.list({
    page: '2',
    pageSize: '9',
    search: 'IT',
    sortBy: 'name',
    sortOrder: 'asc',
    status: 'active',
  });
  assert.deepEqual(
    {
      page: page.page,
      pageSize: page.pageSize,
      total: page.total,
      totalPages: page.totalPages,
    },
    { page: 2, pageSize: 9, total: 16, totalPages: 2 },
  );
  assert.deepEqual(page.items, [row]);
  assert.equal(findManyArgs?.skip, 9);
  assert.equal(findManyArgs?.take, 9);
  assert.deepEqual(findManyArgs?.select, {
    id: true,
    name: true,
    isActive: true,
    createdAt: true,
  });
  assert.deepEqual(countArgs, { where: findManyArgs?.where });

  let attemptedInsert = false;
  const duplicateService = new RfpCategoriesService({
    rfpCategoryOption: {
      findUnique: async () => ({ id: 'existing' }),
      create: async () => {
        attemptedInsert = true;
      },
    },
  } as never);
  await assert.rejects(
    duplicateService.create({} as never, { name: 'IT & Software' }),
    /matching category already exists/,
  );
  assert.equal(attemptedInsert, false);

  console.log('rfp categories self-check: ok');
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
