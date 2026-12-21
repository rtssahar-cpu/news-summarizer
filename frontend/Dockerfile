FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS dev
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM deps AS test
COPY . .
RUN npm run lint && npm test && npm run build

# 本番の画面は backend/Dockerfile の production ステージでビルドし、APIと同じイメージから配信する
