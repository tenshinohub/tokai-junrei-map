# 聖地巡りマップ（ローカル試作）

WordPress本番サイトには変更を加えず、Google My MapsのKMLからGeoJSONを作り、Leafletで表示するための作業用プロジェクトです。

## フォルダー構成

```text
source/                         元のKMLとバックアップ
tools/convert-kml.ps1           KMLからGeoJSONを再生成
tools/prepare-deploy.ps1        サーバー用ファイルをdist/へまとめる
tools/prepare-deploy.sh         Linux用のデプロイスクリプト
tools/serve-preview.py          LAN内で地図だけを確認するサーバー
map/index.html                  ブラウザー確認用ページ
map/map.css                     ページと地図の見た目
map/map.js                      Leafletの初期化と安全なポップアップ
map/data/spots.geojson          地図で読み込む公開用データ
dist/map/                       生成物。map/一式を含むアップロード用
```

## Git管理

`.gitignore`はOSやエディターの一時ファイル、`source/old/`のバックアップ、生成物の`dist/`を除外します。元データのKMLと地図表示に必要な`map/data/spots.geojson`は除外されないため、Gitで管理できます。公開リポジトリにする場合は、KMLとGeoJSONに公開してよい情報だけが含まれていることを確認してください。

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

`map/data/spots.geojson`の各地点には、一覧表示用の`properties.location`（国・地方・都道府県）も含まれます。KMLを再変換すると、座標が一致する既存地点の分類は引き継がれます。新規地点や座標を変更した地点は「分類未設定」に入るため、GeoJSONに分類を追加してください。例えば岡崎市内の地点なら、次のように設定します。

```json
"location": {
  "country": "日本",
  "region": "東海",
  "prefecture": "愛知県",
  "municipality": "岡崎市"
}
```

日本の地点は北海道・東北・関東・甲信越・北陸・東海・近畿・中国・四国・九州沖縄の地方別に表示し、海外の地点は国別に表示します。岡崎市内の地点は`municipality`を設定し、地方と同じ階層に分けて表示します。分類データはローカルで座標と行政界を照合して作成し、ページ表示時に外部ジオコーディングサービスへ問い合わせません。行政界ポリゴン上にない海岸・島の地点は最寄りの分類になる場合があるため、必要に応じて`location`を修正してください。

## ローカルで表示

1. VS Codeでこのプロジェクトのフォルダーを開きます。
2. VS Codeの拡張機能から「Live Server」をインストールします。
3. `map/index.html`を右クリックし、「Open with Live Server」を選びます。

`fetch()`でGeoJSONを読むため、HTMLファイルを直接開く`file://`ではなく、HTTP経由で表示してください。Pythonが使える環境なら、プロジェクトルートで次のコマンドを実行し、ブラウザーで`http://localhost:8000/map/`を開く方法もあります。

```powershell
python -m http.server 8000
```

スマートフォンなど同じネットワーク上の端末から確認する場合は、地図フォルダーだけを配信するサーバーを起動します。

```powershell
py -3 .\tools\serve-preview.py
```

ブラウザーでは`http://localhost:8765/map/`を開きます。スマートフォンでは`localhost`をPCのローカルIPアドレスに置き換えてください。このプレビューサーバーは`map/`以外のKMLや開発用ツールを配信しません。終了するときは起動したターミナルで`Ctrl+C`を押します。

## サーバーへの展開

プロジェクトのルートで次を実行すると、公開に必要な`map/`一式が`dist/map/`にコピーされます。元のKMLや変換ツールは含まれません。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\prepare-deploy.ps1
```

Linuxではプロジェクトのルートで次を実行します。同じく`dist/map/`を生成します。

```bash
bash ./tools/prepare-deploy.sh
```

サーバーには`dist/map/`をアップロードします。地図本体と`data/`を一緒に配置できるため、別々のフォルダーとして管理する必要はありません。フォルダー構成を保つと、`map.js`から`./data/spots.geojson`を読み込めます。

```text
公開フォルダー/
├─ map/
│  ├─ index.html
│  ├─ map.css
│  ├─ map.js
│  └─ data/
│     └─ spots.geojson
```

公開後の地図URLは`https://サイトのドメイン/配置先/map/`になります。地図やスポットデータを更新したら、このスクリプトを再実行し、新しい`dist/map/`をアップロードしてください。`dist/`内は生成物として扱い、直接編集しないでください。

