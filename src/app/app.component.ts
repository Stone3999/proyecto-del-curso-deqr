import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NotificationService } from './services/notification.service';
import { PwaService } from './services/pwa.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AsyncPipe, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  private readonly pwaService = inject(PwaService);
  private readonly notificationService = inject(NotificationService);

  readonly canInstall$ = this.pwaService.canInstall$;
  readonly toast$ = this.pwaService.toast$;
  readonly notifState$ = this.notificationService.state$;

  drawerOpen = false;

  toggleDrawer(): void {
    this.drawerOpen = !this.drawerOpen;
  }

  closeDrawer(): void {
    this.drawerOpen = false;
  }

  async enableNotifications(): Promise<void> {
    const res = await this.notificationService.enableNotifications();
    this.pwaService.showToast(res.message);
    this.closeDrawer();
  }

  async installApp(): Promise<void> {
    await this.pwaService.promptInstall();
    this.closeDrawer();
  }
}
