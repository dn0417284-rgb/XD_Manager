export interface RegisterDto {
  email: string;
  password: string;
  displayName: string;
  otp: string;
  proof: string;
}

export interface LoginDto {
  email: string;
  password: string;
  // Mã OTP tuỳ chọn cho lớp xác thực thứ hai khi đăng nhập.
  otp?: string;
}

export interface ChangePasswordDto {
  currentPassword?: string;
  newPassword: string;
  // Mã OTP tuỳ chọn để xác nhận đổi mật khẩu an toàn.
  otp?: string;
}

export interface GoogleLoginDto {
  idToken: string;
  otp?: string;
}

export interface UpdateMeDto {
  displayName?: string;
  avatar?: string;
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
