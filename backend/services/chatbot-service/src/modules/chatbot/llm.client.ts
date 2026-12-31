import type { ChatMessage } from "./chatbot.types";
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
    messages: ChatMessage[] = [],
  ): Promise<LlmAnswer | null> {
    const user = groundedContext
      ? `Dữ liệu thực tế lấy từ hệ thống (ưu tiên dữ liệu mới nhất cho thông tin cửa hàng):\n${groundedContext}\n\nCâu hỏi của người dùng: ${userMessage}`
      : userMessage;

    if (process.env.GEMINI_API_KEY)
      return this.gemini(systemPrompt, user, messages);
    if (process.env.OPENAI_API_KEY)
      return this.openai(systemPrompt, user, messages);
    return null;
  }

  private async openai(
    systemPrompt: string,
    user: string,
    messages: ChatMessage[],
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
            ...messages,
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
    messages: ChatMessage[],
  ): Promise<LlmAnswer | null> {
    const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              ...messages.map(({ role, content }) => ({
                role: role === "assistant" ? "model" : "user",
                parts: [{ text: content }],
              })),
              { role: "user", parts: [{ text: user }] },
            ],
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
