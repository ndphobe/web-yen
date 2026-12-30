import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        {
          provide: HttpClient,
          useValue: { get: () => of({ status: 'ok', value: { categories: [], featured: [] } }) },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders the Vietnamese brand and direct contact links', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent?.replace(/\s+/g, ' ')).toContain(
      'Yến sào Thu Thủy',
    );
    expect(compiled.querySelector('a[href="tel:+84931140325"]')).not.toBeNull();
    expect(compiled.querySelector('a[href="https://zalo.me/0931140325"]')).not.toBeNull();
  });
});
