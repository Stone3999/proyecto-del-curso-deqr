import { Injectable } from '@angular/core';
import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { Post } from '../models/post.model';

interface UteqgramDb extends DBSchema {
  posts: {
    key: string;
    value: Post;
  };
  'sync-posts': {
    key: string;
    value: Post;
  };
}

@Injectable({
  providedIn: 'root'
})
export class IdbService {
  private readonly dbName = 'posts-store';
  private readonly dbVersion = 2;
  private dbPromise: Promise<IDBPDatabase<UteqgramDb>> | null = null;

  private getDb(): Promise<IDBPDatabase<UteqgramDb>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<UteqgramDb>(this.dbName, this.dbVersion, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('posts')) {
            db.createObjectStore('posts', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('sync-posts')) {
            db.createObjectStore('sync-posts', { keyPath: 'id' });
          }
        }
      });
    }
    return this.dbPromise;
  }

  async writePost(storeName: 'posts' | 'sync-posts', post: Post): Promise<void> {
    const db = await this.getDb();
    await db.put(storeName, post);
  }

  async replaceAllPosts(posts: Post[]): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction('posts', 'readwrite');
    await tx.store.clear();
    for (const post of posts) {
      await tx.store.put(post);
    }
    await tx.done;
  }

  async savePostForSync(post: Post): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(['posts', 'sync-posts'], 'readwrite');
    await tx.objectStore('posts').put(post);
    await tx.objectStore('sync-posts').put(post);
    await tx.done;
  }

  async readAll(storeName: 'posts' | 'sync-posts'): Promise<Post[]> {
    if (typeof indexedDB === 'undefined') {
      return [];
    }
    const db = await this.getDb();
    return db.getAll(storeName);
  }

  async deleteItem(storeName: 'posts' | 'sync-posts', id: string): Promise<void> {
    const db = await this.getDb();
    await db.delete(storeName, id);
  }

  async clearStore(storeName: 'posts' | 'sync-posts'): Promise<void> {
    const db = await this.getDb();
    await db.clear(storeName);
  }
}
