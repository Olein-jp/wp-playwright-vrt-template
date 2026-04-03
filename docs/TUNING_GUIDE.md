# TUNING GUIDE

VRT の差分が不安定なときの調整ガイドです。

## よくある症状と対処

### 1. 読み込み途中が撮れてしまう

対処:
- `pages[].waitForSelector` を設定
- `pages[].waitForSelectors` で複数要素待ち
- `waitTimeoutMs` や `delayMs` を増やす

例:

```json
{
  "waitTimeoutMs": 20000,
  "pages": [
    {
      "id": "home",
      "path": "/",
      "waitForSelectors": [
        "main",
        { "selector": ".site-footer", "state": "visible" }
      ],
      "delayMs": 800
    }
  ]
}
```

### 2. アニメーションや動的要素で差分が出る

対処:
- `hideSelectors` で変動要素を非表示化
- 日付、広告、ランキング、通知などを優先的に除外

例:

```json
{
  "hideSelectors": [
    ".dynamic-time",
    ".ticker",
    ".ad-banner"
  ]
}
```

### 3. ページ全体だと差分が大きすぎる

対処:
- `pages[].screenshotSelector` を設定して要素単位撮影

例:

```json
{
  "pages": [
    {
      "id": "contact-main",
      "path": "/contact/",
      "waitForSelector": "main",
      "screenshotSelector": "main"
    }
  ]
}
```

### 4. しきい値が厳しすぎる / 緩すぎる

対処:
- `diffRatioThreshold` をサイト特性に合わせる
- `pixelmatchThreshold`（0〜1）を調整する
- まず 0.001 から開始し、必要なら段階的に調整

目安:
- `diffRatioThreshold`: 判定用の許容率（超えたら FAILED）
- `pixelmatchThreshold`: 1 ピクセルを「差分」とみなす厳しさ（小さいほど厳密）

## 推奨の調整順序

1. 待機条件を整える（`waitForSelector`, `waitForSelectors`）
2. 動的要素を除外する（`hideSelectors`）
3. 要素単位撮影に切り替える（`screenshotSelector`）
4. 最後にしきい値を調整する（`diffRatioThreshold`, `pixelmatchThreshold`）

## 運用メモ

- `before` の撮り直しは、仕様確定や大幅改修時だけに絞る
- 日々の検証は `after` を複数回回して比較
- 調整内容は必ず `docs/DECISIONS.md` に残す
