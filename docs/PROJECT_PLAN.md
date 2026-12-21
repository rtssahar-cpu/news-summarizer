# プロジェクト全体 計画・方針

news-summarizer全体（バックエンド・フロントエンド・開発基盤）にまたがるロードマップと方針をまとめたもの。
バックエンドの実装方針は `docs/BACKEND_PLAN.md`、フロントエンドは `docs/FRONTEND_PLAN.md`、インフラ（Terraform）は `docs/INFRA_PLAN.md` を参照。

## 外部サービス

- フロントエンドホスティング: Azure Container Apps（予定。APIと同じContainer Appから配信する。下記「限定公開の方針」参照）
- DB・バックエンドのホスティング（Neon・Azure Container Apps）は `docs/BACKEND_PLAN.md` の「外部サービス」参照

## 全体ロードマップ

- A. アプリ本体の機能実装（進行中。バックエンドは `docs/BACKEND_PLAN.md` の「機能ロードマップ」参照）
- B. DBの本番ホスティング（Neon）— ✅完了
- C. フロントエンド⇔バックエンドの疎通設計（CORS等）— ➖対応不要（画面とAPIを同じURLから配信するため、CORSの設定はいらない）
- D. CI/CD — ✅完了（バックエンドのみ。フロントエンドはE-2で、バックエンドと同じイメージに含めてデプロイする）
- E. 認証・アクセス制御 — 🔄進行中（下記「限定公開の方針」のE-1〜E-7。E-1まで完了）
- F. 開発基盤・品質管理の強化 — 🔄進行中（F-1・F-3の実装済み・動作確認待ち。下記「開発基盤・品質管理の強化の方針」参照）

## 今後の進め方（2026-11-29にユーザーと合意）

- フェーズ2・3（日経新聞・専門メディア）は後回しにしてよい。データソースが増えるだけで一覧APIの形は変わらないため
- 次はフロントエンドを実装して動きを見る。ただしその前に、下記F-1〜F-3を行う
- フロントエンドは、まずローカルだけで動かす（Viteのproxyでローカルのバックエンドへ転送し、CORSなしで動かす）。
  公開は、下記「限定公開の方針」の順番で行う（今は本番APIを誰でも呼べるため、先にアクセス制限を入れる）

## 限定公開の方針（ロードマップE）

2026-12-21にユーザーと合意した方針。家族だけが使えるように公開する。今後、知人にも広げる可能性がある。

- **置き場所:** 画面もAPIも、今のContainer App（`news-summarizer-backend`）から同じURLで配信する。画面は `/`、APIは `/api` の下に置く
  - 入口が1つなのでまとめて守れ、CORSもいらない。Azure Static Web Appsは採らない（APIまでまとめて守るための
    Container Appsとの連携に、有料のStandardプランが必要なため）
  - レプリカは0〜1のまま。しばらく使っていないと、最初の表示に時間がかかることは許容する
- **ログイン:** Container Appsの組み込みの認証機能を使い、Googleアカウントでログインする。パスワードはアプリで預からない
- **使える人の制限:** 許可したメールアドレスの一覧と照合し、一覧にない人はアプリが403で拒否する。組み込みの認証機能には、
  Googleのメールアドレスで絞る設定がなく、それだけではGoogleアカウントを持つ誰でも入れてしまうため
  - 一覧は環境変数で渡す。**リポジトリは公開のため、メールアドレスをコード・文書・コミット・PRに書かない**。値はシークレットと同じく
    `terraform.env` に置く（`docs/INFRA_PLAN.md` 参照）
  - 一覧が未設定なら、`/health` 以外をすべて拒否する（設定漏れで誰でも使える状態にしないため）。ローカル開発では、照合しないことを明示的に設定する
  - 使う人を増やすときは、一覧にメールアドレスを足して `terraform apply` する。コードの変更はいらない
- **AIとの対話:** 許可した人は全員使える。料金はユーザーの負担のため、Anthropicの管理画面で月の上限額を設定してから有効にする

### 進め方

mainにマージすると自動で本番にデプロイされるため、アクセス制限（E-1）を画面の配信（E-2）より先に入れる。

