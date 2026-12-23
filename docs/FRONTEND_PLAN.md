# フロントエンド 実装計画・アーキテクチャ

news-summarizerフロントエンドのアーキテクチャルール・静的解析のルールセット・進捗状況をまとめたもの。
フロントエンドのコードに取り組む前には必ず目を通すこと。全体のロードマップは `docs/PROJECT_PLAN.md` を参照。

## 構成

- `frontend/`: React 19 + Vite + TypeScript 7（npm で依存管理、Biome で lint・フォーマット）
- ローカル開発は `docker compose up`（db / backend / frontend）。まずはローカルだけで動かし、Viteのproxyでローカルの
  バックエンドへ転送する（CORSなし）。公開は、バックエンドのイメージに含めて
  同じURLから配信する（`docs/PROJECT_PLAN.md` の「限定公開の方針」参照）

## レイヤー構成（2026-11-29にユーザーと合意。`biome.json` の `overrides` で CI が強制する）

- 層の名前はバックエンドに揃える: `src/frameworks` → `src/interface_adapters` → `src/use_cases` → `src/entities` の一方向のみ import 可
- `entities` / `use_cases` から `react` の import は禁止。`fetch`・`localStorage`・`window`・`document` も使わない
  （API 呼び出しなどの I/O はインターフェースとして定義し、外側の層の実装を注入する）
- 組み立て（DI）は `src/main.tsx` で行い、`main.tsx` だけはすべての層を import できる
- React のコンポーネント・hooks は `interface_adapters` に置く（`react`・`fetch` を使ってよい）。バックエンドで FastAPI の
  コントローラーを `interface_adapters` に置いているのと同じ考え方。`frameworks` には環境変数の読み込みなど薄い処理だけを置く
  （2026-11-29にユーザーと合意）
  - もう1つの案は、React を `frameworks` だけに許し、`interface_adapters` を React なしの変換処理（Presenter）にするもの。
    元のクリーンアーキテクチャには忠実で、画面に処理が混ざるのを CI で止められるが、層とファイルが増えるため採らなかった。
    コンポーネントに変換処理が混ざっていないかはレビューで見る

## エラーの扱い（2026-12-06にユーザーと合意）

- エラーはバックエンド（`backend/app/use_cases/errors.py`）と同じピラミッドの形にし、「どこで起きたか」ではなく
  「誰が何をすべきか」で分類する。基底と分類は `src/entities/application_error.ts` に置く（全部の層が継承する。entities のエラーも継承するため entities に置く）
- 個別のエラーは、それを投げる層の `errors.ts` に置く（例: `InvalidCalendarDateError` は `src/entities/errors.ts`、
  APIの障害などのエラーは `src/use_cases/errors.ts`）。entities は外側の層を import できないため、全部を1つのファイルには
  まとめない。各層の `errors.ts` は `src/entities/application_error.ts` の分類を import して継承する
  - `ApplicationError`（基底）
    - `ExternalServiceError`: 外部が原因（APIの障害・通信の失敗・503）。画面は「時間をおいて再読み込み」を出す
    - `InternalError`: 自分が原因（APIの応答の形の不正・500）。画面は「不具合」と出す
    - `SignInRequiredError`: ログインの期限切れ。画面は「ログインし直す」を出す（ページごと開き直す）。バックエンドにはない分類
    - `InvalidInputError`: 利用者の入力の誤り（URLの日付など）。画面は入力を直すように出す。バックエンドにはない分類
  - 基底と分類は `abstract` にし、投げるのは個別のエラー（例: `InvalidCalendarDateError`）だけにする。
    個別のエラーは `name` を文字列で書く（本番のビルドでクラス名が短く書き換えられるため）
  - 同じエラーでも受け取った場所で意味が変わる場合は、受け取った層で分類を変換する
    （例: APIの応答の日付が不正なら、`InvalidCalendarDateError` を `InternalError` 側のエラーに変換する）
- 受け止め方は2段構えにする
  1. 予想できるエラー（`ApplicationError`）: フックで受け取り「エラー」の状態として返し、画面のその部分だけを出し分ける
     （APIが落ちても見出しと日付の移動は残す）
  2. 予想していないエラー（不具合・`ApplicationError` 以外）: アプリの一番外側の Error Boundary と、`window` の
     `unhandledrejection` で受け止め、「不具合が起きました」と出す
- 全部を一番外側の受け皿に任せる形は採らない。画面の一部だけの出し分けができず、Error Boundary は
  非同期の処理（`fetch` など）・イベントのエラーを受け止めないため

## 完了の条件（コードを変更したら必ず実行し、すべて通すこと）

```bash
cd frontend
npm run lint && npm test && npm run build   # build に tsc -b の型チェックを含む
```

