import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

/**
 * Khởi động supply-service kèm OpenAPI/Swagger.
 * Hợp đồng REST công bố tại /docs song song với inventory-service.
 */
async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const config = new DocumentBuilder()
    .setTitle('Supply Service')
    .setDescription(
      'Dịch vụ nhập hàng (xd_supply): REST DTO chuẩn hóa /api/v1 cho người dùng và ' +
        '/internal/v1 cho dịch vụ nội bộ; số lượng DECIMAL(18,3) dạng chuỗi, tiền VND, thời gian ISO 8601 UTC.',
    )
    .setVersion('1.0.0')
    .addTag('supply')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  await app.listen(Number(process.env.PORT ?? 3006), process.env.HOST ?? '127.0.0.1');
  console.log(`supply-service listening at ${await app.getUrl()}`);
}

void main();
