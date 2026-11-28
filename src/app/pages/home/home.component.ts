import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CameraService, CapturedPhoto } from '../../services/camera.service';
import { NotificationService } from '../../services/notification.service';
import { PostsService } from '../../services/posts.service';
import { PwaService } from '../../services/pwa.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [AsyncPipe, DatePipe, FormsModule],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit, OnDestroy {
  private readonly postsService = inject(PostsService);
  private readonly cameraService = inject(CameraService);
  private readonly notificationService = inject(NotificationService);
  private readonly pwaService = inject(PwaService);

  @ViewChild('videoPreview') videoPreview?: ElementRef<HTMLVideoElement>;

  readonly posts$ = this.postsService.posts$;
  readonly pendingCount$ = this.postsService.pendingCount$;
  readonly loading$ = this.postsService.loading$;
  readonly isOnline$ = this.pwaService.isOnline$;

  isModalOpen = false;
  title = '';
  location = '';
  isSubmitting = false;

  cameraActive = false;
  cameraError: string | null = null;
  facingMode: 'environment' | 'user' = 'environment';
  capturedPhoto: CapturedPhoto | null = null;
  locating = false;

  ngOnInit(): void {
    void this.postsService.loadPosts();
  }

  ngOnDestroy(): void {
    this.cameraService.stopCamera();
  }

  openModal(): void {
    this.isModalOpen = true;
    this.cameraError = null;
    void this.pwaService.promptInstall();
    setTimeout(() => {
      void this.startCamera();
    }, 150);
  }

  closeModal(): void {
    this.cameraService.stopCamera();
    this.cameraActive = false;
    this.isModalOpen = false;
  }

  async startCamera(): Promise<void> {
    if (!this.videoPreview?.nativeElement) {
      return;
    }
    this.cameraError = null;
    try {
      await this.cameraService.startCamera(this.videoPreview.nativeElement, this.facingMode);
      this.cameraActive = true;
    } catch (err) {
      this.cameraActive = false;
      this.cameraError =
        err instanceof Error
          ? err.message
          : 'No se pudo acceder a la cámara. Puedes seleccionar una imagen manualmente.';
    }
  }

  async switchCamera(): Promise<void> {
    this.facingMode = this.facingMode === 'environment' ? 'user' : 'environment';
    await this.startCamera();
  }

  async capturePhoto(): Promise<void> {
    if (!this.videoPreview?.nativeElement || !this.cameraActive) {
      return;
    }
    try {
      this.capturedPhoto = await this.cameraService.captureFromVideo(this.videoPreview.nativeElement);
      this.cameraService.stopCamera();
      this.cameraActive = false;
    } catch (err) {
      this.cameraError = err instanceof Error ? err.message : 'Error al capturar la fotografía.';
    }
  }

  retakePhoto(): void {
    this.capturedPhoto = null;
    setTimeout(() => {
      void this.startCamera();
    }, 100);
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    try {
      this.capturedPhoto = await this.cameraService.processImageFile(file);
      this.cameraService.stopCamera();
      this.cameraActive = false;
      this.cameraError = null;
    } catch (err) {
      this.cameraError = err instanceof Error ? err.message : 'Archivo de imagen inválido.';
    }
  }

  async detectLocation(): Promise<void> {
    this.locating = true;
    try {
      this.location = await this.cameraService.getCurrentLocationText();
      this.pwaService.showToast('Ubicación detectada correctamente.');
    } catch (err) {
      this.pwaService.showToast(
        err instanceof Error ? err.message : 'No se pudo obtener la ubicación del dispositivo.'
      );
    } finally {
      this.locating = false;
    }
  }

  async submitPost(): Promise<void> {
    if (!this.title.trim() || !this.location.trim()) {
      this.pwaService.showToast('Ingresa un título y una ubicación válidos.');
      return;
    }

    this.isSubmitting = true;
    try {
      const result = await this.postsService.createPost({
        title: this.title,
        location: this.location,
        imageBlob: this.capturedPhoto?.blob ?? null,
        imageDataUrl: this.capturedPhoto?.dataUrl ?? null
      });

      const postedTitle = this.title.trim();
      this.title = '';
      this.location = '';
      this.capturedPhoto = null;
      this.closeModal();

      if (result === 'sent') {
        this.pwaService.showToast('Publicación publicada en Firebase.');
        await this.notificationService.showLocalNotification('Nuevo momento en UTEQGram', {
          body: `Se publicó "${postedTitle}" correctamente.`,
          tag: 'post-published'
        });
      } else if (result === 'queued') {
        this.pwaService.showToast('Publicación guardada; se sincronizará en segundo plano.');
      } else {
        this.pwaService.showToast('Sin conexión: publicación guardada en IndexedDB para sincronizar luego.');
      }
    } catch {
      this.pwaService.showToast('No se pudo guardar la publicación.');
    } finally {
      this.isSubmitting = false;
    }
  }

  async forceSync(): Promise<void> {
    const ok = await this.postsService.syncPendingPosts();
    if (ok) {
      await this.postsService.loadPosts();
      this.pwaService.showToast('Publicaciones pendientes sincronizadas con Firebase.');
    } else {
      this.pwaService.showToast('Aún sin conexión; las publicaciones siguen en cola.');
    }
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.dataset['fallbackApplied']) {
      img.dataset['fallbackApplied'] = 'true';
      img.src = '/src/images/main-image.jpg';
    }
  }
}
