import "reflect-metadata";
import { Type } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { HttpExceptionEnvelopeFilter } from "./http-exception.filter";

export interface BootstrapOptions {
  port?: number;
  host?: string;
}

export async function bootstrap(
  module: Type<unknown>,
  name: string,
  defaultPort: number,
  options?: BootstrapOptions,
  cors?: import('@nestjs/common/interfaces/external/cors-options.interface').CorsOptions,
) {
  const app = await NestFactory.create(module);
  if (cors) app.enableCors(cors);
  app.useGlobalFilters(new HttpExceptionEnvelopeFilter());
  // The production launcher closes all apps with a single pair of signal handlers.
  if (!options) app.enableShutdownHooks();
  const server = await app.listen(
    options?.port ?? Number(process.env.PORT ?? defaultPort),
    options?.host ?? process.env.HOST ?? "127.0.0.1",
  );
  // Nest's getUrl() substitutes loopback for wildcard bind addresses.
  const { address, port } = server.address();
  const host = address.includes(":") ? `[${address}]` : address;
  console.log(`${name} listening at http://${host}:${port}`);
  return app;
}
