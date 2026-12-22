provider "azurerm" {
  features {
    cognitive_account {
      # 完全削除（purge）はサブスクリプションの権限が必要で、dev-vm のマネージド ID では行えない。
      # 論理的な削除にとどめ、48時間後の自動の完全削除に任せる
      purge_soft_delete_on_destroy = false
    }
  }

  # 別のサブスクリプションへ誤って適用しないよう、明示的に指定する
  subscription_id = "d1ee2263-cec8-4f97-a7de-86f23ba74f2b"
}

provider "azapi" {
  subscription_id = "d1ee2263-cec8-4f97-a7de-86f23ba74f2b"
}
