# GitHubへの反映手順

## 先にサーバー側を反映

1. サイト・DB・現在のEdge Functionsをバックアップ。
2. backend-changes/sql/90_public_events.sql、91_member_rank_playback.sql をテスト環境で確認。既存の予約／会員／特典テーブルは初期化しない。
3. 公開日程関数と演出同期関数を別々に追加。各READMEの環境変数・関数別設定を確認。既存 ownpace-api 本体や通知設定は置き換えない。
4. テスト会員でAPIの公開範囲、定員、出席、特典、昇格同期を確認。
5. 前日リマインドの文言は同梱の1行差分のみを現在の通知処理へ反映。
6. MY PAGE用LIFFを作成して application.js にIDを設定。

## サイトの更新

1. GitHub Desktopの対象リポジトリ reveshun1204/ownpace で現在の変更を保存・バックアップ。
2. ZIP内 ownpace/ の中身を、既存の package.json と同じ階層へコピーする。**既存の .git は削除・上書きしない。** ZIPには.gitやnode_modulesを含めていない。
3. ZIPに入った古い入れ子のサイト・参照コピーは今回のソースではない。ルートの package.json、assets、reservation、mypage、admin を使用する。
4. Node.js 22以上で npm ci、npm run build、npm run check、npm test を実行。
5. 差分を確認してCommit / Push。GitHub Actionsが成功したことを確認。PagesのSourceはGitHub Actionsのまま維持。
6. 公開後 /ownpace/、schedule.html、rules.html、rank.html、reservation/、mypage/、admin/ を確認。実際の予約・取消・特典は専用テスト会員で実施する。

dist/ はビルド済み。ただしLIFF IDを入力したら必ず再ビルドする。公開API・MY PAGE設定を行う前にWebファイルだけ本番へ反映すると、日程の取得失敗やMY PAGEの準備中案内になる。

## 追加作業の範囲

- SQL90：公開日程の読取RPCのみ。
- SQL91：演出の再生済み記録専用の新テーブルとRPC。
- 既存のRLS、会員認証、予約・支払・特典・通知制御は変更しない。
- 既存SQLやEdge Functionの全文を古いファイルで置き換えない。
