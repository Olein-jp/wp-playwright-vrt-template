# SETUP PLAYBOOK

新規サイトでこのテンプレートを使って VRT を立ち上げるときの手順です。

## 0. 事前準備

1. このリポジトリを Template Repository として新規リポジトリ作成
2. 作成したリポジトリを `wp-content/plugins/<plugin-dir>` に配置
3. WordPress 管理画面でプラグインを有効化
4. プラグインディレクトリで依存関係をインストール

```bash
npm install
```

必要な場合のみ、ローカル開発用として `wp-env` を使います（任意）。

- テンプレート公開時の必須要件ではありません。
- 利用する開発者だけ、`npx @wordpress/env start` で起動してください。
- VRT 実行時は `.env` の `WPVRT_BASE_URL` をローカル URL に合わせてください（例: `http://localhost:8888`）。

## 1. 初期設定

1. 最初にサイト固有ノートを作成

```bash
touch docs/site-notes/<site-name>.md
```

2. `.env` を作成

```bash
cp .env.example .env
```

3. `config/site.json` を作成

```bash
cp config/site.example.json config/site.json
```

4. 次の項目を対象サイト向けに変更
- `baseUrl`
- `viewports`（PC/タブレット/スマホなど）
- `pages`（`id`, `path`, `waitForSelector`）
- 必要に応じて `hideSelectors`, `waitForSelectors`, `screenshotSelector`
- 差分感度は `diffRatioThreshold`（許容率）と `pixelmatchThreshold`（画素比較感度）で調整

5. 作成した `docs/site-notes/<site-name>.md` に初期情報を記録
- 対象 URL
- 検証対象ページ
- 初回設定値（`waitForSelector`, `hideSelectors` など）

## 2. 初回撮影（before）

```bash
npm run vrt:before
```

確認ポイント:
- `artifacts/before/` にページごとの PNG が作成される
- 想定ページが正しく表示されている
- 余計な変動要素が写っている場合は `hideSelectors` を調整

## 3. 変更後撮影（after）

```bash
npm run vrt:after
```

確認ポイント:
- `artifacts/after/<runId>/` が作成される

## 4. diff 確認（compare）

```bash
npm run vrt:compare
```

過去の特定 run を比較する場合:

```bash
npm run vrt:compare -- --runId=<runId>
```

確認ポイント:
- `artifacts/diff/<runId>/` が作成される
- `artifacts/reports/<runId>.md` の `FAILED` を確認

## 5. 再調整ループ

調整 -> `npm run vrt:after` -> `npm run vrt:compare` を繰り返す運用を前提にします。

- 画面の描画待ち不足: `waitForSelectors` / `delayMs` を調整
- 全体撮影が不安定: `screenshotSelector` で要素単位に切替
- 差分が過敏: `hideSelectors`, `diffRatioThreshold`, `pixelmatchThreshold` を調整

## 6. アーティファクト運用

- `artifacts/` は Git 管理外のため、古い run は定期的に削除する
- 保持数の目安は最新 20 run
- 再確認が必要な run は削除前に `npm run vrt:compare -- --runId=<runId>` で再比較して記録を残す

## 7. 作業ログ記録

毎回、判断理由を `docs/DECISIONS.md` に残します。

記録する内容:
- 日付
- 変更した設定項目
- 変更理由
- 実行コマンドと結果

## 8. Codex への依頼テンプレート

```text
このリポジトリで VRT 設定を進めます。
- docs/SETUP_PLAYBOOK.md に沿って進める
- 最初に docs/site-notes/<site-name>.md を作成する
- 調整した内容は docs/DECISIONS.md に追記する
- サイト固有のノートは docs/site-notes/<site-name>.md に追記する
- 毎回 compare 実行後に FAILED の原因と次アクションを提案する
```
