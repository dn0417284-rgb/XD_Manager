import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import type { AuthContext, AuthenticatedRequest } from "./auth.types";
import type {
  ChangePasswordDto,
  GoogleLoginDto,
  LoginDto,
  RegisterDto,
  UpdateMeDto,
} from "./auth.dto";
import { AuthService } from "./auth.service";
import { SessionGuard } from "./session.guard";

const COOKIE_NAME = "xd_refresh";
const COOKIE_PATH = "/api/v1/auth";

function cookieOptions(): string {
  const secure =
    process.env.COOKIE_SECURE === "true" ||
    process.env.NODE_ENV === "production";
  return `Path=${COOKIE_PATH}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

function setRefreshCookie(
  response: Response,
  value: string,
  maxAgeSeconds: number,
): void {
  response.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(value)}; ${cookieOptions()}; Max-Age=${maxAgeSeconds}`,
  );
}

function clearRefreshCookie(response: Response): void {
  response.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; ${cookieOptions()}; Max-Age=0`,
  );
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(value.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
}

@Controller("v1")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("auth/register")
  async register(
    @Body() body: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.register(body);
    setRefreshCookie(response, result.refreshCookie, result.refreshExpiresIn);
    return { data: this.authPayload(result) };
  }

  @Post("auth/login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(body);
    setRefreshCookie(response, result.refreshCookie, result.refreshExpiresIn);
    return { data: this.authPayload(result) };
  }

  @Post("auth/google")
  @HttpCode(HttpStatus.OK)
  async google(
    @Body() body: GoogleLoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.loginWithGoogle(body);
    if ("requiresOtp" in result) return { data: result };
    setRefreshCookie(response, result.refreshCookie, result.refreshExpiresIn);
    return { data: this.authPayload(result) };
  }

  @Post("auth/refresh")
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const cookie = readCookie(request, COOKIE_NAME);
    if (!cookie)
      throw new UnauthorizedException(
        "Refresh session không tồn tại hoặc đã hết hạn.",
      );
    const result = await this.auth.refresh(cookie);
    setRefreshCookie(response, result.refreshCookie, result.refreshExpiresIn);
    return { data: this.authPayload(result) };
  }

  @Post("auth/logout")
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout(request.auth as AuthContext);
    clearRefreshCookie(response);
    return { data: { success: true } };
  }

  @Post("auth/change-password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionGuard)
  async changePassword(
    @Req() request: AuthenticatedRequest,
    @Body() body: ChangePasswordDto,
  ) {
    const accessToken = await this.auth.changePassword(
      request.auth as AuthContext,
      body?.currentPassword,
      body?.newPassword,
      body?.otp,
    );
    return { data: { success: true, hasPassword: true, accessToken } };
  }

  @Get("me")
  @UseGuards(SessionGuard)
  async me(@Req() request: AuthenticatedRequest) {
    const user = await this.auth.getCurrentUser(request.auth as AuthContext);
    return { data: user };
  }

  @Patch("me")
  @UseGuards(SessionGuard)
  async updateMe(
    @Req() request: AuthenticatedRequest,
    @Body() body: UpdateMeDto,
  ) {
    return {
      data: await this.auth.updateDisplayName(
        request.auth as AuthContext,
        body?.displayName,
      ),
    };
  }

  private authPayload(result: Awaited<ReturnType<AuthService["login"]>>) {
    return {
      accessToken: result.accessToken,
      tokenType: "Bearer",
      expiresIn: result.expiresIn,
      user: result.user,
    };
  }
}
