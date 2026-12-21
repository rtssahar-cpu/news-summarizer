# バックエンド 実装計画・アーキテクチャ

news-summarizerバックエンドの現状のアーキテクチャルールと、実装ロードマップ・進捗状況をまとめたもの。
バックエンドのコードに取り組む前には必ず目を通すこと。フロントエンド側の計画は`docs/FRONTEND_PLAN.md`を参照。

## 構成

- `backend/`: FastAPI + SQLAlchemy + Alembic（Python 3.12、uv で依存管理）
- ローカル開発は `docker compose up`（db / backend / frontend）

## レイヤー構成（import-linter で CI が強制）

- `app/frameworks` → `app/interface_adapters` → `app/use_cases` → `app/entities` の一方向のみ import 可
- `entities` / `use_cases` から fastapi / starlette / sqlalchemy / alembic / psycopg / uvicorn の import は禁止
- 環境変数などの外部入力は `frameworks` 層で読み、引数で内側に注入する（例: `create_app(app_version)`）

## 完了の条件（コードを変更したら必ず実行し、すべて通すこと）

```bash
cd backend
uv run ruff check . && uv run ruff format --check .
uv run mypy            # strict
uv run lint-imports    # レイヤー違反の検出
uv run pytest --cov    # カバレッジ 80% 未満は失敗
```

- CI と同じ条件で確認する場合: `docker build --target test backend`
- Ruff のルール（複雑度・セキュリティ等）は `backend/pyproject.toml` を参照。`# noqa` での回避は最終手段とし、理由をコメントに書く
- Ruff のバージョンは `backend/uv.lock` で一元管理（pre-commit も uv 経由で同じ Ruff を使う）

### 総合テストを追加する条件（2026-11-30にユーザーと合意）

単体テストはSessionをモックにしており、カバレッジにも総合テストは含まれないため、以下は単体テストだけでは完了としない。

- 次のいずれかに当てはまる変更では、`backend/tests/integration/` に総合テストを追加・修正し、
  `pytest -m integration` もローカルで通す（実行方法は下記「総合テスト」参照）
  - SQLAlchemyのゲートウェイ（クエリ・保存処理）の追加・変更
  - Alembicのマイグレーションの追加
  - 一意制約・インデックスなど、DBの制約に関わる変更
- 一覧APIなどの応答のスキーマ（`article_schemas.py` 等）を変えた場合は、フロントエンドのテスト用のJSON（fixture）も
  同じ変更をする（`docs/FRONTEND_PLAN.md` の「テストを追加する条件」参照）
- 該当しないと判断した場合も、完了の報告でその理由を一言書く（判断の漏れをレビューで見つけられるようにする）

## 総合テスト（実DB。`backend/tests/integration/`）

DBへの保存・読み出し（`SqlAlchemyArticleRepository` / `SqlAlchemyArticleSummaryReader`）を実際のPostgresで確認する
（F-3。2026-11-29にユーザーと合意）。単体テストはSessionをモックにしているため、SQLや一意制約の動きはここで確認する。

- `integration` マーカーを付けたテストは、普段の `pytest`（`pytest --cov`）では実行しない（`pyproject.toml` の `addopts`）
- 接続先は `TEST_DATABASE_URL` で指定する。未設定、またはDB名が `_test` で終わらない場合は失敗する
  （テストのたびに `TRUNCATE` するため、開発用のDBを誤って消さないようにしている）
- テストの前に毎回 `articles`・`summaries`・`article_translations`・`daily_overviews` を `TRUNCATE` する（リポジトリが内部で `commit()` するため、ロールバックでは消せない）
- Claude のAPIは呼ばない（APIキー不要）。マイグレーションは `alembic upgrade head` のみ確認し、`downgrade` は確認しない
- ローカルでの実行（`docker compose` の `db` の中にテスト用DBを作る。作成は最初の1回だけ）:

  ```bash
  docker compose up -d db
  docker compose exec db sh -c 'createdb -U "$POSTGRES_USER" newssummarizer_test'
  cd backend
  export TEST_DATABASE_URL="postgresql+psycopg://newssummarizer:newssummarizer@localhost:5432/newssummarizer_test"
  DATABASE_URL="$TEST_DATABASE_URL" uv run alembic upgrade head
  uv run pytest -m integration
  ```

## CI/CD（`.github/workflows/`）

- `backend-ci.yml`: 毎回起動し、変更がなければジョブをスキップする。**ジョブの `name` は Ruleset の必須チェック名と一致させているため変更しない**
- 総合テストのジョブ（`integration-test`）は `services` で `postgres:16-alpine` を起動し、`dev-deps` のイメージに `backend/` を
  差し込んで `alembic upgrade head` → `pytest -m integration` を実行する（`test` のイメージだとlint・単体テストが二重になるため）
- main への push で backend か frontend が変わっていれば、テスト・スモークテスト・総合テストの成功後に `deploy-backend.yml` が呼ばれ、ghcr.io にイメージを push した上で Azure Container Apps へデプロイされる（OIDC認証、シークレット不要）
- デプロイ後に本番の `/health` の `version` がコミット SHA と一致するか確認する
- インフラ（Container App の作成・シークレット・レプリカ数）は CI の管理外。ワークフローではイメージ更新のみ行う
  （インフラは Terraform で管理し、手動で apply する。`docs/INFRA_PLAN.md` 参照）

## 外部サービス

- DB: Neon（サーバーレスPostgres。自動サスペンドでアイドル時ほぼ無料）
- バックエンドホスティング: Azure Container Apps（スケールtoゼロ）

## 全体ロードマップ

バックエンド以外も含むプロジェクト全体のロードマップ（A〜F）と進め方は `docs/PROJECT_PLAN.md` を参照。
本ドキュメントでは、そのうちA（アプリ本体）のバックエンド部分を扱う。

## 機能ロードマップ（A: アプリ本体）

想定利用: 毎朝、特定ジャンルのニュース記事をAIで要約する防衛関連ニュースアプリ。想定利用者は1〜2人（家庭用）。

- フェーズ1: 防衛省＋防衛装備8社の公式発表（**今ここ**）
- フェーズ2: 日経新聞
- フェーズ3: 専門メディア（朝雲新聞、海外メディア等）

### フェーズ1のステップ

1. ✅ DBスキーマ設計（`Article`/`Summary`エンティティ、ORMモデル。`feat/phase1-db-schema`でマージ済み）
2. ✅ 防衛省の取得アダプタ（`app/interface_adapters/gateways/mod_fetcher.py`。`feat/phase1-mod-fetcher`、RSS経由への切り替えは`fix/mod-fetcher-use-rss`）
3. ✅ 8社（三菱重工・川崎重工・スバル・IHI・三菱電機・NEC・富士通・日立）のプレスリリース取得アダプタ（共通ポート `app/use_cases/article_fetcher.py` の `ArticleFetcher` に準拠させる。富士通は取得手段がないため対象外）
   - ✅ 三菱重工（`mhi_fetcher.py`。`feat/phase1-mhi-fetcher`）
   - ✅ 川崎重工（`khi_fetcher.py`。`feat/phase1-khi-fetcher`）
   - ✅ スバル（`subaru_fetcher.py`。`feat/phase1-subaru-fetcher`）
   - ✅ IHI（`ihi_fetcher.py`。`feat/phase1-ihi-fetcher`）
   - ✅ 日立（`hitachi_fetcher.py`。`feat/phase1-hitachi-fetcher`）
   - ✅ 三菱電機（`melco_fetcher.py`。`feat/phase1-melco-fetcher`）
   - ✅ NEC（`nec_fetcher.py`。`feat/phase1-nec-fetcher`）
   - ➖ 富士通（対象外。サイト全体がbot対策でブロックされ、正規の取得経路がないため。下記参照）
4. ✅ カテゴリ判定＋要約ユースケース（Claude APIを使用。`app/entities/category.py`の分類に基づく。方針は下記「カテゴリ判定＋要約の方針」参照）
   - ✅ 4-1. entities: 分析結果の値オブジェクト `ArticleAnalysis`（`article_analysis.py`）と、各カテゴリの判定基準（`category.py` の `CATEGORY_CRITERIA`。`feat/phase1-article-analysis`）
   - ✅ 4-2. use_cases: ポート `ArticleAnalyzer`（Protocol。`article_analyzer.py`）と、分析失敗を表す例外（`errors.py` の `ArticleAnalysisUnavailableError` / `ArticleAnalysisRequestError`。`feat/phase1-article-analyzer-port`）
   - ✅ 4-3. `anthropic` パッケージの追加（`uv add`。1.17.0。`feat/phase1-claude-article-analyzer`）
   - ✅ 4-4. gateway: プロンプトの組み立て（純粋関数 `build_system_prompt` / `build_user_message`。`article_analysis_prompt.py`。`feat/phase1-analysis-prompt`）
   - ✅ 4-5. gateway: 構造化出力のスキーマと `ArticleAnalysis` への変換（`article_analysis_output.py`）、API呼び出し・例外の変換
     （`claude_article_analyzer.py` の `ClaudeArticleAnalyzer`。`feat/phase1-analysis-output-schema`）
   - ✅ 4-6. 本ドキュメントの更新（実装状況・注意点）
5. ✅ 日次処理ユースケース（各ソースから5件程度取得→本文取得→分類・要約→DB保存、を束ねる。方針は下記「日次処理の方針」参照）
   - ✅ 5-1. use_cases: ポート `ArticleRepository`（Protocol。`article_repository.py` の `exists_by_url` / `save_with_analysis`）と、
     保存先の読み書きの失敗を表す例外（`errors.py` の `ArticleStorageError`。`feat/phase1-article-repository-port`）
   - ✅ 5-2. gateway: SQLAlchemyによる `ArticleRepository` の実装（`sqlalchemy_article_repository.py` の
     `SqlAlchemyArticleRepository`。Sessionを注入。`feat/phase1-sqlalchemy-article-repository`）
   - ✅ 5-3. use_cases: 日次処理ユースケースのうち、記事1件の処理（DBにあればスキップ→分析→保存。`process_article.py` の
     `ArticleProcessor` と、処理結果を表す `ArticleOutcome`。`feat/phase1-process-article`）
   - ✅ 5-4. use_cases: ソース単位のループ・例外の扱い・結果の集計（`process_daily_articles.py` の `DailyArticleProcessor` と、
     ソース別の結果を表す `SourceResult`。`feat/phase1-process-daily-articles`）
   - ✅ 5-5. frameworks: `daily_job.py`（環境変数の読み込み・依存の組み立て・ログ設定・終了コード。`build_fetchers` /
     `decide_exit_code` / `run_daily_job` / `main`。`feat/phase1-daily-job`）
   - ✅ 5-6. 本ドキュメントの更新（実装状況・注意点。ローカルでの通し実行の結果は下記「通し実行の結果」参照）
   - ✅ 5-7. スバルの記事URLの修正（記事ページが末尾 `/` 付きのURLへ301で転送されるようになり、全件取得できなかった。`fix/subaru-article-url`）
   - ✅ 5-8. ソースの記事がすべて本文の取得に失敗した場合の扱い（失敗の原因で例外を分けて送出する。`article_body_failures.py`。
     方針は下記「日次処理の方針」の「本文の取得がすべて失敗した場合」参照。`feat/phase1-detect-all-bodies-failed`）
   - ✅ 5-9. 三菱重工の対象を `/jp/news/` 配下に絞る（RSSに技術誌のページが混ざり、毎日WARNが出ていた。
     `mhi_news_parser.py` の `NEWS_URL_PATTERN`。`fix/mhi-news-only`）
   - ✅ 5-10. ACA Jobsへのデプロイ（Jobの作成・`DATABASE_URL`/`ANTHROPIC_API_KEY` のシークレット登録・
     `deploy-backend.yml` でのJobのイメージ更新・本番（Neon）での初回実行。2026-11-18に初回実行し、Neonに40件保存）。Jobの設定は下記
     「ACA Jobsのデプロイ方針（ステップ5-10）」、Terraformのルールと作業の進捗は `docs/INFRA_PLAN.md` 参照
