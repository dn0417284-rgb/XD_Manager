import "reflect-metadata";
import { Type } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { HttpExceptionEnvelopeFilter } from "./http-exception.filter";

export async function bootstrap(
  module: Type<unknown>,
  name: string,
  defaultPort: number,
  cors?: import('@nestjs/common/interfaces/external/cors-options.interface').CorsOptions,
) {
  const app = await NestFactory.create(module);
  if (cors) app.enableCors(cors);
  app.useGlobalFilters(new HttpExceptionEnvelopeFilter());
  app.enableShutdownHooks();
  const server = await app.listen(
    Number(process.env.PORT ?? defaultPort),
    process.env.HOST ?? "127.0.0.1",
  );
  // Nest's getUrl() substitutes loopback for wildcard bind addresses.
  const { address, port } = server.address();
  const host = address.includes(":") ? `[${address}]` : address;
  console.log(`${name} listening at http://${host}:${port}`);
}
