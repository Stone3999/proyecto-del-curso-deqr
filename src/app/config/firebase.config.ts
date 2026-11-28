export interface FirebaseAppSettings {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId: string;
  vapidKey: string;
}

export const FIREBASE_CONFIG: FirebaseAppSettings = {
  apiKey: 'AIzaSyDU7tMPpLzC42LT5RsBBN-ae8Jl59xfBAY',
  authDomain: 'uteq-test-aefde.firebaseapp.com',
  databaseURL: 'https://uteq-test-aefde-default-rtdb.firebaseio.com',
  projectId: 'uteq-test-aefde',
  storageBucket: 'uteq-test-aefde.firebasestorage.app',
  messagingSenderId: '912335287802',
  appId: '1:912335287802:web:c82c5b003fc688b98da043',
  measurementId: 'G-CX6HCK87TX',
  vapidKey: ''
};

export const FALLBACK_POST_IMAGE =
  'https://firebasestorage.googleapis.com/v0/b/uteq-test-aefde.firebasestorage.app/o/sf-boat.jpg?alt=media&token=147099c2-dad4-4a39-9bba-d242da3e0ad3';

export function hasCompleteFcmWebConfig(cfg: FirebaseAppSettings = FIREBASE_CONFIG): boolean {
  return Boolean(cfg.apiKey && cfg.messagingSenderId && cfg.appId);
}