- CI と同じ条件で確認する場合: `docker build --target test frontend`
- `npm run lint` は `biome ci --error-on-warnings`（lint・フォーマット・importの整列をまとめてチェックし、警告でも失敗する）
- `biome-ignore` での回避は最終手段とし、理由を書く（Biome は理由の記述を必須にしている）
- `npm test` は `vitest run`（`src/**/*.test.ts` を実行。テストのファイルは対象のファイルと同じディレクトリに置く）。
  CI は `Dockerfile` の `test` ステージで lint・test・build を実行する

### テストを追加する条件（2026-11-30にユーザーと合意）

- `entities` / `use_cases` の追加・変更: 単体テスト（Vitest）を追加・修正する。ポートは偽の実装に差し替える
- APIを呼ぶ実装（`fetch` を使うgateway）の追加・変更: `fetch` を差し替えたテストで、正常な応答・HTTPエラー・
  応答の形の不正・通信の失敗を確認する。応答のJSONはバックエンドのスキーマ（`article_schemas.py` 等）と同じ形の
  テスト用のファイル（fixture）で用意する
  - バックエンドの応答のスキーマを変えた場合は、このfixtureも同じ変更をする（バックエンドとのずれをテストで見つけるため）
- フック・コンポーネント: 状態（読み込み中・エラー・0件など）ごとの表示を確認するテストを書く。
  `@testing-library/react` と `jsdom` で書く（ロードマップ5で導入。2026-12-13にユーザーと合意）。`*.test.tsx` は jsdom、
  `*.test.ts` は node で実行する（`vite.config.ts` の `projects`）。Vitest の `globals` を使わないため、描画の片付けは
  `src/test_setup_jsdom.ts` で行う
- 画面の流れ（日付の移動・AIへの質問など）の追加・変更: フロントエンドからバックエンドまで通すE2Eテスト（Playwright等）を
  追加する。E2Eの仕組みは、ブリーフ画面ができてから導入する（`docs/PROJECT_PLAN.md` のF-3）。導入までは手作業で確認し、
  確認した内容を完了の報告に書く
- 該当しないと判断した場合も、完了の報告でその理由を一言書く

## 静的解析のルールセット（F-2。2026-11-29にユーザーと合意）

AIがコードを書き、人間がレビューする前提で、脆弱性とスパゲッティコードを防ぐ。

- 考え方: 警告ではなくエラーにする（AIはCIが落ちれば直すが、警告は残しがち）。`any`・`!`・抑制コメントなどの逃げ道を塞ぎ、
  使った箇所だけをレビューで見る。関数の大きさに上限を設け、レビューできる大きさにする。層の境界は機械で守る
- `biome ci --error-on-warnings` にする（`recommended` の `noExplicitAny`・`noNonNullAssertion`・`useConst` などは warn のため）
- `recommended` に加えて全ファイルに足すルール:
  - `noFloatingPromises`・`noMisusedPromises`（nursery）: `await` のし忘れを検出。型情報を使うがESLintなしで動く。
    `onClick={handleAsync}` への誤検知は2.6.8では再現しなかった。名前が変わっても設定エラーでCIが落ちるだけ
  - `noExcessiveCognitiveComplexity`（15）、`noExcessiveLinesPerFunction`（50行、`skipBlankLines`）。
    Biome 2.6.8ではJSXの行は数えられない（JSXだけで100行の関数は通り、100行の配列を返す関数は `.tsx` でもエラー）。
    そのため `*.tsx` も50行のままにする（2026-11-29にユーザーと合意。当初は80行に緩める予定だった）
  - `noNestedTernary`、`noParameterAssign`（イミュータブルの方針）、`noBarrelFile`・`noReExportAll`（依存の向きを追えるようにする）
- `overrides` で変えるルール:
  - `src/entities/**`: `use_cases`・`interface_adapters`・`frameworks`・`react` の import を禁止（`noRestrictedImports`）。
    `fetch`・`localStorage`・`window`・`document` を禁止（`noRestrictedGlobals`）
  - `src/use_cases/**`: `interface_adapters`・`frameworks`・`react` の import を禁止。グローバル変数は `entities` と同じ
  - `src/interface_adapters/**`: `frameworks` の import を禁止
  - テストのファイル: `noExcessiveLinesPerFunction` を off（Vitest を入れるとき）
  - 相対パスの import（`../frameworks/...`）も `**/frameworks/**` のパターンで検出できることを確認済み
- tsconfig: `noUncheckedIndexedAccess` を有効にする（`strict` はTypeScript 7で既定で有効なため不要）
- 入れないもの:
  - `exactOptionalPropertyTypes`: Props で冗長な回避コードが増える。`undefined` の明示渡しでバグが出たら検討する
  - `noSecrets`: 誤検知が多い。秘密情報はGitleaks・GitHub Secret Scanningで防ぐ（`docs/PROJECT_PLAN.md` のF-6）
  - `noMagicNumbers`・`useExplicitType`: 形だけ合わせた冗長なコードが増える

## 実装ロードマップ

### F-2 静的解析の強化（画面を書く前に行う）

1. ✅ `biome.json` の `$schema` をインストール済みの2.6.8に揃え、`biome format --write` で既存のファイルを整形
   （実際は10ファイルを整形。Viteのテンプレートのままで使っていない `frontend/README.md` は削除）
