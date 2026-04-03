# DECISIONS

このファイルは、VRT 設定に関する判断ログです。

## 書き方テンプレート

```text
## YYYY-MM-DD
- site: <site-name>
- change: <変更した項目>
- reason: <なぜ変えたか>
- command: <実行コマンド>
- result: <結果>
- next: <次の対応>
```

## 2026-04-03
- site: template-initial
- change: `waitForSelectors` と `screenshotSelector` を導入
- reason: サイトごとの描画差・レイアウト差に柔軟に対応するため
- command: `node --check scripts/vrt-runner.mjs`
- result: 構文チェック OK
- next: 実サイトで `pages` ごとに待機条件を最適化

## 2026-04-03
- site: template-initial
- change: `vrt:after` を撮影専用に変更し、diff 生成を `vrt:compare` に集約
- reason: 実行責務を分けて運用手順をシンプルにするため
- command: `node --check scripts/vrt-runner.mjs`
- result: 構文チェック OK
- next: 実サイトで `after -> compare` の運用確認
