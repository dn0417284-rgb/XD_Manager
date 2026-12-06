import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

/**
 * Khởi động inventory-service kèm OpenAPI/Swagger.
 * Hợp đồng REST công bố tại /docs để bên gọi độc lập về cài đặt bên trong.
 */
async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const config = new DocumentBuilder()
    .setTitle('Inventory Service')
    .setDescription(
      'Dịch vụ kho (xd_inventory): REST DTO chuẩn hóa /api/v1 cho người dùng và ' +
        '/internal/v1 cho dịch vụ nội bộ; số lượng DECIMAL(18,3) dạng chuỗi, thời gian ISO 8601 UTC.',
    )
    .setVersion('1.0.0')
    .addTag('inventory')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  await app.listen(Number(process.env.PORT ?? 3003), process.env.HOST ?? '127.0.0.1');
  console.log(`inventory-service listening at ${await app.getUrl()}`);
}

void main();