2. ✅ `npm run lint` を `biome ci --error-on-warnings` に切り替え
3. ✅ 全ファイル向けのルールを追加（各ルールがエラーを出すことを一時ファイルで確認済み）
4. ✅ 層ごとのルール（`overrides`）を追加（層のディレクトリはまだない。一時ファイルで禁止・許可の両方を確認済み）
5. ✅ tsconfig に `noUncheckedIndexedAccess` を追加（`tsconfig.app.json`・`tsconfig.node.json` の両方）

### 防衛ブリーフ画面（2026-11-30にユーザーと合意）

#### 画面の方針

- 見出しは「11月30日（月） 防衛ブリーフ」。前日・翌日へ移動するボタンを置く（`GET /api/articles?date=` を使う）
- 記事ごとに「タイトル／分類／要約／ソース（元記事へのリンク）」を並べる。分類が1つ以上ある記事を載せ、分類なしの記事は
  下に「その他（n件）」として折りたたむ
- 分類キー（`standoff_missile` 等）・ソース（`mod` 等）の表示名は、翻訳の辞書（下記「多言語対応の方針」）に置く。
  entities は分類のキーだけを扱う。知らないキーが来たときはキーをそのまま表示する（バックエンドで分類が増えても画面が壊れないように）
- 日時はAPIからUTCで返るため、日本時間への変換はフロントエンドで行う。表示の形式は `Intl.DateTimeFormat` に言語を渡して作る
- AIとの対話（下記の段階2）は**要約を書き換えない**。PCではVS Code・LazyVimのように画面の右側に対話欄を置く
  - PC（幅768px以上）: 左にブリーフ、右に対話欄の2列。対話欄は開閉でき、境界をドラッグして幅を変えられる。
    開閉の状態と幅はブラウザ（`localStorage`）に覚えておく
  - スマホ: ブリーフを全幅で表示し、右下の「AIに質問」ボタンで対話欄を全画面で開く（閉じるとブリーフに戻る）
- AIの回答は複数ターン。会話の履歴はブラウザ側で持ち、毎回まとめて送る（DBには保存しない）。回答は少しずつ表示する（ストリーミング）

#### 使うライブラリ（追加してよいとユーザーと合意。追加の時点で最新の安定版と内容を確認する）

| 用途 | ライブラリ | 理由 |
|---|---|---|
| テスト | Vitest | Viteと設定を共有できる。entities・use_casesのテストに使う |
| APIの応答の形の確認 | zod | 確認と型・変換（日時の文字列→`Date`）を1つのスキーマで書ける。`interface_adapters/gateways` だけで使い、entities・use_cases には持ち込まない（2026-12-07にユーザーと合意） |
| AIの回答の表示 | react-markdown＋remark-gfm | Markdown（箇条書き・表）を表示する。HTMLは描画しないため安全 |
| ストリーミングの受信 | eventsource-parser | `POST` の応答のSSEを読む（ブラウザの `EventSource` は `GET` しか使えない） |
| PCの2列の幅の変更 | react-resizable-panels | ドラッグでの幅の変更・キーボード操作を自前で書かない |
| 画面の文言の翻訳 | react-i18next（i18next） | 多言語対応（下記）。段階1のロードマップ6で導入する |

- 見送ったもの: Vercel AI SDK（`useChat`）・assistant-ui。いずれもバックエンドが独自の形式で応答する前提で、
  FastAPI側をその形式に合わせる必要がある。assistant-uiは部品のコードをプロジェクトにコピーする方式のため、
  関数の行数などのlintのルールに合わない。会話の状態（送信中・履歴）は `useReducer` で十分扱える
- スタイルはCSS Modules（Viteの標準機能で追加の依存なし）。スマホの全画面の対話欄は `<dialog>` 要素を使う
- CSSの左右は `left` / `right` ではなく論理プロパティ（`inline-start` / `inline-end`、`margin-inline-start` 等）で書く
  （ヘブライ語の右から左の表示に、`dir="rtl"` だけで対応するため）

#### 多言語対応の方針（2026-12-01にユーザーと合意）

- 対応する言語は日本語・英語・ヘブライ語。**まず日本語だけで実装し、その後で多言語に広げる**（下記の段階3）
- 日本語だけの段階から以下を守り、多言語にするときの作り直しをなくす
  - 画面の文言はコンポーネントに直接書かず、react-i18next を通して表示する（辞書は日本語だけ用意する）
  - 分類名・ソース名も辞書に置く（上記「画面の方針」）。日付は `Intl.DateTimeFormat` で表示する
  - CSSは論理プロパティで書く（上記）
