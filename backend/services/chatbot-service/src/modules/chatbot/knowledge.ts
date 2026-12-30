import type { ChatScope } from "../../auth/chatbot-actor";
import type { ChatIntent } from "./chatbot.types";

// Bỏ dấu tiếng Việt để so khớp từ khóa linh hoạt (người dùng có thể gõ không dấu).
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

interface IntentRule {
  intent: ChatIntent;
  test: RegExp;
}

// Thứ tự kiểm tra rất quan trọng: các quy tắc nhạy cảm (từ chối) đặt trước.
const CUSTOMER_RULES: IntentRule[] = [
  {
    // Khách hàng tuyệt đối không được hỏi dữ liệu nội bộ: doanh thu, giá nhập, sổ kho.
    intent: "REFUSE",
    test: /(doanh thu|gia nhap|loi nhuan|gia von|ton kho noi bo|nhap kho|kiem ke|chi phi nhap|bien loi nhuan|ban chay|top ban)/,
  },
  {
    intent: "MY_ORDERS",
    test: /(don hang|don cua toi|don cua em|tra cuu don|kiem tra don|tinh trang don|ma don|don #|lich su mua|theo doi don)/,
  },
  {
    intent: "MATERIAL_NORM",
    test: /(dinh muc|m200|m250|mac 200|mac 250|vat tu|du toan|khoi luong|can bao nhieu|1 ?m3|1 ?m2|do be tong|xay nha|lat nen|trat tuong|xay tuong|bao nhieu vat lieu)/,
  },
  {
    intent: "PRODUCT_PRICE",
    test: /(gia|bao nhieu tien|bang gia|gia ban|gia ca|bao gia)/,
  },
  {
    intent: "PRODUCT_INFO",
    test: /(san pham|vat lieu|thong so|quy cach|kich thuoc|co ban|co khong|xi mang|thep|gach|cat|da|son|ong nuoc|day dien|ton|be tong|ngoi|keo|chong tham|tran|gach op|gach men)/,
  },
  {
    intent: "GREETING",
    test: /^(chao|xin chao|hello|hi|alo|chao ban|chao shop|shop oi)\b/,
  },
];

const OPERATIONS_RULES: IntentRule[] = [
  {
    intent: "LOW_STOCK",
    test: /(sap het|sap can|het hang|duoi dinh muc|low stock|sap het hang|can bo sung|ton thap|sap can kho)/,
  },
  {
    intent: "RESTOCK",
    test: /(goi y nhap|nhap hang|nen nhap|de xuat nhap|ke hoach nhap|can nhap them|mua them)/,
  },
  {
    intent: "TOP_SELLING",
    test: /(ban chay|ban nhieu nhat|top san pham|top ban|chay nhat|doanh so san pham)/,
  },
  {
    intent: "REVENUE",
    test: /(doanh thu|loi nhuan|revenue|profit|bao cao ban hang|doanh so)/,
  },
  {
    intent: "STOCK",
    test: /(ton kho|ton|con bao nhieu|so luong trong kho|available|ton that|hang trong kho|kiem ke)/,
  },
];

const ADMIN_RULES: IntentRule[] = [
  {
    // ADMIN không được xem dữ liệu kinh doanh.
    intent: "REFUSE",
    test: /(doanh thu|gia nhap|loi nhuan|ton kho|ban chay|don hang|doanh so|gia von)/,
  },
  {
    intent: "ACCOUNT",
    test: /(tai khoan|nguoi dung|user|vai tro|role|phan quyen|quyen|dang nhap|khoa tai khoan|mo khoa|mat khau|session|phien dang nhap|audit|nhat ky)/,
  },
  {
    intent: "SYSTEM",
    test: /(he thong|system|dich vu|service|cong|port|api|gateway|loi|error|log|bao tri|suc khoe|health|kiem tra he thong)/,
  },
];

// Nhận diện ý định dựa trên phạm vi vai trò.
export function detectIntent(message: string, scope: ChatScope): ChatIntent {
  const text = normalize(message);
  if (!text) return "FALLBACK";

  const rules =
    scope === "OPERATIONS"
      ? OPERATIONS_RULES
      : scope === "ADMIN"
        ? ADMIN_RULES
        : CUSTOMER_RULES;

  for (const rule of rules) if (rule.test.test(text)) return rule.intent;
  return scope === "CUSTOMER" ? "FALLBACK" : "FALLBACK";
}

// Trích xuất từ khóa tìm kiếm sản phẩm từ câu hỏi (bỏ các từ dừng thông dụng).
const STOPWORDS = new Set([
  "gia", "bao", "nhieu", "tien", "cua", "toi", "em", "minh", "la", "co", "khong",
  "thi", "va", "cho", "mot", "cai", "nay", "do", "the", "nao", "shop", "oi",
  "ban", "muon", "can", "hoi", "ve", "shop", "xin", "chao", "vat", "lieu", "gi",
]);

export function extractKeyword(message: string): string {
  const text = normalize(message).replace(/[?!.,;:"']/g, " ");
  return text
    .split(/\s+/)
    .filter((word) => word.length >= 2 && !STOPWORDS.has(word))
    .join(" ")
    .trim();
}

// Định mức vật tư tham khảo cho các hạng mục xây dựng phổ biến.
export interface MaterialNorm {
  grade?: string;
  keys: string[];
  label: string;
  unit: string;
  materials: string;
}

export const MATERIAL_NORMS: MaterialNorm[] = [
  // Dự toán sơ bộ theo https://dufago.com.vn/en/dinh-muc-cap-phoi-be-tong/
  {
    keys: ["be tong", "betong", "m200", "mac 200"],
    grade: "200",
    label: "Bê tông M200",
    unit: "1 m³, độ sụt 2–4 cm, đá tối đa 20 mm, chưa tính hao hụt",
    materials: "PCB40 ~256 kg, cát vàng ~0,518 m³, đá dăm ~0,846 m³. Cần kiểm tra cấp phối trước thi công.",
  },
  {
    keys: ["be tong", "betong", "m250", "mac 250"],
    grade: "250",
    label: "Bê tông M250",
    unit: "1 m³, độ sụt 2–4 cm, đá tối đa 20 mm, chưa tính hao hụt",
    materials: "PCB40 ~298 kg, cát vàng ~0,509 m³, đá dăm ~0,830 m³. Cần kiểm tra cấp phối trước thi công.",
  },
  {
    keys: ["thep"],
    label: "Thép tròn",
    unit: "1 m dài, đường kính d tính bằng mm",
    materials: "Khối lượng xấp xỉ d²/162 kg. Tính chiều dài và nối chồng theo bản vẽ.",
  },
  {
    keys: ["xay tuong", "xay gach"],
    label: "Xây tường",
    unit: "1 m² tường gạch ống 8x8x18 (dày 100 mm)",
    materials: "Gạch ~55 viên; Xi măng ~5,5 kg; Cát vàng ~0,02 m³",
  },
  {
    keys: ["trat tuong", "trat"],
    label: "Trát tường",
    unit: "1 m² trát dày 1,5 cm",
    materials: "Xi măng ~8 kg; Cát vàng ~0,017 m³",
  },
  {
    keys: ["lat nen", "lat gach", "op lat"],
    label: "Lát nền",
    unit: "1 m² lát gạch",
    materials: "Gạch lát ~1,05 m²; Xi măng ~6 kg; Cát vàng ~0,02 m³",
  },
  {
    keys: ["op tuong", "op gach"],
    label: "Ốp tường",
    unit: "1 m² ốp gạch",
    materials: "Gạch ốp ~1,05 m²; Keo dán gạch ~4 kg; Xi măng trắng ~0,3 kg",
  },
  {
    keys: ["chong tham", "quet chong tham"],
    label: "Chống thấm",
    unit: "1 m² chống thấm",
    materials: "Màng/keo chống thấm ~1,5 kg; Lưới gia cường ~1,1 m²",
  },
  {
    keys: ["son", "son tuong"],
    label: "Sơn tường",
    unit: "1 m² sơn 2 lớp",
    materials: "Sơn lót ~0,1 lít; Sơn phủ ~0,2 lít",
  },
];

export function matchMaterialNorms(message: string): MaterialNorm[] {
  const text = normalize(message);
  const grades = [...text.matchAll(/\b(?:mac\s*|m\s*|be tong\s+)(\d{3})\b/g)].map((match) => match[1]);
  return MATERIAL_NORMS.filter((norm) =>
    norm.keys.some((key) => text.includes(key)) &&
    (!norm.grade || !grades.length || grades.includes(norm.grade)),
  );
}

// Câu trả lời từ chối chuẩn cho khách hàng khi hỏi dữ liệu nội bộ.
export const CUSTOMER_REFUSAL =
  "Xin lỗi, tôi là trợ lý tư vấn mua sắm nên chỉ hỗ trợ thông tin sản phẩm, giá bán và đơn hàng của bạn. " +
  "Các số liệu nội bộ như doanh thu, giá nhập hoặc sổ kho nội bộ là thông tin kinh doanh mật, tôi không thể cung cấp.";

// Câu trả lời từ chối chuẩn cho ADMIN khi hỏi dữ liệu kinh doanh.
export const ADMIN_REFUSAL =
  "Tôi ở chế độ hỗ trợ kỹ thuật cho quản trị viên nên chỉ tra cứu được thông tin tài khoản và hệ thống. " +
  "Dữ liệu kinh doanh (doanh thu, giá nhập, tồn kho, đơn hàng) nằm ngoài phạm vi được phép của vai trò ADMIN.";
