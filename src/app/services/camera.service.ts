import { Injectable } from '@angular/core';

export interface CapturedPhoto {
  blob: Blob;
  dataUrl: string;
}

@Injectable({
  providedIn: 'root'
})
export class CameraService {
  private activeStream: MediaStream | null = null;

  isCameraSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  }

  isGeolocationSupported(): boolean {
    return typeof navigator !== 'undefined' && 'geolocation' in navigator;
  }

  async startCamera(videoEl: HTMLVideoElement, facingMode: 'environment' | 'user' = 'environment'): Promise<MediaStream> {
    this.stopCamera();
    if (!this.isCameraSupported()) {
      throw new Error('Este navegador no soporta acceso directo a la cámara (getUserMedia).');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    });

    this.activeStream = stream;
    videoEl.srcObject = stream;
    await videoEl.play();
    return stream;
  }

  stopCamera(): void {
    if (this.activeStream) {
      for (const track of this.activeStream.getTracks()) {
        track.stop();
      }
      this.activeStream = null;
    }
  }

  async captureFromVideo(videoEl: HTMLVideoElement, maxWidth = 640): Promise<CapturedPhoto> {
    const rawWidth = videoEl.videoWidth || 640;
    const rawHeight = videoEl.videoHeight || 480;
    const scale = Math.min(1, maxWidth / rawWidth);
    const targetWidth = Math.round(rawWidth * scale);
    const targetHeight = Math.round(rawHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el contexto del lienzo para capturar la foto.');
    }

    ctx.drawImage(videoEl, 0, 0, targetWidth, targetHeight);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('No se pudo generar la imagen.'))),
        'image/jpeg',
        0.72
      );
    });

    return { blob, dataUrl };
  }

  async processImageFile(file: File, maxWidth = 640): Promise<CapturedPhoto> {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
        image.src = objectUrl;
      });

      const scale = Math.min(1, maxWidth / img.width);
      const targetWidth = Math.round(img.width * scale);
      const targetHeight = Math.round(img.height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('No se pudo procesar la imagen.');
      }

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error('No se pudo comprimir la imagen.'))),
          'image/jpeg',
          0.72
        );
      });

      return { blob, dataUrl };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async getCurrentLocationText(): Promise<string> {
    if (!this.isGeolocationSupported()) {
      throw new Error('Geolocalización no disponible en este dispositivo.');
    }

    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000
      });
    });

    const lat = pos.coords.latitude.toFixed(4);
    const lng = pos.coords.longitude.toFixed(4);

    if (navigator.onLine) {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`
        );
        if (res.ok) {
          const data = (await res.json()) as {
            address?: { city?: string; town?: string; state?: string; country?: string };
          };
          const city = data.address?.city || data.address?.town;
          const region = data.address?.state || data.address?.country;
          if (city && region) {
            return `${city}, ${region}`;
          }
          if (city || region) {
            return `${city || region}`;
          }
        }
      } catch {
        // Fallback to coordinates if reverse geocoding fails
      }
    }

    return `${lat}, ${lng}`;
  }
}
