import { afterNextRender, Component, computed, inject, signal } from '@angular/core';
import {
  PRIMARY_OUTLET,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly router = inject(Router);
  protected readonly ready = signal(false);
  protected readonly showMobileContact = computed(() => {
    const navigation = this.router.lastSuccessfulNavigation();
    const path = navigation?.finalUrl?.root.children[PRIMARY_OUTLET]?.segments ?? [];
    return path.length === 0 || (path.length === 1 && path[0].path === 'san-pham');
  });

  constructor() {
    afterNextRender(() => this.ready.set(true));
  }
}