- ✅ E-1. 許可したメールアドレス以外を拒否する処理（バックエンド。2026-12-21。実装は `docs/BACKEND_PLAN.md` の「使える人の制限」参照）
  - ログインした人は、認証機能が付けるヘッダー `X-MS-CLIENT-PRINCIPAL-NAME` で判断する。Googleの場合にメールアドレスが入るかは
    公式文書に明記がないため、E-5で確認する（入らなければ全員が拒否されるだけで、他の人が入れることはない）
  - 外部から送られた同名のヘッダーは、認証機能が有効なときだけ取り除かれる。そのため、**許可の一覧はE-4で認証機能と同時に設定し、
    先に設定しない**（先に設定すると、ヘッダーを偽って入れてしまう）
  - マージした時点で、本番のAPIは `/health` 以外が拒否される。`README.md` の「B. 本番の API に繋ぐ」は使えなくなるため削除した
  - 環境変数: `ALLOWED_EMAILS`（カンマ区切りの一覧。E-4で設定する）と、照合しないための `ACCESS_CONTROL=disabled`
    （`docker-compose.yml` だけで設定する。本番には設定しない）
  - 拒否した理由は、INFOのログに「ログインの情報がない」「許可の一覧にない」のどちらかで出る（メールアドレスは出さない）。
    E-5で全員が拒否されたときは、これで原因を切り分ける
- ⬜ E-2. 画面をバックエンドのイメージに含めて配信する
  - APIのパスを `/api` の下に揃え、Viteのproxyの書き換えも合わせて直す。`/health` は今のパスのまま（デプロイ後の確認で使うため）
  - 今は `backend/` の変更でしかデプロイされないため、`frontend/` の変更でもデプロイされるようにする。必須チェックのジョブ名は変えない
  - 画面を開いたままログインの期限が切れると、APIの呼び出しがGoogleのログイン画面へ転送されて失敗する。そのときの表示も確認する
- ⬜ E-3. Googleでのログイン用の登録（**ユーザーの作業**。Google Cloudの管理画面。手順は画面ごとに案内する）
  - リダイレクト先のURLは `https://<アプリのホスト名>/.auth/login/google/callback`
  - クライアントシークレットは会話やリポジトリに書かず、`terraform.env` に入れる
  - 知人を追加するときにGoogle側でも登録が必要かをここで確認し、追加の手順を書き残す
- ⬜ E-4. Azureでログインを有効にする（Terraform。`docs/INFRA_PLAN.md` の「限定公開」参照。`terraform apply` は**ユーザーが実行**）
- ⬜ E-5. 本番での確認: 許可した人が入れること、許可していないGoogleアカウント・ログインなしでは画面もAPIも使えないこと、
  スマホで表示できること
- ⬜ E-6. AIとの対話を有効にする（E-5で拒否を確認した後に行う）
  - 先にユーザーがAnthropicの管理画面で月の上限額を設定する。同じ上限を日次処理も使う場合、達すると日次処理も止まることに注意する
  - TerraformでContainer Appに `ANTHROPIC_API_KEY` を渡す。回答が本番でも少しずつ表示されることを確認する
- ⬜ E-7. 家族のメールアドレスが一覧にあることを確かめて、URLを送る（ユーザーの作業）

## 開発基盤・品質管理の強化の方針（ロードマップF）

2026-11-29にユーザーと合意した導入の順番と時期。

| # | 内容 | 時期 |
|---|---|---|
| F-1 | Dependabotのminor・patchの自動マージ（✅完了） | フロントエンドの前（今） |
| F-2 | フロントエンドの静的解析の強化（✅完了） | フロントエンドの前（画面を書く前） |
| F-3 | 総合テスト（バックエンド＋実DB）をCIに追加（✅完了） | フロントエンドの前 |
| F-4 | 継続的コード品質管理プラットフォーム（SonarQube Cloud等） | フロントエンドの画面が1〜2個できてから |
| F-5 | ミューテーションテスト | 最後 |
| F-6 | 秘密情報の漏えい対策（Gitleaks・GitHub Secret Scanning）（✅完了） | フロントエンドの前 |

