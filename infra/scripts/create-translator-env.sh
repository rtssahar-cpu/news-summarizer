#!/usr/bin/env bash
# Azure Translator のキーを、リポジトリの外に権限 600 で保存する（値は画面に表示しない）
# 使い方: az login --identity の後に bash infra/scripts/create-translator-env.sh
set -euo pipefail
umask 077

env_file="$HOME/.config/news-summarizer/translator.env"
if [ -e "$env_file" ]; then
  echo "すでに存在するため、上書きせずに終了します: $env_file" >&2
  exit 1
fi

translator_key=$(az cognitiveservices account keys list \
  --resource-group news-summarizer-rg \
  --name news-summarizer-translator \
  --query key1 -o tsv)
if [ -z "$translator_key" ]; then
  echo "Azure Translator のキーを取得できませんでした" >&2
  exit 1
fi

mkdir -p "$(dirname "$env_file")"
{
  printf 'export AZURE_TRANSLATOR_KEY=%q\n' "$translator_key"
  # リージョンを指定して作成したリソースのため、API の呼び出しにリージョンの指定が必要
  printf 'export AZURE_TRANSLATOR_REGION=%q\n' "japaneast"
  printf 'export AZURE_TRANSLATOR_ENDPOINT=%q\n' "https://api.cognitive.microsofttranslator.com"
} > "$env_file"

echo "作成しました: $env_file"
ls -l "$env_file"
