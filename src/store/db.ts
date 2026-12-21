/**
 * Local storage for saved searches and their sales, in the browser's IndexedDB.
 * Nothing here talks to a network: eBay data stays on the user's machine unless
 * they export it.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SaleRecord, SavedQuery } from '../core/types';

interface Schema extends DBSchema {
  queries: { key: string; value: SavedQuery };
  sales: { key: [string, string]; value: SaleRecord; indexes: { byQuery: string } };
}

export interface Store {
  /** Saved searches, oldest first. */
  listQueries(): Promise<SavedQuery[]>;
  createQuery(name: string): Promise<SavedQuery>;
  renameQuery(id: string, name: string): Promise<void>;
  /** Deletes a saved search and every sale stored under it. */
  deleteQuery(id: string): Promise<void>;
  /** Stores sales, keeping the first copy of any item already in the same search. */
  addSales(records: readonly SaleRecord[]): Promise<{ added: number; duplicates: number }>;
  getSales(queryId: string): Promise<SaleRecord[]>;
  close(): void;
}

// The database keeps the project's earlier name so saved searches survive the rename.
export async function openStore(name = 'sold-price-analyzer'): Promise<Store> {
  const db: IDBPDatabase<Schema> = await openDB<Schema>(name, 1, {
    upgrade(database) {
      database.createObjectStore('queries', { keyPath: 'id' });
      const sales = database.createObjectStore('sales', { keyPath: ['queryId', 'itemId'] });
      sales.createIndex('byQuery', 'queryId');
    },
  });

  return {
    async listQueries() {
      const queries = await db.getAll('queries');
      return queries.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },

    async createQuery(queryName) {
      const query: SavedQuery = { id: crypto.randomUUID(), name: queryName, createdAt: new Date().toISOString() };
      await db.put('queries', query);
      return query;
    },

    async renameQuery(id, newName) {
      const query = await db.get('queries', id);
      if (query) await db.put('queries', { ...query, name: newName });
    },

    async deleteQuery(id) {
      const tx = db.transaction(['queries', 'sales'], 'readwrite');
      await tx.objectStore('queries').delete(id);
      const keys = await tx.objectStore('sales').index('byQuery').getAllKeys(id);
      await Promise.all(keys.map((key) => tx.objectStore('sales').delete(key)));
      await tx.done;
    },

    async addSales(records) {
      const tx = db.transaction('sales', 'readwrite');
      let added = 0;
      let duplicates = 0;
      for (const record of records) {
        if (await tx.store.getKey([record.queryId, record.itemId])) duplicates++;
        else {
          await tx.store.add(record);
          added++;
        }
      }
      await tx.done;
      return { added, duplicates };
    },

    getSales: (queryId) => db.getAllFromIndex('sales', 'byQuery', queryId),

    close: () => db.close(),
  };
}