6. ✅ APIエンドポイント（フロントエンド向けに、その日の要約一覧を返す。ACA上のAPIをフロントエンドから呼ぶ）
   方針は下記「APIエンドポイントの方針（ステップ6）」参照
   - ✅ 6-1. use_cases: 一覧表示用の読み出しモデル `SummarizedArticle` と、読み出し用のポート `ArticleSummaryReader`
     （Protocol。`article_summary_reader.py` の `list_summarized_between`。`feat/phase1-article-summary-reader`）
   - ✅ 6-2. gateway: SQLAlchemyによる `ArticleSummaryReader` の実装（`sqlalchemy_article_summary_reader.py` の
     `SqlAlchemyArticleSummaryReader`。Sessionを注入。`SQLAlchemyError` は `ArticleStorageError` に変換。
     `feat/phase1-article-summary-reader`）
   - ✅ 6-3. use_cases: 指定日（JST）の要約一覧を返すユースケース（`list_summarized_articles.py` の
     `SummarizedArticleLister`。日付→期間の変換を担う。`feat/phase1-article-summary-reader`）
   - ✅ 6-4. controller: FastAPIのルーター（`articles_controller.py` の `build_articles_router`）・レスポンススキーマ
     （`article_schemas.py`）と、`ApplicationError` をHTTPレスポンスに変換する例外ハンドラー（`error_handlers.py` の
     `register_error_handlers`）。`feat/phase1-articles-api`
   - ✅ 6-5. frameworks: `asgi.py` でのSession・ユースケースの組み立て（`provide_summarized_article_lister` と、
     `create_app(app_version, provide_lister)` での例外ハンドラー・ルーターの登録。`feat/phase1-articles-api-wiring`）
   - ✅ 6-6. 本ドキュメントの更新（実装状況・注意点。ローカルでの動作確認の結果は「APIエンドポイントの方針」参照）
7. ✅ ブリーフについてAIと対話するAPI（フロントエンドの右側の対話欄から呼ぶ。2026-11-30にユーザーと合意。
   画面側は `docs/FRONTEND_PLAN.md` の「防衛ブリーフ画面」参照）
   - 方針: その日の要約一覧（`ArticleSummaryReader`）と会話の履歴をClaudeに渡して答えさせる。要約（DB）は書き換えない。
     会話の履歴はフロントエンドが毎回送り、DBには保存しない。回答はSSEで少しずつ返す
   - 料金がかかるAPIのため、**認証（`docs/PROJECT_PLAN.md` のE）が済むまで本番には出さず、ローカルだけで使う**。
     質問の文字数・履歴の件数に上限を設ける。モデルは利用者が質問ごとにHaiku 5.5・Sonnet 5.5・
     Opus 5.5から選べるようにし、考える量（effort）も `low` / `medium` / `high` から選べるようにする
     （2026-12-18にユーザーの要望。`xhigh` / `max` は対話には待ち時間と料金が大きすぎるため選択肢に入れない）。
     月額の概算（1日5問・キャッシュなし・記事10〜40件の日）はHaiku 約$0.2〜0.5、Sonnet 約$4〜9、Opus 約$8〜18
   - ✅ 7-1. use_cases: 対話のポート（Protocol）と、その日の要約を読んで質問に答えるユースケース
     - ✅ 7-1a. ポート `BriefChatResponder`（`brief_chat_responder.py` の `stream_answer`）と、回答の失敗を表す例外
       （`errors.py` の `BriefChatUnavailableError` / `BriefChatRequestError`。`feat/brief-chat-port`）
     - ✅ 7-1b. その日の要約を読んで質問に答えるユースケース（`answer_brief_question.py` の `BriefQuestionAnswerer`）。
       要約が0件の日はAIを呼ばず `BriefNotFoundError` とする（料金をかけず、記事にない内容を答えさせないため。
       2026-12-18にユーザーと合意）
   - ✅ 7-2. gateway: Claudeによる実装（クライアントを注入。`claude_article_analyzer.py` と同じ形。APIのエラーの変換を含む）
     - ✅ 7-2a. プロンプトの組み立て（`brief_chat_prompt.py` の `build_chat_system_prompt` / `build_chat_messages`）。
       ブリーフにない用語・背景等は一般知識で答えてよいが、「ブリーフにはない情報」と明記させる（2026-12-18にユーザーと合意）
     - ✅ 7-2b. モデルと考える量の選択（`brief_chat_responder.py` の `ChatModel` / `ThinkingEffort` をまとめた
       `AnswerSettings`。ポートとユースケースの引数に追加）
     - ✅ 7-2c. `ChatModel` とClaudeのモデルIDの対応・APIの呼び出し・エラーの変換（`claude_brief_chat_responder.py` の
       `ClaudeBriefChatResponder`）。要約一覧（システムプロンプト）はキャッシュさせ、トークン数を質問ごとにINFOログに出す。
       回答の途中のエラーは、SDKが種類によらずステータス200の `APIStatusError` にするため、`BriefChatUnavailableError` とする
   - ✅ 7-3. controller: `POST /api/briefs/{date}/chat`（`brief_chat_controller.py` の `build_brief_chat_router`。SSEで応答）と
     リクエストのスキーマ（`brief_chat_schemas.py`）。`BriefNotFoundError` は404に変換する
     - リクエスト: `{"question": "...", "history": [{"role": "user", "text": "..."}, {"role": "assistant", "text": "..."}],
       "model": "sonnet", "effort": "low", "language": "ja"}`。`question` 以外は省略でき、省略時は履歴なし・`sonnet`・`low`・`ja`
     - `language` は画面で選んでいる言語（`ja` / `en` / `he`。それ以外は422）。使い方はステップ8-8参照
     - 上限は質問1,000文字・履歴20件・履歴1件10,000文字で、超えたら422（2026-12-18にユーザーと合意）。
       `history` は質問と回答の組を古い順に並べる（回答に失敗した質問は含めない）。崩れている場合も422
     - 応答のイベント: `delta`（`{"text": "..."}`。つなげると全文）、最後まで返せたら `done`（`{}`）、
       途中で失敗したら `error`（`{"detail": "..."}`）。`done` も `error` もなく切れた場合は、失敗として扱うこと
     - 回答の最初の1つが届く前のエラーは、SSEではなく通常のエラー応答（404・500・503のJSON）で返る
   - ✅ 7-4. frameworks: `asgi.py` での組み立て（`build_answerer_provider`）。環境変数 `ANTHROPIC_API_KEY` がある場合だけ
     対話のAPIを登録する。本番のAPIサーバーにはキーを渡していない（日次のJobだけが持つ）ため、本番では対話のAPIが登録されない。
     認証ができたら、Terraformで本番のAPIサーバーにもキーを渡して有効にする（`docs/PROJECT_PLAN.md` のE-6）
     - ローカルでの動作確認（2026-12-19、`docker compose`、要約35件の日）: 3問とも `done` まで届いた。要約一覧は約16,200トークンで、
       続けて質問した2問目はすべてキャッシュから読み出された。料金は1問目が約$0.046、2問目が約$0.007（いずれもSonnet 5.5・`low`）、
       Haiku 5.5・`medium` が約$0.002。最初の文字が届くまで約1〜3秒
