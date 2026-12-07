# 🗂️ HandoverKit (`handover-kit`) — 전임자 업무 폴더 → 신임 담당자용 연간 인수인계 매뉴얼 압축기 구현 계획서

> [!NOTE]
> **프로젝트 개요**: Google AI Studio 무료 API 키(BYOK)와 **`gemini-3.5-flash-lite`** 모델의 **1M 대용량 컨텍스트, File Search Store(영구 색인), 양방향 `.hwpx` 처리 엔진, `previous_interaction_id` Implicit Caching**을 결합하여, 2월 인사이동 때 넘겨받는 전임자의 업무 폴더(공문·계획서·품의서 PDF/`.hwpx` 수십 개)를 **월별 필수 업무 타임라인, 에듀파인 예산·서식 맵, 전년도 시행착오 주의사항**이 담긴 **연간 인수인계 매뉴얼(`.hwpx`)과 마감 캘린더(`.ics`)**로 압축해 주는 **Vite + React + TypeScript 기반 업무 인계 지원 웹앱**입니다.
>
> * **영어 프로젝트명**: `HandoverKit`
> * **권장 프로젝트 폴더명**: `handover-kit`

---

## 1. 기획 목표 및 현장 업무 해결 가치

* **대상 사용자**: 2~3월 신규 발령·전입 교사, 부서 업무를 새로 맡은 담당자(과학·정보·연구·생활·방과후·체험학습 등), 깔끔한 인수인계서를 남기고 싶은 전임자
* **해결하는 현장 Pain Point**:
  1. **파편화된 업무 폴더 파악 부담**: 전임자가 USB나 공유 드라이브로 넘겨준 `2025_과학부` 폴더 안에 PDF·`.hwpx`·엑셀 파일이 40~80개 섞여 있어, 3월에 당장 무엇부터 기안해야 하는지 파악하는 데만 몇 주가 소요됨.
  2. **놓치기 쉬운 예산 과목·사전 마감일**: 작년 품의서에 숨어 있는 에듀파인 세부사업명·산출기초와 "행사 3주 전 학교운영위원회 심의 필수" 같은 암묵적 절차를 놓쳐 업무가 지연됨.
  3. **인수인계 후 질문할 곳 부족**: 1차 매뉴얼을 만든 뒤에도 학기 중(예: 9월) "작년 과학축전 물품은 어디서 얼마에 샀지?"를 전임자 파일 기반으로 바로 물어볼 수 있는 검색형 Q&A가 필요함.

---

## 2. 시스템 아키텍처 및 기술 스택 (Vite + React + TypeScript)

```mermaid
flowchart TD
    subgraph Client["🖥️ handover-kit (Vite + React + TypeScript BYOK SPA)"]
        Folder["📁 업무 폴더 일괄 업로드<br/>PDF · HWPX · TXT · CSV (webkitdirectory 폴더 선택 지원)"]
        HwpxIn["🧩 로컬 HWPX 텍스트 추출기<br/>(JSZip + section*.xml 문단·표 마크다운 변환)"]
        PII["🛡️ 개인정보 자동 비식별화 (PiiSanitizer)<br/>전임자·학생 실명/연락처/계좌번호 전송 전 마스킹"]
        ModeSel["⚖️ 용량 기반 자동 전략 선택기<br/>소규모(≤15개/30만토큰): 1M 직행<br/>대규모(>15개): File Search Store 영구 색인"]
        Dash["📊 4-Tab 인수인계 워크스페이스<br/>연간 타임라인 · 예산/서식 맵 · 주의사항 · 인수인계 Q&A 챗봇"]
        Export["📦 내보내기 엔진<br/>연간 인수인계 매뉴얼 .hwpx · 월별 마감 .ics · 체크리스트 CSV"]
    end

    subgraph Gemini["⚡ Gemini 3.5 Flash-Lite 3단계 압축 & Q&A 파이프라인"]
        Store[("🗄️ Gemini File Search Store<br/>대규모 폴더 영구 색인 (무료 1GB)")]
        S1["Stage 1: 문서별 업무 메타 추출<br/>배치 파싱 · thinking: minimal<br/>월 · 업무명 · 예산과목 · 기안마감 · 주의점 JSON"]
        S2["Stage 2: 연간 인수인계 매뉴얼 통합 합성<br/>response_format: JSON Schema · thinking: medium/high<br/>3월~익년2월 타임라인 · 에듀파인 맵 · 핵심 노하우"]
        S3["Stage 3 (지속): 신임 담당자 Q&A 챗봇<br/>file_search + previous_interaction_id (Implicit Caching)<br/>전임자 파일 원문 출처(file_citation) 인용"]
    end

    Folder -->|"HWPX"| HwpxIn --> PII
    Folder -->|"PDF/TXT/CSV"| PII
    PII --> ModeSel
    ModeSel -->|"대규모"| Store --> S1
    ModeSel -->|"소규모"| S1
    S1 --> S2 --> Dash
    Store <--> S3 <--> Dash
    Dash --> Export
```

