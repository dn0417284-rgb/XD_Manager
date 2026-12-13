import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { apiErrorMessage, AuthState } from '../../../../../shared/auth-state';
import { ProductReviewsApiService, type ProductReview, type ProductReviewList } from '../../core/product-reviews-api.service';

@Component({
  selector: 'app-product-reviews',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './product-reviews.component.html',
  styleUrl: './product-reviews.component.css',
})
export class ProductReviewsComponent {
  readonly productId = input.required<string>();
  private readonly api = inject(ProductReviewsApiService);
  private readonly auth = inject(AuthState);
  readonly result = signal<ProductReviewList | null>(null);
  readonly eligibility = signal<{ eligible: boolean; reviewed: boolean } | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  rating = 5;
  comment = '';
  private generation = 0;

  constructor() {
    effect(() => {
      const id = this.productId();
      const isCustomer = this.auth.user()?.roles.includes('CUSTOMER') ?? false;
      this.load(id, isCustomer);
    });
  }

  stars(rating: number) { return '★'.repeat(rating) + '☆'.repeat(5 - rating); }
  starsForAverage(rating: number) { return this.stars(Math.round(rating)); }
  authUserIsCustomer() { return this.auth.hasRole('CUSTOMER'); }

  submit() {
    if (this.saving() || !this.eligibility()?.eligible) return;
    this.saving.set(true);
    this.error.set('');
    this.success.set('');
    this.api.create(this.productId(), this.rating, this.comment).subscribe({
      next: () => {
        this.saving.set(false);
        this.success.set('Cảm ơn bạn đã chia sẻ đánh giá.');
        this.comment = '';
        this.eligibility.set({ eligible: false, reviewed: true });
        this.refreshReviews();
      },
      error: error => { this.saving.set(false); this.error.set(apiErrorMessage(error, 'Không gửi được đánh giá.')); },
    });
  }

  private load(id: string, isCustomer: boolean) {
    const generation = ++this.generation;
    this.loading.set(true);
    this.error.set('');
    this.api.list(id).subscribe({
      next: result => { if (generation === this.generation) { this.result.set(result); this.loading.set(false); } },
      error: error => { if (generation === this.generation) { this.error.set(apiErrorMessage(error, 'Không tải được đánh giá.')); this.loading.set(false); } },
    });
    this.eligibility.set(null);
    if (!isCustomer) return;
    this.api.eligibility(id).subscribe({
      next: result => { if (generation === this.generation) this.eligibility.set(result); },
      error: error => { if (generation === this.generation) this.error.set(apiErrorMessage(error, 'Không kiểm tra được điều kiện đánh giá.')); },
    });
  }

  private refreshReviews() {
    this.api.list(this.productId()).subscribe({
      next: result => this.result.set(result),
      error: error => this.error.set(apiErrorMessage(error, 'Đã gửi đánh giá nhưng chưa tải lại được danh sách.')),
    });
  }
}