- 辞書とi18nextの初期化は `interface_adapters` に置く（言語の判定に `navigator`・`localStorage` を使うため）
- 言語は最初はブラウザの言語設定に合わせ、利用者が選んだ言語はブラウザ（`localStorage`）に覚えておく
- ヘブライ語では画面全体を左右反転させる（`dir="rtl"`）。PCのAI欄は左側になる（右から左に読む言語では、本文が右・補助の欄が左が自然なため）
- 要約・記事のタイトルの翻訳と、AIが利用者の言語で答える対応はバックエンドで行う（`docs/BACKEND_PLAN.md` の「多言語対応」参照）

#### 実装ロードマップ

段階1: ブリーフ画面（バックエンドの変更なし）

1. ✅ Viteのproxy（`/api` → `backend:8000`。転送先は環境変数 `API_PROXY_TARGET` で切り替えられる。本番のAPIには、使える人を制限したため繋げない）、
   テンプレートの削除（画面は空の `<main />` のみ。`docker compose` で `/api/health`・`/api/articles` の転送を確認済み）。動作確認の手順はルートの `README.md` に書いてある（変えたら `README.md` も直す）
2. ✅ Vitestの導入、entities（記事の型・分類のキー・日付の移動（前日・翌日）・日付の比較（今日より先へ進めないため））
3. ✅ use_cases: 記事を読み出すポート（`SummarizedDayReader`。16で改名）と、その日のブリーフを作る処理（`createLoadDailyBrief`。分類あり・なしに分ける）
4. ✅ interface_adapters: `fetch` でAPIを呼ぶ実装（応答の形の確認・エラーへの変換）。`createFetchSummarizedDayReader`（16で改名）
   （`src/interface_adapters/gateways/`）。502・503・504と通信の失敗は `ArticleApiUnavailableError`、500・4xxは
   `UnexpectedArticleApiStatusError`、応答の形の不正・頼んだ日と違う日の応答は `InvalidArticleApiResponseError`（2026-12-07にユーザーと合意）
5. ✅ interface_adapters: `useDailyBrief` フック（`src/interface_adapters/hooks/`。2026-12-13にユーザーと合意）
   - `useDailyBrief(loadDailyBrief, date)` は渡された日付の読み込みだけを行い、日付は持たない（日付は URL 等の外側で持つ）
   - 状態は `loading` / `error`（`ApplicationError`）/ `loaded` の3つ。0件は `loaded` に含め、画面が記事の配列の長さで出し分ける
   - エラーのときの再読み込みは、フックが返す `reload` で行う。`ApplicationError` 以外は描画中に投げ直し、Error Boundary に任せる
   - 結果に「日付と読み直しの回数」のキーを付け、日付の切り替え・`reload` の直後に前の結果を表示しない。
     日付を変えたあとに届いた前の日付の応答は `AbortController` で捨てる
6. ✅ interface_adapters: react-i18next の導入と日本語の辞書（分類名・ソース名を含む）、画面のコンポーネント
   （見出し・日付の移動・記事・その他の折りたたみ）。CSSは論理プロパティで書く
   - i18n は `src/interface_adapters/i18n/`。`createI18n()` で毎回新しいインスタンスを作り（全体で共有するものは使わない）、
     `main.tsx` から `I18nextProvider` で渡す。辞書はコードに含め、初期化は同期（`initAsync: false`）。
     `t()` のキーは `i18next.d.ts` で日本語の辞書から型にし、存在しないキーは型チェックで失敗する
   - 分類名・ソース名は `translateCategory`・`translateSource`（`display_names.ts`）で引き、辞書にないキーはそのまま返す。
     ソースはバックエンドの各 gateway の `SOURCE_NAME`（`mod` `mhi` `khi` `subaru` `ihi` `melco` `nec` `hitachi`）
   - 日付の表示は `Intl.DateTimeFormat`。見出しの日付は UTC のまま（`formatBriefDate`。日本語は「12月16日(水)」と半角のかっこ）、
     記事の公開日時はどの言語でも日本時間（`formatPublishedAt`）
   - コンポーネントは `src/interface_adapters/components/`（2026-12-16にユーザーと合意）
     - `BriefHeader`: 見出しと前日・翌日のボタン。日付は持たず、`date`・`latestDate`（今日。翌日のボタンを押せなくする）を受け取り、
       移動先を `onNavigate` で返す
     - `ArticleCard`: 記事1件。元記事は `target="_blank"`・`rel="noopener noreferrer"` で開く（URL は gateway で http(s) に限っている）。
       `mentionsPrice`・`mentionsIsrael` は表示しない
     - `BriefArticleList`: 分類ありの記事を並べ、分類なしは `<details>` の「その他（n件）」に閉じて入れる。0件は「この日の記事はありません」、
       分類なしだけの日は「分類に当てはまる記事はありません」と「その他」を出す
     - `BriefContent`: `useDailyBrief` の状態（その日の記事全体の取得の状態）で出し分ける。再読み込みのボタンは
       `ExternalServiceError` のときだけ出す（不具合・入力の誤りは読み直しても直らないため）。どの分類にも当たらないエラーは不具合の文言にする
   - コンポーネントのテストは、テストごとに `createI18n()` を `I18nextProvider` で渡して描画する。CSS Modules のクラス名はテストでは見ない
