export interface CreateCustomerAddressDto {
  recipient: string;
  phone: string;
  addressText: string;
  providerAddressCodes?: Record<string, unknown> | null;
  isDefault?: boolean;
}

export interface UpdateCustomerAddressDto {
  recipient?: string;
  phone?: string;
  addressText?: string;
  providerAddressCodes?: Record<string, unknown> | null;
  isDefault?: boolean;
  version?: number;
}
