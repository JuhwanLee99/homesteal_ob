# 홈스틸 OB

중앙대학교 공과대학 야구동아리 **홈스틸**의 동문 홈페이지입니다. 회원은 휴대폰에서 모임 일정을 확인하고 총회에 참여합니다. 진행자는 회의실에서 출석을 받고 발표자료와 안건을 띄운 뒤 표결을 진행합니다.

[웹 구현 브랜치](https://github.com/JuhwanLee99/homesteal_ob/tree/feat/club-portal) · [기능과 권한](docs/FEATURES.md) · [개발 및 검증](docs/DEVELOPMENT.md) · [개발 계획](docs/PLAN.md) · [기여 규칙](AGENTS.md)

## 화면 미리보기

로컬에서 실행한 화면입니다. 회원과 행사, 발표자료, 투표 수치는 시연용 예시입니다.

### Google 로그인

공용 기기에서는 **이 기기에서 로그인 유지**를 해제할 수 있습니다.

![야구장 일러스트와 홈스틸 로고가 있는 Google 로그인 화면](docs/images/login.png)

### 회원 홈

진행 중인 표결과 회의 입장 버튼이 상단에 표시됩니다. 아래에서 중요 공지와 모임 일정을 확인합니다.

![창립총회 입장 버튼, 공지사항, 일정과 투표 현황을 보여 주는 회원 홈](docs/images/home.png)

### 총회 현장

휴대폰에서 투표를 제출하면 회의장 화면에 참여 인원이 반영됩니다. 마감과 동시에 집계와 판정이 공개됩니다.

| 회의장 화면 · 마감 후 | 모바일 · 투표 중 |
| --- | --- |
| <img src="docs/images/meeting.png" width="730" alt="발표용 PDF와 안건 목록, 투표율과 마감 결과"> | <img src="docs/images/meeting-mobile.png" width="175" alt="휴대폰에서 찬성, 반대, 기권을 선택하고 제출하는 화면"> |

## 주요 기능

- **회원 관리**  Google 가입과 회칙 확인, 관리자의 정회원 승인, 업무별 권한 부여를 지원합니다.
- **소식과 일정**  준회원도 회칙과 일정을 볼 수 있습니다. 회원 명단과 게시판은 정회원에게 열립니다.
- **회의와 발표**  QR 또는 수동 출석, 원본과 PDF별 열람 범위, 발표자 화면 따라가기와 자유 열람을 지원합니다.
- **투표**  안건별 자격과 의결 기준, 기명·무기명, 공개 시점, 결선과 재투표를 설정합니다.
- **회비와 결산**  입금 확인 요청과 승인, 수입·지출 기록, 행사별 정산과 증빙을 관리합니다.

## 로컬에서 둘러보기

Node.js 22와 npm이 필요합니다. 기본 브랜치에는 소개와 개발 문서가 있고 실행 코드는 `feat/club-portal`에 있습니다.

```sh
git clone --branch feat/club-portal https://github.com/JuhwanLee99/homesteal_ob.git
cd homesteal_ob
npm ci
npm --prefix functions ci
npm run dev:demo
```

터미널에 표시된 로컬 주소를 열고 **운영자**와 **정회원**을 서로 다른 탭에서 선택해 보세요. 한쪽에서 투표하고 다른 쪽에서 마감하면 두 화면의 집계가 바뀝니다. 연습 데이터는 서버를 다시 시작하면 초기화됩니다. 이 모드에서는 Firebase 계정이나 메일 발송 설정이 필요 없습니다.

React · TypeScript · Tailwind CSS · Firebase Authentication · Firestore · Cloud Functions · Cloud Storage · Firebase Hosting
