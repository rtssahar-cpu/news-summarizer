# インフラ 実装計画・運用ルール

news-summarizerのAzureリソースをTerraformで管理するためのルールと、作業の進捗をまとめたもの。
`infra/` に触れる前、またはAzureのリソースを追加・変更する前には必ず目を通すこと。
アプリ側の要件（Jobの実行時刻など）は `docs/BACKEND_PLAN.md` を参照する。

## 方針

2026-10-29にユーザーと合意した方針。

- **インフラはTerraformで管理する（IaC）:** 今後リソースを追加する場合も、なるべくTerraformで書く。
  Portalや `az` での手動作成は、下記のstate用ストレージアカウントのように、Terraformで作れないものに限る
- **既存のリソース（リソースグループ・Container Apps環境・Container App等）も管理する:** いずれも手動で作成済みのため、
  Terraform 1.5以降の `import` ブロックで取り込む

## 実装のルール

- コードは `infra/` に置く
- Terraformのバージョンは `required_version`、providerのバージョンは `.terraform.lock.hcl` で固定する（lockファイルはコミットする）
- App・Jobのイメージは `deploy-backend.yml` が更新するため、`lifecycle { ignore_changes }` でTerraformの管理から外す
  （外さないと、`plan` のたびにイメージを古いタグへ戻そうとする）
- シークレットの値はコードや `*.tfvars` に書かず、コミットしない。sensitiveな変数（`variables.tf`）にして、値は
  `TF_VAR_*` の環境変数で渡す（2026-11-08にユーザーと合意）
  - 値はdev-vmのリポジトリ外のファイル `~/.config/news-summarizer/terraform.env`（権限600）に置き、`plan`・`apply` の前に
    `source` で読み込む。作成は `infra/scripts/create-terraform-env.sh`（`database_url` は既存のAppのシークレットから取得し、
    それ以外は入力させる。値は画面に表示しない）
  - Container Appsのシークレットは App・Job ごとに登録する必要がある（共有できない）が、コード上は同じ変数を参照する
  - `plan`・`apply` で変数の値の入力を求められた場合は、`source` が効いていない（Terraformは値のない変数を対話形式で
    聞いてくる）。手入力すると打ち間違いでシークレットが書き換わるおそれがあるため、Ctrl+Cで中断して `source` し直す
- **構成図（`docs/architecture.drawio`）も合わせて更新する:** リソースの追加・削除や、通信経路・認証方法などネットワーク構成に
  関わる変更をする場合は、同じPRで構成図も更新する（2026-11-18にユーザーと合意）
  - 破線は「予定・未作成」、実線は「稼働中」を表す。予定のリソースを作成したら実線に変える

## 運用のルール

- **stateはAzure Storageに置く:** stateにはシークレットの値が平文で含まれるため、ローカルやリポジトリには置かない。
  state用のストレージアカウントはTerraform自身では作れないため、手動（Portalまたは `az`）で作成する
- **`terraform apply` はユーザーの確認後に、ユーザーのPCから手動で実行する。** CIからの実行は現時点では行わない
- **importや変更の前に `terraform plan` で差分を確認する:** importの際は、差分が0件になるまでコードを合わせてからapplyする
  （既存の設定を意図せず変えないため）
- **dev-vmでは、VMのマネージドID（システム割り当て）で認証する:** ユーザーのアカウントでの `az login` は、デバイスコード方式が
  Entra IDの「セキュリティの既定値群」にブロックされる（`AADSTS530035`）。代わりに `az login --identity` でログインし、
  Terraformは環境変数 `ARM_USE_MSI=true` を設定して実行する（認証方法はコードに書かない）
  - 権限は `news-summarizer-rg` の共同作成者のみ（2026-11-03にサブスクリプション全体から絞った）。dev-vm上のどのプロセスも
    この権限を使えるため、広げる場合は必要な範囲に限る。ロールの割り当て（`azurerm_role_assignment`）は作成できない
  - サブスクリプションIDは、別のサブスクリプションへ誤って適用しないよう `versions.tf`（backend）と `providers.tf` に明示している

## 進捗（ACA Jobsのデプロイ。`docs/BACKEND_PLAN.md` のステップ5-10）

1. ✅ Terraformの導入（HashiCorpの公式aptリポジトリ。v1.17.1）・ログイン（マネージドID。上記「運用のルール」参照）
2. ✅ state用のストレージアカウントの作成（2026-11-03、ユーザーがPortalで作成）
   - ストレージアカウント `stnewssumtfstate`（リソースグループ `news-summarizer-rg`）・コンテナ `tfstate`（プライベート）
   - Standard・LRS・BLOBの匿名アクセスはオフ・最小TLS 1.2・BLOBのバージョン管理はオン・論理的な削除は7日
   - ストレージアカウントキーのアクセスはオン（Entra ID認証に切り替える場合は、自分に「ストレージ BLOB データ共同作成者」が必要）
