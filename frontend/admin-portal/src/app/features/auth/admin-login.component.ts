import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthFormComponent } from '../../../../../shared/auth-form.component';

@Component({
  standalone: true,
  imports: [AuthFormComponent],
  templateUrl: './admin-login.component.html',
  styleUrl: './admin-login.component.css',
})
export class AdminLoginComponent {
  readonly accessDenied = inject(ActivatedRoute).snapshot.queryParamMap.has('accessDenied');
}
