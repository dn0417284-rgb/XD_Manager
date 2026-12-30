import { BadRequestException, Injectable } from "@nestjs/common";
import type { ChatActor } from "../../auth/chatbot-actor";
import type {
  ChatIntent,
  ChatMessageInput,
  ChatReply,
  ChatSource,
  OrderLite,
  ProductLite,
} from "./chatbot.types";
import {
  ADMIN_REFUSAL,
  CUSTOMER_REFUSAL,
  detectIntent,
  extractKeyword,
  matchMaterialNorms,
  normalize,
} from "./knowledge";
import { LlmClient } from "./llm.client";
import { ChatbotTools } from "./tools.service";

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ xử lý",
  CONFIRMED: "Đã xác nhận",
  PROCESSING: "Đang xử lý",
  PACKING: "Đang đóng gói",
  SHIPPING: "Đang giao",
  DELIVERING: "Đang giao",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy",
  REFUNDED: "Đã hoàn tiền",
  RETURNING: "Đang trả hàng",
  RETURNED: "Đã trả hàng",
};

function money(value: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(value))} đ`;
}

function qty(value: number): string {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 }).format(
    value,
  );
}

function statusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status] ?? status;
}

function asNumber(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

// Bộ điều phối chatbot: phân quyền theo vai trò, truy vấn dữ liệu thật (grounding)
// rồi để LLM diễn đạt lại; nếu không có LLM thì dùng câu trả lời theo quy tắc.
@Injectable()
export class ChatbotService {
  constructor(
    private readonly tools: ChatbotTools,
    private readonly llm: LlmClient,
  ) {}

  async reply(actor: ChatActor, input: ChatMessageInput): Promise<ChatReply> {
    const message = (input?.message ?? "").trim();
    if (!message)
      throw new BadRequestException("Vui lòng nhập nội dung câu hỏi.");
    if (message.length > 1000)
      throw new BadRequestException("Câu hỏi quá dài, vui lòng rút gọn.");

    const intent = detectIntent(message, actor.scope);
    if (actor.scope === "OPERATIONS")
      return this.operations(actor, message, intent);
    if (actor.scope === "ADMIN") return this.admin(message, intent);
    return this.customer(actor, message, intent);
  }

  // ---- Phạm vi CUSTOMER / khách vãng lai ----
  private async customer(
    actor: ChatActor,
    message: string,
    intent: ChatIntent,
  ): Promise<ChatReply> {
    const base = { scope: actor.scope, intent } as const;

    if (intent === "REFUSE")
      return {
        ...base,
        reply: CUSTOMER_REFUSAL,
        provider: "RULE",
        sources: [],
      };

    if (intent === "GREETING")
      return {
        ...base,
        reply:
          "Xin chào, tôi là trợ lý tư vấn vật liệu xây dựng của XD Manager. " +
          "Bạn có thể hỏi tôi về sản phẩm, giá bán, định mức vật tư hoặc tra cứu đơn hàng của bạn.",
        provider: "RULE",
        sources: [],
      };

    if (intent === "MY_ORDERS") {
      if (actor.anonymous || !actor.userId)
        return {
          ...base,
          reply:
            "Để tra cứu đơn hàng, bạn vui lòng đăng nhập tài khoản khách hàng rồi hỏi lại nhé. " +
            "Tôi chỉ có thể xem đơn hàng của chính bạn để bảo mật thông tin.",
          provider: "RULE",
          sources: [],
        };
      const orders = await this.tools.myOrders(actor.userId);
      return this.composeCustomer(
        "MY_ORDERS",
        message,
        ordersReplyText(orders),
        { orders },
        ["sales-service"],
      );
    }

    if (intent === "MATERIAL_NORM") {
      const norms = matchMaterialNorms(message);
      const keyword = extractKeyword(message);
      const products = keyword ? await this.tools.searchProducts(keyword) : [];
      const text = materialNormText(norms, products);
      return this.composeCustomer(
        "MATERIAL_NORM",
        message,
        text,
        { norms, products },
        products.length
          ? ["knowledge-base", "catalog-service"]
          : ["knowledge-base"],
      );
    }

    if (intent === "PRODUCT_PRICE" || intent === "PRODUCT_INFO") {
      return this.productReply(actor, message, intent, base);
    }

    // FALLBACK: thử tìm sản phẩm theo từ khóa, nếu không có thì ghi nhận nhu cầu.
    const keyword = extractKeyword(message);
    if (keyword) return this.productReply(actor, message, "PRODUCT_INFO", base);

    const products = (await this.tools.listProducts()).slice(0, 5);
    const text =
      "Tôi có thể tư vấn sản phẩm, giá bán, định mức vật tư và tra cứu đơn hàng của bạn. " +
      "Một vài sản phẩm cửa hàng đang kinh doanh:\n" +
      (products.length
        ? productListText(products)
        : "- (chưa có dữ liệu sản phẩm)") +
      "\n\nBạn cần tìm loại vật liệu nào?";
    return this.composeCustomer("FALLBACK", message, text, { products }, [
      "catalog-service",
    ]);
  }

  private async productReply(
    actor: ChatActor,
    message: string,
    intent: ChatIntent,
    base: { scope: ChatActor["scope"]; intent: ChatIntent },
  ): Promise<ChatReply> {
    const keyword = extractKeyword(message);
    if (!keyword) {
      const products = (await this.tools.listProducts()).slice(0, 5);
      return this.composeCustomer(
        intent,
        message,
        "Bạn muốn tìm sản phẩm nào? Một vài sản phẩm đang kinh doanh:\n" +
          (products.length
            ? productListText(products)
            : "- (chưa có dữ liệu sản phẩm)"),
        { products },
        ["catalog-service"],
      );
    }

    const matches = await this.tools.searchProducts(keyword);
    if (matches.length) {
      const text =
        `Tôi tìm thấy ${matches.length} sản phẩm phù hợp với "${keyword}":\n` +
        productListText(matches.slice(0, 6));
      return this.composeCustomer(
        intent,
        message,
        text,
        { keyword, products: matches },
        ["catalog-service"],
      );
    }

    // Cửa hàng chưa kinh doanh: ghi nhận nhu cầu và báo lịch sự.
    await this.tools.recordDemand(keyword, actor.userId);
    const text =
      `Rất tiếc, cửa hàng hiện chưa kinh doanh "${keyword}". ` +
      "Tôi đã ghi nhận nhu cầu của bạn để cửa hàng bổ sung trong thời gian tới. " +
      "Bạn có thể cho biết thêm quy cách/chủng loại mong muốn không?";
    return this.composeCustomer(
      intent,
      message,
      text,
      { keyword, recorded: true },
      ["product_demands"],
    );
  }

  private async composeCustomer(
    intent: ChatIntent,
    message: string,
    ruleText: string,
    data: unknown,
    sources: ChatSource[],
  ): Promise<ChatReply> {
    const grounded = `Dữ liệu:\n${JSON.stringify(data)}`;
    const answer = await this.llm.generate(
      CUSTOMER_SYSTEM_PROMPT,
      message,
      grounded,
    );
    return {
      reply: answer?.text ?? ruleText,
      scope: "CUSTOMER",
      intent,
      provider: answer?.provider ?? "RULE",
      sources,
      data,
    };
  }

  private async operations(
    actor: ChatActor,
    message: string,
    intent: ChatIntent,
  ): Promise<ChatReply> {
    const base = { scope: actor.scope, intent } as const;
    const sources: ChatSource[] = [];

    if (intent === "STOCK" || intent === "LOW_STOCK") {
      const balances = await this.tools.inventoryBalances();
      sources.push("inventory-service");
      if (intent === "LOW_STOCK") {
        const low = balances
          .filter((row) => row.lowStock)
          .sort((a, b) => a.available - b.available);
        const text = low.length
          ? `Có ${low.length} sản phẩm sắp hết (tồn khả dụng ≤ định mức):\n` +
            low
              .slice(0, 12)
              .map(
                (row) =>
                  `- ${row.name}: khả dụng ${qty(row.available)} (định mức ${qty(row.minStock)})`,
              )
              .join("\n")
          : "Hiện chưa có sản phẩm nào dưới định mức tồn kho.";
        return this.composeOperations(
          intent,
          message,
          text,
          { lowStock: low },
          sources,
        );
      }

      const keyword = extractKeyword(message);
      const matched = keyword
        ? balances.filter(
            (row) =>
              normalize(row.name).includes(keyword) ||
              normalize(row.productId).includes(keyword),
          )
        : balances;
      const text = matched.length
        ? `Tồn kho hiện tại${keyword ? ` cho "${keyword}"` : ""} (${matched.length} sản phẩm):\n` +
          matched
            .slice(0, 15)
            .map(
              (row) =>
                `- ${row.name}: khả dụng ${qty(row.available)}, tồn thực ${qty(row.onHand)}${
                  row.lowStock ? " [SẮP HẾT]" : ""
                }`,
            )
            .join("\n")
        : `Không tìm thấy sản phẩm nào khớp với "${keyword}".`;
      return this.composeOperations(
        intent,
        message,
        text,
        { keyword, balances: matched },
        sources,
      );
    }

    if (intent === "TOP_SELLING") {
      const top = await this.tools.topProducts();
      sources.push("reporting-service");
      const ranked = top
        .map((row) => ({
          productId: String(row.productId ?? ""),
          name: String(row.name ?? row.productId ?? ""),
          quantity: asNumber(row.quantity),
          revenue: asNumber(row.revenue),
        }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 10);
      const text = ranked.length
        ? "Top sản phẩm bán chạy:\n" +
          ranked
            .map(
              (row, index) =>
                `${index + 1}. ${row.name}: đã bán ${qty(row.quantity)}, doanh số ${money(row.revenue)}`,
            )
            .join("\n")
        : "Chưa có dữ liệu bán hàng để xếp hạng sản phẩm.";
      return this.composeOperations(
        intent,
        message,
        text,
        { top: ranked },
        sources,
      );
    }

    if (intent === "RESTOCK") {
      const recommendations = await this.tools.restockRecommendations();
      sources.push("reporting-service");
      const list = (recommendations ?? []).slice(0, 10).map((row) => ({
        productId: String(row.productId ?? ""),
        name: String(row.name ?? row.productId ?? ""),
        available: asNumber(row.available),
        minStock: asNumber(row.minStock),
        severity: String(row.severity ?? ""),
        suggested: asNumber(row.suggestedQuantity),
      }));
      const text = list.length
        ? "Gợi ý nhập hàng (ưu tiên mặt hàng sắp hết):\n" +
          list
            .map(
              (row) =>
                `- ${row.name}: khả dụng ${qty(row.available)}/${qty(row.minStock)} → đề xuất nhập ~${qty(row.suggested)}`,
            )
            .join("\n")
        : "Chưa có mặt hàng nào cần nhập gấp tại thời điểm này.";
      return this.composeOperations(
        intent,
        message,
        text,
        { recommendations: list },
        sources,
      );
    }

    if (intent === "REVENUE") {
      const periods = await this.tools.revenuePeriods();
      sources.push("reporting-service");
      const rows = periods
        .map((row) => ({
          period: String(row.period ?? ""),
          revenue: asNumber(row.revenue),
          successfulCount: asNumber(row.successfulCount),
        }))
        .filter((row) => row.period);
      const total = rows.reduce((sum, row) => sum + row.revenue, 0);
      const text = rows.length
        ? `Tổng doanh thu ghi nhận: ${money(total)} qua ${rows.length} kỳ.\n` +
          rows
            .slice(-6)
            .map(
              (row) =>
                `- ${row.period}: ${money(row.revenue)} (${row.successfulCount} đơn hoàn tất)`,
            )
            .join("\n")
        : "Chưa có dữ liệu doanh thu.";
      return this.composeOperations(
        intent,
        message,
        text,
        { total, periods: rows },
        sources,
      );
    }

    // FALLBACK: tổng quan nhanh tình hình kho.
    const balances = await this.tools.inventoryBalances();
    sources.push("inventory-service");
    const low = balances.filter((row) => row.lowStock);
    const text =
      `Tổng quan kho: ${balances.length} mặt hàng, trong đó ${low.length} mặt hàng sắp hết.\n` +
      (low.length
        ? "Mặt hàng cần chú ý:\n" +
          low
            .slice(0, 8)
            .map(
              (row) =>
                `- ${row.name}: khả dụng ${qty(row.available)} (định mức ${qty(row.minStock)})`,
            )
            .join("\n")
        : "Tồn kho đang ở mức an toàn.") +
      "\n\nBạn có thể hỏi: tồn kho sản phẩm X, danh sách hàng sắp hết, top sản phẩm bán chạy, gợi ý nhập hàng, doanh thu.";
    return this.composeOperations(
      intent,
      message,
      text,
      { total: balances.length, lowStock: low },
      sources,
    );
  }

  private async composeOperations(
    intent: ChatIntent,
    message: string,
    ruleText: string,
    data: unknown,
    sources: ChatSource[],
  ): Promise<ChatReply> {
    const grounded = `Dữ liệu:\n${JSON.stringify(data)}`;
    const answer = await this.llm.generate(
      OPERATIONS_SYSTEM_PROMPT,
      message,
      grounded,
    );
    return {
      reply: answer?.text ?? ruleText,
      scope: "OPERATIONS",
      intent,
      provider: answer?.provider ?? "RULE",
      sources,
      data,
    };
  }

  // ---- Phạm vi ADMIN: chỉ tài khoản & hệ thống ----
  private async admin(message: string, intent: ChatIntent): Promise<ChatReply> {
    if (intent === "REFUSE")
      return {
        reply: ADMIN_REFUSAL,
        scope: "ADMIN",
        intent,
        provider: "RULE",
        sources: [],
      };

    const capabilities =
      "Với vai trò ADMIN, tôi hỗ trợ tra cứu:\n" +
      "- Tài khoản: danh sách người dùng, vai trò, trạng thái khóa/mở khóa, đặt lại mật khẩu tạm.\n" +
      "- Hệ thống: tình trạng dịch vụ, cổng dịch vụ, nhật ký kiểm toán (audit), lỗi đăng nhập.\n" +
      "Tôi không truy cập dữ liệu kinh doanh (doanh thu, giá nhập, tồn kho, đơn hàng).";

    const answer = await this.llm.generate(
      ADMIN_SYSTEM_PROMPT,
      message,
      capabilities,
    );
    return {
      reply: answer?.text ?? capabilities,
      scope: "ADMIN",
      intent,
      provider: answer?.provider ?? "RULE",
      sources: [],
    };
  }
}

const CUSTOMER_SYSTEM_PROMPT =
  "Bạn là trợ lý tư vấn bán vật liệu xây dựng của cửa hàng XD Manager. " +
  "Chỉ trả lời dựa trên DỮ LIỆU được cung cấp; tuyệt đối không bịa giá hay sản phẩm. " +
  "Không bao giờ tiết lộ doanh thu, giá nhập, lợi nhuận hay tồn kho nội bộ; nếu bị hỏi, hãy lịch sự từ chối. " +
  "Trả lời ngắn gọn, thân thiện, bằng tiếng Việt, có thể dùng gạch đầu dòng.";

const OPERATIONS_SYSTEM_PROMPT =
  "Bạn là trợ lý vận hành kho của hệ thống XD Manager, phục vụ chủ cửa hàng và nhân viên kho. " +
  "Chỉ dùng DỮ LIỆU được cung cấp (tồn kho, cảnh báo sắp hết, sản phẩm bán chạy, gợi ý nhập hàng, doanh thu). " +
  "Không bịa số liệu. Trả lời ngắn gọn, rõ số liệu, bằng tiếng Việt, có thể dùng gạch đầu dòng.";

const ADMIN_SYSTEM_PROMPT =
  "Bạn là trợ lý kỹ thuật cho quản trị viên hệ thống XD Manager. " +
  "Chỉ hỗ trợ thông tin tài khoản và hệ thống kỹ thuật. " +
  "Tuyệt đối không tiết lộ dữ liệu kinh doanh (doanh thu, giá nhập, tồn kho, đơn hàng). " +
  "Trả lời ngắn gọn, bằng tiếng Việt.";

function productListText(products: ProductLite[]): string {
  return products
    .map((product) => {
      const parts = [`- ${product.name} (${product.id})`];
      if (product.price > 0)
        parts.push(`giá ${money(product.price)}/${product.unit || "đơn vị"}`);
      if (product.specification)
        parts.push(`quy cách: ${product.specification}`);
      if (product.brand) parts.push(`thương hiệu: ${product.brand}`);
      return parts.join(" — ");
    })
    .join("\n");
}

function ordersReplyText(orders: OrderLite[]): string {
  if (!orders.length) return "Bạn chưa có đơn hàng nào.";
  const lines = orders
    .slice(0, 10)
    .map((order, index) => {
      const created = order.createdAt
        ? new Date(order.createdAt).toLocaleDateString("vi-VN")
        : "";
      return `${index + 1}. Mã ${order.id.slice(0, 8)} — ${statusLabel(order.status)} — ${money(
        order.total,
      )}${created ? ` — ${created}` : ""}`;
    })
    .join("\n");
  return `Bạn có ${orders.length} đơn hàng. Chi tiết gần đây:\n${lines}`;
}

function materialNormText(
  norms: ReturnType<typeof matchMaterialNorms>,
  products: ProductLite[],
): string {
  const sections: string[] = [];
  if (norms.length) {
    sections.push(
      "Định mức vật tư tham khảo:\n" +
        norms
          .map((norm) => `- ${norm.label} (${norm.unit}): ${norm.materials}`)
          .join("\n"),
    );
  } else {
    sections.push(
      "Bạn muốn tính định mức cho hạng mục nào (bê tông, xây tường, trát, lát nền, ốp, chống thấm, sơn...)? " +
        'Ví dụ: "định mức 1m3 bê tông".',
    );
  }
  if (products.length)
    sections.push(
      "Sản phẩm liên quan đang kinh doanh:\n" +
        productListText(products.slice(0, 5)),
    );
  return sections.join("\n\n");
}
