import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home.component';
import { HelpComponent } from './pages/help/help.component';
import { NotificationsComponent } from './pages/notifications/notifications.component';

export const routes: Routes = [
  { path: '', component: HomeComponent, title: 'UTEQGram — Inicio' },
  { path: 'notifications', component: NotificationsComponent, title: 'UTEQGram — Notificaciones' },
  { path: 'help', component: HelpComponent, title: 'UTEQGram — Ayuda' },
  { path: '**', redirectTo: '' }
];
