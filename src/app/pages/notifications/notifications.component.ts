import { AsyncPipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { NotificationService } from '../../services/notification.service';
import { PostsService } from '../../services/posts.service';
import { PwaService } from '../../services/pwa.service';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [AsyncPipe],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.css'
})
export class NotificationsComponent implements OnInit {
  private readonly notificationService = inject(NotificationService);
  private readonly postsService = inject(PostsService);
  private readonly pwaService = inject(PwaService);

  readonly notifState$ = this.notificationService.state$;
  readonly posts$ = this.postsService.posts$;
  readonly pendingCount$ = this.postsService.pendingCount$;
  readonly isOnline$ = this.pwaService.isOnline$;

  ngOnInit(): void {
    void this.postsService.loadPosts();
  }

  async enable(): Promise<void> {
    const res = await this.notificationService.enableNotifications();
    this.pwaService.showToast(res.message);
  }

  async sendTest(): Promise<void> {
    await this.notificationService.showLocalNotification('Prueba de UTEQGram', {
      body: 'Las notificaciones push/locales y el Service Worker funcionan correctamente.',
      tag: 'uteqgram-test'
    });
    this.pwaService.showToast('Notificación de prueba enviada.');
  }

  async syncNow(): Promise<void> {
    const ok = await this.postsService.syncPendingPosts();
    await this.postsService.loadPosts();
    this.pwaService.showToast(
      ok ? 'Sincronización con Firebase completada.' : 'No se pudo completar la sincronización.'
    );
  }

  async clearCache(): Promise<void> {
    await this.postsService.clearLocalCache();
    await this.postsService.loadPosts();
    this.pwaService.showToast('Caché local de IndexedDB reiniciada.');
  }
}