### 핵심 기술 스택

| 영역 | 기술 / 라이브러리 | 선정 이유 |
| :--- | :--- | :--- |
| **프레임워크 / 빌드** | **Vite 6 + React 19 + TypeScript** | 폴더 드래그 업로드(`webkitdirectory`), 타입 안전한 매뉴얼 스키마, 정적 호스팅 |
| **스타일링** | **Tailwind CSS v4** + `lucide-react` | 3월~익년 2월 학사 월별 타임라인, 예산 카드, 인쇄 최적화 UI |
| **Gemini API 연동** | **`@google/genai` (Interactions + File Search API)** | `gemini-3.5-flash-lite` 1M 컨텍스트, File Search Store, `file_citation`, `previous_interaction_id` |
| **양방향 `.hwpx` 엔진** | **`jszip`** + OWPML 파서/빌더 + **Zod** | 전임자 `.hwpx` 대량 텍스트 추출(입력) + 신임자용 연간 인수인계서 `.hwpx` 생성(출력) |
| **일정 내보내기 / 저장** | 커스텀 **RFC 5545 `.ics` 빌더** + **`idb` (IndexedDB)** | 월별 기안 마감 캘린더 생성 및 대규모 압축 체크포인트 로컬 영속화 |
| **테스트** | **Vitest** + **Playwright** | HWPX 파서/빌더, PII 마스킹(계좌·연락처), `.ics` 문법, 1 GB 용량 추정기 검증 |

---

## 3. `gemini-3.5-flash-lite` 3단계 업무 폴더 압축 & Q&A 파이프라인

> [!IMPORTANT]
> **대량 문서 처리 및 무료 티어 최적화 설계**
> * **자동 하이브리드 전략**:
>   * 문서 텍스트 총량이 작을 때(예: 15건 이하, 추정 30만 토큰 이내): 별도 인덱싱 대기 없이 `gemini-3.5-flash-lite`의 **1M 컨텍스트**에 직접 투입해 30초 내 매뉴얼 압축 완료.
>   * 문서가 많거나 학기 내내 전임자 문서를 Q&A로 검색하고 싶을 때: **File Search Store**(`models/gemini-embedding-2`, 무료 1 GB, 원본+임베딩 약 3배 계산 → 실사용 300 MB 권장)에 색인하여 48시간 만료 없이 영구 활용.
> * **개인정보 자동 비식별화**: 전임자 공문·지출결의서에는 강사 계좌번호, 전화번호, 교직원/학생 실명이 흔히 포함되어 있습니다. 로컬 `.hwpx`/`.txt` 추출 단계에서 **계좌번호·주민번호·휴대전화번호·이메일을 자동 마스킹(`[계좌 비식별]`, `[연락처 비식별]`)**하고, PDF 업로드 전에도 개인정보 포함 여부 자가점검 체크를 거칩니다.
> * **구형 파라미터 제거**: `temperature`, `top_p`, `top_k`를 제거하고 `generation_config.thinking_level`만 단계별로 제어합니다.