3. ✅ `infra/` の土台（`versions.tf`・`providers.tf`・`.gitignore`・`.terraform.lock.hcl`。azurerm 5.12.0。`chore/terraform-setup`）
   - 確認手順: `cd infra && ARM_USE_MSI=true terraform init && terraform fmt -check && terraform validate && terraform plan`
4. ✅ 既存リソースのimport（`plan` の差分0件を確認してからapply）。対象は `news-summarizer-rg`・Log Analytics
   `news-summarizer-env-logs`・Container Apps環境 `news-summarizer-env`・Container App `news-summarizer-backend`
   - ✅ リソースグループ・Log Analytics・環境（2026-11-17にapply済み）
   - ✅ Container App（2026-11-17にapply済み）
   - コードは `plan -generate-config-out` で生成し、既定値と同じ項目を省いて整理した（生成されるコードにシークレットの値は
     含まれない）。`import` ブロック（`imports.tf`）はapply後も残してよい（取り込み済みなら何もしない）
5. ✅ Jobの追加（`job.tf` の `news-summarizer-daily-job`。2026-11-18にapply済み）
   - CPU・メモリはAppと同じ0.5・1Gi。タイムアウトは30分（通常は数分、40記事を順番に処理しても十数分のため）
   - `ANTHROPIC_API_KEY` は sensitive な変数 `anthropic_api_key` で渡す（`terraform.env` に作成済み）
6. ✅ `deploy-backend.yml` に `az containerapp job update --image` を追加（2026-11-18。`chore/deploy-job-image`）
   - Appのスモークテスト成功後に実行する（壊れたイメージで定期実行されないようにするため）
   - OIDCのサービスプリンシパルは `news-summarizer-rg` 以上のスコープでロールを持つため、ロールの追加は不要だった
     （Appだけに限ったロールの割り当ては無かった）。マージ後のデプロイでJobのイメージが更新されることを確認した
7. ✅ 本番での初回の手動実行（2026-11-18。`az containerapp job start`）
   - 成功（所要約3分）。8ソースで各5件、計40件をNeonに保存した（`analysis_failed` は0件）
   - ログはLog Analyticsの `ContainerAppConsoleLogs_CL`（`ContainerJobName_s == 'news-summarizer-daily-job'`）で見られる。
     ただし今回は一部の行（ソースごとの処理結果の一部）が届いていなかったため、件数はNeonで確認した

## 進捗（翻訳の比較。`docs/BACKEND_PLAN.md` の多言語対応 8-1）

AIと翻訳ツールの質を比べるため、Azure Translatorを使えるようにする（2026-12-19にユーザーと合意）。

1. ✅ `infra/` にAzure Translatorのリソースを追加する（2026-12-19。`translator.tf` の `news-summarizer-translator`。
   `plan` は追加1件のみで、既存リソースの変更・削除なし）
   - 無料枠（F0。月200万文字まで）を使い、`news-summarizer-rg` に置く。有料の価格レベルにはしない
   - リソースプロバイダー `Microsoft.CognitiveServices` は登録済み、東日本リージョンでF0を選べることを確認した
   - キーはTerraformの出力（output）にしない（stateには他のシークレットと同じく平文で入る）
2. ✅ `terraform apply`（2026-12-19にユーザーが実行。apply後の `plan` は差分0件）
3. ✅ キーの配置と動作確認（2026-12-19。短い文を1つ、英語とヘブライ語に翻訳できた）
4. ✅ リソースの削除（翻訳にはSonnet 5.5を使い、Azure Translatorは採らないと決めたため。`docs/BACKEND_PLAN.md` の 8-3 参照）
   - ✅ `translator.tf`・キーを保存するスクリプト・構成図の記載を削除（2026-12-20。`plan` は削除1件のみ）
   - ✅ `terraform apply`（2026-12-20にユーザーが実行。apply後の `plan` は差分0件）。dev-vmのキーのファイル（`translator.env`）も削除した
   - 削除したリソースは48時間は論理的な削除の状態で残り、その後に自動で完全に削除される。すぐに完全削除（purge）するには
     サブスクリプションの権限が必要で、dev-vmのマネージドIDでは行えないため、`providers.tf` でpurgeしない設定にした

## 進捗（限定公開。`docs/PROJECT_PLAN.md` のE-4・E-6）

方針と全体の順番は `docs/PROJECT_PLAN.md` の「限定公開の方針」参照（2026-12-21にユーザーと合意）。

