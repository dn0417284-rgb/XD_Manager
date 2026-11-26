export interface RegisterDto {
  email: string;
  password: string;
  displayName: string;
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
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