### 3.1. 단계별 API 호출 흐름

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as 신임·전임 교사
    participant App as handover-kit 앱
    participant S1 as Stage 1: 문서별 메타 추출<br/>(minimal + JSON 배치)
    participant S2 as Stage 2: 연간 매뉴얼 합성<br/>(medium/high + JSON)
    participant S3 as Stage 3: 인수인계 Q&A<br/>(file_search + Implicit Cache)

    Teacher->>App: 전임자 업무 폴더(PDF/HWPX 30개) 선택 + 담당 부서명 입력
    App->>App: HWPX 로컬 추출(표→마크다운) + PII 마스킹(연락처·계좌·주민번호)
    loop 5개 문서 단위 배치 (429 시 순차 폴백, IndexedDB 체크포인트)
        App->>S1: 문서 5개 텍스트/PDF 전달 → 월·업무명·예산·서식·주의사항 추출
        S1-->>App: 문서별 업무 카드 JSON (파일명 출처 포함)
    end
    App->>S2: 전체 문서 업무 카드 30건 통합 → 학사연도(3월~2월) 매뉴얼 합성
    S2-->>App: 월별 타임라인 · 에듀파인 예산 맵 · 연간 체크리스트 · 주의사항 JSON
    App-->>Teacher: 4-Tab 인수인계 대시보드 + .hwpx 매뉴얼 / .ics 캘린더 활성화
    opt 학기 중 추가 질문 시 (File Search Store 활성 모드)
        Teacher->>App: "작년 10월 과학축전 재료 구입 업체랑 예산 과목 알려줘"
        App->>S3: file_search + previous_interaction_id
        S3-->>App: 근거 답변 + file_citation (원본 파일명)
    end
