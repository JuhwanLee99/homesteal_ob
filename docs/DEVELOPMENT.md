# 개발 및 검증

[처음으로](../README.md) · [기능과 권한](FEATURES.md) · [작업 규칙](../AGENTS.md)

실행 코드는 [feat/club-portal](https://github.com/JuhwanLee99/homesteal_ob/tree/feat/club-portal)에 있습니다. Node.js 22에서 저장소 루트와 `functions`의 의존성을 각각 설치합니다.

```sh
npm ci
npm --prefix functions ci
npm run dev:demo
```

## 연습 순서

1. 터미널에 표시된 로컬 주소를 두 탭에서 각각 엽니다. 한 탭에서 운영자, 다른 탭에서 정회원을 선택하고 **연습 환경 입장**을 누릅니다.
2. 두 탭에서 같은 회의에 들어갑니다. 정회원 탭에서 투표하고 운영자 탭에서 참여 인원만 증가했는지 확인합니다. 마감 후 두 탭에서 집계를 대조합니다.
3. 운영자 탭에서 연습용 PDF를 올리고 쪽을 넘깁니다. 정회원 탭에서 발표자 동기화를 끈 뒤 쪽을 변경하고 다시 동기화합니다.
4. 별도 탭에서 준회원으로 접속해 명단과 회비에 접근할 수 없는지 확인합니다. 운영자가 일반 투표를 만들고 준회원 참여를 허용하면 투표할 수 있습니다.
5. 서버를 종료하고 다시 시작하면 연습용 변경 사항과 업로드가 사라집니다. 실제 명단과 회의자료는 사용하지 않습니다.

## 검사 명령

| 명령 | 검사 범위 |
| --- | --- |
| `npm run check` | 웹과 공유 TypeScript 코드의 타입 검사 |
| `npm test` | 회원·안건·출석·동의·자료·회계·메일 권한과 링크 미리보기 회귀 검사 |
| `npm run share-card` | 로컬 글꼴, 로고와 구장 배경을 사용해 1200×630 공유 이미지를 생성 |
| `npm run test:db` | Firestore 에뮬레이터에서 동시 투표, 무기명 저장 분리, 탈퇴 동시 접수·완료와 구독 해제, 파일 접근 거부와 재가입 확인 |
| `npm run test:ui` | Chromium에서 PC·모바일 크기, 회원가입, 집계, PDF 동기화, 관리 화면 검사 |
| `npm run build` | 웹 번들과 Cloud Functions 빌드 |
| `npm run build:preview` | 테스트용 함수를 호출하는 웹 번들 생성 |

브라우저 검사는 먼저 `npx playwright install chromium`을 실행합니다. 로컬 포트 5195와 5196을 비워 두세요. 검사 중 생성한 PNG는 `test-results/`에 저장됩니다. README에 반영할 때는 시연 데이터만 있는지 확인한 뒤 필요한 파일만 `docs/images/`에 복사합니다.

데이터베이스 검사는 Firebase CLI와 Java 21이 필요합니다. `demo-`로 시작하는 로컬 프로젝트를 이용합니다. 빌드와 테스트 명령은 배포를 수행하지 않습니다.

## 환경 분리

| 실행 환경 | 인증과 데이터 | 이메일 |
| --- | --- | --- |
| 로컬 연습 | 가상 계정과 메모리에 보관하는 예시 데이터 | 외부 전송 없음 |
| Firebase 미리보기 | Google 계정, `previewPortal`과 `previewFiles`, `preview/club` 경로와 전용 파일 버킷 | 대기열 생성과 실제 발송 차단 |
| 운영용 코드 | Google 계정, `portal`과 `clubFiles`, 운영용 Firestore 경로와 Firebase 기본 버킷 | 별도 설정과 검증 후 `sendClubMail` 사용 |

- **웹**에서 Firebase를 사용할 때는 루트의 `.env.example` 항목을 `.env.local`에 채웁니다. Google 제공자와 사용할 도메인을 확인합니다. 브라우저로 전달되는 변수에 서버 비밀키를 넣지 않습니다.
- **테스트용 함수**는 `functions/.env.<프로젝트 ID>.local`에서 `CLUB_PREVIEW_ADMIN_HASH`, `CLUB_PREVIEW_END`, `CLUB_PREVIEW_ORIGIN`, `CLUB_PREVIEW_BUCKET`만 읽어 준비합니다. 관리자 식별값은 인증된 Google 이메일을 소문자로 바꿔 계산한 SHA-256이고 종료 시각은 시간대가 있는 ISO 형식입니다. 허용할 테스트 채널의 HTTPS 출처를 끝 슬래시 없이 지정합니다. 테스트 파일은 매번 Google 인증과 파일별 권한을 확인하는 함수로 전달합니다. 이 값들은 공개 저장소에 넣지 않습니다. 함수 빌드 후 `node scripts/preview-functions.mjs <프로젝트 ID>`로 별도 폴더를 구성합니다. Hosting 미리보기 만료와 함수 종료 시각은 별도입니다.
- **처음 가입**할 때 회칙이 비어 있으면 지정한 최고관리자만 가입할 수 있습니다. 운영에서는 **회칙 → 회칙 등록 → 제정 전 회칙안**으로 실제 가입에 사용할 회칙안을 등록합니다. 검증용 회칙과 모의 자료는 운영으로 복사하지 않습니다.
- **운영용 함수**에서는 `functions/.env.<프로젝트 ID>`에 확인된 Google 사용자 UID, Firebase 기본 버킷 이름과 운영 출처를 설정합니다. 운영 환경 변수 파일과 배포 패키지에서 미리보기 설정을 제외합니다. `portal`은 운영 회원과 회의 정보를 처리합니다. `clubFiles`는 Google 인증, 출처와 파일별 권한을 검사하고 비공개 버킷과 파일을 주고받습니다. 파일 저장 창에 표시되는 링크는 브라우저에서만 잠시 유효합니다.
- **메일**은 기본값 `CLUB_MAIL_ENABLED=false`에서 대기열을 생성하지 않습니다. Gmail API를 켜고 전용 발신 계정에서 Google 계정 식별과 `gmail.send` 권한만 오프라인으로 승인합니다. 발신 주소를 확인한 후 Secret Manager의 `CLUB_GMAIL`에 `email`, `clientId`, `clientSecret`, `refreshToken`을 JSON으로 저장합니다. 비밀값은 파일과 명령행 인수에 넣지 않습니다.
- 발신 주소 `CLUB_FROM`과 HTTPS 출처 `CLUB_BASE_URL`을 확인하고 `CLUB_MAIL_ENABLED=false`, `CLUB_MAIL_PROBE_ONLY=true`로 `sendClubMail`만 먼저 배포합니다. 운영자 동의 후 서버에서만 `outbox`에 임의 ID로 `probe`가 ‘공지’ 또는 ‘일반 투표’이고 `time`이 현재 밀리초, `status`가 ‘대기’인 문서를 생성해 수신을 시험합니다. 10분 내에 지정된 최고운영자 한 명에게만 목록 링크를 보냅니다. 회원용 데이터는 만들지 않습니다.
- 수신 확인 후 `CLUB_MAIL_PROBE_ONLY=false`, `CLUB_MAIL_ENABLED=true`로 바꿔 `sendClubMail`과 `portal`에 발송 설정을 적용합니다. 운영 메일은 상세 링크를 사용합니다. 대기열에서 ‘발송’은 Gmail의 접수를 뜻합니다. ‘설정 확인’은 계정·권한을, ‘확인 필요’나 장시간 ‘발송 중’은 보낸편지함을 먼저 대조합니다. 중복 방지를 위해 응답이 끊기면 자동으로 재전송하지 않습니다. 발송을 중단하려면 `portal`의 발송을 끄고 필요시 전용 계정의 앱 연결을 해제합니다.
- **운영 배포** 전에는 프로젝트 ID, UID 일치, 버킷 소유 프로젝트와 리전, Hosting 사이트를 대조합니다. 직접 접근을 막는 Firestore와 Storage 규칙을 먼저 적용하고 운영 함수만 지정해 배포합니다. 비로그인 요청 거부를 확인한 뒤 `npm run build`의 `dist`를 운영 Hosting에 올립니다. 함수와 규칙의 복구는 웹 버전 되돌리기와 별개입니다.

## 실제 총회 전 점검

여러 Google 계정과 실기기로 승인, QR 출석, 원본·PDF 권한, 중도 입장, 동시 제출과 마감, 재접속을 연습합니다. 예상 참석 규모에서 Firestore 읽기 수, 동시 요청 지연과 비용을 확인합니다. 현재 구현은 변경 알림을 받으면 서버에서 회원에게 허용된 화면 데이터를 다시 가져옵니다. 동시 접속이 많을 때의 성능과 비용은 별도로 측정해야 합니다.

탈퇴 처리는 회원 상태를 확인하는 `portal`과 `clubFiles`를 함께 배포한 뒤 웹을 갱신합니다. 탈퇴 대기 중에는 두 함수 모두 접근을 거부해야 합니다. 웹만 되돌렸을 때도 대기 상태를 모르는 이전 함수로 되돌리지 않습니다. 최종 처리에서 회원 프로필을 삭제하므로 실제 회원을 시험에 사용하지 않습니다.

공유 미리보기는 `index.html`의 Open Graph와 Twitter 카드에 공통 이미지를 지정합니다. 공개 메타데이터에는 회원이나 개별 회의 정보를 넣지 않습니다. 이미지 변경 시 파일명 버전을 올리고 `npm run share-card`로 생성한 뒤 배포합니다. 배포 후 비로그인 요청으로 첫 HTML과 이미지의 응답 코드와 형식, 크기를 확인합니다.

운영 전환 때는 회칙·일정·재적 명단·기초 잔액을 원본과 대조하고 제한된 수신자로 링크와 발송을 검사합니다. 실제 자료 이전과 운영 배포는 별도 절차로 진행합니다.