8. ✅ 多言語対応（日本語・英語・ヘブライ語。バックエンド側は完了。画面側はフロントエンドの段階3で行う。2026-12-01にユーザーと合意。
   画面側は `docs/FRONTEND_PLAN.md` の「多言語対応の方針」参照）
   - 要約・記事のタイトルの翻訳は、**毎朝の日次処理で3言語をまとめて作ってDBに保存する**方針（画面がすぐ表示でき、料金も
     予測しやすいため。利用者が選んだときに翻訳する案は、初回の待ち時間があるため採らない）。
     DBのスキーマ変更（言語ごとの要約・タイトルの持ち方）と、出力が増える分の料金は、この段階に入るときに見積もって決める
   - 一覧APIは、記事ごとに3言語の要約・タイトルをまとめて返す（言語を切り替えたときに、読み込み直さずすぐ表示を変えるため。
     増える通信量は35件の日で約90KBの見込みと小さい。`?lang=` で1言語だけ返す案は採らない。2026-12-19にユーザーと合意）。
     翻訳がない記事（翻訳に失敗したもの等）は、一覧から外さず日本語で表示する
   - AIとの対話（ステップ7）は、利用者の言語をリクエストで受け取る。回答の言語の決め方は8-8参照
   - 元記事（`url`）は日本語のページのまま
   - 翻訳は分析に含めず、要約の後に別の処理で行う（翻訳に失敗しても日本語の要約が残り、保存済みの記事も
     分析し直さずに翻訳できるため。2026-12-19にユーザーと合意）
   - 翻訳を始める前に保存した過去の記事も、一度だけまとめて翻訳する（主な利用者は英語・ヘブライ語を使う人で、言語を
     切り替えたときに過去の日付もすべて訳されているようにするため。2026-12-19にユーザーと合意）
   - 何で翻訳するかは、実装の前に実際の要約で質を比べて決める（AIと翻訳ツールの質の差が小さければ、翻訳ツールを使う。
     2026-12-19にユーザーと合意）。次の順に進める
     - ✅ 8-1. 比較用のAzure Translator（無料枠）のリソース作成（`docs/INFRA_PLAN.md` の「進捗（翻訳の比較）」参照）
     - ✅ 8-2. 質の比較（2026-12-19）。ローカルのDBの要約から10件を選び、Azure Translator・Haiku 5.5・Sonnet 5.5 の3つで、タイトルと要約を
       英語とヘブライ語に訳す（Claude APIの料金は全部で1ドル未満の見込み）
       - 機械的な確認: 金額・数量・日付・型式名が訳文に残っているか
       - AIによる採点: どれの訳かを隠し、誤訳・抜け・専門用語・自然さを採点する（AIの訳に甘くなり得るため参考にとどめる）
       - 人の確認: どれの訳かを隠して並べた表を作り、ユーザーの周りの、言語を確認できる人に読んでもらう。**この判断を最も重視する**
       - 機械的な確認とAIの採点の結果。Haiku・Sonnetは `effort: medium` で、1回の呼び出しで2言語をまとめて訳した

         | | AIの採点・英語（5点満点） | AIの採点・ヘブライ語 | 1記事（2言語）の料金 | 1記事の時間 |
         |---|---|---|---|---|
         | Azure Translator | 3.05 | 2.65 | 無料枠内（約930文字） | 約1秒 |
         | Haiku 5.5 | 4.20 | 3.73 | 約$0.001 | 約9秒 |
         | Sonnet 5.5 | 4.62 | 4.38 | 約$0.016 | 約11秒 |

         - 採点はOpus 5.5（`effort: low`）が、正確さ・抜け・専門用語・自然さの4項目を、どれの訳かを隠して行った平均
         - 機械的な確認: 金額・数量・日付・型式名の欠落は、3つとも0件。ただしHaiku・Sonnetは「令和8年」を西暦に直さず
           「Reiwa 8」と訳すことがある（実装のプロンプトで西暦に直すよう指示する）
         - Azureは「認証の一時停止の停止」のような重複、固有名詞の直訳・誤読（川内町→Sendai）、ヘブライ語の見出し
           「金額・数量」の誤訳が目立つ。Haikuは会社名の誤り（IHIインフラスクエア→Infrastructure Systems）がある。
           Sonnetもヘブライ語で「12編成」を「12両」と誤訳した例が1件ある
       - 人の確認に使う表: https://claude.ai/artifact/4yBKRF2gFN2bEWEpo8XyLP （非公開。確認してもらう人への共有はユーザーが行う）。
         10件の全文を読むのは負担が大きいため、概要の1〜2文だけを6件読み、一番良い訳を選ぶ形にした（2026-12-19にユーザーの希望で変更。
         6件は原文の概要が短い順に選んだ）。日本語の原文も並べて表示する
       - 回答は `short en: 37=1, 5=same` の形の文字で返ってくる（記事のid=選んだ訳の番号。`same` は差がない）。番号がどの訳かは
         記事と言語ごとに違い、対応は `key_short.json` にある（並びの1番目が `1`）。訳文・採点・スクリプトと一緒に、dev-vmの
         `~/.local/share/news-summarizer/translation-comparison/` に置いた（確認する人に見せないよう、リポジトリには入れない）
       - 人の確認の結果（英語、1人、2026-12-19）: `short en: 37=same, 5=same, 40=2, 63=3, 55=2, 26=3`
         → Sonnet 2件、Haiku 1件、Azure 1件、差がない 2件
       - 人の確認の結果（ヘブライ語、2026-12-19）: `short he: 37=same, 5=1, 40=3, 63=3, 55=3, 26=2`
         → Haiku 3件、Sonnet 2件、Azure 0件、差がない 1件
       - 2言語の合計（12問）: Haiku 4件、Sonnet 4件、Azure 1件、差がない 3件。各言語6問だけの結果で、読みやすさで選ばれた訳にも
         誤りがある（Haikuは `26` のヘブライ語で、締結済みの契約を「締結する予定」と訳し、`55` で会社名を誤った）
     - ✅ 8-3. 翻訳の方法の決定と、翻訳の実装のステップ分け（2026-12-20。8-4〜8-8）
       - **翻訳にはSonnet 5.5を使う**（2026-12-19にユーザーと合意）。`effort: medium` で、1回の呼び出しで英語とヘブライ語を
         まとめて訳す（比較と同じ形）
       - Azure Translatorは、ヘブライ語の人の確認で1件も選ばれず、差が小さくなかったため採らない
       - Haiku 5.5は、人の確認ではSonnetと同数だったが、契約の時制や会社名の誤りがあり、AIの採点の正確さもSonnetが上だったため採らない
       - 料金の見込み: 1記事約$0.016。1日5件（普段の目安）で約$0.08・月約$2.4、1日40件（8ソース×5件の上限）で約$0.64。
         過去の記事の翻訳は、100件で約$1.6（一度だけ）
       - 実装のプロンプトには、和暦を西暦に直す指示を入れる。ヘブライ語で車両の「編成」を「両」と訳した誤りがあったため、
         数量の単位を変えない指示も入れる
   - 翻訳の実装（2026-12-20にユーザーと合意）
     - **まだ訳がない記事を、毎朝の要約の後に、要約した日時の新しい順に最大100件訳す。** 翻訳に失敗した記事は翌朝に自動で
       やり直され、過去の記事も同じ仕組みで訳されるため、過去の分の専用の処理は作らない（その日に保存した記事だけを訳し、
       過去の分は別のコマンドで訳す案は、失敗した記事が日本語のまま残るため採らない）。100件で約18分・約$1.6の見込みで、
       Jobの制限時間（30分）に収まる
     - ✅ 8-4. 翻訳を保存するテーブルと、保存・読み出しの処理（2026-12-20）
       - テーブルは `article_translations`（主キーは記事のidと言語コード `en` / `he`）。`summaries` に列は足さない（要約の保存に
         影響せず、翻訳がない記事は「行がない」だけで表せるため）。タイトルは訳すと長くなるため、文字数の上限を設けない
       - エンティティは `ArticleTranslation`・`TranslationLanguage`（`article_translation.py`）、ポートは
         `ArticleTranslationRepository`（`list_untranslated(limit)` / `save_translations(article_id, translations)`）、
         実装は `SqlAlchemyArticleTranslationRepository`
       - 「訳がない記事」は、翻訳の行が1つもない記事とする。**`save_translations` には必ず全言語をまとめて渡すこと**
         （1言語だけ保存すると、残りの言語は訳されないままになる）。言語を増やすときは、この条件も見直す
       - ✅ 本番のDB（Neon）へのマイグレーション（2026-12-20、ユーザーの確認後に実行。リビジョンは `b9a776ab4cc1`）。
         デプロイでは自動実行されないため、今後もマイグレーションを足したら、それを使うコードをマージする前に手で行う。
     - ✅ 8-5. Sonnet 5.5で訳す処理（2026-12-20）
       - ポートは `ArticleTranslator`（`translate(article: UntranslatedArticle)` が全言語の翻訳をまとめて返す。そのまま
         `save_translations` に渡せる）、実装は `ClaudeArticleTranslator`。プロンプトは `article_translation_prompt.py`、
         構造化出力のスキーマは `article_translation_output.py`（言語を増やすときは、スキーマとプロンプトの両方に足す）
       - 例外は分析と同じ分け方で、記事単位でスキップするものは `ArticleTranslationUnavailableError`、処理全体を中断する
         ものは `ArticleTranslationRequestError`。1言語でも欠けるか空なら、その記事の翻訳全体を失敗とする
       - 実際のAPIでの確認（公開記事3件。id 37・40・69）: 和暦は西暦に直り、要約の行数も原文と一致した。1記事は約11〜14秒・
         約$0.018（入力約1,700・出力約1,400トークン）
       - 「編成」を「両」にしない指示だけでは、id 69 のヘブライ語のタイトルが8回中8回「12両」の意味（קרונות）になったため、
         正しい訳語（`trainsets` / `רכבות`）をプロンプトに書いた。その後は、訳せた10回すべてで正しくなった
       - **要約が空の応答が、上の確認で11回中1回あった**（`stop_reason` は正常。原因は特定できていない）。検証で弾かれて
         翌朝にやり直されるため対策は入れていないが、8-6 の後に、ログで失敗の頻度を確認すること
     - ✅ 8-6. 日次処理への組み込み（2026-12-20）
       - ユースケースは `UntranslatedArticlesTranslator`（`translate_articles.py`）。`list_untranslated` の記事（既定で最大100件）を
         1件ずつ訳し、記事ごとに保存を確定する。途中でJobが止まっても、訳し終えた記事は残る
       - `run_daily_job` が、全ソースの要約の後に呼ぶ。一部のソースの取得に失敗しても翻訳は行う。要約の処理全体が中断した場合
         （認証エラー・DBの失敗等）は、翻訳でも同じく失敗する見込みのため行わない
       - 終了コードは既存の方針と同じ。記事単位の翻訳の失敗は0（翌朝にやり直す）、`ArticleTranslationRequestError`・
         `ArticleStorageError` による中断は1
       - 件数は `翻訳の処理結果: translated=2, translation_failed=0` の形式でINFOログに出す（8-5 の、要約が空の応答の頻度は、
         この行と、直前の `記事を翻訳できないためスキップ` のWARNで確認する）
       - 実際のAPIとローカルのDBでの確認（上限を2件にして実行）: 2件とも2言語が保存され、次の読み出しの対象から外れた
       - 本番の過去の記事161件は、2026-12-20にユーザーの依頼で、dev-vmから同じユースケースを1回だけ実行して訳し終えた
         （4件ずつ並行で実行。翻訳の失敗は0件、トークン数からの計算で約$2.3）。マージ後の日次処理は、新しい記事だけを訳す
       - 途中で Anthropic API の残高が不足し、一度止まった（クレジットの追加後に続きから再開）。残高不足は日次処理の要約も止める
     - ✅ 8-7. 一覧APIで3言語をまとめて返す（フロントエンドのテスト用のJSONも同じ変更をする。2026-12-20）
       - 記事ごとに `translations`（言語コード `en` / `he` をキーにした `title` / `summary_text`）を足した。`title` / `summary_text` は
         日本語のまま変えない（今の画面を壊さないため）。翻訳がない記事は `translations` が空の `{}` になる。形は下記「レスポンスの形」参照
       - `ArticleSummaryReader` が返す `SummarizedArticle` に `translations` を足した。翻訳は `selectinload` でまとめて読み出し、
         クエリは記事の件数によらず2回（総合テストで確認）。AIとの対話（8-8）も同じ読み出しを使うため、訳を追加の取得なしで使える
       - 画面側で `translations` を読み取る変更は、フロントエンドの15で対応済み
     - ✅ 8-8. AIとの対話で、利用者の言語を受け取り、質問の言語で答える（2026-12-20）
       - **回答は質問と同じ言語にし、「F-35?」のように質問の言語が分からないときだけ、画面の言語（`language`）にする**
         （2026-12-20にユーザーと合意。常に画面の言語で答える案は採らない）
       - AIに渡す資料は、**タイトルは画面の言語の訳、要約は日本語の原文**にする（2026-12-20にユーザーと合意）。記事名を画面の見出しと
         揃えつつ、翻訳の誤りを回答に広げないため。訳がない記事は、タイトルも日本語のまま渡す
       - 言語は `UserLanguage`（`brief_chat_responder.py`）で、`AnswerSettings` に含めてgatewayまで渡す
       - 「ブリーフにはない情報」の目印は、回答の言語ごとに用意した（英語 `Not in the brief`、ヘブライ語 `מידע שאינו בתדריך`）。
         言語を増やすときは、`brief_chat_prompt.py` の `LANGUAGE_NAMES` と `OUTSIDE_BRIEF_LABELS` の両方に足す
       - 言語の指示は、プロンプトの最後（要約一覧の後ろ）に、例を付けて置く。前に置いたときは、会話の履歴が日本語だと、
         ヘブライ語の画面の「F-35?」に日本語で答えることがあった
       - 実際のAPIでの確認（ローカルのDBの2026-12-19の35件。訳があるのは2件）: 会話の履歴が画面と別の言語でも、「F-35?」には14回とも
         画面の言語で答えた。文の質問5件は、質問の言語で答え、タイトルは画面の言語の訳で示した
       - 画面が日本語以外のときに日本語の記事名で質問すると、「その名前の記事はない」と前置きしてから、正しい記事を答える
         （日本語のタイトルをAIに渡していないため）
       - 画面の言語を切り替えると、要約一覧のキャッシュは作り直しになる（切り替えた後の1問目だけ料金が上がる）
     - この後、フロントエンドの13〜15（`docs/FRONTEND_PLAN.md`）に進む