```

### 3.2. 핵심 Interactions API 요청 코드 스니펫

```typescript
// Stage 1: 문서별 업무 메타데이터 추출 (thinking_level: minimal)
const stage1Response = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: `담당 업무 영역: ${dutyConfig.departmentName} (${dutyConfig.schoolLevel})
아래 전임자 업무 문서들에서 신임 담당자가 반드시 알아야 할 정보를 문서별로 추출해 JSON으로 정리해줘.
추출 항목: 시행 월(3월~익년 2월), 핵심 업무명, 사전 준비 시작 시점(D-day), 에듀파인 세부사업/예산 과목, 관련 서식/결재 절차(학운위 심의·품의 등), 전년도 특이사항/주의점.
문서에 없는 내용은 절대 추측하지 말아줘.

${serializedDocumentBatch}`,
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: extractedDutyCardsJsonSchema,
  },
  generation_config: { thinking_level: "minimal" },
});
```

```typescript
// Stage 2: 연간 인수인계 매뉴얼 통합 합성 (thinking_level: medium 또는 high)
const stage2Response = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: buildAnnualManualPrompt(dutyConfig, allExtractedDutyCards),
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: handoverManualJsonSchema,
  },
  generation_config: {
    thinking_level: dutyConfig.deepSynthesis ? "high" : "medium",
  },
});
```

---

## 4. 핵심 데이터 모델 및 `.hwpx` · `.ics` 출력 엔진

### 4.1. 연간 인수인계 매뉴얼 스키마 (`HandoverManual`)

| 최상위 필드 | 세부 필드 | UI / `.hwpx` / `.ics` 활용 |
| :--- | :--- | :--- |
| `overview` | `departmentName`, `academicYear`, `coreResponsibilities[]`, `keyStakeholders[]`, `top3SurvivalTips[]` | 매뉴얼 표지 & "신임 담당자 생존 가이드 TOP 3" |
| `monthlyTimeline[]` | `month`(3~2), `tasks[]`(`title`, `prepLeadDays`, `deadlineHint`, `procedureSteps[]`, `sourceFiles[]`, `priority`) | **탭 1 연간 월별 타임라인** & **`.ics` 캘린더** 자동 생성 |
| `budgetMap[]` | `budgetCategory`, `itemSummary`, `prevYearAmount`, `timingMonth`, `edufineNote`, `sourceFile` | **탭 2 에듀파인 예산·서식 맵** & 예산 참고표 |
| `templatesAndContacts[]` | `formName`, `whenUsed`, `relatedOrgOrVendor`, `cautionNote`, `sourceFile` | 자주 쓰는 서식·유관기관 절차 정리 |
| `pitfallsAndLessons[]` | `topic`, `whatWentWrongOrCareful`, `recommendedAction`, `sourceFile` | **탭 3 시행착오 & 주의사항** 카드 |

### 4.2. 클라이언트 `.hwpx` 인수인계서 & `.ics` 마감 캘린더 빌더
* **`.hwpx` 연간 인수인계서 (`handoverHwpxBuilder.ts`)**: `JSZip` + `mimetype` 무압축(`STORE`) 최우선 기록, A4 공문 여백, ① 업무 개요·핵심 팁 박스, ② **3월~익년 2월 월별 추진 일정표(`<hp:tbl>`)**, ③ **에듀파인 예산 집행 참고표(`<hp:tbl>`)**, ④ 필수 서식·주의사항 목록 + 각 항목별 **원본 참고 파일명** 병기.
* **`.ics` 업무 캘린더 (`icsCalendarBuilder.ts`)**: `monthlyTimeline`의 각 업무와 `prepLeadDays`(예: D-14 기안 시작)를 표준 RFC 5545 `VEVENT`로 변환해 구글·애플·아웃룩 캘린더에 1클릭 등록.

---

## 5. UI/UX 화면 구성 명세

* **Step 1 — 폴더 업로드 & 개인정보 마스킹 프리뷰**: `[📁 전임자 업무 폴더 선택]` 버튼, 파일 유형별 집계(`PDF 12 · HWPX 18 · CSV 4`), 자동 감지·마스킹된 개인정보 건수 리포트, 무료 1 GB 용량 게이지
* **Step 2 — 4-Tab 인수인계 워크스페이스**:
  * **탭 1 — 3월~익년 2월 월별 타임라인**: 학기별(1학기/여름방학/2학기/겨울방학) 필터, 업무별 클릭 시 절차·원본 파일명 확인, 인라인 메모 추가
  * **탭 2 — 에듀파인 예산 & 서식 맵**: 전년도 집행 시기와 세부사업·품의 포인트를 표로 정리
  * **탭 3 — 전년도 시행착오 & 주의사항**: 신규 담당자가 가장 실수하기 쉬운 심의·결재·계약 유의점 하이라이트
  * **탭 4 — 전임자 폴더 Q&A 챗봇**: File Search Store 기반 멀티턴 질문(`file_citation` 원본 파일명 표시)

---

## 6. 프로젝트 디렉토리 및 모듈 구조 (`handover-kit/`)

```text
handover-kit/
├── index.html
├── package.json                        # react, vite, tailwindcss, @google/genai, zod, jszip, idb, lucide-react, vitest
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── types/
    │   └── handover.ts                 # UploadedDocItem, ExtractedDutyCard, HandoverManual, CalendarEventItem
    ├── schemas/
    │   └── handoverSchemas.ts          # Stage 1·2 JSON Schema & Zod 검증기
    ├── services/
    │   ├── parsers/
    │   │   ├── hwpxTextExtractor.ts    # JSZip + DOMParser 기반 전임자 .hwpx 문단·표 마크다운 추출기
    │   │   ├── piiRedactor.ts          # 계좌번호·주민번호·전화번호·이메일 자동 비식별 치환기
    │   │   └── strategySelector.ts     # 문서 용량/토큰 추정 → 1M 직행 vs File Search Store 자동 선택
    │   ├── gemini/
    │   │   ├── geminiClient.ts         # @google/genai 래퍼, 429 순차 폴백
    │   │   ├── fileSearchStore.ts      # FileSearchStore 생성/색인 폴링/삭제/file_citation 파서
    │   │   └── handoverPipeline.ts     # Stage 1 배치 추출 → Stage 2 매뉴얼 합성 → Stage 3 Q&A
    │   ├── export/
    │   │   ├── handoverHwpxBuilder.ts  # 연간 인수인계 매뉴얼 .hwpx 빌더 (mimetype STORE)
    │   │   ├── icsCalendarBuilder.ts   # RFC 5545 월별 업무·D-day .ics 생성기
    │   │   └── templates/              # containerXml.ts, contentHpf.ts, headerXml.ts, manualSectionXml.ts
    │   └── storage/
    │       └── handoverDb.ts           # IndexedDB 체크포인트·세션·Store ID 보관
    ├── hooks/
    │   └── useHandoverBuilder.ts
    ├── components/
    │   ├── FolderUploadPanel.tsx       # webkitdirectory 폴더 업로드 + PII 마스킹 리포트 + 용량 게이지
    │   ├── ExportActionBar.tsx         # .hwpx / .ics / CSV 내보내기 바
    │   └── tabs/
    │       ├── MonthlyTimelineTab.tsx  # 3월~익년 2월 월별 업무 타임라인
    │       ├── BudgetAndFormsTab.tsx   # 에듀파인 예산·서식 맵
    │       ├── PitfallsGuideTab.tsx    # 주의사항 & 생존 팁
    │       └── FolderQaChatTab.tsx     # 전임자 파일 기반 Q&A 챗봇
    └── __tests__/
        ├── hwpxTextExtractor.test.ts   # .hwpx 표/문단 추출 테스트
        ├── piiRedactor.test.ts         # 계좌·전화·주민번호 마스킹 누락 0건 테스트
        ├── icsCalendarBuilder.test.ts  # RFC 5545 VCALENDAR/VEVENT 포맷 유효성 테스트
        └── handoverHwpxBuilder.test.ts # .hwpx ZIP 구조(mimetype STORE) 및 XML 유효성 테스트