7. ✅ `main.tsx` での組み立て、一番外側の Error Boundary と `unhandledrejection` の受け止め（上記「エラーの扱い」）、`docker compose` での動作確認
   - 日付は URL の `?date=YYYY-MM-DD` で持つ（2026-12-16にユーザーと合意）。ルーターのライブラリは入れず、`useBriefDateFromUrl`
     （`src/interface_adapters/hooks/`）が `pushState`・`popstate` を扱う。日付の移動は履歴に積み、ブラウザの「戻る」で前の日付に戻る。
     `?date=` 以外のパラメーターは残す
   - 日付がなければ日本時間の今日。形式が違う・実在しない日付（空の `?date=` を含む）と今日より先の日付（`FutureBriefDateError`）は
     入力の誤りとして、見出しを出さずに「日付の指定が正しくありません」と「今日のブリーフへ」のリンクを出す（2026-12-16にユーザーと合意）。
     判定は entities の `resolveBriefDate`。「今日」は `calendarDateInJapan(new Date())` で `main.tsx` がページを開いた時点で決める
     （開いたまま日付が変わったら、読み込み直すまで翌日へは進めない）
   - `BriefPage` が日付で出し分け、`useDailyBrief` は日付が決まったあとの `DailyBriefView` の中で呼ぶ（フックを条件付きで呼ばないため）
   - 予想していないエラーの受け皿は `UnexpectedErrorGuard`（`src/interface_adapters/components/`）。Error Boundary は自前のクラス
     （新しい依存なし。2026-12-16にユーザーと合意）で、`unhandledrejection` と合わせて画面全体を「不具合が起きました」に置き換える。
     イベントハンドラーの中で同期的に投げたエラー（`window` の `error`）は受け止めていない（今の画面にはそのような処理がないため）
   - API の URL は `main.tsx` の `/api`（Vite の proxy を通す）。本番も同じURLの `/api` から配信するため、このまま使う（`docs/PROJECT_PLAN.md` のE-2参照）
   - 2026-12-18に `docker compose` で起動し、ブラウザで画面の表示を確認済み

段階2: AIとの対話（バックエンドの `docs/BACKEND_PLAN.md` のステップ7が済んでから）

8. ✅ use_cases・gateway: 対話のポートと、SSEを読む実装（`main.tsx` での組み立ては、画面ができるステップ10・11で行う）
   - ポートは `BriefChatResponder`（`src/use_cases/brief_chat_responder.ts`）。回答は `AsyncIterable<string>` で少しずつ返る。
     履歴は質問と回答の組で持つ（APIは組の崩れた履歴を422にするため）。`signal` で中断したときはエラーを投げずに終わるので、
     最後まで届いたかは呼び出し側が `signal.aborted` で見分ける
   - 画面からは `createAskBriefQuestion`（`src/use_cases/ask_brief_question.ts`）を使う。質問が空・1,000文字超なら送らずに
     `InvalidBriefQuestionError`。履歴は新しい10組だけ、回答は先頭の10,000文字だけを送る（画面には全部残す。
     2026-12-19にユーザーと合意）。文字数はバックエンドと同じく絵文字も1文字と数える（`countCharacters`）
   - gateway は `createFetchBriefChatResponder`（HTTPの通信）と `readBriefChatAnswer`（SSEの読み取り）。502・503・504・通信の失敗・
     `error` イベント・`done` のない切断は `BriefChatUnavailableError`、500・4xxは `UnexpectedBriefChatStatusError`、
     応答の形の不正は `InvalidBriefChatResponseError`
   - 404（記事が0件の日、`ANTHROPIC_API_KEY` がなくAPIが登録されていないとき）も不具合として扱う。記事が0件の日は、
     ステップ10で質問欄を出さない（2026-12-19にユーザーと合意）
   - 2026-12-19に、バックエンドの本物のcontroller（AIだけ偽物）とつないで、回答・上限・404・503・途中の失敗・中断を確認済み
9. ✅ interface_adapters: 会話の状態を扱うフック `useBriefChat`（`src/interface_adapters/hooks/`。仕様は2026-12-19にユーザーと合意）
   - 会話の変わり方は純粋関数の `briefChatReducer`（`brief_chat_state.ts`）、通信と中断は `useBriefChat` に分ける
   - 会話は質問と回答の組で持ち、回答の状態は `answering` / `completed` / `stopped` / `failed`（`ApplicationError`）の4つ。
     モデルと考える量は質問ごとに持つ
   - AIに送る履歴は `completed` の組だけ。停止・失敗した質問は、画面には残すが履歴には含めない
   - 回答中は次の質問を送れない。`stop` で止めると、届いた分を残す
   - 失敗したら質問と届いた分を残し、`retry` で同じ内容（モデル・考える量も）を送り直す。失敗した分は新しい回答に置き換わる。
     送り直せるのは最後の質問だけ
   - 日付を移動したら、フックの中で受信を止めて会話を空に戻す（前の日付の会話を履歴として送らないため）。
     対話欄を閉じても会話を残せるよう、フックは対話欄の外側で呼ぶ（2026-12-19にユーザーと合意）
   - `ApplicationError` 以外のエラーは、`useDailyBrief` と同じく描画中に投げて Error Boundary に任せる
