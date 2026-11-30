# 代理更新デモ v1 の操作手順

PowerShellとNode.js 20以上を使用します。依存パッケージのインストールは不要です。

## 最初に表示する

```powershell
Set-Location -LiteralPath 'C:\Users\suzuy\営業素材\Webサイト制作・維持管理事業\outputs\proxy-update-demo'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'ビルドに失敗しました' }
$releaseId = (Get-Content -LiteralPath '.demo\preview.txt' -Raw).Trim()
npm run publish -- $releaseId
npm start
```

反映済みサイトは [localhost:4174](http://localhost:4174/)。起動したターミナルで Ctrl+C を押すと停止します。ポートが使われている場合は、そのターミナルで `$env:PORT = '4180'` を設定して起動できます。

## 尼崎市卓球協会の元試作を表示する

同じワークスペースにある `尼崎市卓球協会_営業検討/outputs/site-prototype` の表示部品、CSS、本文、画像、PDFから生成します。別の場所に置いている場合は、その試作フォルダーの絶対パスを `$env:ORIGINAL_SITE_PATH` に設定します。

```powershell
npm run build:original
if ($LASTEXITCODE -ne 0) { throw '元試作のビルドに失敗しました' }
$releaseId = (Get-Content -LiteralPath '.demo\preview.txt' -Raw).Trim()
npm run publish -- $releaseId
```

反映済みサイトを再読み込みすると元試作の画面になります。サーバーが停止している場合は `npm start` で起動します。このモードの再生成には元試作のフォルダーが必要です。素材を含む生成物とローカル更新データは `.demo/` に保存されます。

既存大会の日付や会場を試しに変更する場合は、`.demo/original-updates.json` を作成します。`id` は元試作の `data/content.json` を確認し、`date` と `venue` は必要な項目だけ指定します。日付の変更は同じ年度内の単日開催に対応しています。

```json
[{ "id": "general-07", "date": "2026-12-13" }]
```

`npm run build:original` で確認用を生成し、確認後に版IDを指定して反映します。元の日程で再生成するには、更新ファイルを `[]` にします。初期版が保存されていれば、初期版IDを指定してすぐに表示を戻せます。


## 架空データで変更依頼を1件処理する

例として「冬季卓球大会を12月13日から12月20日に延期し、会場をサンプル中央体育館に変更する」という依頼を使います。

1. `data/events.json` で `id` が `winter-cup` の行を探し、`date` を `2026-12-20`、`venue` を `サンプル中央体育館` に変更します。大会を追加する場合は既存と異なる `id` を使います。日付は `YYYY-MM-DD`、時刻は `HH:MM` です。
2. 結果を登録する場合は `data/results.json` に `{ "eventId": "winter-cup", "division": "一般の部", "rows": [{ "rank": 1, "team": "サンプルチームC" }] }` を1件追加します。`eventId` は大会の `id` と対応します。
3. `npm run validate` で検査し、`npm run build` を実行します。ビルドが成功したら上記と同じ方法で `$releaseId` を控えます。検査やビルドが失敗したら、エラーを直してから再実行します。
4. 別のターミナルを同じフォルダーで開き、`npm run preview` を実行します。[確認用の日程](http://localhost:4175/events/#event-winter-cup) で開催日・会場を確認します。[反映済みの日程](http://localhost:4174/events/#event-winter-cup) にはこの時点で以前の内容が表示されます。
5. `git diff -- data/events.json data/results.json` で変更範囲を確認し、対象JSONをコミットします。手順3で控えた版IDを `npm run publish -- $releaseId` に渡し、反映済みサイトを再読み込みして確認します。

## 公開済みの版を戻す

- すぐに表示を戻すときは `npm run publish -- <前の版ID>` の `<前の版ID>` を、控えておいた16文字のIDに置き換えます。v1初期版のIDは `9fed86bb09dc4160` です。
- データも戻すときは、対象の更新コミットを `git revert` で取り消し、ビルド・確認・反映を再実行します。切り戻し用コミットを残すため、履歴を上書きする操作は不要です。

## ZIPから復元する

1. リポジトリのルートで `git archive --format=zip -o "$env:TEMP\proxy-update-demo.zip" HEAD outputs/proxy-update-demo` を実行します。対象はコミット済みのソース、データ、CSS、テストです。作業中の編集は事前に確定させます。
2. ZIPを別の場所に保管し、復元時は新しい空フォルダーに展開します。展開先の `outputs/proxy-update-demo` でビルドと反映を行います。
3. 元のサイトを稼働させたまま確認する場合は `$env:PORT = '4180'` を設定して `npm start` を実行します。日程・結果と反映した版IDを照合します。

今回の復元試験は同じPC内の別フォルダーで行いました。別機器・外部保管先、定期バックアップ、外部配信先の復元は別途検証します。
