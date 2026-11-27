import { Injectable } from '@nestjs/common';
import type { Carrier } from './carriers.entity';

@Injectable()
export class CarriersService {
  list(): Carrier[] {
    return [
      {
        "id": "GHN",
        "name": "Giao Hàng Nhanh"
      }
    ];
  }
}
