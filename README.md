# 홈스틸 OB

중앙대학교 공과대학 야구동아리 **홈스틸**의 동문 홈페이지입니다. 회원은 휴대폰에서 모임 일정을 확인하고 총회에 참여합니다. 진행자는 회의실에서 출석을 받고 발표자료와 안건을 띄운 뒤 표결을 진행합니다.

[홈스틸 OB 열기](https://homesteal-ob.web.app/) · [기능과 권한](docs/FEATURES.md) · [개발 및 검증](docs/DEVELOPMENT.md) · [개발 계획](docs/PLAN.md) · [기여 규칙](AGENTS.md)

## 화면 미리보기

로컬에서 실행한 화면입니다. 회원과 행사, 발표자료, 투표 수치는 시연용 예시입니다.

### Google 로그인

공용 기기에서는 **이 기기에서 로그인 유지**를 해제할 수 있습니다.

![야구장 일러스트와 홈스틸 로고가 있는 Google 로그인 화면](docs/images/login.png)

### 회원 홈

진행 중인 표결과 회의 입장 버튼이 상단에 표시됩니다. 아래에서 중요 공지와 모임 일정을 확인합니다.

![창립총회 입장 버튼, 공지사항, 일정과 투표 현황을 보여 주는 회원 홈](docs/images/home.png)

### 고정 일정과 월간 달력

상단에 모임을 두 개까지 고정할 수 있습니다. 달력에서 날짜를 고르면 그날의 일정이 시간순으로 나옵니다. 제목을 펼쳐 위치와 투표, 연결된 회의실을 확인합니다.

| PC · 월별 모임과 선택한 날짜 | 모바일 · 날짜별 일정 수 |
| --- | --- |
| <img src="docs/images/calendar.png" width="730" alt="고정 일정 두 건과 월간 달력, 날짜별로 접힌 일정 목록"> | <img src="docs/images/calendar-mobile.png" width="175" alt="좁은 화면에서 고정 카드와 일정 건수가 표시된 달력"> |

### 공지 목록과 리마인드

중요 공지는 목록 상단에 고정하고, 글은 접어서 제목과 날짜부터 보여 줍니다. 담당자는 수신 범위와 인원수를 확인한 뒤 리마인드를 보냅니다. 투표 리마인드는 미참여자에게만 발송됩니다.

| PC · 접힌 공지 목록 | 모바일 · 투표 리마인드 확인 |
| --- | --- |
| <img src="docs/images/notice-list.png" width="730" alt="중요 공지와 일반 공지를 구분한 목록"> | <img src="docs/images/reminder-mobile.png" width="175" alt="미투표자 중 정회원으로 한정한 발송 연습 화면"> |

### 총회 현장

휴대폰에서 투표를 제출하면 회의장 화면에 참여 인원이 반영됩니다. 마감과 동시에 집계와 판정이 공개됩니다.

| 회의장 화면 · 마감 후 | 모바일 · 투표 중 |
| --- | --- |
| <img src="docs/images/meeting.png" width="730" alt="발표용 PDF와 안건 목록, 투표율과 마감 결과"> | <img src="docs/images/meeting-mobile.png" width="175" alt="휴대폰에서 찬성, 반대, 기권을 선택하고 제출하는 화면"> |

### 중요 공지와 투표

회원은 공지를 읽다가 바로 투표할 수 있습니다. 운영자가 투표를 마감하면 공지와 투표 페이지에 같은 결과가 표시됩니다.

| PC · 공지에서 본 결과 | 모바일 · 본문에서 참여 |
| --- | --- |
| <img src="docs/images/notice-results.png" width="730" alt="상단 고정 공지와 모임 시간 투표의 집계 결과"> | <img src="docs/images/notice-poll.png" width="175" alt="휴대폰에서 공지를 읽고 희망 시간을 선택하는 화면"> |

## 주요 기능

- **회원 관리**  Google 가입, 회칙 동의, 정회원 승인, 창립회원 표시와 업무별 권한을 지원합니다. 연락처 공개 범위와 탈퇴 요청은 내 정보에서 관리합니다.
- **소식과 일정**  중요 공지를 홈과 공지 목록 상단에 고정합니다. 관련 일정을 연결하면 주소 복사, 지도 보기와 카카오맵 이동을 공지에서도 이용할 수 있습니다.
- **이메일**  중요 공지와 일반 투표, 회의 시작을 개별 메일로 알립니다. 담당자는 [리마인드 메일](docs/FEATURES.md#리마인드-메일)을 보낼 범위와 인원수를 확인할 수 있습니다.
- **회의와 발표**  QR 또는 수동 출석, 원본과 PDF별 열람 범위, 발표자 화면 따라가기와 자유 열람을 지원합니다.
- **투표**  공지·일정 본문과 투표 페이지가 같은 표를 집계합니다. 총회에서는 현장 후보 등록, 자격과 의결 기준, 기명·무기명, 결선과 재투표를 지원합니다.
- **회비와 결산**  입금 확인 요청과 승인, 수입·지출 기록, 행사별 정산과 증빙을 관리합니다.

## 로컬에서 둘러보기

Node.js 22와 npm이 필요합니다. 아래 명령으로 [구현 브랜치](https://github.com/JuhwanLee99/homesteal_ob/tree/feat/linked-events)를 실행합니다.

```sh
git clone --branch feat/linked-events https://github.com/JuhwanLee99/homesteal_ob.git
cd homesteal_ob
npm ci
npm --prefix functions ci
npm run dev:demo
```

터미널에 표시된 로컬 주소를 열고 **운영자**와 **정회원**을 서로 다른 탭에서 선택해 보세요. 한쪽에서 투표하고 다른 쪽에서 마감하면 두 화면의 집계가 바뀝니다. 연습 데이터는 서버를 다시 시작하면 초기화됩니다. 이 모드에서는 Firebase 계정이나 메일 발송 설정이 필요 없습니다.

React · TypeScript · Tailwind CSS · Firebase Authentication · Firestore · Cloud Functions · Cloud Storage · Firebase Hosting
