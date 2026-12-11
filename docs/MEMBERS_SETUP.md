# メンバー機能・スマホ下部リンクの反映手順（2026-12-11）

## このZIPの状態

ソースへの実装は済んでいます。本番DB、Edge Function、GitHubへの反映はしていません。
元ZIPはサイトが二重に入っていたため、新しい内側のサイトを基準に、欠けていたバックエンド資料を補って一階層に整理しました。
既存のLINE認証、予約・キャンセル、ランク条件、特典ロジックは維持しています。
新しいLIFF IDの発行は不要です。

## 1. 先にバックアップ・スキーマ確認

現在公開しているソースとDBをバックアップしてください。
追加SQLは既存の `members`、`events`、`reservations`、`attendance` テーブルを参照します。
本番に同じ名前・カラムがあることを確認してください。特に `members.line_user_id`、
`members.birthday_month/birthday_day`、`events.starts_at/status`、
`reservations.member_id/event_id/status/created_at/id`、`attendance.member_id/event_id` が必要です。
独自の本番変更がある場合は、その差分を確認してから適用してください。

## 2. SQLを適用

Supabase SQL Editorで `backend-changes/sql/92_member_directory.sql` を実行します。
追加するものは `member_profiles`、`member_directory_limits`、専用RPC4個と非公開画像バケットです。
既存の予約・誕生日・出席・特典レコードは変更しません。
SQLは再実行できます。同名の `member-avatars` バケットが異なる設定で存在する場合は、
処理を中断するので、用途と公開状態を確認してください。
新テーブルにはRLSと権限制限を設定し、匿名ブラウザーからの直接参照を許可しません。

## 3. 新しいEdge Functionを追加

`backend-changes/functions/ownpace-members/` をSupabaseプロジェクトの
`supabase/functions/ownpace-members/` にコピーします（index.tsとvalidation.mjsの両方）。
既存 `ownpace-api` は置き換えません。

`backend-changes/config.members.toml` の節を既存 `supabase/config.toml` に追加してください。
設定ファイル全体の上書きはしないでください。コマンド例：

```sh
supabase functions deploy ownpace-members --project-ref YOUR_PROJECT_REF --no-verify-jwt
```

JWTゲートウェイ検証を無効にする代わりに、この関数内でLINE IDトークンをLINEの検証APIへ送り、
発行者・有効期限・チャンネル・ユーザーを確認します。ユーザーIDをブラウザーから指定して本人扱いする仕組みではありません。

必要な環境変数：

| 名前 | 値 |
| --- | --- |
| ALLOWED_ORIGIN | `https://reveshun1204.github.io`（末尾スラッシュ・/ownpaceなし） |
| LINE_CHANNEL_ID | 既存予約LIFFと同じLINEログインチャンネルのID。LIFF IDではありません |
| SUPABASE_URL | 同じSupabaseプロジェクトURL |
| SUPABASE_SERVICE_ROLE_KEY | 同じプロジェクトのサーバー専用キー。HTMLやJSには書かないでください |

既存関数と共有するSecretがあれば現在値を使ってください。別チャンネルや別originへ無条件に変更しないでください。
Supabaseの関数一覧で公開できたことを確認します。

## 4. サイトを更新

このZIPの直下をリポジトリの直下に反映します。ownpaceフォルダーの中へさらにownpaceを作らないでください。
既存のGitHub設定・Secretsは保持してください。

```sh
npm ci
npm run build
npm run check
npm test
```

既存のGitHub Pages公開手順で反映します。追加機能のバックエンドを先に反映してください。
未反映の場合も従来の予約は利用できますが、メンバー機能は取得エラーになります。

## 5. 2つのテスト用LINEアカウントで確認

1. MY PAGEのMEMBERSが表示され、初期状態では公開チェックが外れていること。
2. Aだけ公開し、Bから一覧・名前検索・プロフィールが見られること。
3. 誕生日は専用チェックを入れるまでBに見えないこと。
4. Aを非公開にすると一覧から消え、開き直したプロフィールも取得できないこと。
5. 予約画面の参加者が1人1行・アイコンなしで、初参加か○回目が表示されること。
6. 公開している参加者だけプロフィールへ進め、閉じた後に予約画面へ戻れること。
7. 出席受付後も同じ開催の○回目が1回増えないこと。
8. 写真の切り抜き・保存・変更・削除を確認すること。
9. iPhone実機でLINE内ブラウザーの画像選択とHEIC変換を確認すること。
10. 公開サイトの下部3リンクがスクロール中に消え、停止後約400msで戻ること。

## 画像・公開範囲

選択可能：JPG/JPEG/PNG/WebP/HEIC/HEIF、元画像10MBまで。
端末で512×512に切り抜いて静止WebPへ変換し、400KiB以下の画像1枚を保存します。
HEICはブラウザーで直接開けない場合のみheic2anyを遅延読込します。
機種やHEICの形式によって変換できない場合は、JPEGとして書き出して選択してください。
元画像はサーバーに送らず、キャンバス変換により元ファイルの位置情報等のメタデータを引き継ぎません。
サーバーでも形式・サイズ・512px・メタデータ/アニメーションの有無を確認しますが、
画像コーデック全体の再デコード検証は行いません。

Storageは非公開です。認証・公開設定を確認したAPIが画像データを返し、共有公開URLは発行しません。
削除・変更時は古いファイルも削除します。Storage削除が一時的に失敗した場合は、
プロフィールから参照できなくなりますが、非公開ファイルが残ることがあります。
運営で定期的に未参照ファイルを確認・削除してください。
公開解除後も、他者がすでに保存した画像・情報は回収できません。
匿名サイトや検索エンジンにメンバー一覧は掲載しません。

## 今回の確認範囲と戻し方

ビルド・既存チェック・追加の権限/画像検証テスト、ローカルPostgres互換環境での
SQL再実行・公開/非公開・誕生日・回数集計・匿名アクセス拒否を確認しました。
Chromiumで320/360/375/390/430/768/1280pxの横はみ出し、公開設定の初期値・保存、
名前検索、プロフィール開閉、画像切り抜きから保存、参加者の1人1行・初参加/8回目、
公式LINEのURL、スクロール時非表示と停止後再表示、PCでの下部バー非表示を確認しました。
これらの画面テストはAPIをテスト用応答に置き換えており、本番への読み書きは行っていません。
この範囲でJavaScript例外はありませんでした。
本番LINEトークンでの接続、本番Supabase権限、iPhone実機でのHEIC変換は反映後に確認してください。
問題があればサイトを前の版へ戻し、新関数を無効化します。
既存データへ影響しないよう、新テーブル・画像を慌てて削除しないでください。

## 下部リンク

- 参加予約： https://liff.line.me/2012769580-NXiNF8IB
- 公式LINE： https://lin.ee/ueUE2Dv
- Instagram： https://www.instagram.com/ownpace_/

設定元は `assets/js/config/site.js`。下部バーは公開ページのスマホ表示だけに追加します。
