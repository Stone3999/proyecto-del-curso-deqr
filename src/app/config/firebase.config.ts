export interface FirebaseAppSettings {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
}

export const FIREBASE_CONFIG: FirebaseAppSettings = {
  apiKey: '',
  authDomain: 'uteq-test-aefde.firebaseapp.com',
  databaseURL: 'https://uteq-test-aefde-default-rtdb.firebaseio.com',
  projectId: 'uteq-test-aefde',
  storageBucket: 'uteq-test-aefde.firebasestorage.app',
  messagingSenderId: '',
  appId: '',
  vapidKey: ''
};

export const FALLBACK_POST_IMAGE =
  'https://firebasestorage.googleapis.com/v0/b/uteq-test-aefde.firebasestorage.app/o/sf-boat.jpg?alt=media&token=147099c2-dad4-4a39-9bba-d242da3e0ad3';

export function hasCompleteFcmWebConfig(cfg: FirebaseAppSettings = FIREBASE_CONFIG): boolean {
  return Boolean(cfg.apiKey && cfg.messagingSenderId && cfg.appId && cfg.vapidKey);
}
