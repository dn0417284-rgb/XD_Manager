import { Injectable, Logger } from "@nestjs/common";

export interface LlmAnswer {
  provider: "OPENAI" | "GEMINI";
  text: string;
}

// Lớp kết nối LLM (OpenAI / Gemini). Nếu chưa cấu hình khóa hoặc gọi lỗi thì trả về null
// để chatbot chuyển sang bộ xử lý Grounded Rule nội bộ.
@Injectable()
export class LlmClient {
  private readonly logger = new Logger(LlmClient.name);

  get available(): boolean {
    return Boolean(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY);
  }

  async generate(
    systemPrompt: string,
    userMessage: string,
    groundedContext: string,
  ): Promise<LlmAnswer | null> {
    const user = groundedContext
      ? `Dữ liệu thực tế lấy từ hệ thống (chỉ được dùng dữ liệu này, không bịa thêm):\n${groundedContext}\n\nCâu hỏi của người dùng: ${userMessage}`
      : userMessage;

    if (process.env.OPENAI_API_KEY)
      return this.openai(systemPrompt, user);
    if (process.env.GEMINI_API_KEY)
      return this.gemini(systemPrompt, user);
    return null;
  }

  private async openai(
    systemPrompt: string,
    user: string,
  ): Promise<LlmAnswer | null> {
    const base = (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
    const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
    try {
      const response = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: user },
          ],
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        this.logger.warn(`OpenAI trả về HTTP ${response.status}.`);
        return null;
      }
      const payload = (await response.json()) as {
        choices?: { message?: { content?: unknown } }[];
      };
      const text = payload.choices?.[0]?.message?.content;
      return typeof text === "string" && text.trim()
        ? { provider: "OPENAI", text: text.trim() }
        : null;
    } catch (error) {
      this.logger.warn(`Không gọi được OpenAI: ${String(error)}`);
      return null;
    }
  }

  private async gemini(
    systemPrompt: string,
    user: string,
  ): Promise<LlmAnswer | null> {
    const model = process.env.GEMINI_MODEL ?? "gemini-1.5-flash";
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: { temperature: 0.2 },
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) {
        this.logger.warn(`Gemini trả về HTTP ${response.status}.`);
        return null;
      }
      const payload = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: unknown }[] } }[];
      };
      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      return typeof text === "string" && text.trim()
        ? { provider: "GEMINI", text: text.trim() }
        : null;
    } catch (error) {
      this.logger.warn(`Không gọi được Gemini: ${String(error)}`);
      return null;
    }
  }
}