1. ✅ Container Appの組み込みの認証機能を有効にする（E-4）
   - ✅ コード（2026-12-22。`auth.tf`。`plan` は認証の設定の追加1件とAppの変更1件で、削除なし）
     - IDプロバイダーはMicrosoft Entra ID。発行者（issuer）は自分のテナントのURLに固定し、他のテナントのログインを受け付けない
     - 未ログインはEntra IDのログイン画面へ転送する。`/health` だけは対象から外す（`excludedPaths`。外さないと、デプロイ後の確認が失敗する）
     - `azurerm` には認証のリソースがないため、`azapi` で書く（2026-12-22にユーザーと合意）。`azurerm` でARMテンプレートを流し込む案は、
       Portalで認証を無効にされても `plan` で気づきにくいため採らなかった。`azapi` は `azurerm` にないものだけに使う
     - アプリのクライアントIDとテナントIDは、ログイン画面のURLにも出る値のため、コードに直接書く（2026-12-22にユーザーと合意）
     - 許可するメールアドレスの一覧は、Appのシークレット `allowed-emails` に入れ、環境変数 `ALLOWED_EMAILS` から参照する。
       **環境変数に直接書かない**（`deploy-backend.yml` の `az containerapp update` が環境変数の値を出力し、公開リポジトリの
       Actionsのログに載るため。シークレットは名前しか出ない）。`ACCESS_CONTROL` は設定しない（ローカル専用）
   - ✅ `terraform apply`（2026-12-22にユーザーが、下記の「初回の適用」の順番で実行。apply後の `plan` は差分0件）
     - ログインには「アプリの登録」の「認証」で「IDトークン」を有効にしておく必要がある（`code id_token` の方式を使うため）
2. ⬜ Container Appに `ANTHROPIC_API_KEY` を渡す（E-6。Jobと同じ変数 `anthropic_api_key` を使う）

### 初回の適用

Appの更新（一覧の設定）は認証機能の作成より先に行われるため、1回で適用すると、その間だけヘッダーを偽って入れる。
そこで、一覧を空（`,` だけ。全員を拒否する）にして認証機能を先に有効にし、確認してから一覧を設定する。

1. `~/.config/news-summarizer/terraform.env` に `export TF_VAR_allowed_emails='<カンマ区切りの一覧>'` を足す
2. 一覧を空にして適用する（追加1件・変更1件・削除0件を確認してから `yes`）

   ```bash
   cd infra && source ~/.config/news-summarizer/terraform.env && export ARM_USE_MSI=true
   TF_VAR_allowed_emails=, terraform apply
   ```

3. 認証機能が効いていることを確認する。`/` と `/api/articles` は、ヘッダーを偽ってもログイン画面への転送（302）か401になり、`/health` は200になる。
   **403や200なら認証機能が効いていないため、次へ進まない**（403はアプリまで届いている）

   ```bash
   url=https://news-summarizer-backend.politebush-b6833320.japaneast.azurecontainerapps.io
   for path in / /api/articles /health; do
     curl -s -o /dev/null -w "$path %{http_code}\n" -H 'X-MS-CLIENT-PRINCIPAL-NAME: test@example.com' "$url$path"
   done
   ```

4. 本来の一覧で `terraform apply` し（Appの変更1件だけ）、下記のコマンドで再起動する

## 限定公開の運用

**シークレットの値だけを変えても、動いているアプリには反映されない。** 一覧やクライアントシークレットを変えたら、
`terraform apply` の後に必ず再起動する（人を外したときは、再起動するまでその人が使えてしまう）。

```bash
az containerapp revision restart -g news-summarizer-rg -n news-summarizer-backend \
  --revision "$(az containerapp show -g news-summarizer-rg -n news-summarizer-backend --query properties.latestRevisionName -o tsv)"
```

### 使う人の追加・削除

1. Entra IDの管理画面の「ユーザー」で、メールアドレスを外部ユーザー（ゲスト）として招待する
2. 「エンタープライズ アプリケーション」でこのアプリを開き、「ユーザーとグループ」でその人を割り当てる
3. `terraform.env` の `TF_VAR_allowed_emails` にメールアドレスを足し、`source` し直して `terraform apply` し、再起動する

外すときは、割り当てと一覧の両方から消し、同じように適用・再起動する。

### クライアントシークレットの更新

有効期限が切れると、全員がログインできなくなる。期限は、Entra IDの「アプリの登録」の「証明書とシークレット」で確認できる。

1. 同じ画面で新しいシークレットを作る（古いものはまだ消さない）
2. `terraform.env` の `TF_VAR_entra_client_secret` を新しい「値」に書き換え、`source` し直して `terraform apply` し、再起動する
3. ログインできることを確認してから、古いシークレットを削除する
