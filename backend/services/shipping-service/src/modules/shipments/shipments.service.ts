import { Injectable } from '@nestjs/common';
import type { Shipment } from './shipments.entity';
import { GhnAdapter } from '../../integrations/ghn/ghn.adapter';

@Injectable()
export class ShipmentsService {
  constructor(private readonly ghn: GhnAdapter) {}
  track(code: string) { return this.ghn.track(code); }
  list(): Shipment[] {
    return [];
  }
}
