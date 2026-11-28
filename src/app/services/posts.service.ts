import { Injectable, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { FALLBACK_POST_IMAGE, FIREBASE_CONFIG } from '../config/firebase.config';
import { Post } from '../models/post.model';
import { IdbService } from './idb.service';

export type SyncResult = 'sent' | 'queued' | 'offline';

@Injectable({
  providedIn: 'root'
})
export class PostsService {
  private readonly idb = inject(IdbService);
  private readonly postsUrl = `${FIREBASE_CONFIG.databaseURL}/post.json`;

  private readonly postsSubject = new BehaviorSubject<Post[]>([]);
  readonly posts$ = this.postsSubject.asObservable();

  private readonly pendingCountSubject = new BehaviorSubject<number>(0);
  readonly pendingCount$ = this.pendingCountSubject.asObservable();

  private readonly loadingSubject = new BehaviorSubject<boolean>(false);
  readonly loading$ = this.loadingSubject.asObservable();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        void this.syncPendingPosts().then(() => this.loadPosts());
      });
    }
  }

  async loadPosts(): Promise<void> {
    this.loadingSubject.next(true);
    let networkReceived = false;

    try {
      const [cachedPosts, pendingPosts] = await Promise.all([
        this.idb.readAll('posts'),
        this.idb.readAll('sync-posts')
      ]);
      this.pendingCountSubject.next(pendingPosts.length);

      if (cachedPosts.length > 0 && !networkReceived) {
        this.postsSubject.next(this.mergeAndSort(cachedPosts, pendingPosts));
      }
    } catch (err) {
      console.warn('[PostsService] Error reading IndexedDB cache:', err);
    }

    try {
      const response = await fetch(this.postsUrl);
      if (!response.ok) {
        throw new Error(`Firebase RTDB request failed with status ${response.status}`);
      }
      const data = (await response.json()) as Record<string, Post> | null;
      networkReceived = true;

      const remotePosts: Post[] = data
        ? Object.keys(data)
            .map((key) => data[key])
            .filter((item): item is Post => Boolean(item && item.title))
        : [];

      const pendingPosts = await this.idb.readAll('sync-posts');
      const merged = this.mergeAndSort(remotePosts, pendingPosts);
      await this.idb.replaceAllPosts(merged);
      this.pendingCountSubject.next(pendingPosts.length);
      this.postsSubject.next(merged);
    } catch (err) {
      console.warn('[PostsService] Network unreachable; keeping offline/local posts.', err);
    } finally {
      this.loadingSubject.next(false);
    }
  }

  async createPost(input: { title: string; location: string; imageBlob?: Blob | null; imageDataUrl?: string | null }): Promise<SyncResult> {
    const id = new Date().toISOString();
    let imageUrl = input.imageDataUrl || FALLBACK_POST_IMAGE;

    if (input.imageBlob && navigator.onLine) {
      const uploadedUrl = await this.tryUploadToFirebaseStorage(id, input.imageBlob);
      if (uploadedUrl) {
        imageUrl = uploadedUrl;
      }
    }

    const post: Post = {
      id,
      title: input.title.trim(),
      location: input.location.trim(),
      image: imageUrl,
      createdAt: id
    };

    await this.idb.savePostForSync(post);
    await this.refreshFromIdb();

    const syncResult = await this.triggerSync();
    if (navigator.onLine) {
      this.scheduleSyncConfirmation(post.id);
    }
    return syncResult;
  }

  async triggerSync(): Promise<SyncResult> {
    if (!navigator.onLine) {
      return 'offline';
    }

    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      try {
        const registration = await navigator.serviceWorker.ready;
        const syncReg = registration as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        };
        if (syncReg.sync) {
          await syncReg.sync.register('sync-new-posts');
          const sentNow = await this.syncPendingPosts();
          return sentNow ? 'sent' : 'queued';
        }
      } catch {
        void 0;
      }
    }

    const ok = await this.syncPendingPosts();
    return ok ? 'sent' : 'offline';
  }

  async syncPendingPosts(): Promise<boolean> {
    const pending = await this.idb.readAll('sync-posts');
    if (pending.length === 0) {
      await this.refreshFromIdb();
      return true;
    }

    try {
      await Promise.all(
        pending.map(async (post) => {
          const postId = post.id.replace(/[.#$\/\[\]]/g, '_');
          const res = await fetch(`${FIREBASE_CONFIG.databaseURL}/post/${encodeURIComponent(postId)}.json`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json'
            },
            body: JSON.stringify({
              id: post.id,
              title: post.title,
              location: post.location,
              image: post.image
            })
          });

          if (!res.ok) {
            throw new Error(`Sync failed with status ${res.status}`);
          }

          await this.idb.deleteItem('sync-posts', post.id);
        })
      );

      await this.refreshFromIdb();
      const remaining = await this.idb.readAll('sync-posts');
      return remaining.length === 0;
    } catch (err) {
      console.warn('[PostsService] Sync deferred; posts remain in IndexedDB.', err);
      return false;
    }
  }

  async clearLocalCache(): Promise<void> {
    await this.idb.clearStore('posts');
    await this.idb.clearStore('sync-posts');
    this.pendingCountSubject.next(0);
    this.postsSubject.next([]);
  }

  private scheduleSyncConfirmation(postId: string, attempt = 0): void {
    if (typeof window === 'undefined' || !navigator.onLine || attempt >= 10) {
      return;
    }

    setTimeout(() => {
      void this.verifyPostUploaded(postId, attempt);
    }, 1000);
  }

  private async verifyPostUploaded(postId: string, attempt: number): Promise<void> {
    if (!navigator.onLine) {
      return;
    }

    try {
      const firebaseKey = postId.replace(/[.#$\/\[\]]/g, '_');
      const res = await fetch(`${FIREBASE_CONFIG.databaseURL}/post/${encodeURIComponent(firebaseKey)}.json`);

      if (res.ok) {
        const remotePost = (await res.json()) as Post | null;
        if (remotePost && remotePost.id) {
          await this.idb.deleteItem('sync-posts', postId);
          await this.idb.writePost('posts', { ...remotePost, synced: true });
          await this.refreshFromIdb();
          return;
        }
      }

      const syncedNow = await this.syncPendingPosts();
      if (!syncedNow) {
        this.scheduleSyncConfirmation(postId, attempt + 1);
      }
    } catch {
      this.scheduleSyncConfirmation(postId, attempt + 1);
    }
  }

  private async refreshFromIdb(): Promise<void> {
    const [allPosts, pendingPosts] = await Promise.all([
      this.idb.readAll('posts'),
      this.idb.readAll('sync-posts')
    ]);
    this.pendingCountSubject.next(pendingPosts.length);
    this.postsSubject.next(this.mergeAndSort(allPosts, pendingPosts));
  }

  private async tryUploadToFirebaseStorage(id: string, blob: Blob): Promise<string | null> {
    try {
      const safeName = `posts/${id.replace(/[:.]/g, '-')}.jpg`;
      const uploadUrl = `https://firebasestorage.googleapis.com/v0/b/${FIREBASE_CONFIG.storageBucket}/o?uploadType=media&name=${encodeURIComponent(safeName)}`;
      const res = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'Content-Type': blob.type || 'image/jpeg'
        },
        body: blob
      });

      if (!res.ok) {
        return null;
      }

      const meta = (await res.json()) as { name?: string; downloadTokens?: string };
      if (!meta.name) {
        return null;
      }

      const tokenQuery = meta.downloadTokens ? `&token=${meta.downloadTokens}` : '';
      return `https://firebasestorage.googleapis.com/v0/b/${FIREBASE_CONFIG.storageBucket}/o/${encodeURIComponent(meta.name)}?alt=media${tokenQuery}`;
    } catch {
      return null;
    }
  }

  private mergeAndSort(basePosts: Post[], pendingPosts: Post[]): Post[] {
    const map = new Map<string, Post>();
    for (const post of basePosts) {
      map.set(post.id, { ...post, synced: true });
    }
    for (const pending of pendingPosts) {
      map.set(pending.id, { ...pending, synced: false });
    }
    return Array.from(map.values()).sort((a, b) => b.id.localeCompare(a.id));
  }
}
