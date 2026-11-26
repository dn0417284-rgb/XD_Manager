import { Transform } from 'class-transformer';

/** Chuẩn hóa số thành chuỗi decimal để áp dụng quy ước money/quantity dạng string. */
export function ToDecimalString(): PropertyDecorator {
  return Transform(({ value }) => {
    if (value === null || value === undefined) {
      return value;
    }
    if (typeof value === 'number') {
      return value.toString();
    }
    return value;
  });
}

/** Số lượng: tối đa 15 chữ số nguyên, tối đa 3 chữ số thập phân; không âm. */
export const QUANTITY_PATTERN = /^\d{1,15}(\.\d{1,3})?$/;
export const QUANTITY_MESSAGE =
  'Số lượng phải là chuỗi số không âm, tối đa 3 chữ số thập phân.';

/** Số lượng dương (dùng cho dòng nghiệp vụ bắt buộc > 0). */
export const POSITIVE_QUANTITY_PATTERN = /^(?!0+(\.0{1,3})?$)\d{1,15}(\.\d{1,3})?$/;
export const POSITIVE_QUANTITY_MESSAGE =
  'Số lượng phải là chuỗi số lớn hơn 0, tối đa 3 chữ số thập phân.';

/** Tiền VND: số nguyên không âm. */
export const MONEY_PATTERN = /^\d{1,20}$/;
export const MONEY_MESSAGE = 'Tiền VND phải là chuỗi số nguyên không âm.';
