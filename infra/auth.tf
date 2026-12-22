# Container App の組み込みの認証機能。画面・API のどちらも、Microsoft Entra ID でログインしないと使えないようにする
# 方針は docs/PROJECT_PLAN.md の「限定公開の方針」参照

locals {
  # どちらもログイン画面の URL に出る値で、シークレットではない
  entra_tenant_id = "c4ec7810-a4d5-417e-8563-c51ae7f9994c"
  entra_client_id = "f1fb43e8-2016-41f1-8149-62ed2b0ccc2d"
}

resource "azapi_resource" "backend_auth" {
  type = "Microsoft.App/containerApps/authConfigs@2025-01-01"
  # 認証の設定は App ごとに1つで、名前は current に決まっている
  name      = "current"
  parent_id = azurerm_container_app.backend.id

  body = {
    properties = {
      platform = {
        enabled = true
      }

      globalValidation = {
        unauthenticatedClientAction = "RedirectToLoginPage"
        redirectToProvider          = "azureactivedirectory"
        # deploy-backend.yml のデプロイ後の確認が、ログインなしで呼ぶ
        excludedPaths = ["/health"]
      }

      identityProviders = {
        azureActiveDirectory = {
          enabled = true
          registration = {
            # 自分のテナントに固定し、他のテナントのログインを受け付けない
            openIdIssuer            = "https://login.microsoftonline.com/${local.entra_tenant_id}/v2.0"
            clientId                = local.entra_client_id
            clientSecretSettingName = "entra-client-secret"
          }
        }
      }
    }
  }

  # 消えると、ヘッダーを偽って誰でも入れるようになるため、誤って削除しないようにする
  lifecycle {
    prevent_destroy = true
  }
}
