// 시험 질문을 실제 앱에 보내 정답률과 근거·IRB 안내 비율을 잰다. (PLAN 7번)
// 사용법: 앱을 켠 뒤 npm run evaluate
import { readFileSync, writeFileSync } from "node:fs";

const URL_ = process.env.APP_URL ?? "http://localhost:3000";
const LEVELS = ["높음", "낮음", "추가 확인 필요"];
const FILE = "eval/questions.csv";

// 엑셀은 저장 방식에 따라 글자 저장 형식이 달라서 두 가지를 모두 읽는다.
function readText(file) {
  const bytes = readFileSync(file);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}

function parseCsv(text) {
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const row = rows.at(-1);
    if (quoted) {
      if (c !== '"') row[row.length - 1] += c;
      else if (text[i + 1] === '"') {
        row[row.length - 1] += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows.filter((row) => row.some((cell) => cell.trim()));
}

async function judge(question) {
  const turns = [{ role: "user", text: question }];
  // 질문에 필요한 정보가 모두 있으므로, AI가 더 물으면 같은 답만 한다.
  for (let i = 0; i < 6; i++) {
    const response = await fetch(`${URL_}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ turns }),
    });
    const { reply, error } = await response.json();
    if (!reply) throw new Error(error);
    if (reply.type !== "question") return { reply, asked: i };
    turns.push(
      { role: "assistant", text: reply.message, topic: reply.topic },
      { role: "user", text: "처음에 말한 내용이 전부예요. 그 내용으로 판단해 주세요." },
    );
  }
  throw new Error("판단을 받지 못했습니다.");
}

const [, ...rows] = parseCsv(readText(FILE));
const cases = rows.map(([id, kind, question, answer = "", , checked = ""]) => ({
  id: id.trim(),
  kind: kind.trim(),
  question,
  answer: answer.trim(),
  checked: checked.trim() !== "",
}));

const wrong = cases.filter((c) => c.answer && !LEVELS.includes(c.answer));
if (wrong.length > 0) {
  console.log(`정답은 ${LEVELS.join(", ")} 중 하나로 적어 주세요: ${wrong.map((c) => c.id).join(", ")}`);
  process.exit(1);
}

const waiting = [...cases];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let c = waiting.shift(); c; c = waiting.shift()) {
      try {
        const { reply, asked } = await judge(c.question);
        c.asked = asked;
        if (reply.type === "judgment") {
          c.reply = reply;
          c.level = (c.kind === "IRB" ? reply.irb : reply.signals[0])?.level;
        }
        c.level ??= "판단하지 않음";
      } catch (cause) {
        c.level = "오류";
        console.log(`${c.id} 오류: ${cause.message}`);
      }
    }
  }),
);

const rate = (items, ok) => {
  const passed = items.filter(ok).length;
  return items.length === 0
    ? "잴 항목 없음"
    : `${((passed / items.length) * 100).toFixed(0)}% (${passed}/${items.length})`;
};

console.log("\n[정답률] 목표 각각 90% 이상");
for (const kind of ["민감정보", "IRB"]) {
  const all = cases.filter((c) => c.kind === kind);
  const answered = all.filter((c) => c.answer);
  console.log(
    `${kind}: ${rate(answered, (c) => c.answer === c.level)} / 정답 미입력 ${all.length - answered.length}개 / 담당자 확인 ${all.filter((c) => c.checked).length}개`,
  );
}
for (const c of cases.filter((c) => c.answer && c.answer !== c.level)) {
  console.log(`  틀림 ${c.id}: 정답 ${c.answer} / AI ${c.level}`);
}

const judged = cases.filter((c) => c.reply);
const decided = judged
  .flatMap((c) => [...c.reply.signals, c.reply.irb])
  .filter((j) => j.level !== "추가 확인 필요");
const high = judged.map((c) => c.reply.irb).filter((irb) => irb.level === "높음");
console.log("\n[빠짐없는 안내] 목표 각각 100%");
console.log(`'높음'·'낮음'일 때 근거 제시: ${rate(decided, (j) => j.citations.length > 0)}`);
console.log(
  `IRB '높음'일 때 절차·문서·기관 안내: ${rate(high, (irb) => [irb.steps, irb.requiredDocuments, irb.contacts].every((items) => items.length > 0))}`,
);
console.log(`\n판단을 받은 질문: ${judged.length}/${cases.length}`);

// 정답을 정하기 전에 AI의 답을 보면 영향을 받으므로, 정답을 적은 질문의 결과만 남긴다.
const answered = cases.filter((c) => c.answer);
if (answered.length > 0) {
  const cell = (text) => `"${String(text ?? "").replaceAll('"', '""')}"`;
  const lines = [["번호", "질문", "정답", "AI 결과", "맞음", "AI 설명"]].concat(
    answered.map((c) => [
      c.id,
      c.question,
      c.answer,
      c.level,
      c.answer === c.level ? "O" : "X",
      (c.kind === "IRB" ? c.reply?.irb : c.reply?.signals[0])?.reason,
    ]),
  );
  writeFileSync("eval/result.csv", "\uFEFF" + lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n");
  console.log("자세한 결과: eval/result.csv");
}
if (cases.some((c) => c.asked)) {
  console.log(`AI가 더 물은 질문: ${cases.filter((c) => c.asked).map((c) => `${c.id}(${c.asked}번)`).join(", ")}`);
}
