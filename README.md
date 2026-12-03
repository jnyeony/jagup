# 작업장부 — 설치 안내서

거래명세표 · 세금계산서 · 입금표 · 임대사용 확인서를 쓰고 PDF로 보내는 앱입니다.
갤럭시 폰에 **앱처럼 설치**해서 쓰는 웹앱(PWA)이라, 인터넷 주소 하나만 있으면 됩니다.

전체 순서: **① 인터넷에 올리기 → ② (선택) 구글 로그인 켜기 → ③ 아버님 폰에 설치 → ④ 처음 설정**

---

## ① 인터넷에 올리기 — GitHub Pages (무료, PC 브라우저만 있으면 됨)

1. github.com 에 가입·로그인합니다.
2. 오른쪽 위 **+ → New repository**. 이름은 `jagup` 처럼 영어로, **Public** 선택 → Create.
3. 만들어진 저장소 화면에서 **uploading an existing file** 을 눌러, 이 폴더 안의 파일을 **전부** 끌어다 놓습니다.
   (`index.html`, `app.js`, `docs.js`, `util.js`, `sync.js`, `firebase-config.js`, `styles.css`, `sw.js`, `manifest.webmanifest`, `assets` 폴더)
   → 아래 **Commit changes**.
4. 저장소의 **Settings → Pages** → Branch를 `main` / `/(root)` 로 고르고 Save.
5. 1~2분 뒤 `https://<깃허브아이디>.github.io/jagup/` 주소가 생깁니다. 이 주소가 앱 주소예요.

> 이 폴더에는 아버님의 사업자 정보와 도장이 **들어 있지 않아요.** 공개 저장소에 올려도 안전하도록 일부러 빼 두었습니다. 그 정보는 따로 드린 `작업장부_설정_….json` 파일에만 있어요. **이 설정 파일은 절대 깃허브에 올리지 마세요.**

---

## ② (선택) 구글 로그인 켜기 — Firebase (무료 요금제)

이 단계를 건너뛰면 앱은 **게스트 모드**로 동작합니다. 기록은 폰에만 저장되고, 설정 › 백업으로 파일 보관이 가능합니다.
구글 로그인을 켜면 폰을 바꾸거나 앱을 지워도 기록이 구글 계정에 남습니다.

1. console.firebase.google.com → **프로젝트 추가** (이름 예: jagup, 애널리틱스는 꺼도 됨)
2. 왼쪽 **빌드 → Authentication → 시작하기 → 로그인 방법 → Google** → 사용 설정 → 지원 이메일 선택 → 저장
3. **Authentication → 설정 → 승인된 도메인 → 도메인 추가**: `<깃허브아이디>.github.io`
4. 왼쪽 **빌드 → Firestore Database → 데이터베이스 만들기** → 위치 `asia-northeast3 (서울)` → **프로덕션 모드** → 만들기
5. Firestore의 **규칙** 탭에 아래를 붙여 넣고 **게시**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
      match /docs/{docId} {
        allow read, write: if request.auth != null && request.auth.uid == uid;
      }
    }
  }
}
```
   → 본인 계정만 자기 기록을 읽고 쓸 수 있게 막는 규칙입니다.

6. 톱니바퀴 **프로젝트 설정 → 일반 → 내 앱 → 웹(</>)** 아이콘 → 앱 닉네임 입력 → 등록.
   화면에 나오는 `firebaseConfig` 중 4개 값을 복사합니다.
7. 깃허브 저장소에서 `firebase-config.js` 를 열고 연필(편집) 아이콘 → 아래처럼 채운 뒤 Commit:

```js
export default {
  apiKey: 'AIza....',
  authDomain: 'jagup-xxxx.firebaseapp.com',
  projectId: 'jagup-xxxx',
  appId: '1:....:web:....'
};
```
8. `sw.js` 맨 위 `VERSION` 을 `'jagup-v2'` 처럼 숫자를 올려 Commit 하면 이미 설치된 앱에도 반영됩니다.

> 로그인 창이 안 뜨거나 바로 닫히면: 승인된 도메인(3번)을 다시 확인하세요. 그래도 안 되면 Firebase Hosting으로 올리는 방법이 가장 확실합니다(이 경우 `authDomain` 을 `프로젝트ID.web.app` 으로 바꿉니다).

---

## ③ 아버님 갤럭시 폰에 설치

1. 폰의 **Chrome**(또는 삼성 인터넷)으로 앱 주소를 엽니다.
2. 화면 아래 **앱 설치** 안내가 뜨면 누르거나, 오른쪽 위 **⋮ → 앱 설치 / 홈 화면에 추가**.
   앱 안의 **'이 폰에 앱으로 설치하기'** 버튼으로도 됩니다.
3. 홈 화면에 주황색 포크레인 아이콘 **작업장부** 가 생깁니다. 이후로는 인터넷이 없어도 열립니다.

**APK 파일이 꼭 필요하면 (선택):** pwabuilder.com 에 앱 주소를 넣고 **Package For Stores → Android** 로 APK를 만들 수 있습니다. 폰에서 '출처를 알 수 없는 앱 설치'를 허용해야 해서, 보통은 위의 '앱 설치'로 충분합니다.

---

## ④ 처음 설정 (1분)

1. 앱 첫 화면에서 **바로 시작하기** (또는 구글 계정으로 시작하기)
2. **처음 설정** 화면에서 **설정 파일 불러오기** → 카톡 '나에게 보내기'로 받아 둔 `작업장부_설정_….json` 선택
   → 사업자 정보, 도장, 확인서 하단 문구(업체명·전화·공사안내)가 한 번에 들어갑니다.
3. **설정 → 장비 · 단가** 에서 장비의 **중기번호**와 **1일 단가**를 넣어 주세요.
   (단가는 확인서를 명세표로 가져올 때와 정산 금액 계산에 써요. 반일은 절반, 야간은 150%)
4. 글자가 작으면 **설정 → 글자 크기 → 아주 크게**

---

## 자주 묻는 것

- **PDF는 어디로 가나요?** '저장하고 보내기'를 누르면 서류 내역에 저장되고, 안드로이드 공유 창이 열려 카카오톡·문자로 바로 보낼 수 있어요.
- **도장은요?** 거래명세표·세금계산서·입금표의 (인) 자리에 자동으로 찍힙니다. 설정 › 도장에서 바꿀 수 있고, 흰 종이에 찍은 사진을 고르면 배경을 지워 줍니다.
- **세금계산서 주의:** 이 앱의 세금계산서 PDF는 국세청에 전송되지 않는 '종이 세금계산서'와 같습니다. 전자세금계산서 의무 대상이면 홈택스에서 발행해야 해요.
- **기록 백업:** 설정 › 백업 · 복원 › 백업 파일 만들기 → 카톡 '나에게 보내기'로 보관. (구글 로그인을 켰다면 자동 저장)

## 파일 구성

| 파일 | 하는 일 |
|---|---|
| index.html / styles.css | 화면 틀과 디자인 |
| app.js | 화면, 입력, 저장, 공유 |
| docs.js | 서류 4종 양식 그리기 + PDF 만들기 (외부 라이브러리 없음) |
| util.js | 날짜·금액·한글 금액 계산 |
| sync.js / firebase-config.js | 구글 로그인 · 클라우드 저장 |
| sw.js / manifest.webmanifest / assets | 앱 설치 · 오프라인 실행 · 아이콘 |
