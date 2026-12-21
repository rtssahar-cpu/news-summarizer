FROM python:3.12-slim AS base
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 UV_PROJECT_ENVIRONMENT=/usr/local
COPY --from=ghcr.io/astral-sh/uv:0.12.24 /uv /usr/local/bin/uv

COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev

FROM base AS dev-deps
RUN uv sync --locked

FROM dev-deps AS test
COPY . .
# どのチェックで失敗したかをビルドログで判別しやすいよう、RUN を分ける
RUN ruff check .
RUN ruff format --check .
RUN mypy
RUN lint-imports
RUN pytest --cov

# 画面のビルド。frontend/ は backend/ の外にあるため、名前付きのコンテキストで受け取る
# （docker build --build-context frontend=frontend）。production をビルドするときだけ必要になる
FROM node:24-alpine AS frontend-build
WORKDIR /app
COPY --from=frontend package.json package-lock.json ./
RUN npm ci
COPY --from=frontend . .
# Frontend CI とは別のワークフローのため、テストに失敗した画面がデプロイされないようここでも実行する
RUN npm test
RUN npm run build

FROM base AS production
COPY . .
COPY --from=frontend-build /app/dist /srv/frontend
ENV FRONTEND_DIRECTORY=/srv/frontend
# デプロイ時にコミット SHA を渡し、/health の version で稼働中のバージョンを確認できるようにする
ARG APP_VERSION=unknown
ENV APP_VERSION=$APP_VERSION
CMD ["uvicorn", "app.frameworks.asgi:app", "--host", "0.0.0.0", "--port", "8000"]
