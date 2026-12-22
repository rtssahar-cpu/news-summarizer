# シークレットの値はコードに書かず、TF_VAR_* の環境変数で渡す（~/.config/news-summarizer/terraform.env。
# 作成は scripts/create-terraform-env.sh）。sensitive は画面表示を隠すだけで、state には平文で入る

variable "database_url" {
  description = "Neon の接続文字列（App・Job の DATABASE_URL）"
  type        = string
  sensitive   = true
}

variable "anthropic_api_key" {
  description = "Claude API のキー（Job の ANTHROPIC_API_KEY）"
  type        = string
  sensitive   = true
}

variable "entra_client_secret" {
  description = "ログイン用に Entra ID へ登録したアプリのクライアントシークレット"
  type        = string
  sensitive   = true

  validation {
    condition     = trimspace(var.entra_client_secret) != ""
    error_message = "entra_client_secret が空です。"
  }
}

variable "allowed_emails" {
  description = "アプリを使ってよい人のメールアドレス（カンマ区切り。App の ALLOWED_EMAILS）"
  type        = string
  sensitive   = true

  validation {
    condition     = trimspace(var.allowed_emails) != ""
    error_message = "allowed_emails が空です。"
  }
}
