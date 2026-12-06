import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { itemResponse, type ItemResponse } from '../../common/api-response';
import { InternalSecretGuard } from '../../common/internal-secret.guard';
import { ApplyStockDocumentDto, type ApplyResultDto } from './receipts.dto';
import { InventoryApplyService } from './receipts.service';

/**
 * API nội bộ: Supply gọi /send phiếu nhập cộng tồn; Shipping/Returns gọi hàng hoàn.
 * Chỉ dịch vụ nội bộ hợp lệ (x-internal-secret khi đã cấu hình).
 */
@Controller('internal/v1')
@UseGuards(InternalSecretGuard)
export class InventoryApplyController {
  constructor(private readonly service: InventoryApplyService) {}

  @Post('receipts/apply')
  @HttpCode(HttpStatus.OK)
  async applyReceipt(
    @Body() dto: ApplyStockDocumentDto,
  ): Promise<ItemResponse<ApplyResultDto>> {
    return itemResponse(await this.service.applyReceipt(dto));
  }

  @Post('returns/apply')
  @HttpCode(HttpStatus.OK)
  async applyReturn(
    @Body() dto: ApplyStockDocumentDto,
  ): Promise<ItemResponse<ApplyResultDto>> {
    return itemResponse(await this.service.applyReturn(dto));
  }
}
