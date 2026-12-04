# 変更ファイル一覧 / 2026-11-28

元の添付ZIPの外側ルートと比較。入れ子の会員対応版を統合した差分を含みます。distはビルド生成物として別途同梱。
.gitの全ファイルは元のSHA-256と一致し、削除・上書きしていません。提供ランクPNG5枚も元ファイルと一致。

| 区分 | ファイル |
|---|---|
| 追加 | `CLEAN_REPLACEMENT.md` |
| 変更 | `README.md` |
| 追加 | `assets/css/booking-demo.css` |
| 追加 | `assets/css/editorial.css` |
| 追加 | `assets/css/home.css` |
| 追加 | `assets/css/legal.css` |
| 追加 | `assets/css/mypage.css` |
| 追加 | `assets/css/rank.css` |
| 追加 | `assets/css/report.css` |
| 追加 | `assets/css/rules.css` |
| 追加 | `assets/css/schedule.css` |
| 追加 | `assets/img/rank/emblems/rank-allstar.png` |
| 追加 | `assets/img/rank/emblems/rank-goat.png` |
| 追加 | `assets/img/rank/emblems/rank-legend.png` |
| 追加 | `assets/img/rank/emblems/rank-regular.png` |
| 追加 | `assets/img/rank/emblems/rank-rookie.png` |
| 変更 | `assets/js/common/header.js` |
| 追加 | `assets/js/config/application.js` |
| 変更 | `assets/js/config/site.js` |
| 変更 | `assets/js/demo/admin.js` |
| 追加 | `assets/js/demo/reservation-member.js` |
| 追加 | `assets/js/demo/rewards.js` |
| 追加 | `assets/js/member/auth.js` |
| 追加 | `assets/js/member/celebration.js` |
| 追加 | `assets/js/member/mypage-view.js` |
| 追加 | `assets/js/member/mypage.js` |
| 追加 | `assets/js/member/rank.js` |
| 変更 | `assets/js/pages/home/index.js` |
| 変更 | `assets/js/pages/home/sections/hero.js` |
| 変更 | `assets/js/pages/home/sections/next-game.js` |
| 変更 | `assets/js/pages/rank/sections/guide.js` |
| 変更 | `assets/js/pages/schedule/sections/booking.js` |
| 追加 | `assets/js/public/events.js` |
| 変更 | `assets/scss/booking-demo.scss` |
| 変更 | `assets/scss/common/_footer.scss` |
| 変更 | `assets/scss/common/_header.scss` |
| 変更 | `assets/scss/home.scss` |
| 追加 | `assets/scss/legal.scss` |
| 追加 | `assets/scss/mypage.scss` |
| 変更 | `assets/scss/pages/home/sections/_hero.scss` |
| 変更 | `assets/scss/pages/home/sections/_membership.scss` |
| 変更 | `assets/scss/pages/home/sections/_next-game.scss` |
| 追加 | `assets/scss/pages/mypage/sections/_animations.scss` |
| 追加 | `assets/scss/pages/mypage/sections/_attendance.scss` |
| 追加 | `assets/scss/pages/mypage/sections/_base.scss` |
| 追加 | `assets/scss/pages/mypage/sections/_coupons.scss` |
| 追加 | `assets/scss/pages/mypage/sections/_history.scss` |
| 追加 | `assets/scss/pages/mypage/sections/_profile.scss` |
| 追加 | `assets/scss/pages/mypage/sections/_rank.scss` |
| 変更 | `assets/scss/pages/rank/sections/_allstar.scss` |
| 変更 | `assets/scss/pages/rank/sections/_goat.scss` |
| 変更 | `assets/scss/pages/rank/sections/_guide.scss` |
| 変更 | `assets/scss/pages/rank/sections/_legend.scss` |
| 変更 | `assets/scss/pages/rank/sections/_regular.scss` |
| 変更 | `assets/scss/pages/rank/sections/_rookie.scss` |
| 変更 | `assets/scss/pages/schedule/sections/_booking.scss` |
| 変更 | `assets/scss/pages/schedule/sections/_hero.scss` |
| 追加 | `backend-changes/README-MEMBER-STATE.md` |
| 追加 | `backend-changes/README-PUBLIC-EVENTS.md` |
| 追加 | `backend-changes/config.member-state.toml` |
| 追加 | `backend-changes/config.public-events.toml` |
| 追加 | `backend-changes/functions/ownpace-member-state/index.ts` |
| 追加 | `backend-changes/functions/ownpace-public-events/index.ts` |
| 追加 | `backend-changes/functions/ownpace-public-events/response.mjs` |
| 追加 | `backend-changes/notification/README.md` |
| 追加 | `backend-changes/notification/reminder-shirts.patch` |
| 追加 | `backend-changes/sql/90_public_events.sql` |
| 追加 | `backend-changes/sql/91_member_rank_playback.sql` |
| 追加 | `backend-changes/tests/public-events.test.mjs` |
| 追加 | `docs/GITHUB_UPDATE.md` |
| 追加 | `docs/LINE_SETUP.md` |
| 変更 | `docs/STATUS.md` |
| 追加 | `docs/TEST_RESULTS_20261128.md` |
| 追加 | `docs/UPDATE_20261128.md` |
| 変更 | `index.html` |
| 追加 | `mypage/index.html` |
| 変更 | `package.json` |
| 変更 | `rank.html` |
| 変更 | `report.html` |
| 変更 | `reservation/index.html` |
| 変更 | `rules.html` |
| 変更 | `schedule.html` |
| 変更 | `scripts/build.mjs` |
| 変更 | `scripts/check.mjs` |
| 追加 | `scripts/test-members.mjs` |
| 追加 | `terms/index.html` |

## 配布対象外の重複コピー

元ZIPに含まれていたreferences/、入れ子のownpace/、scripts内の旧サイト断片、docs内のパッチコピー、未使用の旧reservation.jsは、今回のビルドと配布ZIPには含めていません。作業元の.gitや無関係な原本は削除していません。