## 安全性と外部サービス

- ポップアップの名前と説明はDOMの`textContent`で出力します。KML由来のHTMLを`innerHTML`へ渡しません。
- 外部リンクと画像はHTTPS URLだけに制限し、リンクは新しいタブで開きます。
- 各スポットには座標から作るGoogleマップへのリンクを表示します。スマートフォンでは端末に応じてAndroidの地図アプリ、またはAppleマップを開くリンクも表示します。
- X/Twitterの投稿URLはホスト名と投稿IDを検証し、ポップアップを開いたときにX公式の`widgets.js`で埋め込みます。投稿本文・画像をこちらでスクレイピングしたり、独自HTMLとして描画したりしません。初回読み込み中の表示は最低350ms表示します。読み込み済みの投稿を開き直すときは、再取得しないためローディング表示を出しません。投稿が非公開・削除済み・埋め込み不可の場合やX側の読み込みが失敗した場合は、投稿へのリンクを表示します。
- 複数のX投稿は投稿ごとの内部スクロールを使わず、スポット詳細パネルの本文全体でスクロールします。
- 地図パネルの「地域別一覧」から、地方・都道府県または国ごとの地点名を確認できます。地域を開くだけでは地図は移動せず、スポット名を押すと地図がその地点へ移動し、詳細を表示します。
- 現在地は「現在地を表示」ボタンを押したときだけ取得します。ブラウザーの許可が必要で、位置情報APIを使うにはHTTPSが必要です。`http://192.168.x.x`のLANプレビューでは利用できません。
- OpenStreetMap標準タイルを使用しています。地図上の著作権表示を消さず、[タイル利用ポリシー](https://operations.osmfoundation.org/policies/tiles/)を確認してください。標準タイルは無制限の商用配信や大量ダウンロードを保証しません。
- Leaflet、MarkerCluster、Xの埋め込みスクリプトは外部サービスから読み込みます。WordPressへ設置するときは、テーマやプラグインのCSP・スクリプト制限も確認してください。

地域分類の境界データ出典：日本の都道府県境界は[hfu/gmjpn21pref](https://github.com/hfu/gmjpn21pref)（Global Map Japan由来）、岡崎市境界は[geolonia/japanese-admins](https://github.com/geolonia/japanese-admins)（国土交通省「国土数値情報（行政区域データ）」、CC BY 4.0）、海外の国境は[Natural Earth](https://www.naturalearthdata.com/)のAdmin 0データを使用しました。

## WordPressへの設置について

この試作では本番サイトへ接続・変更していません。WordPressの投稿本文にスクリプトを直接貼ると、権限やセキュリティ設定により削除・無効化される場合があります。

公開時の基本方針は次のとおりです。

1. カスタムHTMLブロックには、`index.html`の`<main class="map-page">...</main>`部分を入れます。`#map`だけでなく、検索欄・全地点ボタン・`#map-status`も`map.js`が使用します。
2. `map.css`と、Leaflet・MarkerCluster・`map.js`の順にCSS/JavaScriptを読み込みます。投稿本文にスクリプトを直書きせず、子テーマまたはサイト専用プラグインから読み込む方法が安全です。
3. `spots.geojson`は公開するデータだけにし、Webから取得できる場所へ配置します。WordPressページ上では`map.js`の`fetch("./data/spots.geojson")`を、実際に配置したGeoJSONのURLへ変更してください。
4. スマートフォン表示、画像URLの公開可否、OSMタイル利用条件を確認してから公開します。

WordPressのテーマ構成やスクリプト制限により手順が変わるため、実際の設置先を確認するまでは本番ページを編集しないでください。
