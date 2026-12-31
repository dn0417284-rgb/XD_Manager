import { apiOriginInterceptor } from '../../shared/api-origin';
import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localeVi from '@angular/common/locales/vi';
import { inject, LOCALE_ID, provideAppInitializer } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { authInterceptor, AuthState } from '../../shared/auth-state';

registerLocaleData(localeVi);

void bootstrapApplication(AppComponent, {
  providers: [provideHttpClient(withInterceptors([authInterceptor, apiOriginInterceptor])), provideRouter(routes, withInMemoryScrolling({ anchorScrolling: 'enabled' })), provideAppInitializer(() => inject(AuthState).restore()), { provide: LOCALE_ID, useValue: 'vi' }],
}).catch(console.error);