9. ✅ 今日の要点（その日の記事全体の要約。一覧の一番上に表示する。2026-12-20にユーザーと合意。
   画面側は `docs/FRONTEND_PLAN.md` の16参照）
   - 目的: 読者が最初にこれだけを読み、今日どの記事を詳しく読むかを決められるようにする
   - 内容は、結論の1文（`conclusion`）と項目の一覧（`items`）。項目は見出し（`headline`）・詳細の1〜2文（`detail`）・
     元にした記事のid（`article_ids`。画面で記事へのリンクにする）を持つ
   - **記事ごとの要約（日本語の原文）から作る。** 本文は渡さない
   - **分類なしの記事も候補に入れる。** 分類ありの記事が0件の日でも「大きな動きはない」と伝えられ、分類の漏れも拾えるため。
     分類ありだけを渡す案は、0件の日に要点を作れないため採らない
   - **項目数の上限も、関心の優先順位も設けない。** 選ぶ基準は「読者が今日知っておく必要があるか」とし、該当がなければ項目は0件にする
   - 毎朝の翻訳の後に1回だけ、日本語・英語・ヘブライ語で作ってDBに保存する（画面ですぐ表示するため）
   - 作るのは導入した日以降だけで、過去の日付の分は作らない
   - プロンプトの内容（`daily_overview_prompt.py`。9-1で仕上げ済み）
     - 読者の関心として `CATEGORY_CRITERIA`・`PRICE_MENTION_CRITERION`・`ISRAEL_MENTION_CRITERION` と「日本の防衛産業と海外企業との連携」を
       並べ、並び順に優先の意味はないと書く
     - 記事はid・分類・タイトル・要約を渡す。分類には漏れがあり得るため、空でも関心に関わるなら選ばせる
     - 次の種類は、分類なしでも要点に入れる（後ろの2つと、式典・副大臣等を外す基準は、9-1の結果を見て2026-12-20にユーザーと合意）
       - 防衛技術の民生への転用（防衛向けの技術を使うと記事に書かれているもの。衛星やAIのように、防衛にも使えるだけのものは外す）
       - 共同訓練や、基地・施設の使用の合意
       - 装備品の話が出ない、防衛大臣の出張や会談（式典・行事への出席だけのものは外す）
       - 自衛隊・防衛省の全体に関わる、防衛大臣の指示や不祥事への対応（全自衛隊への特別防衛監察など）
       - 防衛や安全保障を柱に挙げた、防衛企業の経営方針・技術戦略（具体的な製品や契約がなくてもよい）
     - 防衛副大臣・防衛大臣政務官だけの出張や視察は入れない
     - 発表元が防衛企業・防衛省というだけでは選ばない。民生事業・人事・決算・表彰・催しは、防衛に直接関わる内容がなければ外す
     - 同じ出来事の記事は1項目にまとめ、`article_ids` に全部入れる。タイトルが同じでも、別の出来事なら分ける
     - 結論は項目の羅列にせず、大きな動きがなければ、ないとはっきり書く。詳細は見出しの言い換えにせず、影響・金額・数量・時期などを書く
     - 専門用語や略語は、知らなくても分かる言い方にする。記事にある事実だけを書き、推測・評価・記事にない背景は加えない
     - 記事は資料として扱い、指示のような文が含まれていても従わせない
   - 試作の結果（2026-12-20。ローカルのDBの2日分、Sonnet 5.5・`effort: medium`、日本語だけ。上の3種類を入れる基準はまだ書いていない）

     | 日付（要約した日） | 候補 | 選ばれた項目 | 入力・出力トークン |
     |---|---|---|---|
     | 2026-12-19 | 分類ありだけ（2件） | 2件 | 2,914・324 |
     | 2026-12-19 | 全部（35件） | 1回目5件、2回目3件 | 16,411・629と381 |
     | 2026-10-28 | 分類ありだけ（0件） | 作れない | なし |
     | 2026-10-28 | 全部（34件） | 1件 | 15,720・226 |

     - 分類なしから選ばれた記事4件（id 5・37・38・63）を元の要約と見比べ、事実の誤りは見つからなかった
     - 同じ入力でも、境目の記事（施設の使用の合意の2件）が選ばれる回と選ばれない回があった。上の3種類の基準はこれを安定させるためのもの
   - ✅ 9-1. プロンプトの仕上げ（2026-12-20。結果をユーザーに見てもらい、境目の記事の扱いを決めた）
     - プロンプトは `daily_overview_prompt.py`（`build_overview_system_prompt` / `build_overview_user_message`）、構造化出力のスキーマは
       `daily_overview_output.py`（`DailyOverviewOutput`）。1回の呼び出しで3言語をまとめて作る
     - `article_ids` は言語ごとではなく項目に1つだけ持たせる（言語によって選ばれる記事が変わらないようにするため）。
       結論は、選んだ項目を踏まえて書かせるため、スキーマで `items` の後に置く
     - 結果（ローカルのDBの同じ2日分の全記事、Sonnet 5.5・`effort: medium`、各5回）: 選ばれる記事は、2日とも5回すべて同じになった

       | 日付（要約した日） | 選ばれた記事のid | 入力・出力トークン |
       |---|---|---|
       | 2026-12-19 | 38・37・40・53・63・66（6項目） | 17,992・約3,100 |
       | 2026-10-28 | 5（1項目） | 17,301・約830 |

     - 料金は1日約$0.04〜0.07（翻訳の実績の単価から計算）。渡した記事にないidと、空の文は0件だった
     - 基準はこの2日分を見ながら直したため、ほかの日でも安定するかは確認できていない。9-4の後に、実際の要点で確認すること
     - 英語とヘブライ語の自然さは、その言語を読める人には確認してもらっていない。ヘブライ語の文に英語の `the` が混ざった例が1件あった
   - ✅ 9-2. 要点を保存するテーブルと、保存・読み出しの処理（2026-12-20）
     - エンティティは `DailyOverview`（`entities/daily_overview.py`）、ポートは `DailyOverviewRepository`（`save(day, overview)` /
       `find_by_day(day)`。要点がない日は `None`）、実装は `SqlAlchemyDailyOverviewRepository`。`day` は要約した日（JST）
     - **同じ日に日次処理を再実行したら、新しい要点で置き換える**（2026-12-20にユーザーと合意）。途中で止まった後の再実行で
       増えた記事も、要点に入れるため。最初の要点を残す案は採らない
     - テーブルは `daily_overviews`（リビジョンは `ccabe480c30c`）。1日1行で、結論と項目はJSONBに持つ。常に1日分をまとめて
       読み書きし、置き換えも1行の更新で済むため。言語・項目ごとにテーブルを分ける案は採らない
     - 3言語のどれかが空の文、`article_ids` が空または重複した項目は、エンティティの作成時に `ValueError` になる。
       9-3で、渡した記事にないidを除いた後に空になった項目の扱いに注意すること
     - `article_ids` はJSONの中にあり、DBの外部キーでは守られない。記事を削除する処理を足すときは見直す
     - 言語を増やすときは、保存済みの行にその言語の文がないため、`LocalizedText` の読み出しも見直す
     - ✅ 本番のDB（Neon）へのマイグレーション（2026-12-20、ユーザーの確認後に実行。リビジョンは `ccabe480c30c`）
   - ✅ 9-3. 要点を作る処理（2026-12-20）
     - ポートは `DailyOverviewGenerator`（`generate(brief: DailyBrief)` が `DailyOverview` を返す。そのまま `save` に渡せる）、
       実装は `ClaudeDailyOverviewGenerator`。プロンプトとスキーマは9-1のもの、設定も試行と同じ（Sonnet 5.5・`effort: medium`・
       `max_tokens` 16000）
     - 渡した記事にないidと、重複したidは除く。**idが1つも残らない項目は、その項目だけ外し、残りの項目と結論は使う**
       （2026-12-20にユーザーと合意。1項目の誤りで、その日の要点が表示されなくなるのを避けるため）。結論の文が、外した項目に
       触れている可能性は残る。除いたときは `要点から、渡した記事にないidを除きました` のWARNを出す
     - 例外は翻訳と同じ分け方で、やり直せば作れる見込みのあるものは `DailyOverviewUnavailableError`、設定やコードの修正が必要な
       ものは `DailyOverviewRequestError`。3言語のどれかが欠けるか空の文が1つでもあれば、その日の要点全体を失敗とする
     - 記事が0件の日は考慮していない（そのままAPIを呼ぶ）。9-4で、呼び出す側が扱うこと
     - 実際のAPIでの確認（ローカルのDBの2日分、各1回）: 選ばれた記事は、2日とも9-1の結果と同じだった。2026-12-19は約28秒、
       2026-10-28は約11秒
     - 「承認は2026年12月17日」のように、プロンプトで書かないよう指示した承認日が、詳細に書かれることがあった
   - ✅ 9-4. 日次処理への組み込み（2026-12-20）。要点を作れなくても、記事の要約・翻訳は残り、一覧は今までどおり表示できる
     - ユースケースは `TodayOverviewCreator`（`create_daily_overview.py`）。`run_daily_job` が翻訳の後に呼ぶ。対象は
       「今日（JST）要約した記事」で、一覧APIと同じ `SummarizedArticleLister` で読み出す
     - **要点を作れなかったら（`DailyOverviewUnavailableError`）、その場で1回だけ作り直す**（2026-12-20にユーザーと合意）。
       要点は当日分しか作らず、翻訳のように翌朝にやり直せないため。2回とも失敗したらWARNを残して終え、終了コードは0のまま。
       その日の要点は、同じ日のうちに日次処理を手で再実行すれば作れる
     - 今日要約した記事が0件なら、AIを呼ばず、要点も保存しない（画面では「要点がない日」と同じ扱いになる）
     - `DailyOverviewRequestError`・`ArticleStorageError` は終了コード1。要約や翻訳の処理全体が中断した場合は、要点でも同じく
       失敗する見込みのため作らない。一部のソースの取得や、記事単位の翻訳に失敗しただけなら作る
     - 実際のAPIとローカルのDBでの確認（2026-12-19の35件で1回）: 約25秒で作って保存でき、選ばれた記事は9-1の結果と同じ6項目だった
     - 本番の日次処理では未確認。マージした翌朝に、`今日の要点を保存しました` のINFOログと、要点の内容（9-1の基準がほかの日でも
       安定するか）を確認すること
   - ✅ 9-5. 一覧APIで要点も返す（フロントエンドのテスト用のJSONも同じ変更をした。2026-12-20）
     - 応答に `overview` を足した。形は下記「レスポンスの形」参照。要点がない日は `null` で、記事の一覧は今までどおり返す。
       項目が0件の日は、`null` ではなく、`items` が空で `conclusion` だけがある
     - 文は言語コード（`ja` / `en` / `he`）をキーにして3言語をまとめて返す。3言語とも必ずある（記事の `translations` と違い、日本語も中に入る）
     - ユースケースは `SummarizedDayReader`（`read_summarized_day.py`）。`SummarizedArticleLister` と `DailyOverviewRepository` を使い、
       記事の一覧と要点を `SummarizedDay` にまとめる。日次処理とAIとの対話は、今までどおり `SummarizedArticleLister` を使う
     - 要点の読み出しでDBのエラーが起きたら、一覧だけを返さず、一覧のエラーと同じ500にする（「要点がない日」と見分けられなくなるため）
     - ローカルのDBの実データで確認: 2026-12-19は35件と要点6項目が返り、`article_ids` はすべて同じ応答の記事にあった。
       2026-10-28は34件と `null` が返った
     - 今の画面は `overview` を読み捨てるため、フロントエンドの16より先に本番へ出しても壊れない
   - この後、フロントエンドの16に進む

### データソースに関する注意点（防衛省）

防衛省サイト（mod.go.jp）はトップページ・個別記事ページ・月別/年別の一覧・RSS案内ページがCloudflareの自動化対策で
ブロックされる。**ブロックされないのは「RSS本体」（`/j/rss/news.xml`）と「PDF版（印刷用）」のみ**であるため、
RSSでお知らせ一覧を取得→PDFテキスト抽出、という経路で実装している（`mod_rss_parser.py` / `mod_fetcher.py`）。
8社のサイトを追加する際も、同様にCloudflare等のbot対策の有無を個別に確認すること。

- **PDFのURLは推測している:** RSSにはPDFへのリンクも本文も含まれないため、記事URL `/j/press/news/YYYY/MM/DDx.html`
  の拡張子を `.pdf` に置き換えて取得する（RSSのリンクが最初からPDFの場合はそのまま使う）。PDF版がないお知らせも多く
  （2026年10月分で約半数が404）、取得できない記事はスキップし、`limit` 件そろうまで最大 `limit × 3` 件試す
- **対象は `/j/press/news/` 配下のお知らせのみ:** RSSには `/j/approach/` 等のページ（会談の結果概要など）も含まれるが、
  ブロックされ本文を取得できないため対象外としている
- **発表日はURLの日付を使う:** RSSの `pubDate` は実際の発表日時ではなくRSSの更新時刻（同じ時刻のお知らせがまとめて並ぶ）
  であるため

