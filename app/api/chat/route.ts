import { cookies } from "next/headers";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import {
  applyRules,
  askBeforeJudging,
  instructions,
  outputSchema,
  remainingTopics,
  unknownTopics,
} from "@/lib/assistant";
import { findPrivateInfo, privateInfoMessage } from "@/lib/private-info";
import { documents } from "@/lib/sources";
import { MAX_INPUT_LENGTH, MAX_SENDS, TOPICS } from "@/lib/types";
import { addUsage, dailyLimit, USAGE_COOKIE, usedToday } from "@/lib/usage";

export const maxDuration = 120;

const MODEL = "gpt-6.2-sol";
// 서버에 직접 큰 요청을 보내 요금을 늘리지 못하게 한다.
// 보통 상담의 대화는 몇천 자, AI 답변은 1,000토큰 이하여서 정상 사용은 걸리지 않는다.
const MAX_TOTAL_LENGTH = 15_000;
const MAX_OUTPUT_TOKENS = 3_000;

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
  if (turns.reduce((sum, turn) => sum + turn.text.length, 0) > MAX_TOTAL_LENGTH) {
    return fail(400, "대화가 너무 길어졌어요. 새 상담을 눌러 다시 시작해 주세요.");
  }
  // 화면에서 먼저 막지만, 서버에서도 확인해 외부 AI로 나가지 않게 한다.
  const kinds = findPrivateInfo(
    turns.filter((turn) => turn.role === "user").map((turn) => turn.text).join("\n\n\n\n"),
  );
  if (kinds.length > 0) return fail(400, privateInfoMessage(kinds));

  // 새 상담의 첫 질문일 때만 횟수를 확인하고 센다. 이어지는 답은 세지 않는다. (PLAN 6번)
  const isNew = turns.length === 1;
  const cookieStore = await cookies();
  const usage = cookieStore.get(USAGE_COOKIE)?.value;
  if (isNew && usedToday(usage) >= dailyLimit()) {
    return fail(
      429,
      `오늘 할 수 있는 상담 ${dailyLimit()}회를 모두 썼어요. 내일(한국 시간 0시부터) 다시 이용해 주세요.`,
    );
  }

  // 키는 서버에서만 읽고 브라우저로 보내지 않는다. (PRD 7번)
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return fail(503, "OpenAI 키가 없습니다. .env의 OPENAI_API_KEY를 확인해 주세요.");
  }

  const remaining = remainingTopics(turns);
  const client = new OpenAI({ apiKey, timeout: 40_000, maxRetries: 1 });

  try {
    const response = await client.responses.parse(
      {
      model: MODEL,
      // 대화를 OpenAI의 응답 보관함에 저장하지 않도록 한다.
      store: false,
      max_output_tokens: MAX_OUTPUT_TOKENS,
      instructions: instructions(documents),
      input: turns.map((turn) => ({ role: turn.role, content: turn.text })),
      text: {
        format: zodTextFormat(outputSchema(remaining, unknownTopics(turns)), "reply"),
      },
    },
      // 사용자가 기다리다 새 상담을 누르면 AI 요청도 멈춘다.
      { signal: request.signal },
    );

    if (!response.output_parsed) {
      return fail(502, "AI가 답변을 완성하지 못했습니다. 표현을 바꿔 다시 보내 주세요.");
    }
    // 답을 받은 상담만 센다. 오류가 나면 여기까지 오지 않는다.
    if (isNew) {
      cookieStore.set(USAGE_COOKIE, addUsage(usage), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24,
      });
    }
    return Response.json({
      reply: applyRules(
        askBeforeJudging(response.output_parsed, remaining),
        documents,
        response.output_parsed.recruitsPatients,
      ),
    });
  } catch (error) {
    // 대화 내용은 남기지 않고 오류 종류만 기록한다. (PRD 7번)
    if (error instanceof OpenAI.APIUserAbortError) {
      return fail(499, "요청을 취소했습니다.");
    }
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
