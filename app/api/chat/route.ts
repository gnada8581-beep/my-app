import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import {
  applyRules,
  instructions,
  outputSchema,
  remainingTopics,
  unknownTopics,
} from "@/lib/assistant";
import { findPrivateInfo, privateInfoMessage } from "@/lib/private-info";
import { documents } from "@/lib/sources";
import { MAX_INPUT_LENGTH, MAX_SENDS, TOPICS } from "@/lib/types";

export const maxDuration = 120;

const MODEL = "gpt-6.2-sol";

const requestSchema = z.object({
  turns: z
    .array(
      z.discriminatedUnion("role", [
        z.object({
          role: z.literal("user"),
          text: z.string().trim().min(1).max(MAX_INPUT_LENGTH),
        }),
        z.object({
          role: z.literal("assistant"),
          text: z.string().min(1).max(4000),
          topic: z.enum(TOPICS).optional(),
        }),
      ]),
    )
    .min(1)
    .max(MAX_SENDS * 2)
    .refine((turns) => turns.at(-1)?.role === "user"),
});

function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return fail(400, "질문을 읽지 못했습니다. 내용을 확인하고 다시 보내 주세요.");
  }

  const { turns } = parsed.data;
  // 화면에서 먼저 막지만, 서버에서도 확인해 외부 AI로 나가지 않게 한다.
  const kinds = findPrivateInfo(
    turns.filter((turn) => turn.role === "user").map((turn) => turn.text).join("\n\n\n\n"),
  );
  if (kinds.length > 0) return fail(400, privateInfoMessage(kinds));

  // 키는 서버에서만 읽고 브라우저로 보내지 않는다. (PRD 7번)
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return fail(503, "OpenAI 키가 없습니다. .env의 OPENAI_API_KEY를 확인해 주세요.");
  }

  const client = new OpenAI({ apiKey, timeout: 40_000, maxRetries: 1 });

  try {
    const response = await client.responses.parse({
      model: MODEL,
      // 대화를 OpenAI의 응답 보관함에 저장하지 않도록 한다.
      store: false,
      instructions: instructions(documents),
      input: turns.map((turn) => ({ role: turn.role, content: turn.text })),
      text: {
        format: zodTextFormat(outputSchema(remainingTopics(turns), unknownTopics(turns)), "reply"),
      },
    });

    if (!response.output_parsed) {
      return fail(502, "AI가 답변을 완성하지 못했습니다. 표현을 바꿔 다시 보내 주세요.");
    }
    return Response.json({
      reply: applyRules(response.output_parsed.reply, documents),
    });
  } catch (error) {
    // 대화 내용은 남기지 않고 오류 종류만 기록한다. (PRD 7번)
    if (error instanceof OpenAI.AuthenticationError) {
      console.error("OpenAI 오류: 인증 실패");
      return fail(502, "OpenAI 키가 올바르지 않습니다. .env의 OPENAI_API_KEY를 확인해 주세요.");
    }
    if (error instanceof OpenAI.RateLimitError) {
      console.error("OpenAI 오류: 사용량 제한", error.code);
      return fail(
        429,
        error.code === "insufficient_quota"
          ? "OpenAI 사용 한도를 모두 썼습니다. OpenAI 결제 설정을 확인해 주세요."
          : "요청이 많아 잠시 멈췄습니다. 조금 뒤에 다시 보내 주세요.",
      );
    }
    if (error instanceof OpenAI.APIConnectionError) {
      console.error("OpenAI 오류: 연결 실패");
      return fail(504, "AI 서비스가 응답하지 않습니다. 잠시 뒤 다시 보내 주세요.");
    }
    if (error instanceof OpenAI.APIError) {
      console.error("OpenAI 오류:", error.status, error.code);
      return fail(502, "AI 서비스에서 오류가 났습니다. 잠시 뒤 다시 보내 주세요.");
    }
    console.error("채팅 처리 오류:", error instanceof Error ? error.name : "알 수 없음");
    return fail(500, "답변을 만들지 못했습니다. 다시 보내 주세요.");
  }
}
