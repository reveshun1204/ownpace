# 公開開催日程 API（追加・本番未適用）

TOP と SCHEDULE が LINE ログインなしで読むための **新規・読み取り専用** API です。既存の `ownpace-api`、LINE ID トークン検証、予約・特典・管理 API は変更しません。

## ファイル

- `sql/90_public_events.sql` — 公開項目と確定予約人数を集計する RPC。
- `functions/ownpace-public-events/index.ts` — GET 専用 Edge Function。
- `functions/ownpace-public-events/response.mjs` — 応答の項目・型・範囲を再検証する共通処理。
- `config.public-events.toml` — **新規 Function の設定だけ**を既存設定に追記するための断片。
- `tests/public-events.test.mjs` — 秘匿項目の除去、残席・期限・状態・件数上限のテスト。

## 前提と取得範囲

確認した既存 API と同じ `public.events`、`public.reservations` を参照します。列はそれぞれ `id,title,venue,starts_at,ends_at,capacity,fee,status` と `event_id,status` です。既存 API と同じく、`confirmed` の予約 **1 レコードを 1 人**として集計します。

`status` が `open` または `closed` で、終了時刻が現在より後の開催だけを開始日時順に返します。下書き・中止・終了済みは対象外。確定予約以外は残席計算に含みません。

現行スキーマに独立した「競技場・利用面」列は確認できないため、存在しない列は追加しません。会場は `venue` をそのまま使用し、公開タイトル `title` も返します。管理画面で会場名に利用面まで入力すれば全画面へ反映できます。

イベントは先頭 200 件まで、200 件を超える場合は `has_more: true` を返します。予約人数はイベントの表示件数にかかわらず **SQL で該当予約をすべて集計**するので、PostgREST 標準の取得行数上限による人数の過少表示を防ぎます。200 件以降を全件表示する必要が生じた場合は公開日程 API のページネーションを追加してください。TOP の直近日程の選択には影響しません。

会員情報・参加者名・LINE ユーザー ID・誕生日・参加履歴は SQL の返却対象に含まず、Edge Function でも公開項目を作り直します。認証付き API の応答をそのまま公開する構成にはしません。

## 適用手順

1. Supabase 管理画面で既存のテーブル名・上記の列を確認してください。ソースで確認できた構造を使用していますが、稼働中 DB へ照合する操作は今回実施していません。
2. `sql/90_public_events.sql` を SQL Editor で適用します。テーブル・データは変更せず、読み取り集計 Function の追加と実行権限の限定だけを行います。RLS は無効化しません。
3. `functions/ownpace-public-events/` を、既存の Supabase プロジェクトの `supabase/functions/ownpace-public-events/` へコピーします。`index.ts` と `response.mjs` の両方が必要です。
4. `config.public-events.toml` の **1 セクションのみ**を、既存 `supabase/config.toml` に追記します。既存の設定全体をこの断片で置き換えないでください。
5. Function のサーバー側環境変数を確認します。

   | 名前 | 用途 |
   | --- | --- |
   | `SUPABASE_URL` | 対象プロジェクトの URL（通常は Supabase が提供） |
   | `SUPABASE_SERVICE_ROLE_KEY` | RPC 呼び出し専用。Edge 内だけで使用（通常は Supabase が提供） |
   | `ALLOWED_ORIGIN` | 本番サイトの origin。今回は `https://reveshun1204.github.io`（パス・末尾 `/` なし） |

   Service Role Key をサイト・GitHub 公開ファイル・ブラウザへコピーしないでください。
6. 対象プロジェクトを明示して **新規 Function のみ**をデプロイします。

   ```sh
   supabase functions deploy ownpace-public-events --project-ref buptdnjahvwauslaanyo
   ```

   この Function は公開情報だけを返すため、同 Function に限り JWT のゲートを無効にしています。既存の認証付き Function の `verify_jwt` や LINE 検証は変更しません。
7. `GET https://buptdnjahvwauslaanyo.supabase.co/functions/v1/ownpace-public-events` を確認し、`success: true` と開催情報を確認します。空の場合は `events: []` が正しい応答です。SQL を適用せず Function だけをデプロイすると 503 になります。
8. サイトの TOP・SCHEDULE を未ログインのブラウザで開き、同じ開催・人数が表示されることを確認します。管理画面で **テスト開催**を変更した後に再読み込みし、両ページが更新されることを確認します。
9. 専用テストデータで、満員・受付終了・中止・予定なし・取得失敗を確認してください。本番会員の予約をテスト目的で変更しないでください。

匿名アクセスはこの Edge Function のみで受けます。RPC は `service_role` 以外の実行権限を明示的に取り消しています。公開 endpoint のため、Origin 制限はアクセス認証の代替ではありません。返すデータを公開可能な項目だけにすることが境界です。

## 応答

```json
{
  "success": true,
  "events": [
    {
      "id": "開催ID",
      "title": "公開タイトル",
      "venue": "体育館・競技場",
      "starts_at": "2027-02-17T11:00:00.000Z",
      "ends_at": "2027-02-17T13:00:00.000Z",
      "capacity": 18,
      "fee": 300,
      "status": "open",
      "confirmed_count": 12,
      "remaining": 6
    }
  ],
  "has_more": false
}
```

これは説明用の値です。実装に固定日程・固定残席はありません。ISO 日時を返し、フロントで日本時間に整形します。API・応答とも `Cache-Control: no-store` を使用します。

## 実施済みの検証と未検証

実施：`node backend-changes/tests/public-events.test.mjs`。公開項目のホワイトリスト、余計な個人項目の不転送、負数にならない残席、終了境界、下書き／中止の拒否、不正値・200 件超過の拒否、日時順を確認しました。

未実施：本番・ローカル PostgreSQL での SQL 実行、Deno／Supabase での Function 起動、実 API へのアクセス、本番 DB 変更・デプロイ・実機 LINE 操作。上記を PASS として扱っていません。
