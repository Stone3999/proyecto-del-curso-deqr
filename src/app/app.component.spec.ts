import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { routes } from './app.routes';
import { CameraService } from './services/camera.service';
import { IdbService } from './services/idb.service';
import { NotificationService } from './services/notification.service';
import { HomeComponent } from './pages/home/home.component';
import { HelpComponent } from './pages/help/help.component';
import { NotificationsComponent } from './pages/notifications/notifications.component';

describe('UTEQGram Angular PWA Suite', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent, HomeComponent, HelpComponent, NotificationsComponent],
      providers: [provideRouter(routes)]
    }).compileComponents();
  });

  it('should create the root AppComponent', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render UTEQGram brand title in the header', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.mdl-layout-title')?.textContent).toContain('UTEQGram');
  });

  it('should close the drawer from its close button', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    compiled.querySelector<HTMLElement>('.mdl-layout__drawer-button')?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mdl-layout__drawer')?.classList.contains('is-visible')).toBeTrue();

    compiled.querySelector<HTMLButtonElement>('.drawer-close-button')?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mdl-layout__drawer')?.classList.contains('is-visible')).toBeFalse();
  });

  it('should instantiate HomeComponent, HelpComponent, and NotificationsComponent', () => {
    const home = TestBed.createComponent(HomeComponent).componentInstance;
    const help = TestBed.createComponent(HelpComponent).componentInstance;
    const notif = TestBed.createComponent(NotificationsComponent).componentInstance;
    expect(home).toBeTruthy();
    expect(help).toBeTruthy();
    expect(notif).toBeTruthy();
  });

  it('should provide CameraService, IdbService, and NotificationService', () => {
    const camera = TestBed.inject(CameraService);
    const idb = TestBed.inject(IdbService);
    const notif = TestBed.inject(NotificationService);
    expect(camera).toBeTruthy();
    expect(idb).toBeTruthy();
    expect(notif).toBeTruthy();
  });

  it('should write and read a post in IndexedDB local store', async () => {
    const idb = TestBed.inject(IdbService);
    const testPost = {
      id: 'unit-test-post',
      title: 'Prueba IDB',
      location: 'UTEQ',
      image: '/src/images/sf-boat.jpg'
    };
    await idb.writePost('posts', testPost);
    const all = await idb.readAll('posts');
    expect(all.some((p) => p.id === 'unit-test-post')).toBeTrue();
    await idb.deleteItem('posts', 'unit-test-post');
  });
});
