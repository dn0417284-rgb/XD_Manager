import {
  All,
  BadGatewayException,
  Controller,
  Get,
  NotFoundException,
  Req,
  Res,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { serviceFetch, serviceOrigin } from "../../../shared/service-http";
import {
  GatewayAuthService,
  type AuthRoutePolicy,
} from "../auth/gateway-auth.service";
import { ChatSocketGateway } from "./chat-socket.gateway";

interface RouteDefinition extends AuthRoutePolicy {
  method: string;
  path: RegExp;
  port: number;
  upstreamPath?: string;
  upstreamPrefix?: string;
  actorRole?: string;
}

const routes: RouteDefinition[] = [
  {
    method: "POST",
    path: /^\/v1\/admin\/payment-relay\/register$/,
    service: "payment",
    port: 3009,
    // Payment verifies a short-lived machine signature, not a browser session.
  },
  ...["GET", "POST"].map(method => ({
    method,
    path: /^\/v1\/admin\/payment-relay$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["ADMIN"],
  })),
  {
    method: "GET",
    path: /^\/public\/inventory\/availability$/,
    upstreamPath: "/public/v1/inventory/availability",
    service: "inventory",
    port: 3003,
  },
  {
    method: "GET",
    path: /^\/(?:v1\/)?roles$/,
    service: "identity",
    port: 3001,
    upstreamPath: "/roles",
  },
  {
    method: "POST",
    path: /^\/v1\/auth\/(register|login|refresh|google)$/,
    service: "identity",
    port: 3001,
  },
  {
    method: "POST",
    path: /^\/v1\/auth\/otp\/(send|verify)$/,
    service: "identity",
    port: 3001,
  },
  {
    method: "POST",
    path: /^\/v1\/auth\/(logout|change-password)$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/me$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "PATCH",
    path: /^\/v1\/me$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/admin\/owners$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "POST",
    path: /^\/v1\/admin\/owners$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "PATCH",
    path: /^\/v1\/admin\/owners\/[0-9a-f-]{36}\/status$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/staff$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "POST",
    path: /^\/v1\/staff$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "PATCH",
    path: /^\/v1\/staff\/[0-9a-f-]{36}$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "POST",
    path: /^\/v1\/staff\/[0-9a-f-]{36}\/reset-password$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/admin\/customers$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "PATCH",
    path: /^\/v1\/admin\/customers\/[0-9a-f-]{36}\/status$/,
    service: "identity",
    port: 3001,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/inventory(?:\/.*)?$/,
    service: "inventory",
    port: 3003,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "POST",
    path: /^\/v1\/inventory(?:\/.*)?$/,
    service: "inventory",
    port: 3003,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "PATCH",
    path: /^\/v1\/inventory(?:\/.*)?$/,
    service: "inventory",
    port: 3003,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "GET",
    path: /^\/v1\/suppliers(?:\/.*)?$/,
    service: "supply",
    port: 3006,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "POST",
    path: /^\/v1\/suppliers(?:\/.*)?$/,
    service: "supply",
    port: 3006,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER"],
  },
  {
    method: "PATCH",
    path: /^\/v1\/suppliers(?:\/.*)?$/,
    service: "supply",
    port: 3006,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER"],
  },
  {
    method: "PUT",
    path: /^\/v1\/suppliers(?:\/.*)?$/,
    service: "supply",
    port: 3006,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER"],
  },
  {
    method: "GET",
    path: /^\/v1\/receipts(?:\/.*)?$/,
    service: "supply",
    port: 3006,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "POST",
    path: /^\/v1\/receipts(?:\/.*)?$/,
    service: "supply",
    port: 3006,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "PATCH",
    path: /^\/v1\/receipts(?:\/.*)?$/,
    service: "supply",
    port: 3006,
    authenticated: true,
    upstreamPrefix: "/api",
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "GET",
    path: /^\/v1\/admin\/customers\/profiles$/,
    service: "customer",
    port: 3008,
    authenticated: true,
    roles: ["ADMIN"],
  },
  {
    method: "GET",
    path: /^\/v1\/customers\/me$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "PATCH",
    path: /^\/v1\/customers\/me$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/customers\/me\/addresses$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "POST",
    path: /^\/v1\/customers\/me\/addresses$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "PATCH",
    path: /^\/v1\/customers\/me\/addresses\/[0-9a-f-]{36}$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "DELETE",
    path: /^\/v1\/customers\/me\/addresses\/[0-9a-f-]{36}$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/chat\/conversations\/me$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/chat\/conversations$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/chat\/conversations\/[0-9a-f-]{36}\/messages$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "POST",
    path: /^\/v1\/chat\/conversations\/[0-9a-f-]{36}\/messages$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/v1\/chat\/attachments\/[0-9a-f-]{36}$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "POST",
    path: /^\/v1\/chat\/conversations\/[0-9a-f-]{36}\/read$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "PATCH",
    path: /^\/v1\/chat\/conversations\/[0-9a-f-]{36}\/status$/,
    service: "customer",
    port: 3008,
    authenticated: true,
  },
  {
    method: "GET",
    path: /^\/cart$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "PUT",
    path: /^\/cart\/items\/[A-Za-z0-9_-]+$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "DELETE",
    path: /^\/cart(?:\/items\/[A-Za-z0-9_-]+)?$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "GET",
    path: /^\/products\/[A-Za-z0-9_-]+\/reviews$/,
    service: "catalog",
    port: 3002,
  },
  {
    method: "GET",
    path: /^\/products\/[A-Za-z0-9_-]+\/reviews\/me$/,
    service: "catalog",
    port: 3002,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "POST",
    path: /^\/products\/[A-Za-z0-9_-]+\/reviews$/,
    service: "catalog",
    port: 3002,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "GET",
    path: /^\/v1\/catalog\/products$/,
    service: "catalog",
    port: 3002,
    upstreamPath: "/products",
  },
  {
    method: "GET",
    path: /^\/(?:products(?:\/[A-Za-z0-9_-]+)?|categories)$/,
    service: "catalog",
    port: 3002,
  },
  {
    method: "POST",
    path: /^\/(?:products|categories)$/,
    service: "catalog",
    port: 3002,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "PATCH",
    path: /^\/(?:products|categories)\/[A-Za-z0-9_-]+$/,
    service: "catalog",
    port: 3002,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "DELETE",
    path: /^\/(?:products|categories)\/[A-Za-z0-9_-]+$/,
    service: "catalog",
    port: 3002,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "POST",
    path: /^\/product-demands$/,
    service: "catalog",
    port: 3002,
  },
  {
    method: "GET",
    path: /^\/product-demands$/,
    service: "catalog",
    port: 3002,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "GET",
    path: /^\/stock$/,
    service: "inventory",
    port: 3003,
    authenticated: true,
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "GET",
    path: /^\/orders\/me$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "GET",
    path: /^\/orders\/returns$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "GET",
    path: /^\/orders\/cod-quota$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "GET",
    path: /^\/orders$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "GET",
    path: /^\/orders\/[0-9a-f-]{36}$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER", "OWNER", "WAREHOUSE"],
  },
  {
    method: "GET",
    path: /^\/orders\/[0-9a-f-]{36}\/payment$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "POST",
    path: /^\/orders\/[0-9a-f-]{36}\/payment\/confirm-cod$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "POST",
    path: /^\/orders\/[0-9a-f-]{36}\/payment\/retry$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "POST",
    path: /^\/orders\/[0-9a-f-]{36}\/return$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "PATCH",
    path: /^\/orders\/[0-9a-f-]{36}\/return$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "POST",
    path: /^\/orders$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "POST",
    path: /^\/orders\/[0-9a-f-]{36}\/cancel$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "PATCH",
    path: /^\/orders\/[0-9a-f-]{36}\/status$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "GET",
    path: /^\/shipments$/,
    service: "shipping",
    port: 3005,
    authenticated: true,
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "GET",
    path: /^\/shipments\/by-order\/[0-9a-f-]{36}$/,
    service: "shipping",
    port: 3005,
    authenticated: true,
    roles: ["CUSTOMER", "OWNER", "WAREHOUSE"],
  },
  {
    method: "GET",
    path: /^\/shipments\/by-tracking\/[A-Za-z0-9_-]{1,64}$/,
    service: "shipping",
    port: 3005,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "PATCH",
    path: /^\/shipments\/[0-9a-f-]{36}\/status$/,
    service: "shipping",
    port: 3005,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "GET",
    path: /^\/suppliers$/,
    service: "supply",
    port: 3006,
    authenticated: true,
    roles: ["OWNER", "WAREHOUSE"],
  },
  {
    method: "GET",
    path: /^\/sales-reports(?:\/(revenue|orders|products|inventory|payments|receipts|suppliers|customers|restock-recommendations))?$/,
    service: "reporting",
    port: 3007,
    authenticated: true,
    roles: ["ADMIN", "OWNER"],
  },
  {
    method: "GET",
    path: /^\/payments(?:\/[0-9a-f-]{36})?$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["CUSTOMER", "OWNER"],
  },
  {
    method: "POST",
    path: /^\/payment-attempts\/[0-9a-f-]{36}\/sandbox-result$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "POST",
    path: /^\/payment-attempts\/[0-9a-f-]{36}\/query$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["CUSTOMER", "OWNER"],
  },
  {
    method: "POST",
    path: /^\/payments\/[0-9a-f-]{36}\/attempts$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "GET",
    path: /^\/refund-accounts$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "GET",
    path: /^\/refunds$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["CUSTOMER", "OWNER"],
  },
  {
    method: "POST",
    path: /^\/refunds\/(momo|manual)$/,
    service: "sales",
    port: 3004,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "POST",
    path: /^\/refund-accounts$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["CUSTOMER"],
  },
  {
    method: "POST",
    path: /^\/payment-attempts\/[0-9a-f-]{36}\/simulate$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "POST",
    path: /^\/refunds\/[0-9a-f-]{36}\/(decision|execute)$/,
    service: "payment",
    port: 3009,
    authenticated: true,
    roles: ["OWNER"],
  },
  {
    method: "POST",
    path: /^\/webhooks\/momo$/,
    service: "payment",
    port: 3009,
  },
  {
    method: "GET",
    path: /^\/v1\/notifications$/,
    service: "notification",
    port: 3010,
    authenticated: true,
  },
  {
    method: "PATCH",
    path: /^\/v1\/notifications\/read-all$/,
    service: "notification",
    port: 3010,
    authenticated: true,
  },
  {
    method: "PATCH",
    path: /^\/v1\/notifications\/[0-9a-f-]{36}\/read$/,
    service: "notification",
    port: 3010,
    authenticated: true,
  },
  {
    // Trợ lý AI: cho phép cả khách vãng lai (optionalAuth) và người dùng đã đăng nhập.
    method: "POST",
    path: /^\/v1\/chatbot\/(message|ask)$/,
    service: "chatbot",
    port: 3011,
    optionalAuth: true,
  },
];

const forwardedHeaders = [
  "authorization",
  "cookie",
  "content-type",
  "accept",
  "idempotency-key",
  "if-match",
  "x-request-id",
];

@Controller("api")
export class GatewayController {
  constructor(
    private readonly chatSocket: ChatSocketGateway,
    private readonly auth: GatewayAuthService,
  ) {}

  @Get("health")
  health() {
    return { service: "api-gateway", status: "ok" };
  }

  @All("{*path}")
  async forward(@Req() request: Request, @Res() response: Response) {
    const gatewayPath = request.path.slice("/api".length);
    const route = routes.find(
      (entry) =>
        entry.method === request.method && entry.path.test(gatewayPath),
    );
    if (!route) throw new NotFoundException("Endpoint không tồn tại.");

    const headers = new Headers();
    for (const name of forwardedHeaders) {
      const value = request.headers[name];
      if (typeof value === "string") headers.set(name, value);
    }
    const requestId =
      typeof request.headers["x-request-id"] === "string" &&
      /^[\w.-]{1,80}$/.test(request.headers["x-request-id"])
        ? request.headers["x-request-id"]
        : randomUUID();
    headers.set("x-request-id", requestId);

    const authenticatedUserId = await this.auth.authorizeRequest(
      request,
      route,
      gatewayPath,
      headers,
    );

    const upstreamPath =
      route.upstreamPath ??
      (route.upstreamPrefix
        ? `${route.upstreamPrefix}${gatewayPath}`
        : gatewayPath);
    const target = new URL(
      `${upstreamPath}${request.originalUrl.slice(request.path.length)}`,
      serviceOrigin(route.service, route.port),
    );
    const hasBody = !["GET", "HEAD"].includes(request.method);
    const isMultipart =
      route.service === "customer" &&
      request.method === "POST" &&
      /^\/v1\/chat\/conversations\/[0-9a-f-]{36}\/messages$/.test(
        gatewayPath,
      ) &&
      request.headers["content-type"]?.startsWith("multipart/form-data");
    // Allow both SMTP attempts, including the STARTTLS retry.
    const sendsOtp = gatewayPath === "/v1/auth/otp/send" || gatewayPath === "/v1/auth/google";
    const checkout = request.method === "POST" && route.service === "sales" &&
      (gatewayPath === "/orders" || gatewayPath.endsWith("/payment/retry"));
    const paymentCall = request.method === "POST" && route.service === "payment" &&
      (gatewayPath.endsWith("/query") || gatewayPath.endsWith("/attempts"));
    const upstreamTimeoutMs = sendsOtp ? 65_000 :
      checkout ? (gatewayPath === "/orders" ? 75_000 : 110_000) :
      paymentCall ? 45_000 :
      route.service === "sales" &&
      request.method === "POST" &&
      (gatewayPath === "/refunds/momo" || gatewayPath === "/refunds/manual")
        ? 45_000
        : isMultipart
          ? 60_000
          : route.service === "chatbot" ? 40_000 : 5000;
    const upstream = await serviceFetch(
      target,
      {
        method: request.method,
        headers,
        body: isMultipart
          ? (request as unknown as BodyInit)
          : hasBody
            ? JSON.stringify(request.body ?? {})
            : undefined,
        ...(isMultipart ? ({ duplex: "half" } as RequestInit) : {}),
      },
      upstreamTimeoutMs,
    );

    const contentType = upstream.headers.get("content-type");
    if (upstream.status === 204) {
      response.status(204).send();
      return;
    }
    if (route.service === "customer" && contentType?.startsWith("image/")) {
      response.status(upstream.status).setHeader("Content-Type", contentType);
      const length = upstream.headers.get("content-length");
      if (length) response.setHeader("Content-Length", length);
      response.setHeader("Cache-Control", "private, no-store");
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.send(Buffer.from(await upstream.arrayBuffer()));
      return;
    }
    if (!contentType?.includes("application/json"))
      throw new BadGatewayException("Phản hồi nội bộ không hợp lệ.");
    const setCookies = upstream.headers.getSetCookie();
    if (setCookies.length) response.setHeader("Set-Cookie", setCookies);
    response.setHeader("X-Request-ID", requestId);
    if (gatewayPath === "/v1/admin/payment-relay") response.setHeader("Cache-Control", "private, no-store");
    const body = await upstream.text();
    if (route.service === "identity" || route.service === "customer") {
      try {
        const parsed = JSON.parse(body) as Record<string, unknown>;
        if (!("requestId" in parsed)) parsed.requestId = requestId;
        const chatMessageRoute =
          route.service === "customer" && request.method === "POST"
            ? gatewayPath.match(
                /^\/v1\/chat\/conversations\/([0-9a-f-]{36})\/messages$/i,
              )
            : null;
        if (upstream.ok && chatMessageRoute && parsed.data) {
          this.chatSocket.publishMessage(chatMessageRoute[1], parsed.data);
          const conversation = parsed.conversation as
            | { id?: unknown; status?: unknown }
            | undefined;
          if (
            conversation?.id === chatMessageRoute[1] &&
            typeof conversation.status === "string"
          )
            this.chatSocket.publishConversation(
              chatMessageRoute[1],
              conversation,
            );
        }
        const chatStatusRoute =
          route.service === "customer" && request.method === "PATCH"
            ? gatewayPath.match(
                /^\/v1\/chat\/conversations\/([0-9a-f-]{36})\/status$/i,
              )
            : null;
        if (upstream.ok && chatStatusRoute && parsed.data) {
          this.chatSocket.publishConversation(chatStatusRoute[1], parsed.data);
        }
        const chatReadRoute =
          route.service === "customer" && request.method === "POST"
            ? gatewayPath.match(
                /^\/v1\/chat\/conversations\/([0-9a-f-]{36})\/read$/i,
              )
            : null;
        if (
          upstream.ok &&
          chatReadRoute &&
          authenticatedUserId &&
          parsed.data
        ) {
          this.chatSocket.publishRead(authenticatedUserId, parsed.data);
        }
        response
          .status(upstream.status)
          .type("application/json")
          .send(JSON.stringify(parsed));
        return;
      } catch {
        throw new BadGatewayException("Phản hồi nội bộ không hợp lệ.");
      }
    }
    response.status(upstream.status).type("application/json").send(body);
  }
}
