今回変更したサイト用ファイルのみです。既存サイトは削除せず、リポジトリ直下へ同じ階層で上書きしてください。
最初のアップロード版を基準にしています。前回の全部入り版を反映済みでも同じファイルを上書きできます。
反映前にSupabase SQLとEdge Functionを別途設定してください。
反映後は npm ci → npm run build → npm run check → npm test を実行し、既存の方法で公開してください。
下部ボタンは参加予約=オレンジ、公式LINE=緑、Instagram=グラデーションです。
詳細: 03のdocs/MEMBERS_SETUP.md
変更対象一覧:
assets/css/booking-demo.css
assets/css/home.css
assets/css/mypage.css
assets/css/rank.css
assets/css/report.css
assets/css/rules.css
assets/css/schedule.css
assets/js/common/index.js
assets/js/common/mobile-actions.js
assets/js/config/site.js
assets/js/demo/reservation-member.js
assets/js/member/avatar.js
assets/js/member/directory.js
assets/js/member/mypage-view.js
assets/scss/booking-demo.scss
assets/scss/common/_mobile-actions.scss
assets/scss/home.scss
assets/scss/mypage.scss
assets/scss/pages/members/sections/_directory.scss
assets/scss/rank.scss
assets/scss/report.scss
assets/scss/rules.scss
assets/scss/schedule.scss
mypage/index.html
package-lock.json
package.json
privacy/index.html
scripts/design-protected-files.json
scripts/fixtures/avatar-small.webp
scripts/fixtures/avatar.webp
scripts/test-directory.mjs