10. ✅ interface_adapters: 対話欄のコンポーネント（`src/interface_adapters/components/`。仕様は2026-12-19にユーザーと合意）
   - `BriefChatPanel`: 外側で呼んだ `useBriefChat` の結果を `chat` で受け取り、会話全体と入力欄を表示する。日付が変わると、
     書きかけの質問と選択を初期値に戻す。記事が0件の日に表示しない判定は使う側で行う（ステップ11）
   - `ChatTurnItem`: 質問1つとその回答。停止・失敗しても届いた分は残す。「再送」のボタンは、最後の質問が
     `ExternalServiceError` で失敗したときだけ出す（不具合・入力の誤りは送り直しても直らないため）
   - `ChatAnswer`: 回答をMarkdownで表示する。リンクは別のタブで開く。画像は読み込まず説明の文字だけを出す
     （記事に仕込まれた指示でAIが画像のURLを書くと、表示しただけで外部と通信するため）
   - `ChatQuestionForm`: Enter は改行、Ctrl+Enter（MacはCmd+Enter）で送信。空・1,000文字超は送れない。回答中は入力だけでき、
     「停止」を「送信」の隣に出す（置き換えると、送信のダブルクリックですぐ止まるため）
   - `ChatOptionSelects`: モデルと考える量の選択。初期値はバックエンドの省略時と同じ `sonnet`・`low`。次の質問にも引き継ぎ、
     日付の移動・ページの再読み込みで初期値に戻す（ブラウザには保存しない）
11. ✅ interface_adapters: PC（右側の開閉・幅の変更）とスマホ（全画面）のレイアウト（仕様は2026-12-19にユーザーと合意）
   - 対話欄を閉じても、画面の幅でPCとスマホの表示が切り替わっても、会話を残し受信を続ける。書きかけの質問は、閉じただけなら残し、
     表示が切り替わったときは消える
   - 記事が0件の日・読み込みに失敗した日は、対話欄も開くボタンも出さない。読み込み中は、PCでは直前の日の表示を引き継ぐ（17参照）
   - PCは `WideBriefLayout`。最初は開いておき、開閉と幅を `localStorage` に覚える（`safeLocalStorage`。使えなくてもエラーにしない）。
     幅の計算は jsdom で確認できないため、変えたらブラウザで確認する
   - スマホは `NarrowBriefLayout`。毎回閉じた状態から始め、開閉は `<dialog>` 自身に任せる（Esc などブラウザの操作でも閉じるため）。
     読み込み中は「AIに質問」のボタンを出さない
   - 組み立ては `BriefPage` の `DailyBriefView`。会話（`useBriefChat`）をここで持ち、`useIsWideScreen`（768px以上か）で
     レイアウトを選ぶ。要素ごと変わるため、CSSのメディアクエリではなくコードで切り替える
   - 2026-12-19に、ローカルのバックエンドとつないでPC・スマホの幅の表示、開閉、会話が残ることをブラウザで確認済み
     （AIの回答は偽物）。`docker compose` で起動した画面の表示もユーザーが確認済み

段階3: 多言語対応（段階2が済んでから。要約の翻訳はバックエンドの「多言語対応」と合わせて行う）

12. ✅ 英語・ヘブライ語の辞書の追加（`i18n/en.ts`・`i18n/he.ts`。画面の言語は13まで日本語のまま）
   - 日本語の辞書（`ja.ts`）を基準にし、他の言語は `Dictionary` 型（`dictionary.ts`）でキーの過不足を型チェックで見つける。
     `{{count}}` などの埋め込みの名前が揃っているかは `dictionaries.test.ts` で確認する
   - 件数の文言は、単数・複数で形が変わらない書き方（「Other (3)」）にする（i18next の複数形のキーを使わないため）
   - ヘブライ語の利用者への呼びかけは、性別を問わない言い方にする
13. ✅ 言語の判定（ブラウザの言語設定）・切り替えのボタン・選んだ言語の保存（仕様は2026-12-20にユーザーと合意）
   - 最初の言語は、前に選んだ言語 → ブラウザの言語設定（希望の順に見て、最初に対応している言語。`en-US` などの地域は無視する）→ 英語の順に決める。
     判定は entities の `resolveLanguage`（`language.ts`。言語の型 `Language` もここ）、読み書きは `i18n/language_preference.ts`
   - `localStorage` に保存するのは、利用者がボタンで選んだ言語だけ。自動で決めた言語は保存しない（後でブラウザの設定を変えたときに合わせるため）
   - 切り替えは `LanguageSwitcher`。「日本語・English・עברית」のボタンを見出しの上の行に並べ、行末に寄せる。日付の指定が正しくない画面にも出す。
     言語名は、画面の言語によらずその言語自身の表記にする（辞書には置かない）
   - 切り替えても記事は読み込み直さず、AIとの会話も残る
   - `<html lang>` とタブの題名は `useDocumentLanguage` で画面の言語に合わせる
   - `createI18n()` は最初の言語を引数で受け取る（省略すると日本語。テスト用）。辞書にないキーは日本語で補う
