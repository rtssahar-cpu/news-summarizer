# 翻訳の質の比較に使う Azure Translator（docs/BACKEND_PLAN.md の多言語対応 8-1・8-2）
# キーは出力（output）にせず、az で取得してリポジトリの外に置く
resource "azurerm_cognitive_account" "translator" {
  name                = "news-summarizer-translator"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  kind                = "TextTranslation"
  # 無料枠（月200万文字まで）。超えても課金されず、エラーになるだけ。有料の価格レベルにはしない
  sku_name = "F0"
}
