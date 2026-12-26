export interface RegisterDto {
  email: string;
  password: string;
  displayName: string;
  // Mã OTP tuỳ chọn cho lớp xác thực thứ hai khi đăng ký.
  otp?: string;
}

export interface LoginDto {
  email: string;
  password: string;
  // Mã OTP tuỳ chọn cho lớp xác thực thứ hai khi đăng nhập.
  otp?: string;
}

export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
  // Mã OTP tuỳ chọn để xác nhận đổi mật khẩu an toàn.
  otp?: string;
}

export interface GoogleLoginDto {
  // Google ID token (credential) khi GOOGLE_CLIENT_ID đã được cấu hình.
  idToken?: string;
  // Chế độ demo khi chưa cấu hình Google: cho phép truyền email trực tiếp.
  email?: string;
  displayName?: string;
}

export interface UpdateMeDto {
  displayName: string;
}

export interface CreateManagedUserDto {
  email: string;
  displayName: string;
  temporaryPassword: string;
}

export interface UpdateManagedUserDto {
  displayName?: string;
  isActive?: boolean;
}

export interface ResetPasswordDto {
  temporaryPassword: string;
}
