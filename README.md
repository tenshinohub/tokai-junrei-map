# 聖地巡りマップ（ローカル試作）

WordPress本番サイトには変更を加えず、Google My MapsのKMLからGeoJSONを作り、Leafletで表示するための作業用プロジェクトです。

## フォルダー構成

```text
source/東海オンエア聖地.kml  元のエクスポート。加工せず保管
tools/convert-kml.ps1          KMLをGeoJSONへ変換するスクリプト
data/spots.geojson             地図で読み込む公開用データ
map/index.html                 ブラウザー確認用ページ
map/map.css                    ページと地図の見た目
map/map.js                     Leafletの初期化と安全なポップアップ
```

## Git管理

`.gitignore`はOSやエディターが作る一時ファイルだけを除外します。元データのKMLと地図表示に必要な`data/spots.geojson`は除外されないため、Gitで管理できます。公開リポジトリにする場合は、KMLとGeoJSONに公開してよい情報だけが含まれていることを確認してください。

このフォルダーはまだGitリポジトリではありません。Gitで管理を始める場合は、プロジェクトのルートで次を実行してください。

```powershell
git init
git status --short
```

## GeoJSONの再生成

KMLを`source/`に置いてから、プロジェクトのルートでPowerShellを実行します。

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\convert-kml.ps1
```

変換スクリプトは地点名・座標を検証し、説明文からテキスト、HTTPSのリンク、HTTPS画像URLを分けます。説明文をHTMLとしてGeoJSONへ出力することはありません。元KMLはバックアップとして残してください。

## ローカルで表示

1. VS Codeでこのプロジェクトのフォルダーを開きます。
2. VS Codeの拡張機能から「Live Server」をインストールします。
3. `map/index.html`を右クリックし、「Open with Live Server」を選びます。

`fetch()`でGeoJSONを読むため、HTMLファイルを直接開く`file://`ではなく、HTTP経由で表示してください。Pythonが使える環境なら、プロジェクトルートで次のコマンドを実行し、ブラウザーで`http://localhost:8000/map/`を開く方法もあります。

```powershell
python -m http.server 8000
```

## 安全性と外部サービス

- ポップアップの名前と説明はDOMの`textContent`で出力します。KML由来のHTMLを`innerHTML`へ渡しません。
- 外部リンクと画像はHTTPS URLだけに制限し、リンクは新しいタブで開きます。
- 各スポットには座標から作るGoogleマップへのリンクを表示します。スマートフォンでは端末に応じてAndroidの地図アプリ、またはAppleマップを開くリンクも表示します。
- X/Twitterの投稿URLはホスト名と投稿IDを検証し、ポップアップを開いたときにX公式の`widgets.js`で埋め込みます。投稿本文・画像をこちらでスクレイピングしたり、独自HTMLとして描画したりしません。初回読み込み中の表示は最低350ms表示します。読み込み済みの投稿を開き直すときは、再取得しないためローディング表示を出しません。投稿が非公開・削除済み・埋め込み不可の場合やX側の読み込みが失敗した場合は、投稿へのリンクを表示します。
- X投稿の表示枠は読み込み前から高さを確保し、投稿の読み込み後も地図アプリのリンク位置がずれないようにしています。長い投稿は枠内でスクロールできます。スマートフォンでは地点を画面中央付近に移動し、ポップアップの自動パンによる閉じ込みを避けます。
- 現在地は「現在地を表示」ボタンを押したときだけ取得します。ブラウザーの許可が必要で、位置情報APIを使うにはHTTPSが必要です。`http://192.168.x.x`のLANプレビューでは利用できません。
- OpenStreetMap標準タイルを使用しています。地図上の著作権表示を消さず、[タイル利用ポリシー](https://operations.osmfoundation.org/policies/tiles/)を確認してください。標準タイルは無制限の商用配信や大量ダウンロードを保証しません。
- Leaflet、MarkerCluster、Xの埋め込みスクリプトは外部サービスから読み込みます。WordPressへ設置するときは、テーマやプラグインのCSP・スクリプト制限も確認してください。

## WordPressへの設置について

この試作では本番サイトへ接続・変更していません。WordPressの投稿本文にスクリプトを直接貼ると、権限やセキュリティ設定により削除・無効化される場合があります。

公開時の基本方針は次のとおりです。

1. カスタムHTMLブロックには、`index.html`の`<main class="map-page">...</main>`部分を入れます。`#map`だけでなく、検索欄・全地点ボタン・`#map-status`も`map.js`が使用します。
2. `map.css`と、Leaflet・MarkerCluster・`map.js`の順にCSS/JavaScriptを読み込みます。投稿本文にスクリプトを直書きせず、子テーマまたはサイト専用プラグインから読み込む方法が安全です。
3. `spots.geojson`は公開するデータだけにし、Webから取得できる場所へ配置します。WordPressページ上では`map.js`の`fetch("../data/spots.geojson")`を、実際に配置したGeoJSONのURLへ変更してください。
4. スマートフォン表示、画像URLの公開可否、OSMタイル利用条件を確認してから公開します。

WordPressのテーマ構成やスクリプト制限により手順が変わるため、実際の設置先を確認するまでは本番ページを編集しないでください。
