import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface ProductReview {
  id: string;
  rating: number;
  comment: string | null;
  reviewer: string;
  createdAt: string;
}

export interface ProductReviewList {
  reviews: ProductReview[];
  averageRating: number;
  reviewCount: number;
}

@Injectable({ providedIn: 'root' })
export class ProductReviewsApiService {
  private readonly http = inject(HttpClient);

  list(productId: string) {
    return this.http.get<ProductReviewList>(`/api/products/${encodeURIComponent(productId)}/reviews`);
  }

  eligibility(productId: string) {
    return this.http.get<{ review: ProductReview | null; canReview: boolean; eligible: boolean; reviewed: boolean }>(`/api/products/${encodeURIComponent(productId)}/reviews/me`);
  }

  create(productId: string, rating: number, comment: string) {
    return this.http.post<ProductReview>(`/api/products/${encodeURIComponent(productId)}/reviews`, { rating, comment });
  }
}
