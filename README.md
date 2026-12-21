# news-summarizer

毎朝、防衛関連のニュース（防衛省・防衛産業各社の発表）を集め、AI（Claude）で分類・要約して
「防衛ブリーフ」として表示するアプリ。

- 設計・計画: `docs/PROJECT_PLAN.md`（全体）、`docs/BACKEND_PLAN.md`、`docs/FRONTEND_PLAN.md`、`docs/INFRA_PLAN.md`
- 開発のルール: `CLAUDE.md`

> **フロントエンドは実装中です。** 防衛ブリーフの画面（今日の要点・日付の移動・AIへの質問を含む）が動き、画面の文言と記事のタイトル・要約は、日本語・英語・ヘブライ語に切り替えられます（まだ訳がない記事は日本語で表示します）。本番への公開はこれからです（`docs/PROJECT_PLAN.md` 参照）。

---

## 最初の準備（1回だけ）

```bash
cp .env.example .env          # ローカル用の設定。.env はコミットしない
uvx pre-commit install        # コミット前のチェック（秘密情報の検出・ruff・Biome）を有効にする
docker compose up -d --wait db
docker compose run --rm backend alembic upgrade head   # DBのテーブルを作る
```

---

## ローカルでの動作確認

```bash
docker compose up             # db・backend・frontend をまとめて起動
```

| 開くもの | URL |
|---|---|
| 画面（フロントエンド） | http://localhost:5173 |
| API の死活確認 | http://localhost:8000/health |
| API の一覧（例） | http://localhost:8000/api/articles?date=2026-10-28 |

画面経由の API（`/api`）は、次の URL で確かめます（起動の直後は 502 になることがあるので、数秒待って開き直す）。

| URL | 期待する表示 |
|---|---|
| http://localhost:5173/api/articles?date=2026-10-28 | 記事の JSON |

### パッケージを追加・更新したら（イメージの作り直し）

パッケージはイメージの中に入っているため、ソースを変えただけでは反映されません。追加・更新したあと（`git pull` で
他の人の追加を取り込んだときも）は、イメージを作り直します。作り直さないと、起動に失敗してコンテナが止まります
（例: `Cannot find package 'vitest'`）。起動しても、画面に `Failed to resolve import "..."` と出ることもあります。

```bash
docker compose up -d --build -V frontend   # npm install したとき
docker compose up -d --build backend       # uv add したとき
```

- frontend の `-V` は、古い `node_modules`（コンテナ用の別の領域に残っている）を捨てて、新しいイメージの中身を使うために必要です
- 画面が開けないときは、まず `docker compose ps -a` でコンテナが止まっていないか、`docker compose logs frontend` でエラーが出ていないかを確かめます

### 開発環境がクラウド上のマシン（SSH で接続）の場合

手元のブラウザの `localhost` は手元の PC を指すため、そのままでは画面が開けません。手元の PC のターミナルで、
SSH のポート転送を付けて接続します（接続している間だけ、手元の `localhost:5173` がクラウド上のマシンに繋がります）。

```bash
ssh -L 5173:localhost:5173 <ユーザー名>@<マシンのアドレス>   # 普段の ssh コマンドに -L を足す
```

VS Code の Remote-SSH で接続している場合は、「ポート」タブで 5173 を転送しても同じです。

### API の転送先

画面から API への通信（`/api`）は、Vite がローカルの API に転送します。

- データはローカルの DB に入っているものだけです。**今日の記事はありません**。画面で過去の日付に移動して確認します
- 今日の記事も見たい場合は、日次処理を手で実行します。**Claude の API の料金がかかります**（`.env` に `ANTHROPIC_API_KEY` が必要）

  ```bash
  docker compose run --rm backend python -m app.frameworks.daily_job
  ```

- 本番の API は、許可した人以外を拒否するため、ローカルの画面からは繋げません

### 使える人の制限

本番の API は、許可したメールアドレスの一覧（環境変数 `ALLOWED_EMAILS`。カンマ区切り）にある人だけが使えます。
一覧がなければ、`/health` 以外は全員が 403 で拒否されます。

ローカルにはログインの仕組みがないため、`docker-compose.yml` の `ACCESS_CONTROL: disabled` で照合しないようにしています。
拒否の動きを確かめるときは、`.env` に `ALLOWED_EMAILS=test@example.com` を足して起動し直し、ログインの代わりにヘッダーを付けて呼びます。

```bash
curl -i http://localhost:8000/api/articles                                                      # 403
curl -i -H "X-MS-CLIENT-PRINCIPAL-NAME: test@example.com" http://localhost:8000/api/articles   # 200
```

### スマホでの表示の確認

- 普段はブラウザの開発者ツールのスマホ表示（Chrome なら Ctrl+Shift+M）で確認します
- 実機で見る場合は、同じ Wi-Fi のスマホから `http://<PCのIPアドレス>:5173` を開きます。
  開発環境がクラウド上のマシンの場合は届かないため、実機の確認はデプロイ環境で行います

### テスト・チェック（コードを変えたら必ず実行）

```bash
# バックエンド
cd backend
uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run lint-imports && uv run pytest --cov

# フロントエンド
cd frontend
npm run lint && npm run build
```

- CI と同じ条件で確かめる場合: `docker build --target test backend` / `docker build --target test frontend`
- 本番のイメージ（画面を含む）を作る場合: `docker build --target production --build-context frontend=frontend backend`
- DB を扱うコードを変えたときの総合テストの実行方法は `docs/BACKEND_PLAN.md` の「総合テスト」を参照

---

## デプロイ環境での動作確認

| | 状況 | 確認の仕方 |
|---|---|---|
| バックエンド（API・毎朝の処理） | 公開済み（Azure Container Apps） | main にマージすると自動でデプロイされ、スモークテスト（`/health` の確認）が自動で走る。GitHub の Actions の画面で結果を見る |
| フロントエンド | API と同じイメージでデプロイ済み。**まだ誰も使えません**（403 で拒否） | ログインの対応が済んでから、家族だけが使える形で公開します（`docs/PROJECT_PLAN.md` の「限定公開の方針」） |

フロントエンドを公開した後の確認の仕方（予定）:

- **PR ごと**: 確認用の URL は作らないので、マージ前にローカルで画面を確認する
- **本番**: 画面を配信できることはデプロイの前に CI で、起動したことはデプロイ後に `/health` で自動で確認する。一覧の表示はログインが必要なため、本番の URL を開いて確認する
- **スマホの実機**: 本番の URL をスマホで開き、許可した人のアカウント（Microsoft Entra ID）でログインして確認する

公開するまでは、本番は `/health` 以外が拒否されるため、画面はローカルで確認します。