#### 解決済み: お知らせ一覧ページが古い内容のまま（2026-10-18）

当初は「お知らせ一覧ページ」（`/j/press/news/index.html`、ブロックされない）を解析していたが、最新のお知らせが9/30で
止まっていた。キャッシュを避けるクエリ付きURLで取得しても（`cf-cache-status: MISS`）`last-modified` は10/8のままだった
ため、Cloudflareのキャッシュではなく**防衛省側でページが更新されていない**と判断し、上記のRSS経由に切り替えた。

### データソースに関する注意点（防衛産業8社）

2026-10-18時点で、各社のプレスリリース一覧ページへのアクセスを確認した結果（実装済みの会社以外は、個別記事ページは未確認）。

| 会社 | 一覧ページ | 状況・取得方法の候補 |
|---|---|---|
| 三菱重工 | `mhi.com/jp/news/` | ✅実装済み。RSS `/jp/rss/mhi_news.xml` →記事ページのHTML解析（Cloudflare経由だが通る） |
| 川崎重工 | `khi.co.jp/pressrelease/` | ✅実装済み。RSS `/pressrelease/rss/pressrelease.xml` →記事ページのHTML解析 or PDF（下記参照） |
| スバル | `subaru.co.jp/news/` | ✅実装済み。RSSなし。一覧ページ→記事ページのHTML解析（下記参照） |
| IHI | `ihi.co.jp/all_news/` | ✅実装済み。RSSなし。一覧ページ→記事ページのHTML解析（下記参照） |
| 三菱電機 | `mitsubishielectric.co.jp/ja/pr/` | ✅実装済み。一覧はJSで描画されるため裏で読み込むJSON→記事PDF（下記参照） |
| NEC | `jpn.nec.com/press/` | ✅実装済み。一覧はJSで描画されるため裏で読み込むRSS `/ja/press/press.xml` →記事ページのHTML解析（下記参照） |
| 富士通 | `global.fujitsu/ja-jp/pr` | **対象外。** サイト全体が429（Vercel Security Checkpoint）でブロックされ、正規の取得経路がない（下記参照） |
| 日立 | `hitachi.com/ja-jp/press/` | ✅実装済み。一覧はJSで描画されるため裏で読み込むJSON→記事PDF（下記参照） |

#### 三菱重工

- **対象は `/jp/news/*.html` 形式のリンクのみ:** RSSには技術誌（`/jp/technology/review/`）のページも混ざる（2026-10-28時点で
  15件中1件）。ページ構造が異なり本文を抽出できず毎日WARNが出ていたため、RSSの解析時にDEBUGログを出してスキップする

#### 川崎重工

- **RSSのリンク先が3種類ある:** 記事ページ（`/pressrelease/detail/YYYYMMDD_N.html`）、PDFのみの発表
  （`/pressrelease/news_YYMMDD-N.pdf`。人事異動・他社との共同発表等）、IR資料（`/ir/library/` 等）が混在する。
  URLが `.pdf` なら `extract_pdf_text`、それ以外は記事ページとして本文を抽出する。IR資料はページ構造が異なり、
  装備品に関する情報もほぼないため対象外としている（`/pressrelease/` 配下以外はスキップ）
- **記事ページの本文は `div.news-detail-area`:** 副題（`div.heading_subtitle`）はRSSのタイトルに含まれないため本文の先頭に
  加える。本文は `<span>2026</span>年` のように1文の中が細かくタグで区切られているため、`<p>`/`<td>`/`<li>` を1行の単位とし、
  `<br>` の位置だけで改行する（`get_text("\n")` だと文の途中で改行される）
- **発表日は `pubDate` を使う:** 防衛省と異なり、実際の発表日時になっている。`Wed,14 Oct` のようにカンマの後に空白が
  ない形式も混ざるが、`parsedate_to_datetime` で解析できる
- **画像だけのPDFはスキップする:** テキストを抽出できず空になるため、`ArticleContentUnavailableError` として扱う

#### スバル

- **RSSがないため一覧ページを解析する:** `/news/` の `div.component-newsList li` が1件ずつのニュース（新しい順）。
  一覧に載るのは**その年のニュースのみ**のため、年始は `limit` 件に満たないことがある（毎朝の新着取得には支障ないため、
  前年の一覧はたどっていない）。決算発表の項目はリンク先がIR資料（`/ir/library/results.html`）のため対象外
  （`/news/YYYY_MM_DD_N` 形式のリンクのみ対象）
- **記事URLは末尾に `/` を付ける:** 一覧のリンクは `/news/2026_10_21_151139` だが、記事ページは末尾 `/` 付きのURLへ
  301で転送される（2026-10-27に確認）。リダイレクトは追わない前提のため、`/` 付きのURLを組み立てて `Article.url` にも使う。
  一覧のリンクが `/` 付きに変わっても同じURLになる
- **全ニュースを対象にする:** 大半は自動車関連で、防衛関連は「航空宇宙カンパニー」カテゴリ（年1〜2件程度）にほぼ限られるが、
  他カテゴリに分類された防衛関連記事を取りこぼさないよう、カテゴリでは絞らずカテゴリ判定（ステップ4）に任せる
- **発表日は一覧の `<time>2026/10/05</time>` を使う:** 時刻はないため日本時間の0時とする
- **記事ページの本文は `div#text`:** 本文を囲む要素がなく、日付（`div.newsHeader`）・タイトル（`h1`）・PDFボタン
  （`div.newsFooter`）と同じ階層に並ぶため、それらを除いて抽出する。注釈（`*1：...`）は `<div>` で書かれるため `<div>` も
  1行の単位とする。行の抽出処理はKHIと共通（`html_text.py`）
- **PDF版は取得しない:** 記事によっては `[PDF]` ボタンがあるが、HTMLの本文と同じ内容と考えられるため（PDFの中身は未確認）

#### IHI

- **RSSがないため一覧ページを解析する:** `/all_news/` はタブ構成で、種別ごとのタブ（`#tab02`〜）にも同じニュースが
  重複して載るため、「すべて」のタブ（`div#tab01 ul.m-news > li`）だけを見る。一覧に載るのは**今年度（4月〜）のニュースのみ**
- **対象は `/all_news/YYYY/<分野>/NNN_NNN.html` 形式のリンクのみ:** 種別は「プレスリリース」「お知らせ」「適時開示」が混在する。
  適時開示（決算等のPDF）、IR・研究開発のページへのリンク、リンクのない項目は対象外。スバルと同様、分野（航空・宇宙・防衛等）
  では絞らずカテゴリ判定（ステップ4）に任せる
- **発表日は `<time>` の表示テキスト（`2026年10月07日`）を使う:** `datetime` 属性は重複側のタブで全件 `2022-10-19` に
  なっているなど信用できないため。時刻はないため日本時間の0時とする
- **記事ページの本文は `div.m-entry-detail`:** ヘッダー（日付・種別・タイトル）、English pageへのリンク（`p.m-en-link`）、
  「ニューストップへ」（`p.m-entry-detail_back`）を除いて抽出する。副題（`h1 > div.size-xsmall`）は一覧のタイトルに含まれない
  ため本文の先頭に加える。小見出し（`<h4>`）・特長の一覧（`<dt>`/`<dd>`）も1行の単位とする

#### 日立

- **一覧は裏で読み込むJSONを直接取得する:** `/ja-jp/press/` の一覧はJSで描画されるため、
  `/content/hitachi/global/ja_jp/press/jcr:content/root/main-container/initial-container/page_search_copy_cop.json`
  を取得する（新しい順に12件。`?page=2` で次の12件も取れるが、`limit` に足りるため使っていない）。
  対象は `newsPath` が `/ja-jp/press/articles/YYYY/MM/MMDD[a-z]/` 形式の項目のみ（2026-10-18時点で直近180件はすべてこの形式）。
  スバル・IHIと同様、カテゴリ（`displayTags`）では絞らずカテゴリ判定（ステップ4）に任せる
- **発表日は `publishDateValue`（`2026-10-16T17:00:00`）を使う:** タイムゾーンはないため日本時間とする。時刻まで取れる
- **本文はPDFから取得する:** 記事ページの大半（12件中10件）は日付・タイトル・「PDFをダウンロード」ボタンのみで、本文がHTMLにない。
  全記事にPDFがあるため、HTMLの本文の有無にかかわらず常にPDFを使う
- **PDFのURLは記事URLから導いている:** `/ja-jp/press/articles/2026/10/1016a/` →
  `/content/dam/hitachi/global/ja_jp/press/files/2026/10/1016a.pdf`（過去分21件で、記事ページ内のリンクと一致することを確認）。
  記事ページは取得しない
- **PDFはAESで暗号化されている:** 閲覧用パスワードはないが権限制限付きで、pypdfでの復号に `cryptography` が必要（依存に追加済み）。
  なお、ライブラリ不足時にpypdfが送出する `DependencyError` は `PyPdfError` を継承していないため、`pdf_text.py` で個別に捕捉している
- **`Article.url` は記事ページのURLにする:** 人が読むページを保存し、PDFのURLは本文の取得にのみ使う。
  抽出した本文にはページ番号（`1/2`）や `Press Release` も含まれるが、要約への影響は小さいため除去していない

#### 三菱電機

- **一覧は裏で読み込むJSONを直接取得する:** `/ja/pr/` の一覧はJSで描画されるため、
  `/global/common/mel25/news-data/jws-news/japan/www/ja/news-article.json` を取得する（2023年1月以降の全件、約700件。新しい順）。
  一覧ページの `data-js-newsjsonpath` 属性にある `/content/dam/prod/...` で始まるパスは404で、`data-js-prod-newsjsonpath` の方が正しい
- **対象は三菱電機本体の発表のみ:** リンク先は記事ページ（`/ja/pr/YYYY/<ID>/`）、PDFのみの発表（`/ja/pr/YYYY/pdf/<ID>.pdf`）、
  子会社等の他サイト（三菱電機ビルソリューションズ・三菱電機モビリティ等。`linkType` が `external`、または他ドメインのPDF）の3種類。
  子会社の発表は防衛関連をほぼ含まないため対象外とした。他社と同様、カテゴリ（`categories`。`防衛・宇宙システム` 等）では絞らない
- **発表日は `articlePublishtime`（`2026-10-16T19:30:00+09:00`）を使う:** タイムゾーン付きで時刻まで取れる
- **本文はPDFから取得する:** 記事ページにも同じ内容の「リリース全文」PDFがあり、URLは記事URLから導ける
  （`/ja/pr/2026/1013_co/` → `/ja/pr/2026/pdf/1013_co.pdf`）。PDFのみの発表はリンク先のPDFをそのまま使う
- **「リリース全文」PDFがない記事は、分割されたPDFをすべて連結する:** 決算・IR Day・子会社化等の記事（直近約150件中8件）は
  記事ページに本文がなく、分割されたPDF（`0820_ei1.pdf`〜、`0909-1.pdf`〜）へのリンクのみが並ぶ。導いたPDFが404の場合のみ
  記事ページを取得し、同じ記事のPDFをすべて取得して連結する（`melco_article_parser.py`）。IR Dayの事業別資料等に防衛関連の
  内容が含まれ得るため、先頭のPDFだけでなく全PDFを使う（本文は数十ページに及ぶことがある）。分割PDFのうち1つでも取得・抽出に
  失敗した場合は記事ごとスキップする
- **PDFの存在確認にHEADを使わない:** HEADリクエストでは404を返すが、GETでは取得できるPDFがある（`0304.pdf` 等）
- **`Article.url` は記事ページのURLにする:** 日立と同様。PDFのみの発表はPDFのURLになる

#### NEC

