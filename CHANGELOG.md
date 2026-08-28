# Changelog

## Unreleased

- Simple Bannerに、実広告を非表示にしてから再表示まで10秒待つ処理を追加。待機中もゲームは進行し、OFFに戻した場合は再表示しません
- この待ち時間はサイト独自の設定であり、今後変更する可能性があることを明記
- DebugModeの確認用枠は待機なしとし、ゲームの操作を遮らないよう修正
- Social Bar・Popunderの説明を修正。配信プログラムの読み込み回数と広告の表示回数を区別し、スイッチOFFで停止・終了できないことを明記
- Popunderの既存の配信先URLは維持
- 外部通信なしで実行できるプラグイン動作テストを追加

## 1.0.0 - 2026-08-10

- Simple Banner、Social Bar、Popunderの動作確認済み最新版を初回収録
- テスト環境用の広告設定読み込みに対応
- Popunderの配信先を `effectivecpmnetwork.com` の有効なスクリプトURLへ更新
