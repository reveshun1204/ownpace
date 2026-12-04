# コピーする場所

このファイルと同じ場所に index.html / package.json / assets があります。
ここに並ぶ中身をすべて、既存リポジトリの index.html / package.json と同じ場所へコピーして上書きします。
assets フォルダの中や diagnostics フォルダの中へZIP全体を入れないでください。

解凍時にWindowsが作る「OWN_PACE_Flat_Ready」フォルダがある場合、そのフォルダを開き、中身をコピーします。
ZIP内に余分なownpaceフォルダやGit管理情報は含めていません。

元ZIP内の新しい修正版（GitHub main 34e9792 と同じソース）を使用しています。
ファビコン：⑤の夕日＋ボール。ホーム画面：HP正式ロゴ。
ソースのみを同梱しているため、GitHub Actionsが通常どおりビルドしdistを生成します。
ローカルでは npm ci → npm run build で生成できます。

コピー後はGitHub DesktopのChangesで index.html、各ページのHTML、assets/img/common/favicon などが表示されることを確認してください。
誤配置された assets/ownpace と diagnostics/ownpace はこのZIPには含まれません。
このZIPを上書きしても、以前に誤配置したフォルダは自動では消えません。

公開は行っていません。iPhoneのホーム画面追加は公開後に確認してください。
