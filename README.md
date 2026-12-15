# 생체신호 길잡이

측정하려는 생체신호가 민감정보에 해당할 수 있는지, IRB 심의가 필요해 보이는지 1차로 확인하는 채팅 앱입니다.

- 기획: `PRD.md`
- 구현 계획: `PLAN.md`
- 작업 규칙: `CLAUDE.md`

## 실행

`.env`에 `OPENAI_API_KEY`가 있어야 합니다.

```
npm install
npm run dev
```

브라우저에서 http://localhost:3000 을 엽니다.

## 검사

```
npm run lint
npm run build
npm test
```

## 법령 자료 관리

분기마다 법령과 안내서가 바뀌었는지 확인합니다. 다음 확인 날짜는 `lib/sources/index.ts`의 `NEXT_CHECK_ON`에 있습니다. 확인한 뒤에는 바뀐 조항과 `CHECKED_ON`, `NEXT_CHECK_ON`을 함께 고칩니다.

## 정확도 확인

방법은 `eval/README.md`에 있습니다. 정답표를 아직 채우지 않아 정답률은 재지 않았습니다.

## 공개 주소

https://my-app-mu-five-57.vercel.app (Vercel 프로젝트 `my-app`)

코드를 고쳐도 자동으로 올라가지 않습니다. Vercel CLI로 `vercel deploy --prod`를 실행해야 바뀝니다.
