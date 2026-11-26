import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { navItems } from './app.routes';
import { ActorService, type ActorRole } from './core/services/actor.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" routerLink="/catalog">
          <span class="brand-mark">XD</span>
          <span class="brand-text">
            XD Manager
            <small>Quản trị kho</small>
          </span>
        </a>
        <label class="role-switch">
          <span class="role-label">Vai trò</span>
          <span
            class="role-select-wrap"
            [class.role-warehouse]="role() === 'WAREHOUSE'"
            [class.role-admin]="role() === 'ADMIN'"
          >
            <select class="role-select" [value]="role()" (change)="onRoleChange($event)" aria-label="Chọn vai trò">
              @for (option of roles; track option) {
                <option [value]="option">{{ option }}</option>
              }
            </select>
          </span>
        </label>
      </div>
      <nav class="tabs" aria-label="Điều hướng quản trị">
        @for (item of navItems; track item.path) {
          <a class="tab" [routerLink]="'/' + item.path" routerLinkActive="active">{{ item.title }}</a>
        }
      </nav>
    </header>
    <main class="page"><router-outlet /></main>
  `,
})
export class AppComponent {
  private readonly actor = inject(ActorService);

  readonly navItems = navItems;
  readonly roles = this.actor.roles;
  readonly role = this.actor.role;

  onRoleChange(event: Event): void {
    this.actor.setRole((event.target as HTMLSelectElement).value as ActorRole);
  }
}