14. ✅ ヘブライ語での `dir="rtl"` の切り替えと、レイアウトの確認
   - `<html dir>` は `useDocumentLanguage` で `<html lang>` と一緒に設定する。CSSは論理プロパティのため変更なしで左右反転する
     （PCのAI欄・スマホの「AIに質問」ボタンは左側になる）
   - 本文の向きは、画面の向きと別に付ける（付けないと、ヘブライ語の画面で日本語の「。」が行の左端に飛ぶなど、文が崩れるため）
     - 記事のタイトル・要約: 実際に表示する文の言語に合わせる（`ArticleCard`。15参照）
     - AIへの質問（入力欄を含む）と回答: 文にヘブライ文字を含めば `rtl`（entities の `detectTextDirection`）。
       `dir="auto"` は最初の文字で決まり、「NEC」などの社名で始まるヘブライ語の文を誤るため使わない
   - PCの幅の変更（react-resizable-panels）は、`dir="rtl"` でもそのまま正しく動く（位置の順にパネルを並べ直すため）。
     jsdom では確認できないため、ライブラリを更新したらブラウザで確認する
   - 2026-12-20に、偽のAPIとつないだ Chromium で、PC（1200px）・スマホ（390px）の表示、言語の切り替え直後と再読み込み後の幅の変更
     （ドラッグ・左右キー）、開閉を確認済み
15. ✅ 翻訳された要約・タイトルの表示と、AIへの質問で利用者の言語を送る対応
   - 一覧APIは3言語をまとめて返すため、言語を切り替えても読み込み直さず、表示する言語だけを変える。
     記事は `translations`（`en` / `he`）に訳を持ち、`title`・`summaryText` は常に日本語の原文
   - 表示する文は entities の `selectArticleText` で選ぶ。画面の言語の訳がなければ、他の言語の訳ではなく日本語の原文にする。
     選んだ文の実際の言語も返し、`ArticleCard` はそれに合わせて `lang`・`dir` を付ける
   - 応答の `translations` がない・訳の項目が足りない場合は、応答の形の不正にする。画面が対応していない言語の訳は読み捨てる
   - 画面の言語は `useLanguage`（`src/interface_adapters/hooks/`）で `Language` 型として取り出す
   - AIへの質問では、送信したときの画面の言語をリクエストの `language` で送る。回答は質問と同じ言語で返る
     （`docs/BACKEND_PLAN.md` の8-8参照）。言語は質問ごとに持ち、再送では、途中で画面の言語を変えていても最初と同じ言語を送る
   - 2026-12-20に、ローカルのバックエンドの実データ（35件、うち訳があるのは2件）で、3言語それぞれの表示する文と `lang`・`dir` を
     テスト用の環境（jsdom）で確認済み

段階4: 今日の要点（バックエンドの `docs/BACKEND_PLAN.md` のステップ9が済んでから。2026-12-20にユーザーと合意）

16. ✅ 今日の要点（その日の記事全体の要約）を、一覧の一番上に表示する
   - 結論の1文を先に出し、その下に項目（見出し・詳細）を並べる。画面の言語の文で表示する
   - 項目ごとに、元にした記事へのリンクを付ける（複数あれば並べる）。文字は記事のタイトルで、画面の言語の訳にする（`selectArticleText`）
   - リンク先は元記事のサイトではなく、同じ画面の記事の要約（`ArticleCard`）。押すとその記事までスクロールする
   - 記事が「その他（n件）」の中にあるときは、折りたたみを開いてから移動する（分類なしの記事も要点に入るため）
   - 要点がない日（導入前の日付・作れなかった日）は、要点の欄を出さず、記事の一覧だけを表示する
   - 要点は一覧APIの応答の `overview` で届く（形は `docs/BACKEND_PLAN.md` の「レスポンスの形」参照）。要点がない日は `null`、
     項目が0件の日は `items` が空で `conclusion` だけがある。`overview` の項目ごとない・足りない言語がある場合は、応答の形の不正にする
   - 記事と要点をまとめて読み出すため、ポートを `SummarizedDayReader` に改名した（バックエンドと同じ名前）。
     `buildDailyBrief` が項目のidを元の記事に置き換え、その日の記事にないidはリンクを出さない
   - 表示は `BriefOverview`（`BriefContent` が一覧の上に置く）。見出しは、過去の日付でも表示するため「今日の要点」ではなく「要点」にした
   - リンクは URL の `#article-<id>` で移動し、履歴に積む。折りたたみは、押したときに `revealArticle`（`article_anchor.ts`）で開く
   - PCは列ごとにスクロールするため、ブラウザの「戻る」では位置が戻らない。`useReturnToLink` で、最後に押したリンクが見える位置に戻す。
     記事から手で要点に戻って別のリンクを押した後の「戻る」は、PCでは1回目は動かず、2回目で要点に戻る
   - `#article-<id>` の付いた URL を直接開いても（再読み込みを含む）、その記事へは移動しない（記事が後から読み込まれるため）
   - 2026-12-20に、ローカルのバックエンドの実データ（2026-12-19の要点6項目、2026-10-28の要点なし）とつないだ Chromium で、PC（1200px・日本語）と
     スマホ（390px・日本語とヘブライ語）の表示、リンクでの移動、折りたたみが開くこと、「戻る」、日付の移動で `#` が消えることを確認済み。
     jsdom ではスクロールを確認できないため、レイアウトを変えたらブラウザで確認する

