import { describe, expect, it } from "vitest";
import { findPrivateInfo } from "./private-info";

// 모두 지어낸 값이다.
describe("개인정보 차단", () => {
  it.each([
    ["010-1234-5678로 연락하세요", "전화번호"],
    ["01012345678", "전화번호"],
    ["010 1234 5678", "전화번호"],
    ["０１０－１２３４－５６７８", "전화번호"],
    ["+82 10-1234-5678", "전화번호"],
    ["02-123-4567", "전화번호"],
    ["(031) 123-4567", "전화번호"],
    ["test.user@example.co.kr", "이메일"],
    ["메일은 test@example.com이에요", "이메일"],
    ["900101-1234567", "주민등록번호"],
    ["9001011234567", "주민등록번호"],
  ])("%s → %s", (text, kind) => {
    expect(findPrivateInfo(text)).toEqual([kind]);
  });

  it("여러 종류가 있으면 모두 찾는다", () => {
    expect(findPrivateInfo("010-1234-5678, a@example.com")).toEqual(["전화번호", "이메일"]);
  });

  it.each([
    "스트레스 연구를 위해 심박을 측정",
    "2026년 12월부터 성인 30명을 10분씩 측정",
    "샘플링은 1000 Hz, 0.5-40 Hz 대역을 사용",
    "과제 번호는 2026-0123-4567",
  ])("연구 설명은 막지 않는다: %s", (text) => {
    expect(findPrivateInfo(text)).toEqual([]);
  });
});
