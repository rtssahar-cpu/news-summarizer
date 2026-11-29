# フロントエンド 実装計画・アーキテクチャ

news-summarizerフロントエンドのアーキテクチャルール・静的解析のルールセット・進捗状況をまとめたもの。
フロントエンドのコードに取り組む前には必ず目を通すこと。全体のロードマップは `docs/PROJECT_PLAN.md` を参照。

## 構成

- `frontend/`: React 19 + Vite + TypeScript 7（npm で依存管理、Biome で lint・フォーマット）
- ローカル開発は `docker compose up`（db / backend / frontend）。まずはローカルだけで動かし、Viteのproxyでローカルの
  バックエンドへ転送する（CORSなし）。Azure Static Web Appsへの公開は認証（E）とCORS（C）の後（`docs/PROJECT_PLAN.md` 参照）

## レイヤー構成（2026-11-29にユーザーと合意。Biome で CI が強制する予定）

- 層の名前はバックエンドに揃える: `src/frameworks` → `src/interface_adapters` → `src/use_cases` → `src/entities` の一方向のみ import 可
- `entities` / `use_cases` から `react` の import は禁止。`fetch`・`localStorage`・`window`・`document` も使わない
  （API 呼び出しなどの I/O はインターフェースとして定義し、外側の層の実装を注入する）
- 組み立て（DI）は `src/main.tsx` で行い、`main.tsx` だけはすべての層を import できる
- 未決定: React のコンポーネント・hooks をどの層に置くか（`interface_adapters` で `react` を許すかどうか）

## 完了の条件（コードを変更したら必ず実行し、すべて通すこと）

```bash
cd frontend
npm run lint && npm run build   # build に tsc -b の型チェックを含む
```

- CI と同じ条件で確認する場合: `docker build --target test frontend`
- F-2 の完了後は `npm run lint` が `biome ci --error-on-warnings` になる予定
- `biome-ignore` での回避は最終手段とし、理由を書く（Biome は理由の記述を必須にしている）

## 静的解析のルールセット（F-2。2026-11-29にユーザーと合意）

AIがコードを書き、人間がレビューする前提で、脆弱性とスパゲッティコードを防ぐ。

- 考え方: 警告ではなくエラーにする（AIはCIが落ちれば直すが、警告は残しがち）。`any`・`!`・抑制コメントなどの逃げ道を塞ぎ、
  使った箇所だけをレビューで見る。関数の大きさに上限を設け、レビューできる大きさにする。層の境界は機械で守る
- `biome ci --error-on-warnings` にする（`recommended` の `noExplicitAny`・`noNonNullAssertion`・`useConst` などは warn のため）
- `recommended` に加えて全ファイルに足すルール:
  - `noFloatingPromises`・`noMisusedPromises`（nursery）: `await` のし忘れを検出。型情報を使うがESLintなしで動く。
    `onClick={handleAsync}` への誤検知は2.6.8では再現しなかった。名前が変わっても設定エラーでCIが落ちるだけ
  - `noExcessiveCognitiveComplexity`（15）、`noExcessiveLinesPerFunction`（50行、`skipBlankLines`）
  - `noNestedTernary`、`noParameterAssign`（イミュータブルの方針）、`noBarrelFile`・`noReExportAll`（依存の向きを追えるようにする）
- `overrides` で変えるルール:
  - `*.tsx`: `noExcessiveLinesPerFunction` を80行に緩める（JSXはマークアップだけで長くなるため）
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

1. ⬜ `biome.json` の `$schema` をインストール済みの2.6.8に揃え、`biome format --write` で既存のファイルを整形
   （2026-11-29時点で9ファイルがフォーマット違反）
2. ⬜ `npm run lint` を `biome ci --error-on-warnings` に切り替え
3. ⬜ 全ファイル向けのルールを追加
4. ⬜ 層ごとのルール（`overrides`）を追加（層のディレクトリを作るときに、上記の未決定事項を決める）
5. ⬜ tsconfig に `noUncheckedIndexedAccess` を追加
