#!/usr/bin/env bash
# 餘溫自架版：一鍵更新（網站、函式、資料庫結構都換成 GitHub main 分支的最新版）。用法：sudo warmth update
#
# 會做的事：先備份資料庫 → 下載最新的倉庫（git） → 更新設定檔 → 套用新的資料庫遷移 → 重新啟動服務 → 健康檢查。
# 金鑰、秘密、資料都不會動。
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
# 整個流程包在函式裡：bash 會先把整個函式讀進記憶體，下載新版時改到這個檔案本身也不會讀到一半出錯
main() {
  need_root
  [ -f "$STACK/.env" ] || die "還沒安裝" "先執行安裝指令（docs/deploy/self-host.md）。"
  mkdir -p "$LOGDIR"

  local conf branch url gp old new
  conf="$CONF/install.conf"
  branch="${WARMTH_BRANCH:-main}"
  url="${WARMTH_REPO_URL:-https://github.com/watermelon0307/watermelon0307.github.io.git}"
  gp="${GH_PROXY:-$(env_get GH_PROXY "$conf")}"
  case "$url" in https://github.com/*) [ -n "$gp" ] && url="${gp%/}/$url" ;; esac

  step "更新 1/3" "先備份資料庫"
  if db_ready; then bash "$here/backup.sh" --tag preupdate; else warn "資料庫沒在跑，跳過備份"; fi

  step "更新 2/3" "下載最新版（GitHub $branch 分支）"
  old=$(git -C "$APP" rev-parse --short HEAD)
  git -C "$APP" remote set-url origin "$url"
  retry 3 git -C "$APP" fetch -q --depth 1 origin "$branch" \
    || die "從 GitHub 下載失敗（在中國常見）" "過一會兒再試，或加上 GitHub 加速：sudo GH_PROXY=https://ghfast.top/ warmth update"
  git -C "$APP" reset -q --hard FETCH_HEAD
  new=$(git -C "$APP" rev-parse --short HEAD)
  [ -n "${GH_PROXY:-}" ] && env_set GH_PROXY "$GH_PROXY" "$conf"
  if [ "$old" = "$new" ]; then ok "已經是最新版（$new）"; else ok "從 $old 更新到 $new"; fi
  git -C "$APP" log -1 --format='  最新一筆：%s' | cut -c1-200

  step "更新 3/3" "更新設定、資料庫結構、重新啟動"
  # 交給新版的 install.sh（更新模式：不重新安裝 Docker／Tailscale、不問秘密、金鑰保留）
  WARMTH_STAGE=2 WARMTH_MODE=update exec bash "$APP/deploy/server/install.sh"
}
main "$@"
exit
