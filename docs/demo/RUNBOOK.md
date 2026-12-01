# 代理更新デモ v1 の操作手順

PowerShellとNode.js 20以上を使用します。依存パッケージのインストールは不要です。

## 最初に表示する

リポジトリのルートで次を実行します。

```powershell
Set-Location -LiteralPath 'outputs/proxy-update-demo'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'ビルドに失敗しました' }
$releaseId = (Get-Content -LiteralPath '.demo\preview.txt' -Raw).Trim()
npm run publish -- $releaseId
npm start
```

反映済みサイトは [localhost:4174](http://localhost:4174/)。起動したターミナルで Ctrl+C を押すと停止します。ポートが使われている場合は、そのターミナルで `$env:PORT = '4180'` を設定して起動できます。

## リニューアル用ホーム試作（D2）を比較する

既存の協会素材を取り込んだPCで、リポジトリのルートから次を実行します。確認用サーバーが起動済みの場合はブラウザを再読み込みします。

```powershell
Set-Location -LiteralPath 'outputs/proxy-update-demo'
npm run build:design -- 2026-12-01
if ($LASTEXITCODE -ne 0) { throw 'ホーム試作のビルドに失敗しました' }
npm run preview
```

[ホーム試作](http://localhost:4175/) と、別ターミナルで `npm start` を実行して表示する [復元版](http://localhost:4174/) を比較できます。日付を省略するとビルド時の日本時間の日付を使います。試作は確認用の版を切り替えるため、復元版への反映操作は不要です。別PCで協会素材を取り込んでいない場合は、先に次の節の初回取り込みを行います。

## 下層ページのD3案を確認する

`outputs/proxy-update-demo` で実行します。確認サーバーがすでに起動している場合は、下層ページのルートを読み込むため一度停止してから `npm run preview` を実行します。

```powershell
npm run build:pages -- 2026-12-01
if ($LASTEXITCODE -ne 0) { throw '下層ページ案のビルドに失敗しました' }
npm run preview
```

[ホーム](http://localhost:4175/) から日程・結果・登録・協会紹介へ移動できます。展開前のホーム試作を見直す場合は `npm run build:design -- 2026-12-01` で確認用の版を切り替えます。D3案の確認範囲はlocalhostです。

## 実データ入りのVercel Previewをデプロイする

以下は従来のD2配信手順です。今回のD3案はローカルで確認します。

GitHubの公開リポジトリにはコードと文書があります。VercelのGit連携が取得できるのはGitで管理しているファイルです。協会の実データ・写真・PDF入りの画面は、素材を取り込んだPCでビルドして、生成した配信ファイルをVercelへ送ります。

1. PRをマージしてから、リポジトリのルートで以下を実行します。日付を省略すると、ビルド時の日本時間で直近の大会を選びます。

   ```powershell
   git switch main
   if ($LASTEXITCODE -ne 0) { throw 'mainへの切り替えに失敗しました' }
   git pull --ff-only
   if ($LASTEXITCODE -ne 0) { throw 'マージ済みの変更を取得できませんでした' }
   Set-Location -LiteralPath 'outputs/proxy-update-demo'
   npm run build:design
   if ($LASTEXITCODE -ne 0) { throw 'ホーム試作のビルドに失敗しました' }
   $vercelPreviewPath = npm run --silent prepare:vercel | Select-Object -Last 1
   if ($LASTEXITCODE -ne 0 -or -not $vercelPreviewPath) { throw '配信用ファイルの生成に失敗しました' }
   Set-Location -LiteralPath $vercelPreviewPath
   ```

   `prepare:vercel` は確認用の版から、静的なHTML、CSS、画像、PDF、Vercelのルーティング設定を `.demo/vercel-preview/` の新しいフォルダーに出力します。既に確認した版を指定するときは `npm run prepare:vercel -- <版ID>` を使えます。

2. Vercelの既存プロジェクト `amataku` で **Settings → Deployment Protection** を開き、PreviewがVercel Authenticationの対象になっていることを確認します。HobbyではStandard ProtectionでPreviewを保護できます。写真・選手名・申込資料を含むため、閲覧者の範囲は協会素材の利用条件に従います。[VercelのDeployment Protection](https://vercel.com/docs/deployment-protection)

3. 手順1で移動したフォルダーから既存の `amataku` にリンクし、認証付きPreviewにデプロイします。CLIのログイン済み環境ではログインコマンドを省略できます。リンク時のプロジェクト表示を確認してください。

   ```powershell
   npx --yes vercel@latest login
   npx --yes vercel@latest link --project amataku --scope yuto-suzuki-0915-dev
   if ($LASTEXITCODE -ne 0) { throw 'Vercelへのリンクに失敗しました' }
   npx --yes vercel@latest deploy --prebuilt --target=preview --scope yuto-suzuki-0915-dev
   ```

4. CLIが返した新しいPreview URLで、トップ、大会日程、大会結果、要項PDFを開きます。未認証のブラウザではVercelの認証画面に移動することも確認します。[Vercel CLIのデプロイ手順](https://vercel.com/docs/cli/deploy)

## 尼崎市卓球協会の元試作を表示する

初回だけ `npm run import:original` を実行します。同じワークスペースにある `尼崎市卓球協会_営業検討/outputs/site-prototype` から、表示部品、CSS、本文、画面が使う画像とPDFを `.demo/original-source/` に取り込みます。元試作が別の場所にある場合は、取り込み時に試作フォルダーの絶対パスを `$env:ORIGINAL_SITE_PATH` に設定します。このPCでは取り込み済みです。

```powershell
npm run build:original
if ($LASTEXITCODE -ne 0) { throw '元試作のビルドに失敗しました' }
$releaseId = (Get-Content -LiteralPath '.demo\preview.txt' -Raw).Trim()
npm run publish -- $releaseId
```

サーバーが停止している場合は `npm start` で起動します。[反映済みサイト](http://localhost:4174/) を再読み込みすると、取り込んだ素材を使った画面を確認できます。再生成にはデモ側の `.demo/original-source/` を使います。取り込んだ素材、生成物、ローカル更新データはGitの管理外です。

大会結果の索引や関連団体からはデモ内の掲載元案内に移動します。出典URLは文字で表示します。大会結果の収録範囲は結果表3部門34行と索引40件です。索引のみの項目には結果表の本文が未収録である旨を表示します。

既存大会の日付や会場を試しに変更する場合は、`.demo/original-updates.json` を作成します。`id` は `.demo/original-source/data/content.json` を確認し、`date` と `venue` は必要な項目だけ指定します。日付の変更は同じ年度内の単日開催に対応しています。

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

ZIPからの復元試験は、架空データ版を同じPC内の別フォルダーに復元して行いました。卓球協会の素材を引き継ぐ版を復元するには、`.demo/original-source/` を復元先にコピーするか、そこで初回取り込みを行います。日程や会場の変更を含めて復元する場合は `.demo/original-updates.json` もコピーします。別機器・外部保管先、定期バックアップ、外部配信先の復元は別途検証します。
