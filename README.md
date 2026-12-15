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