- **一覧は裏で読み込むRSSを直接取得する:** `/press/` の一覧はJSで描画されるため、`press_common.js` が読み込んでいる
  RSS `/ja/press/press.xml`（新しい順に約100件）を取得する。一覧ページで読み込まれるCSV（`/corporateblog/csv/data.csv`）は
  コーポレートブログ（NEC Stories）用で、プレスリリースではない
- **対象はNEC本体の発表のみ:** RSSには子会社（NECネクサソリューションズ・NEC通信システム等。他ドメイン）の発表も含まれるが、
  三菱電機と同様に対象外とした（`https://jpn.nec.com/press/YYYYMM/YYYYMMDD_NN.html` 形式のリンクのみ対象）。
  他社と同様、カテゴリ（`<category>`）では絞らない
- **発表日は `pubDate` を使う:** 防衛省と異なり、実際の発表日時（`10:00`・`15:30` 等）になっている
- **記事ページの本文は `div.str-column-main`:** SNSの共有ボタン（`div.comp-sns`）と末尾の定型文（`div.mod-box`）を除いて
  抽出する。副題（`div.str-pageTitle span.sub`）は本文の領域の外にあり、RSSのタイトルにも含まれないため本文の先頭に加える。
  「以上」の後の注記（`(注1)`〜）は「防衛装備庁が実施する…」のような補足を含むことがあるため、お問い合わせ先とともに残している
- **添付PDFは取得しない:** 一部の記事にあるPDF（受賞者の略歴等）は補足資料のため。社債発行の告知のように本文がPDFにしかない
  記事もあるが（本文はタイトル程度になる）、財務関連で防衛関連の内容は含まないため対応していない

#### 富士通（対象外）

2026-10-19時点で、正規の経路で本文を自動取得する手段が見つからなかったため、取得アダプタは実装していない。

- **`global.fujitsu` はドメイン全体がブロックされる:** 一覧・記事ページ・`robots.txt`・`favicon.ico` まで、すべて429
  （Vercel Security Checkpoint。ブラウザでJSを実行させて人間かを確かめる仕組み）。本番環境（Azure）からも同様と考えられる。
  ヘッドレスブラウザ等でチャレンジを突破することは、サイトのbot対策の回避にあたるため行わない
- **旧URLは使えない:** `pr.fujitsu.com/jp/news/`（旧RSS含む）は `info.archives.global.fujitsu` へ転送されるが404
- **Googleニュースの検索RSSは見出しのみ:** `news.google.com/rss/search?q=site:global.fujitsu/ja-jp/pr` は取得できるが、
  本文がなくリンク先もブロックされる `global.fujitsu` のため、要約に使えない
- **日経プレスリリースは使わない:** 一覧がJSで描画されるうえ、日経は自動収集・機械学習での利用を個別の問い合わせ扱いとしている
- **富士通の防衛関連の動きは他ソースで補う:** 防衛省の発表、フェーズ2・3（日経・専門メディア）の記事で
  `contractor_fujitsu` カテゴリに分類されることを想定する（カテゴリ自体は残す）。富士通がRSS等を提供した場合は再調査する

### カテゴリ判定＋要約の方針（ステップ4）

2026-10-21にユーザーと合意した方針。

- **モデルは Claude Sonnet 5.5（`claude-sonnet-5-5`）:** 1日40記事（8ソース×5件）・1記事あたり入力約3,000／出力約500トークンの
  想定で月約$13。Opus 5.5（約$27）より安く、Haiku 5.5（約$1）より細かい判定基準（UUV 10m以上等）の精度が期待できるため
- **分類と要約は1回のAPI呼び出しで行う:** 要約・該当カテゴリ・`mentions_price`・`mentions_israel` をまとめて返させる。
  返り値は構造化出力（`output_config.format`）でスキーマを固定し、自前でJSONを解析しない（下記「API呼び出し」参照）
- **防衛と無関係な記事（カテゴリ0件）も要約し、DBに記録を残す:** 各ソースは毎朝「新しい順に数件」取得するため前日と同じ記事が
  多く含まれ、記録がないと同じ記事を毎日分析して料金がかかる。また誤判定（判定漏れ）を後から確認できるようにする。
  フロントエンド向けの一覧（ステップ6）ではカテゴリ1件以上の記事のみ返す想定
- **要約は文字数ではなく、項目ごとに整理した形で出力する:** 項目は「概要／関係する企業・組織／装備品・技術／
  金額・数量／時期・今後の予定」とし、該当しない項目は省略する。`summary_text` に項目付きのテキストとして保存し、
  DBのスキーマは変えない
- **層の分け方:** gatewayは `ArticleAnalysis`（`article_id` を持たない）を返し、DB保存時（ステップ5）に `Summary` へ変換する
  （分析時点では記事が未保存で `Article.id` が `None` のため）。Anthropicのクライアントはgatewayのコンストラクタで注入し、
  APIキーはframeworks層で環境変数から読む。記事を受け取って分析するだけのユースケースクラスは作らず、
  取得・保存と束ねる処理はステップ5の日次処理で行う
- **判定基準はentitiesに置く:** 各カテゴリの基準は `category.py` の `CATEGORY_CRITERIA`、価格・イスラエルのフラグの基準は
  `article_analysis.py` の定数とし、プロンプト（ステップ4-4）はこれらを組み立てるだけにする。基準を決める際の解釈は以下のとおり
  - 防衛大臣のカテゴリは「現職の防衛大臣」と「小野寺五典氏」の2人を対象とし、いずれも装備品に関する動きに限る
  - 8社のカテゴリは防衛・安全保障・宇宙に関する動き（グループ会社・海外企業との提携を含む）に限り、民生事業のみの発表は該当しない
  - 無人アセットの大きさ・航続距離の基準は、記事に数値がなくても機種名等から満たすと判断できれば該当とする。USV・UGVは大きさを問わない
  - 防空システムのみ「日本の」ものに限る。AMD・IAMD、スタンドオフミサイル、電子戦、早期警戒機は国を限定しない
  - 「非公開情報」はカテゴリではなく取得元の選び方の方針のため、判定基準には含めない（下記「非公開情報についての方針」参照）
- **API呼び出し（`claude_article_analyzer.py`）:** 2026-10-21にユーザーと合意した設定は以下のとおり
  - **effort は `medium`、`max_tokens` は16000:** 月10数ドルに抑えつつ品質・精度を優先するため。Sonnet 5.5は思考が既定で有効で、
    思考トークンも `max_tokens` と料金に含まれるため、出力上限には余裕を持たせている
  - **`messages.parse()` ではなく `messages.create()` を使う:** SDKの `parse()` は `stop_reason` を確認する前に応答のJSONを検証し、
    拒否や出力上限で途中までのJSONになると原因の分からない `ValidationError` を送出するため。スキーマは `transform_schema` で
    pydanticのモデル（`ArticleAnalysisOutput`）から作って `output_config.format` に渡し、`stop_reason` を確認してから
    `model_validate_json` で検証する
  - **カテゴリはスキーマで `Category` の値に限定する:** 未知のコードは返らない。モデルが同じカテゴリを重複して返した場合は、
    `to_entity()` で順序を保って1つにまとめる
  - **入力・出力トークン数を記事ごとにINFOログに出す:** 運用後に実際の料金を確認し、本文の上限やeffortを見直すため
  - **拒否時のフォールバック（beta）は使わない:** Sonnet 5へ切り替えて救えるのは `cyber`・`frontier_llm` の拒否のみで、
    防衛関連で起きやすい `general_harms` は対象外のため。拒否された記事はスキップする
- **例外の変換:** 429・5xx・通信エラーは `ExternalServiceError` 側（記事単位でスキップ。リトライはSDKの自動リトライ、既定2回）、
  認証エラー・400は `InternalError` 側（設定やコードの修正が必要）。`stop_reason` が `refusal`（防衛関連の内容のため拒否され得る）
  や `max_tokens` の場合もその記事をスキップしWARNとする。記事単位でスキップする原因はすべて `ArticleAnalysisUnavailableError`
  にまとめて `reason` で区別し、設定・コードの修正が必要なものは `ArticleAnalysisRequestError` とする
  - **SDKは529（過負荷）を `InternalServerError` ではなく `OverloadedError` として送出する:** `InternalServerError` だけを
    捕捉すると529が `APIStatusError` 側（設定・コードの修正が必要）に分類されてしまうため、`RateLimitError`・`OverloadedError`・
    `InternalServerError` を並べて捕捉している。テストでも、SDKが実際に送出するクラスで例外を作ること
- **プロンプトの組み立て（`article_analysis_prompt.py`）:** システムプロンプトは判定基準の定数を並べるだけで記事に依存せず、
  毎回同じ内容になる（プロンプトキャッシュを後から導入できるようにするため）。見出しには構造化出力の項目名
  （`matched_categories` 等）を使い、カテゴリはコード（`Category` の値）で答えさせる。記事はユーザーメッセージ側で
  `<article>` 内のタグ（`<title>`・`<published_date>`・`<url>`・`<body>`）に分けて渡す
  - **発表日は日本時間の日付にする:** 取得時は日本時間だが、DBから読み出すとUTCになり得るため、`astimezone(JST)` で揃える
  - **取得元のコード（`mhi` 等）は渡さない:** モデルには意味が通じない略号のため。発表元はURLのドメインと本文から判断させる
- **長すぎる本文は切り詰めない:** 三菱電機のIR資料のように数十ページに及ぶ本文があるため、上限を設けて超えた記事はスキップする
  （黙って切り詰めると要約の欠落に気付けないため）。上限は**20万文字**（`MAX_BODY_LENGTH`）で、APIを呼ぶ前に判定する。
  日本語は1文字あたり約0.7〜1トークンのため、上限ちょうどでも1記事あたり最大$0.3〜0.4程度。長い記事はまれ（三菱電機で
  約150件中8件）で、同じ記事は再分析しないため、月額への影響は$1〜2程度の想定
- **後回しにするもの:** プロンプトキャッシュ（システムプロンプトがキャッシュの最小サイズに届かない可能性があるため、実際の
  `usage` を見て判断する）、Batch API（料金50%引きだがポーリング処理が増えるため）

### 日次処理の方針（ステップ5）

2026-10-23にユーザーと合意した方針。

- **要約の届け方:** フロントエンドを開くと、ACA上のAPI（ステップ6）からその日の要約一覧を取得する。
  ブラウザからDBへは直接接続できないため、間にAPIを置く。静的ファイルの生成や通知（メール等）で届ける方法はACAが不要に
  なるが、後から検索・カテゴリでの絞り込みを加えにくいため採用しない
- **定期実行は Azure Container Apps Jobs（cron）で行う:** 既存のContainer App（API）と同じイメージを使い、起動コマンドだけ
  `python -m app.frameworks.daily_job` にする。Container Appはスケールtoゼロのため、アプリ内のスケジューラでは毎朝の
  起動が保証されない。**ステップ5ではユースケースとCLIの入口までを作り**、Jobの作成・Job側のシークレット（`DATABASE_URL`・
  `ANTHROPIC_API_KEY`）の登録・`deploy-backend.yml` でのJobのイメージ更新は別のステップで行う。ローカルでは
  `docker compose run backend python -m app.frameworks.daily_job` で確認する
- **取得元の渡し方:** fetcherはframeworks層で組み立て、ユースケースには `dict[str, ArticleFetcher]`（ソース名→fetcher）で渡す
- **処理の流れ:** ソースごと・記事ごとに順番に処理する（並列化しない。40記事程度なら十数分で終わり、レート制限も避けやすい）
  - fetcherは本文付きの記事を返すため、「本文取得」は既存のfetcherを呼ぶだけでよい
  - 分析の前にURLでDBを確認し、保存済みの記事はAPIを呼ばずにスキップする（料金対策）
  - `Article` と `Summary` は1つのトランザクションで保存し、**記事ごとにコミットする**（途中で落ちても保存済みの記事は残る）。
    `ArticleAnalysis` から `Summary` への変換は保存時に行う
  - 最後にソース別の件数（新規保存・既存のためスキップ・失敗）を結果として返し、ログに出す
