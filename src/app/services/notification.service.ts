import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';
import { FIREBASE_CONFIG, hasCompleteFcmWebConfig } from '../config/firebase.config';

export interface NotificationState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  fcmToken: string | null;
  fcmConfigured: boolean;
  lastMessage: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private readonly stateSubject = new BehaviorSubject<NotificationState>({
    supported: typeof window !== 'undefined' && 'Notification' in window,
    permission: typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
    fcmToken: typeof localStorage !== 'undefined' ? localStorage.getItem('uteqgram_fcm_token') : null,
    fcmConfigured: hasCompleteFcmWebConfig(),
    lastMessage: null
  });

  readonly state$ = this.stateSubject.asObservable();
  private firebaseApp: FirebaseApp | null = null;

  constructor() {
    if (typeof window !== 'undefined' && Notification?.permission === 'granted') {
      void this.initFirebaseMessaging();
    }
  }

  async enableNotifications(): Promise<{ granted: boolean; fcmToken: string | null; message: string }> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return {
        granted: false,
        fcmToken: null,
        message: 'Este navegador no soporta la API de Notificaciones.'
      };
    }

    const permission = await Notification.requestPermission();
    this.patchState({ permission });

    if (permission !== 'granted') {
      return {
        granted: false,
        fcmToken: null,
        message: 'Permiso de notificaciones rechazado por el usuario.'
      };
    }

    const token = await this.initFirebaseMessaging();

    await this.showLocalNotification('¡Notificaciones activadas en UTEQGram!', {
      body: token
        ? 'Suscripción registrada con Firebase Cloud Messaging.'
        : 'Las notificaciones locales del dispositivo están activas.',
      tag: 'uteqgram-welcome'
    });

    return {
      granted: true,
      fcmToken: token,
      message: token
        ? 'Notificaciones habilitadas y token FCM registrado en Firebase.'
        : 'Notificaciones habilitadas en el dispositivo.'
    };
  }

  async showLocalNotification(title: string, options: NotificationOptions = {}): Promise<void> {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
      return;
    }

    const payload: NotificationOptions = {
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-144x144.png',
      ...options
    };

    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, payload);
        return;
      } catch {
        void 0;
      }
    }

    new Notification(title, payload);
  }

  private async initFirebaseMessaging(): Promise<string | null> {
    if (!hasCompleteFcmWebConfig()) {
      await this.registerLocalSubscriptionRecord();
      return null;
    }

    try {
      const fcmSupported = await isSupported();
      if (!fcmSupported) {
        return null;
      }

      if (!this.firebaseApp) {
        this.firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
      }

      const messaging = getMessaging(this.firebaseApp);
      let swReg: ServiceWorkerRegistration | undefined;

      if ('serviceWorker' in navigator) {
        swReg = await navigator.serviceWorker.ready;
      }

      const vapidKey = await this.resolveVapidKey();
      const tokenOptions: { serviceWorkerRegistration?: ServiceWorkerRegistration; vapidKey?: string } = {
        serviceWorkerRegistration: swReg
      };
      if (vapidKey) {
        tokenOptions.vapidKey = vapidKey;
      }

      const token = await getToken(messaging, tokenOptions);

      if (token) {
        localStorage.setItem('uteqgram_fcm_token', token);
        this.patchState({ fcmToken: token });
        await this.saveTokenToFirebaseRtdb(token);
      }

      onMessage(messaging, (payload) => {
        const title = payload.notification?.title || 'UTEQGram';
        const body = payload.notification?.body || 'Tienes una nueva actualización en el feed.';
        this.patchState({ lastMessage: `${title}: ${body}` });
        void this.showLocalNotification(title, { body, tag: 'fcm-foreground' });
      });

      return token || null;
    } catch (err) {
      console.warn('[NotificationService] FCM registration fallback to local SW notifications:', err);
      await this.registerLocalSubscriptionRecord();
      return null;
    }
  }

  private async saveTokenToFirebaseRtdb(token: string): Promise<void> {
    if (!navigator.onLine) {
      return;
    }
    try {
      const safeKey = token.replace(/[.#$\/\[\]]/g, '_').slice(0, 64);
      await fetch(`${FIREBASE_CONFIG.databaseURL}/subscriptions/${safeKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          platform: navigator.userAgent,
          updatedAt: new Date().toISOString()
        })
      });
    } catch {
      void 0;
    }
  }

  private async registerLocalSubscriptionRecord(): Promise<void> {
    if (!navigator.onLine) {
      return;
    }
    try {
      let deviceId = localStorage.getItem('uteqgram_device_id');
      if (!deviceId) {
        deviceId = `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        localStorage.setItem('uteqgram_device_id', deviceId);
      }
      await fetch(`${FIREBASE_CONFIG.databaseURL}/subscriptions/${deviceId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'web-notification-api',
          permission: Notification.permission,
          updatedAt: new Date().toISOString()
        })
      });
    } catch {
      void 0;
    }
  }

  private async resolveVapidKey(): Promise<string> {
    if (FIREBASE_CONFIG.vapidKey) {
      return FIREBASE_CONFIG.vapidKey;
    }
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('uteqgram_vapid_key');
      if (stored) {
        return stored;
      }
    }
    try {
      const res = await fetch('/firebase-env.json', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { vapidKey?: string };
        if (data.vapidKey) {
          return data.vapidKey;
        }
      }
    } catch {
      void 0;
    }
    return '';
  }

  private patchState(partial: Partial<NotificationState>): void {
    this.stateSubject.next({
      ...this.stateSubject.value,
      ...partial
    });
  }
}
