# MY PAGE用LIFFの追加

ユーザー確認：2026-11-28時点では未発行の可能性があるため、IDは推測せず null にしている。

1. LINE Developersで、現在の予約用LIFFと同じLINE Loginチャネルを開く。別チャネルを新規作成しない。
2. LIFFを追加。サイズはFull、エンドポイントは `https://reveshun1204.github.io/ownpace/mypage/`。
3. 現在と同じ `openid` / `profile` スコープを設定。IDトークンをサーバーで検証するため `openid` は必須。
4. 発行された完全なLIFF IDを `assets/js/config/application.js` の `mypageLiffId: null` に文字列で設定。
5. ビルドしてMY PAGEを公開した後、発行されたMY PAGE用LIFF URLから開く。LINEリッチメニューのMY PAGEリンクには、その正式URLを設定する。
6. 既存予約用LIFF ID `2012769580-NXiNF8IB` と管理用IDは変更しない。LINE Channel Secret/アクセストークンはフロントへ書かない。

未設定中、MY PAGEは設定準備中の案内を表示し、会員専用APIを呼ばない。予約ページ内の旧 `#my-page` は新ページへ移すため、公開前にMY PAGE用LIFFを設定すること。

## 認証エラーの確認

- LINE内は liff.init() による自動認証。外部ブラウザはログインボタンからSDKの liff.login() を呼ぶ。
- 401時、外部ブラウザでは古いSDKセッションを解除して再ログインボタンを表示。LINE内は正式LIFFから開き直す。
- 自動ログインループや書込みの再送は行わない。
- 管理画面の権限はサーバー判定のまま。403を認証スキップで回避しない。

## サーバー関数の設定

`backend-changes/README-PUBLIC-EVENTS.md` と `README-MEMBER-STATE.md` を参照。
ALLOWED_ORIGIN は `https://reveshun1204.github.io`。`/ownpace/` は含めない。
既存と同じLINE_CHANNEL_IDを使い、公開関数は本人情報を一切返さない。

## ショップカードからの移行

今回、旧LINEショップカードのポイントを自動で参加履歴へ書き込む処理は追加していない。出席履歴を正とするため、既存利用者に移行が必要なら対象者・対応する参加記録・重複の有無を管理者が確認してから行う。クーポンの重複発行を避けるため一括で架空の出席を足さない。

公式資料：
- https://developers.line.biz/ja/reference/liff/
- https://developers.line.biz/ja/docs/liff/developing-liff-apps/
- https://supabase.com/docs/guides/functions/auth
