# 학교 부수기

브라우저에서 실제 학교 지도를 고르고, OpenStreetMap 건물 윤곽을 자동으로 세워 부수는 v1 게임입니다.

학교와 관계없는 비공식 패러디입니다. 건물 모양은 학교마다 손으로 만들지 않고, 같은 생성기가 OSM `building` 윤곽과 `height` / `building:levels` 값으로 짓습니다. 값이 없으면 기본 높이를 씁니다.

## 실행

```bash
npm install
npm run dev
```

## 검사

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Origin CI runs the same checks from `origin.ci.ts`.

## v1 범위

- 한국어 흐름: 시작, 닉네임, 학교 선택, 플레이, 저장하고 끝내기, 랭킹
- 학교 선택 지도와 검색. 데모 추천 학교는 **민족사관고등학교**
- 점수, 파괴 %, 기폭, 피버 타임
- 랭킹은 이 기기 `localStorage`에만 저장
- 지도 데이터 © OpenStreetMap 기여자, ODbL

## 데이터

실시간으로 Overpass 또는 OpenStreetMap API에서 캠퍼스를 받습니다. 민족사관고등학교는 네트워크가 막혀도 저장해 둔 OSM 윤곽으로 같은 생성기를 돌립니다. API 키는 쓰지 않습니다.
