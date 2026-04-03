# WP Playwright VRT Template

WordPress プラグインとして `wp-content/plugins` に配置し、Playwright でビジュアルリグレッションテストを行うための雛形です。

## できること

- `before` スクリーンショットを撮影
- 修正後に `after` スクリーンショットを撮影
- `before` と `after` の `diff` を画像とレポートで確認（`vrt:compare`）
- 修正を続けながら `after` を何度も撮り直し、差分を再確認

## 運用ドキュメント

- 新規導入手順: `docs/SETUP_PLAYBOOK.md`
- 調整ガイド: `docs/TUNING_GUIDE.md`
- 判断ログ: `docs/DECISIONS.md`
- サイト別ノート置き場: `docs/site-notes/`
- 新規サイト開始時は、最初に `docs/site-notes/<site-name>.md` を作成

## インストール

1. このディレクトリを WordPress の `wp-content/plugins/wp-playwright-vrt-template` に配置
2. 管理画面でプラグインを有効化
3. プラグインディレクトリで依存関係をインストール

```bash
npm install
```

## ローカル開発で `wp-env` を使う（任意）

- このテンプレートの必須要件ではありません。
- Template Repository として公開するときも、`wp-env` は不要です。
- 必要な開発者だけローカルで導入してください。

例: ローカルだけで WordPress を起動する場合

1. `wp-content/plugins` 側からこのプラグインをマウントする設定を `.wp-env.json` に作成
2. `wp-env` を起動

```bash
npx @wordpress/env start
```

3. `.env` の `WPVRT_BASE_URL` をローカル URL に設定（例: `http://localhost:8888`）
4. 停止するときは次を実行

```bash
npx @wordpress/env stop
```

`wp-env` 関連の設定ファイル（`.wp-env.json`, `.wp-env.override.json`）と実行ディレクトリ（`.wp-env/`）は Git 管理外です。

## 設定（サイトごとに変更可能）

### 1) `.env`

```bash
cp .env.example .env
```

- `WPVRT_BASE_URL`: テスト対象URL
- `WPVRT_VIEWPORTS`: 複数画面幅（例: `desktop:1440x900,tablet:1024x1366,mobile:390x844`）
- `WPVRT_DIFF_RATIO_THRESHOLD`: 差分の許容率
- `WPVRT_PIXELMATCH_THRESHOLD`: 画素比較時の感度（`pixelmatch` の `threshold`）
- `WPVRT_HIDE_SELECTORS`: 変動要素を隠す CSS セレクタ
- `WPVRT_WAIT_TIMEOUT_MS`: 待機のデフォルトタイムアウト（ミリ秒）

### 2) `config/site.json`

```bash
cp config/site.example.json config/site.json
```

`pages` に撮影対象ページを追加します。

`config/site.local.json` を作ると、ローカル専用の上書き設定ができます（Git 管理外）。

`viewports` を設定すると、PC/タブレット/スマホなど複数の画面幅で撮影・比較できます。

### ページごとの高度な調整

- `waitTimeoutMs`: 待機のデフォルトタイムアウト（ミリ秒）
- `pages[].waitForSelectors`: 複数の待機条件（文字列またはオブジェクト）
- `pages[].screenshotSelector`: 要素単位でスクリーンショットを撮影

```json
{
  "viewports": [
    { "id": "desktop", "width": 1440, "height": 900 },
    { "id": "tablet", "width": 1024, "height": 1366 },
    { "id": "mobile", "width": 390, "height": 844 }
  ],
  "waitTimeoutMs": 15000,
  "pages": [
    {
      "id": "home",
      "path": "/",
      "waitForSelectors": [
        "main",
        { "selector": ".site-footer", "state": "visible", "timeoutMs": 20000 }
      ]
    },
    {
      "id": "contact-main-only",
      "path": "/contact/",
      "waitForSelector": "main",
      "screenshotSelector": "main"
    }
  ]
}
```

`waitForSelectors` の `state` は Playwright の待機状態（例: `visible`, `attached`, `hidden`, `detached`）を使えます。

## 実行フロー

### 1. before を撮影

```bash
npm run vrt:before
```

出力先: `artifacts/before/`

### 2. after を撮影

```bash
npm run vrt:after
```

出力先:

- `artifacts/after/<runId>/`

`runId` は `YYYYMMDD-HHMMSS` 形式で、コンソールにも表示されます。

### 3. diff を確認

```bash
npm run vrt:compare
```

出力先:

- `artifacts/diff/<runId>/`
- `artifacts/reports/<runId>.md`

最新の `after` 実行分（`runId`）を対象に比較します。

特定の `runId` を比較したい場合:

```bash
npm run vrt:compare -- --runId=20260403-130257
```

画像ファイルは `ページID__viewportID.png` 形式で保存されます（例: `home__mobile.png`）。

### 4. 再修正後に再度 after と diff を確認

再度次のコマンドを実行します。

```bash
npm run vrt:after
npm run vrt:compare
```

毎回新しい `runId` で保存されるため、差分履歴を比較できます。

## 補助コマンド

```bash
npm run vrt:list-runs
```

`after` 実行履歴を一覧できます。

## ディレクトリ構成

```text
wp-playwright-vrt-template/
  wp-playwright-vrt.php
  includes/
  scripts/
  config/
  artifacts/
```

## 注意

- 初回は必ず `npm run vrt:before` を実行してください。
- `before` がないページは `FAILED` になります。
- WordPress のログインが必要なページを撮る場合は、将来的に storage state の導入を推奨します。

## アーティファクト運用ルール

- `artifacts/` は Git 管理外のため、比較に不要な古い `after` / `diff` / `reports` は定期的に削除してください。
- 保持数の目安は「最新 20 run」程度にすると、運用しやすくディスク使用量も抑えられます。
- 過去 run を再比較したい場合は、`npm run vrt:compare -- --runId=<runId>` を利用します。
