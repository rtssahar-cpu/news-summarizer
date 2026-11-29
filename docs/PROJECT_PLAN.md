# プロジェクト全体 計画・方針

news-summarizer全体（バックエンド・フロントエンド・開発基盤）にまたがるロードマップと方針をまとめたもの。
バックエンドの実装方針は `docs/BACKEND_PLAN.md`、フロントエンドは `docs/FRONTEND_PLAN.md`、インフラ（Terraform）は `docs/INFRA_PLAN.md` を参照。

## 外部サービス

- フロントエンドホスティング: Azure Static Web Apps（予定、未着手）
- DB・バックエンドのホスティング（Neon・Azure Container Apps）は `docs/BACKEND_PLAN.md` の「外部サービス」参照

## 全体ロードマップ

- A. アプリ本体の機能実装（進行中。バックエンドは `docs/BACKEND_PLAN.md` の「機能ロードマップ」参照）
- B. DBの本番ホスティング（Neon）— ✅完了
- C. フロントエンド⇔バックエンドの疎通設計（CORS等）— ⬜未着手
- D. CI/CD — ✅完了（バックエンドのみ。フロントエンドのAzure Static Web Appsへのデプロイ設定は未着手）
- E. 認証・アクセス制御 — ⬜未着手（本格運用前に最低限のアクセス制限を検討すること）
- F. 開発基盤・品質管理の強化 — 🔄進行中（F-1・F-3の実装済み・動作確認待ち。下記「開発基盤・品質管理の強化の方針」参照）

## 今後の進め方（2026-11-29にユーザーと合意）

- フェーズ2・3（日経新聞・専門メディア）は後回しにしてよい。データソースが増えるだけで一覧APIの形は変わらないため
- 次はフロントエンドを実装して動きを見る。ただしその前に、下記F-1〜F-3を行う
- フロントエンドは、まずローカルだけで動かす（Viteのproxyでローカルのバックエンドへ転送し、CORSなしで動かす）。
  Azure Static Web Appsへ公開する前に、認証（E）とCORS（C）を行う（今は本番APIを誰でも呼べるため）

## 開発基盤・品質管理の強化の方針（ロードマップF）

2026-11-29にユーザーと合意した導入の順番と時期。

| # | 内容 | 時期 |
|---|---|---|
| F-1 | Dependabotのminor・patchの自動マージ（🔄実装済み・動作確認待ち） | フロントエンドの前（今） |
| F-2 | フロントエンドの静的解析の強化（✅完了） | フロントエンドの前（画面を書く前） |
| F-3 | 総合テスト（バックエンド＋実DB）をCIに追加（🔄実装済み・CIでの動作確認待ち） | フロントエンドの前 |
| F-4 | 継続的コード品質管理プラットフォーム（SonarQube Cloud等） | フロントエンドの画面が1〜2個できてから |
| F-5 | ミューテーションテスト | 最後 |
| F-6 | 秘密情報の漏えい対策（Gitleaks・GitHub Secret Scanning） | 別セッションで導入予定 |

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
  - 動作確認: 未。main へのマージ後、Dependabotが最初にminor・patchの PR を作ったときに、自動でマージされ
    mainのCI・デプロイが動くことを確認する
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
  - 残り: PR のCIで `Backend integration test (Postgres)` が通ることを確認し、Ruleset の必須チェックに追加する（ユーザーが行う）
- **F-4 コード品質管理プラットフォーム:** リポジトリが公開のためSonarQube Cloudを無料で使える。バックエンドはruff・mypy（strict）・
  import-linter・カバレッジ80%で既に見ているため、フロントエンドも含めて解析できるようになってから入れる
- **F-5 ミューテーションテスト:** バックエンドはmutmut、フロントエンドはStrykerが候補。カバレッジ（99%台）は高いため、
  行は通っているが確認（assert）が甘いテストを見つけるのに使う。時間がかかるため PR ごとではなく週1回か手動で実行する。
  フロントエンドは先にテストの仕組み（Vitest等）が必要
- **F-6 秘密情報の漏えい対策:** コミット前にGitleaks（`.pre-commit-config.yaml` に追加）、push時にGitHubの Secret Scanning と
  push protection（公開リポジトリのため無料）で、APIキーなどのコミットを止める。2026-11-29時点ではどちらも未導入
  （Secret Scanningはリポジトリ設定で無効）。Biomeの `noSecrets` は誤検知が多いため使わず、こちらで対応する