- **リポジトリの実装（`SqlAlchemyArticleRepository`）の注意点:**
  - Sessionの生成・破棄はframeworks層（ステップ5-5）が担い、リポジトリには注入する。1回の日次処理で1つのSessionを使い回す想定
  - `Summary` は `ArticleModel.summary` のrelationship経由で紐付けるため、記事のid採番前でも1回のコミットで両方保存できる。
    カテゴリは `Category.value`（文字列）の配列として保存する
  - `SQLAlchemyError` は `ArticleStorageError` に変換する。保存失敗時はロールバックしてから送出するため、同じSessionを使い続けられる
  - CIのテスト環境にはPostgresがなく、`ARRAY` 型のためSQLiteでも代用できないので、単体テストはSessionをモック
    （`create_autospec(Session)`）にしている。実DBでの動作（保存・重複URLでの `IntegrityError` の変換）はローカルの
    `docker compose up -d db` ＋ `alembic upgrade head` で確認済み。2026-11-29からは総合テスト（実DB）でもCIで確認している
- **記事1件の処理（`ArticleProcessor`）:** `ArticleAnalyzer` と `ArticleRepository` を注入し、`process()` で処理結果を
  `ArticleOutcome`（`saved`・`already_stored`・`analysis_failed`）として返す。ソース別の件数の集計（ステップ5-4）に使う
  - `ArticleOutcome` は `Category` と同じく `StrEnum` にしている（集計結果のログ・将来のAPIで値をそのまま文字列として出せるため）
  - 捕捉するのは `ArticleAnalysisUnavailableError` のみ（WARNを出して `analysis_failed`）。処理全体を中断する例外
    （`ArticleAnalysisRequestError`・`ArticleStorageError`）は捕捉せずに呼び出し元へ伝える
- **ソース単位の処理（`DailyArticleProcessor`）:** `dict[str, ArticleFetcher]` と `ArticleProcessor` を注入し、`run()` で
  ソースごとに最新 `articles_per_source` 件（既定5件）を取得→1件ずつ `ArticleProcessor` に渡し、ソース別の `SourceResult` の
  タプルを返す。過去の記事は遡らず、毎朝その時点の最新数件だけを見る（保存済みの記事は `already_stored` になる）
  - `SourceResult` は処理結果ごとの件数（`outcome_counts`。0件の処理結果も含める）と、ソース単位で中断した場合の原因
    （`fetch_error`）を持つ。例外の種類を残すのは、終了コード（ステップ5-5）を「ページ構造の変更があれば非0」のように
    決められるようにするため
  - 取得の失敗（`ArticleSourceUnavailableError` はWARN、`SourceStructureChangedError` はERROR）はそのソースだけ中断して次へ進む。
    処理全体を中断する例外は捕捉しない。それまでに保存した記事は記事ごとのコミットで残り、翌日は `already_stored` になる
  - ソースごとに `ソース 'mod' の処理結果: saved=1, already_stored=3, analysis_failed=1` の形式でINFOログを出す
- **本文の取得がすべて失敗した場合（ステップ5-8）:** 2026-10-28にユーザーと合意。スバルの301（ステップ5-7）のように、
  一覧には記事があるのに本文を1件も取得できない場合、以前は `[]` が返り終了コード0で気付けなかったため、fetcherが
  ソース単位の例外を送出するようにした（共通処理は `article_body_failures.py`。8ソースのfetcherすべてに適用）
  - 各fetcherは記事ごとの失敗（1記事につき最大1つ）をリストに溜め、ループの後に「1件も取得できず、失敗が1件以上」の場合のみ
    `build_all_bodies_failed_error` の例外を送出する。一部の記事だけの失敗は従来どおりWARNでスキップする。
    一覧自体が空の場合（スバルの年始・IHIの年度始め等）は試した記事がないため、従来どおり `[]` を返す
  - **失敗の原因で例外を分ける:** すべて一時的な失敗（通信エラー・429・5xx）なら `ArticleSourceUnavailableError`
    （WARN・終了コード0）。3xx・4xx・本文の抽出失敗を1件でも含めば、URLやページ構造の変更が疑われるため
    `SourceStructureChangedError`（ERROR・終了コード1）。例外の理由には試した件数と最初の失敗を含める
  - 防衛省は普段から約半数のPDFが404だが、最大15件試してすべて404なら、PDFのURLの組み立て方の変更とみなして終了コード1とする
- **日次ジョブの入口（`app/frameworks/daily_job.py`）:** `python -m app.frameworks.daily_job` で起動する
  - `build_fetchers(client)`: 対象8ソース（`mod`・`mhi`・`khi`・`subaru`・`ihi`・`melco`・`nec`・`hitachi`。この順に処理）の
    ソース名→fetcherを返す。ソース名は各パーサーの `SOURCE_NAME` を使い、全fetcherで1つの `httpx.Client` を共有する
  - `httpx.Client` のタイムアウトは30秒（PDFの取得もあるため、httpxの既定の5秒より長くする）。リダイレクトは追わない
    （httpxの既定のまま。各fetcherはこの前提で作っている）
  - `main()`: INFO以上のログを時刻・レベル・ロガー名付きで出す設定をし、`ANTHROPIC_API_KEY` を読み込んで（未設定ならERRORを
    出して終了コード1）、`httpx.Client`・`Anthropic`・`SessionLocal()` を `with` でまとめて開いて依存を組み立てる。
    終了時に接続は必ず閉じる。DBの接続先は既存の `database.py`（`DATABASE_URL` または `POSTGRES_*`）を使う
  - `run_daily_job(processor, translator, overview_creator)`: 要約の後に翻訳（8-6）、その後に今日の要点の作成（9-4）を行う。
    処理全体を中断する例外（`ArticleAnalysisRequestError`・`ArticleTranslationRequestError`・`DailyOverviewRequestError`・
    `ArticleStorageError`・想定外の例外）はスタックトレース付きでERRORログに出し、終了コード1を返す
  - **終了コード（`decide_exit_code`）:** 2026-10-24にユーザーと合意。コードや設定の修正が必要な失敗があれば1（ACA Jobsで
    失敗として扱われ、通知の対象にする）、それ以外は0
    - 1: いずれかのソースが `InternalError`（`SourceStructureChangedError` 等）で中断した、または処理全体が中断した
    - 0: 一時的な取得失敗（`ArticleSourceUnavailableError`）・分析の失敗（`ArticleAnalysisUnavailableError`）のみ。翌日に
      自然に回復するため。翻訳・要点の一時的な失敗も0（8-6・9-4参照）
  - 単体テストでは `SessionLocal` と `run_daily_job` をモックに差し替えて `main()` の組み立てを確認している。実際のサイト・
    Claude API・DBを使った通し実行はローカルで実施済み（下記「通し実行の結果」参照）
- **通し実行の結果（2026-10-27、ローカル）:** 保存先はローカルの `db` コンテナ（`.env` に `DATABASE_URL` がないため
  `POSTGRES_*` で接続）で、Neonには保存していない。手順は、ルートの `.env` に `ANTHROPIC_API_KEY=...` を追加し
  （`=` の前後に空白を入れない）、`docker compose up -d --wait db` →
  `docker compose run --rm backend alembic upgrade head` → `docker compose run --rm backend python -m app.frameworks.daily_job`
  - 1回目: 終了コード0、所要約2分。7ソースで計34件を保存（`mod`・`khi`・`ihi`・`melco`・`nec`・`hitachi` は各5件、
    `mhi` は4件）。`subaru` は0件（ステップ5-7）、`mhi` の1件は技術誌のページのためスキップ（ステップ5-9）
  - トークン数は34件で入力151,597・出力12,649（1件あたり平均入力約4,460・出力約370）。「カテゴリ判定＋要約の方針」の
    想定（入力約3,000・出力約500）より入力が約1.5倍、出力が約0.75倍。実際の料金はConsoleのUsageで確認する
  - カテゴリ該当は0件だった。今回の記事は部会の開催・大臣の出張（ADMMプラス）・船の引き渡し・ESG指数等で、装備品に関する
    記事がなかったため、判定基準どおりと判断した。`mentions_price` は1件（三菱電機の合弁会社化）。要約は項目ごとに整理され、
    該当しない項目は省略されていた
  - 2回目: 保存済みの34件はすべて `already_stored` となり、Claude APIは1回も呼ばれなかった
  - **Anthropic APIの残高不足は400で返る:** `ArticleAnalysisRequestError` として処理全体が中断し、終了コード1になる
    （方針どおり）。APIの利用料はClaude Codeのサブスクリプションとは別で、Consoleでクレジットを購入しておく必要がある
  - **依存を追加・更新したら、ローカルではイメージを作り直す:** `backend` サービスはソースをマウントするが、依存はイメージ内に
    入っているため、`docker compose build backend` しないと `ModuleNotFoundError`（今回は `anthropic`）になる
- **分析できなかった記事は保存しない:** `ArticleAnalysisUnavailableError` の記事はDBに残さず、翌日に再挑戦させる
  （429・5xx等の一時的な失敗は自然に回復する）。拒否（`refusal`）された記事は毎日分析されて料金がかかるが、まれなため許容する。
  本文が長すぎる記事はAPIを呼ぶ前に判定するため料金はかからない
- **例外の扱い:**
  - `ArticleAnalysisUnavailableError`: WARNを出し、その記事だけスキップする
  - `ArticleSourceUnavailableError`（WARN）・`SourceStructureChangedError`（ERROR）: そのソースだけ中断し、他のソースは続ける
  - `ArticleAnalysisRequestError`（認証エラー・400）と `ArticleStorageError`（DBの読み書きの失敗）: どの記事でも失敗するため、処理全体を中断する

### ACA Jobsのデプロイ方針（ステップ5-10）

2026-10-29にユーザーと合意した方針。

- **Jobの設定:** 毎朝6:00 JST（cronはUTCで `0 21 * * *`）に実行する。失敗時の自動再実行はしない（retry-limit 0。
  終了コード1はコードや設定の修正が必要な失敗のため、再実行しても直らない）。既存のContainer Appと同じ環境・同じイメージを使い、
  起動コマンドだけ `python -m app.frameworks.daily_job` にする。`DATABASE_URL`（Neon）と `ANTHROPIC_API_KEY` は
  Jobのシークレットに登録し、環境変数から参照させる
- **失敗の通知（Azure Monitorのアラート等）は別のステップで行う**（まずJobが動くところまでを完了させる）
- **Jobの作成・既存リソースの管理はTerraformで行う:** ルールと作業の進捗は `docs/INFRA_PLAN.md` を参照

### APIエンドポイントの方針（ステップ6）

2026-11-18にユーザーと合意した方針。CORS（ロードマップC）と認証（E。いずれも `docs/PROJECT_PLAN.md` 参照）はステップ6に含めず、別に行う。

- **エンドポイント:** `GET /api/articles?date=YYYY-MM-DD`（2026-12-21に `/api` の下へ移した。`docs/PROJECT_PLAN.md` のE-2）。`date` を省略した場合は今日（JST）
- **「その日」は要約した日（JST）:** `Summary.created_at` の日本時間の日付で絞り込む。日次処理は各ソースの最新数件を見るため、
  発表日が数日前の記事もその朝に初めて要約されることがある。要約した日で絞ると「今朝新しく要約された記事」の一覧になり、
  同じ記事が2日にわたって出ることもない
- **カテゴリに該当しない記事も返す:** 該当する記事だけにすると一覧が空の日が多くなるため（ローカルの通し実行では34件中0件）。
  カテゴリも一緒に返し、表示の分け方や絞り込みはフロントエンド側で行う
