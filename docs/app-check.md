# App Check 켜기

App Check는 요청이 우리 사이트의 실제 브라우저에서 왔는지 reCAPTCHA Enterprise로 증명한다. 공개된 Firebase 설정값으로 스크립트가 Firestore·Storage·함수를 직접 호출하는 것을 막는다. 보안 규칙을 대신하지는 않는다. 규칙 앞에 한 겹 더 두는 장치다.

코드는 이미 들어 있다. 사이트 키가 없으면 꺼진 채로 동작한다.

## 1. 사이트 키 만들기

```sh
gcloud services enable recaptchaenterprise.googleapis.com --project gen-lang-client-0751433140
gcloud recaptcha keys create --project gen-lang-client-0751433140 \
  --display-name "matcha web" --web --integration-type score \
  --domains gen-lang-client-0751433140.web.app,gen-lang-client-0751433140.firebaseapp.com
```

커스텀 도메인이 있으면 `--domains`에 더한다. `localhost`는 넣지 않는다. 넣으면 누구나 자기 컴퓨터에서 우리 키로 토큰을 받을 수 있다. 개발 서버는 디버그 토큰을 쓴다. 출력된 키 ID가 사이트 키다.

## 2. Firebase에 등록

Firebase 콘솔 > App Check > 앱 > 웹 앱 > reCAPTCHA Enterprise에 사이트 키를 넣는다.

## 3. 앱에 넣고 배포

`.env`에 `RECAPTCHA_SITE_KEY="<사이트 키>"`를 넣고 hosting과 functions를 배포한다.

로컬 개발 서버에서는 브라우저 콘솔에 디버그 토큰이 찍힌다. 콘솔 App Check > 디버그 토큰 관리에 등록한다.

## 4. 지켜본 뒤 강제

1. 일주일쯤 콘솔 App Check 지표에서 확인된 요청 비율을 본다. 함수 로그의 `App Check missing/invalid`도 본다.
2. 정상 요청이 거의 다 확인되면 콘솔에서 Firestore와 Storage를 "적용"으로 바꾼다.
3. 함수는 `functions/.env`에 `ENFORCE_APP_CHECK=true`를 넣고 배포한다.

되돌릴 때는 콘솔에서 적용을 끄고 `ENFORCE_APP_CHECK=false`로 배포한다.
