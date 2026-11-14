import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { sale } from '../core/testing';
import { openStore, type Store } from './db';

let counter = 0;
const stores: Store[] = [];
async function freshStore(name = `test-${++counter}`): Promise<Store> {
  const store = await openStore(name);
  stores.push(store);
  return store;
}
afterEach(() => {
  while (stores.length) stores.pop()!.close();
});

describe('store', () => {
  it('keeps a saved search and its sales', async () => {
    const store = await freshStore();
    const query = await store.createQuery('rtx 3080');
    await store.addSales([sale({ queryId: query.id, itemId: '1' }), sale({ queryId: query.id, itemId: '2' })]);

    expect((await store.listQueries()).map((q) => q.name)).toEqual(['rtx 3080']);
    expect((await store.getSales(query.id)).map((r) => r.itemId).sort()).toEqual(['1', '2']);
  });

  it('does not store the same item twice in one search', async () => {
    const store = await freshStore();
    const query = await store.createQuery('rtx 3080');
    await store.addSales([sale({ queryId: query.id, itemId: '1', soldPrice: 100 })]);
    const result = await store.addSales([
      sale({ queryId: query.id, itemId: '1', soldPrice: 999 }),
      sale({ queryId: query.id, itemId: '2' }),
    ]);

    expect(result).toEqual({ added: 1, duplicates: 1 });
    const stored = await store.getSales(query.id);
    expect(stored).toHaveLength(2);
    expect(stored.find((r) => r.itemId === '1')?.soldPrice).toBe(100);
  });

  it('keeps the same item in two different searches', async () => {
    const store = await freshStore();
    const a = await store.createQuery('a');
    const b = await store.createQuery('b');
    await store.addSales([sale({ queryId: a.id, itemId: '1' }), sale({ queryId: b.id, itemId: '1' })]);

    expect(await store.getSales(a.id)).toHaveLength(1);
    expect(await store.getSales(b.id)).toHaveLength(1);
  });

  it('removes a search together with its sales and leaves the others alone', async () => {
    const store = await freshStore();
    const a = await store.createQuery('a');
    const b = await store.createQuery('b');
    await store.addSales([sale({ queryId: a.id, itemId: '1' }), sale({ queryId: b.id, itemId: '2' })]);
    await store.deleteQuery(a.id);

    expect((await store.listQueries()).map((q) => q.name)).toEqual(['b']);
    expect(await store.getSales(a.id)).toEqual([]);
    expect(await store.getSales(b.id)).toHaveLength(1);
  });

  it('renames a search', async () => {
    const store = await freshStore();
    const query = await store.createQuery('old');
    await store.renameQuery(query.id, 'new');
    expect((await store.listQueries())[0]?.name).toBe('new');
  });

  it('still has the data after the database is closed and reopened', async () => {
    const first = await freshStore('persist');
    const query = await first.createQuery('kept');
    await first.addSales([sale({ queryId: query.id })]);
    first.close();

    const second = await freshStore('persist');
    expect((await second.listQueries()).map((q) => q.name)).toEqual(['kept']);
    expect(await second.getSales(query.id)).toHaveLength(1);
  });
});