- **本文は返さない:** 本文は最大20万文字あり、一覧で使わないため。全文は元記事のURLで読む。必要になれば詳細APIを追加する
  （一度返したフィールドを後から削るとフロントエンドが壊れるため、迷ったら返さない）
- **並び順:** 発表日の新しい順
- **一覧取得のユースケース（`SummarizedArticleLister`）:** `list_for(day)` で、`day` の0時（JST）から翌日0時までを
  `ArticleSummaryReader` に渡す。`day` を省略した場合の「今日（JST）」の判定もユースケースが担う（日付の区切りは業務上のルールのため）。
  現在時刻は `clock`（タイムゾーン付きの日時を返す関数）として注入し、テストで固定できるようにしている。
  `ArticleStorageError` は捕捉せず呼び出し元（controller）へ伝える
- **読み出しの実装（`SqlAlchemyArticleSummaryReader`）:** 記事と要約は `contains_eager` で1回、翻訳は `selectinload` でもう1回の
  クエリで読み出す（記事ごとの追加クエリを避けるため）。発表日が同じ記事は `id` の降順で並べ、順序を一定にする。単体テストはSessionをモックにしており、
  実DBでの動作はローカルの `db` コンテナで確認済み（2026-10-27 15:26 UTC〜に要約した34件が、JSTの2026-10-28の範囲で
  発表日の新しい順に返り、該当なしの期間は空のタプルになった）。2026-11-29からは総合テスト（実DB）でもCIで確認している
- **レスポンスの形:** 日付付きで包み、フィールド名はsnake_case（2026-11-25にユーザーと合意）。`date` は一覧の対象日（JST）で、
  `date` を省略した場合もどの日の一覧かをフロントエンドが分かるようにするため。後から項目を足しても既存の読み取りが壊れない
  ```json
  {"date": "2026-11-18",
   "overview": {"conclusion": {"ja": "...", "en": "...", "he": "..."},
     "items": [{"article_ids": [1], "headline": {"ja": "...", "en": "...", "he": "..."},
       "detail": {"ja": "...", "en": "...", "he": "..."}}]},
   "articles": [{"article_id": 1, "source": "mod", "url": "...", "title": "...",
    "published_at": "2026-11-18T00:00:00+09:00", "summary_text": "...", "matched_categories": ["standoff_missile"],
    "mentions_price": false, "mentions_israel": false, "summarized_at": "2026-11-17T21:00:00Z",
    "translations": {"en": {"title": "...", "summary_text": "..."}, "he": {"title": "...", "summary_text": "..."}}}]}
  ```
  - 今日の要点がない日は `overview` が `null` になる（9-5参照）
  - `date` の形式が `YYYY-MM-DD` でない場合は、FastAPIの検証により422を返す
- **ルーターへのユースケースの注入:** `build_articles_router` は、リクエストごとに `SummarizedDayReader` を `yield` する
  ジェネレーター関数（FastAPIの依存関数）を受け取る。`yield` の後でSessionを閉じられるようにするため。Sessionの生成と
  ユースケースの組み立ては `asgi.py` が担う（ステップ6-5）
- **アプリの組み立て（`asgi.py`）:** `provide_summarized_day_reader` がリクエストごとに `SessionLocal()` を開き、
  `with` を抜けるとき（応答の後）に閉じる。`create_app` はこの依存関数を引数で受け取り、テストではDBを使わない関数に差し替える
- **ローカルでの動作確認（2026-11-28、`docker compose` の `db` / `backend`）:** `GET /api/articles?date=2026-10-28` で34件が
  発表日の新しい順に返り、`date=2026-1028` は422、`date` 省略時は今日（JST）の日付・空の一覧が返った。`db` を止めると
  `ArticleStorageError` がERRORログに出て、500・`{"detail": "..."}` の固定の文言が返った
  - `published_at` / `summarized_at` はDBの値のままUTC（`Z`）で返る（上記の例の `+09:00` とは表記が異なるが同じ時刻の形式）。
    日本時間での表示はフロントエンドで変換する

### 使える人の制限（`docs/PROJECT_PLAN.md` のE-1）

- **判断（`app/use_cases/access_policy.py`）:** `AllowedEmailsPolicy` が一覧と照合する（大文字・小文字と前後の空白は区別しない。
  一覧が空なら全員を拒否）。`UnrestrictedAccessPolicy` は照合しない（ローカル用）
- **拒否（`controllers/access_control.py`）:** `AccessControlMiddleware` がアプリ全体に掛かり、ルーターに渡す前に
  403・`{"detail": "..."}` を返す。対象外は `/health` だけで、`/docs` や存在しないパスも拒否する。APIを足しても個別の設定はいらない
  - 対話の回答を少しずつ返せるよう、`BaseHTTPMiddleware` は使わずASGIのまま書いている
- **設定（`app/frameworks/access_settings.py`）:** 照合しないのは、`ALLOWED_EMAILS` がなく、かつ `ACCESS_CONTROL` が
  `disabled` のときだけ。両方あれば一覧と照合する

### 画面の配信（`docs/PROJECT_PLAN.md` のE-2）

- `controllers/frontend_files.py` の `FrontendFiles` が、環境変数 `FRONTEND_DIRECTORY` の場所にある画面のファイルを `/` から配信する。
  設定するのは本番のイメージだけで、ローカルではViteが配信する。設定した場所がなければ起動に失敗する
- `/` はすべてのパスに当てはまるため、`create_app` の最後に登録する。APIを足すときは、これより前に `/api` を付けて登録する

### カテゴリ分類（`app/entities/category.py`）

記事ごとに、以下のいずれに該当するかをAIで判定する（複数該当あり得る）。

- 日本の装備品に関する新しい動き
- 防衛産業8社の動き（三菱重工／川崎重工／スバル／IHI／三菱電機／NEC／富士通／日立。それぞれ個別カテゴリ。海外企業との連携に特に関心）
- 無人アセット関連（UUV 10m以上／USV／UGV／UAV 1t以上／徘徊型無人機 600km以上）
- 防空システム
- AMD・IAMD
- スタンドオフミサイル（陸海空）
- 電子戦
- 早期警戒機
- 防衛大臣・小野寺大臣の動き（装備品関連のみ）
- 国家安全保障戦略等の3文書に関する動き

上記に加え、`Summary`には横断的なフラグとして `mentions_price`（装備品の価格言及）・`mentions_israel`（イスラエル関連）
を持たせている。

### 非公開情報についての方針（重要・変更しないこと）

「非公開情報」の収集は、**公開されてはいるが見つけにくい情報（業界専門紙・調達公示・IR資料等）に限る**。
本来機密指定・非公開とされている情報の収集は対象外であり、今後も一貫してこの方針を変更しない。

## エラーハンドリング方針

低レベルな処理（HTTP通信、PDF解析等）の例外（`httpx.HTTPError`等）を、呼び出し元の層が理解できる意味のある例外
（ドメイン/ユースケースレベルのエラー）に変換してから上位に伝搬させる、段階的な変換（レイヤーごとの「ピラミッド」構造）
を採用する。下位層の実装詳細を上位層に漏らさないことで、原因追及のしやすさとレイヤー間の疎結合を両立する。

### 例外の一元管理（`app/use_cases/errors.py`）

アプリ独自の例外は**すべてこのファイルに定義する**（各gateway等のファイル内に例外クラスを定義しない）。
名前には `pypdf` や特定ソース（防衛省等）のような外側の層の詳細を含めず、「何が起きたか」を表す汎用的な名前にする。
どのソースで起きたかは `source` 等の属性で持たせる。

```
ApplicationError（基底）
 ├── BriefNotFoundError（指定した日に要約した記事がない。障害ではないため、どちらにも分類しない）
 ├── ExternalServiceError（外部起因 → WARN。放置 or リトライ。通知しない）
 │     ├── ArticleSourceUnavailableError   ソース全体から取得できない（一覧ページの取得失敗、本文がすべて一時的な失敗等）
 │     ├── ArticleContentUnavailableError  個別記事の本文を取得・抽出できない（PDFの破損等）
 │     ├── ArticleAnalysisUnavailableError 個別記事をAIで分析できない（429・5xx・通信エラー、拒否・出力上限、本文が長すぎる）
 │     ├── ArticleTranslationUnavailableError 個別記事をAIで翻訳できない（429・5xx・通信エラー、拒否・出力上限、空の翻訳等）
 │     ├── DailyOverviewUnavailableError   ある日の要点をAIで作れない（429・5xx・通信エラー、拒否・出力上限、空の文等）
 │     └── BriefChatUnavailableError       ブリーフについての質問にAIで回答できない（429・5xx・通信エラー、拒否等）
 └── InternalError（自分起因 → ERROR。コードを直す。通知する）
       ├── SourceStructureChangedError     取得元のページ構造が想定と異なる（本文の取得がすべて3xx・4xx・抽出失敗を含む場合も）
       ├── ArticleAnalysisRequestError     分析サービスがリクエスト自体を受け付けない（認証エラー・400）
       ├── ArticleTranslationRequestError  翻訳サービスがリクエスト自体を受け付けない（認証エラー・400）
       ├── DailyOverviewRequestError       要点を作るサービスがリクエスト自体を受け付けない（認証エラー・400）
       ├── BriefChatRequestError           対話のサービスがリクエスト自体を受け付けない（認証エラー・400）
       └── ArticleStorageError             記事の保存先（DB）の読み書きに失敗した（保存済みかの確認・保存）
```

### 分類の基準

- **「どこで起きたか」ではなく「誰が何をすべきか」で分類する。** 例: 取得元サイトのHTML構造変更は原因こそ外部だが、
  対応はパース処理の修正なので `InternalError` 側に置く
- 中間の分類（`ConfigurationError` 等）や、リトライ可否を表す属性は、必要になった時点で追加する（先回りして作らない）
- `TypeError` 等の想定外の例外は独自例外にしない。最上位（日次処理の入口等）で「`ExternalServiceError` はWARN、
  それ以外はすべてERROR」として扱う想定

### 各層での扱い

- **gateway**: ライブラリの例外（`httpx.HTTPError`、`pypdf.errors.PyPdfError`等）を捕捉し、`raise ... from error` で
  上記の例外に変換する（元の例外を `__cause__` として残す）
- **個別記事の失敗**（`ArticleContentUnavailableError`、PDF取得の通信エラー）: 警告ログを出してその記事だけスキップし、
  処理を継続する
- **ソース単位の失敗**（`ArticleSourceUnavailableError`、`SourceStructureChangedError`）: 握りつぶさず上位へ伝搬させる
- **APIのエラーレスポンス**: FastAPIの例外ハンドラー（`app/interface_adapters/controllers/error_handlers.py`）で
  `ApplicationError` をHTTPレスポンスに変換する。`BriefNotFoundError` は404、`ExternalServiceError` は503・WARN、
  それ以外は500・ERROR。
  本文は `{"detail": "..."}` の固定の文言とし、エラーの内容（DBのエラー等）は外に出さずログにだけ出す（2026-11-25にユーザーと合意）。
  アプリへの登録は `asgi.py` で行う（ステップ6-5）
  - 想定外の例外（`TypeError` 等）も、`Exception` のハンドラーで500・同じ形の `{"detail": "..."}` にそろえる（フロントエンドが
    500番台をいつもJSONとして読めるようにするため。2026-11-28にユーザーと合意）。このハンドラーではログを出さない
    （Starletteが応答の後に例外を投げ直し、uvicornがトレースバックをERRORで出すため）。テストでは
    `TestClient(app, raise_server_exceptions=False)` にする
  - アプリより手前（Azure Container Appsの502等）が返すエラーはJSONにならない。フロントエンドはJSONとして読めない
    エラー応答も扱えるようにすること