```

---

## 7. 단계별 개발 로드맵 및 검증 체크리스트

```mermaid
flowchart LR
    P1["Phase 1<br/>폴더 업로드 · HWPX 추출 &<br/>PII 자동 마스킹"] --> P2["Phase 2<br/>Stage 1 배치 메타 추출 &<br/>File Search Store 색인"]
    P2 --> P3["Phase 3<br/>Stage 2 연간 매뉴얼 합성 &<br/>4-Tab 대시보드"]
    P3 --> P4["Phase 4<br/>인수인계 .hwpx &<br/>.ics 캘린더 출력"]
    P4 --> P5["Phase 5<br/>Vitest/Playwright 검증 &<br/>배포"]
```

* **자동화 검증 (`npx vitest run` / Playwright)**:
  * `piiRedactor`: 강사 계좌번호·휴대전화·주민번호 패턴이 포함된 샘플 문서 텍스트에서 100% 치환 확인.
  * `hwpxTextExtractor` & `handoverHwpxBuilder`: `.hwpx` 양방향(추출 → 매뉴얼 재생성) 라운드트립 및 `mimetype` STORE 규격 검증.
  * `icsCalendarBuilder`: 생성된 `.ics` 파일의 `DTSTART`, `SUMMARY`, `DESCRIPTION` 줄바꿈(CRLF) 규격 검증.
* **수동 실사용 검증**: 가상의 `2025_과학교육부` 샘플 폴더(계획서·품의서·가정통신문 PDF/HWPX 15~20건)를 투입해 ① 3월~익년 2월 타임라인이 누락 없이 정렬되는지, ② 한컴 한글에서 인수인계서 `.hwpx`가 깨짐 없이 열리는지, ③ 구글 캘린더에서 `.ics` 가져오기가 정상 등록되는지 검증.
