GitHub Pagesの公開テストを直すための不足2ファイルです。
GitHub mainのHTMLは修正済みですが、npm testでvalidateImageのexport不足とSQL参照先不足が発生し、公開が停止していました。

1. 解凍して、backend-changesフォルダーを既存リポジトリ直下へ同じ階層で上書きしてください。
2. この2ファイルを追加・更新してCommit/Pushしてください。
3. GitHub Actionsの最新Build SCSS and deploy to GitHub Pagesが成功（緑）するまで待ってください。
4. マイページを開き直し、設定が先頭にあり、基本プロフィールの公開切替がなくなっていることを確認してください。誕生日の公開切替は残します。

今回はリポジトリ内のテストが参照するソースを補うだけです。
この修正のためにSupabaseのSQL実行やEdge Function更新を繰り返す必要はありません。
既存のワークフローやテストは省略・無効化していません。

実際のGitHub mainを取得して、この2ファイルを反映しnpm ci/build/check/testがすべて通ることを確認しました。
本番へはこちらからPushしていません。