- **F-1 自動マージ:** リポジトリ設定の「Allow auto-merge」を有効にし（2026-11-29に有効化済み）、Dependabotの PR に
  `gh pr merge --auto --rebase` を実行するワークフロー（`.github/workflows/dependabot-auto-merge.yml`）を追加した。
  Rulesetの必須チェックが通ったものだけがマージされる（Rulesetのbypassは空のため、Appでも飛ばせない）
  - マージにはGitHub App（`actions/create-github-app-token` で実行ごとに1時間有効のトークンを発行）を使う。
    `GITHUB_TOKEN` でマージするとmainへのpushでワークフローが起動せず、CI・デプロイが動かないため。
    PATは期限切れのたびに作り直しが必要なため、期限のない秘密鍵で済むAppを選んだ（2026-11-29にユーザーと合意）
    - Appの権限: Contents・Pull requests・Workflows（GitHub Actionsの更新 PR は `.github/workflows/` を書き換えるため）の
      Read and write。このリポジトリにだけインストール
    - Client IDと秘密鍵はDependabot secrets（`AUTO_MERGE_APP_CLIENT_ID` / `AUTO_MERGE_APP_PRIVATE_KEY`）に登録。
      Dependabotの PR で動くワークフローはActions secretsを読めないため
  - 動作確認: 済み（2026-11-30）。Dependabotのminor・patchの PR が自動でマージされ、mainのCI・デプロイが動いた
  - 対象はminor・patchのみ。GitHub Actionsの更新はメジャーも1つの PR にまとめる設定（`dependabot.yml` の `github-actions`
    グループ）のため、更新の種類で絞る条件が必要。`dependabot/fetch-metadata` の `update-type`（グループ PR では含まれる
    更新のうち一番大きい種類）が `semver-minor` か `semver-patch` のときだけ自動マージを予約する
  - バックエンドの更新が自動マージされると、そのまま本番へ自動デプロイされる。デプロイ後のスモークテストがあるため許容する
- **F-2 フロントエンドの静的解析:** Biomeを継続する（ESLint＋Prettierより設定が少なく速いため）。`biome lint` から
  `biome ci --error-on-warnings`（lint・フォーマット・importの整列をまとめてチェック）に切り替え、ルールと層ごとの
  importの禁止を追加した（2026-11-29）。`await` し忘れの検出はBiomeの `noFloatingPromises` で行う。
  ルールセットと進捗は `docs/FRONTEND_PLAN.md` を参照
- **F-3 総合テスト:** CIでPostgresを起動し、Alembicのマイグレーションの後、`SqlAlchemyArticleRepository` /
  `SqlAlchemyArticleSummaryReader` を実DBでテストする（現状の単体テストはSessionをモックにしており、実DBでの確認は手作業）。
  フロントエンドからバックエンドまで通すE2Eテスト（Playwright等）は、画面ができてから別に検討する
  - 実装（2026-11-29）: `backend/tests/integration/` に6件。`backend-ci.yml` の `integration-test` ジョブで実行し、デプロイの条件にも
    加えた。テストの書き方・ローカルでの実行方法は `docs/BACKEND_PLAN.md` の「総合テスト」を参照
  - 動作確認: 済み（2026-11-30）。PR のCIで `Backend integration test (Postgres)` が通り、Ruleset の必須チェックに追加した
- **F-4 コード品質管理プラットフォーム:** リポジトリが公開のためSonarQube Cloudを無料で使える。バックエンドはruff・mypy（strict）・
  import-linter・カバレッジ80%で既に見ているため、フロントエンドも含めて解析できるようになってから入れる
- **F-5 ミューテーションテスト:** バックエンドはmutmut、フロントエンドはStrykerが候補。カバレッジ（99%台）は高いため、
  行は通っているが確認（assert）が甘いテストを見つけるのに使う。時間がかかるため PR ごとではなく週1回か手動で実行する。
  フロントエンドは先にテストの仕組み（Vitest等）が必要
- **F-6 秘密情報の漏えい対策:** コミット前にGitleaks（`.pre-commit-config.yaml` に追加）、push時にGitHubの Secret Scanning と
  push protection（公開リポジトリのため無料）で、APIキーなどのコミットを止める。Biomeの `noSecrets` は誤検知が多いため使わず、こちらで対応する
  - Gitleaks（2026-11-30）: pre-commitのフック（`gitleaks/gitleaks`、`rev` でバージョンを固定）。ステージした変更だけを調べる。
    ビルドに必要なGoはpre-commitが用意するため、セットアップは他のフックと同じく `uvx pre-commit install` だけ
    - 導入時に全ブランチの履歴（313コミット）をスキャンし、検出なし。誤検知がないため `.gitleaks.toml` は置いていない
    - CIでは実行しない（2026-11-30にユーザーと合意）。CIはpush後に動くため、公開リポジトリでは検出した時点で既に漏えいしており
      「止める」役に立たない。一人での開発で、pre-commitを入れていない環境からのコミットも少ないため。別の環境からも
      コミットするようになったら追加を検討する
  - Secret Scanning・push protection（2026-11-30）: `gh api` でリポジトリ設定の `secret_scanning` と
    `secret_scanning_push_protection` を有効化。push protectionが止めるのはサービスごとに形式が決まったキー（GitHub・AWS等）のみで、
    `password = "..."` のような汎用的なものはGitleaksで止める