段階5: デザイン（2026-12-23にユーザーと合意）

17. ✅ 対話欄の見た目をClaudeのチャット画面に近づける（対話欄だけ。ブリーフ側の見た目と、Enter で改行・Ctrl+Enter で送信などの操作は変えない）
   - 色と文字は `chat_theme.module.css` の変数にまとめる。対話欄の外枠（`WideBriefLayout`・`NarrowBriefLayout`）で `composes` し、
     中の部品は変数だけを使う。明るい配色だけを用意する。Claudeのロゴや専用のフォントは使わない
   - 会話だけをスクロールさせ、入力欄は下に固定する。会話を始める前は、見出しと入力欄を中央に置く
   - 下端を見ている間だけ、伸びる回答を追いかける。`flex-direction: column-reverse` で行い、JavaScriptは使わない。
     上に戻って読んでいるときに質問を送っても、下端には移動しない
   - 送信・停止はアイコンのボタン（`ChatQuestionActions`）。文言は `aria-label` で付ける
   - 入力欄の高さは `field-sizing: content` で文の量に合わせる。対応していないブラウザでは3行のまま
   - PCの対話欄の列は、読み込み中は直前の日の表示を引き継ぐ（`useHasChatColumn`）。記事が0件の日から移動したとき、列が一瞬映るのを防ぐため。
     最初に開いたときは引き継ぐ日がないため、列の場所を空けておく（記事がある日に、本文の幅が後から動かないように）
   - 2026-12-23に、偽のAPIとつないだ Chromium で、PC（1200px・日本語とヘブライ語）とスマホ（390px・日本語）の表示、
     入力欄の固定、回答の追いかけを確認済み
18. ✅ ブリーフ側（対話欄以外）の見た目を、Googleニュース（https://news.google.com/home?hl=ja ）のような雰囲気に整える
   - 色・文字の大きさ・配置は、2026-12-23に実際のページを Chromium で測った値を目安にした。Googleのロゴや専用フォントは使わない
   - 色の変数・背景・文字は `src/theme.css` にまとめ、`main.tsx` で一度だけ読み込む。対話欄の色は `chat_theme.module.css` が別に持つ
   - 一番上に白い帯（`AppBar`）を置き、アプリの名前・言語の切り替え・PCの対話欄の開閉ボタンを入れる。`WideBriefLayout`・`NarrowBriefLayout` が出す
   - 日付の見出しは行頭に寄せ、前日・翌日のボタンは行末に並べる
   - 要点と記事の一覧は、青い見出しの付いた白い角丸のカードにまとめ、中は線で区切る。カードの幅が36rem以上なら、
     左に見出し、右に詳細・要約の2列にする。列の幅はドラッグで変わるため、画面の幅ではなく container query で決める
   - 要約は「概要」「関係する企業・組織」などの項目ごとに改行されて届くため、`ArticleCard` で項目ごとの段落に分ける
   - 列の境界は、つかめる幅を残して細い線だけを見せる。読み込み中・エラーなどの案内は `brief_status.module.css` で中央に出す
   - ボタンは `pill_button.module.css` の丸い形にする。前日・翌日などは白地に枠の `outlined`。
     「AIに質問」だけは `ask_button.module.css` で、開く先の対話欄と同じClaude風の配色にする（色は `chat_theme.module.css` の変数を使う）。
     `composes` の元の指定はビルドでの並び順で後に来ることがあるため、上書きは `button.ask` のように優先度を上げて書く。言語の切り替えは、選択中を青い文字と下線で示すタブの形にする。「その他（n件）」は横長の丸いボタンに見せる
   - ログインの案内（`SignInAgainNotice`）は対話欄でも使うため、ブリーフ側のボタンの見た目は `brief_status.module.css` で付ける
   - 折り返しは `overflow-wrap: break-word` にする（`anywhere` だと、スマホの英語で「Previous day」が語の途中で折れる）
   - 2026-12-23に、ローカルのバックエンドの実データとつないだ Chromium で、PC（1200px・日本語）とスマホ（390px・日本語とヘブライ語、
     320px・3言語）の表示、通信エラーとログイン切れの案内、要点のリンクでの移動と「戻る」、列の幅のドラッグを確認済み
