// WARMTH CONNECT 修改 xpzouying/xiaohongshu-mcp v2.8.0，支援官方 RedNote 登入分頁。
// Apache-2.0，詳見 LICENSE。
package xiaohongshu

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"github.com/go-rod/rod/lib/proto"
	"image/png"
	"net/url"
	"strings"
	"time"

	"github.com/go-rod/rod"
	"github.com/pkg/errors"
)

type LoginAction struct {
	page *rod.Page
}

func NewLogin(page *rod.Page) *LoginAction {
	return &LoginAction{page: page}
}

// CurrentUser 当前登录用户的基础信息。
type CurrentUser struct {
	Nickname string `json:"nickname"`
	UserID   string `json:"userId"`
}

// CurrentUser 从当前页面的 __INITIAL_STATE__ 读取登录用户信息。
// 需在 CheckLoginStatus 之后调用：复用已加载的 explore 页，不做额外导航。
func (a *LoginAction) CurrentUser(ctx context.Context) (*CurrentUser, error) {
	pp := a.page.Context(ctx).Timeout(10 * time.Second)

	res, err := pp.Eval(`() => {
		const u = window.__INITIAL_STATE__ && window.__INITIAL_STATE__.user;
		const info = u && u.userInfo && u.userInfo.value !== undefined ? u.userInfo.value : (u && u.userInfo);
		if (!info || info.guest) return "";
		return JSON.stringify({nickname: info.nickname, userId: info.userId || info.user_id});
	}`)
	if err != nil {
		return nil, errors.Wrap(err, "read current user state failed")
	}

	raw := res.Value.String()
	if raw == "" {
		return nil, errors.New("current user not found in page state")
	}

	var user CurrentUser
	if err := json.Unmarshal([]byte(raw), &user); err != nil {
		return nil, errors.Wrap(err, "unmarshal current user failed")
	}

	return &user, nil
}

const (
	explore        = "https://www.xiaohongshu.com/explore"
	redLogin       = "https://www.rednote.com/login"
	domestic       = "www.xiaohongshu.com"
	overseas       = "www.rednote.com"
	guestLink      = ".xhs-rednote-sidebar a[href='/login'], .xhs-rednote-sidebar a[href^='/login?']"
	qrSelector     = ".login-container img.qrcode-img, .xhs-login-card .code-area img.qrcode-img"
	methodSelector = ".xhs-third-party-actions button.xhs-third-party-login-button"
	tabSelector    = ".xhs-login-card .xhs-login-tabs button[role=tab]"
	methodText     = "^(Use phone or QR code|使用手机号或扫码登录|使用手機號或掃碼登入|使用手機號碼或掃碼登入|使用手机号或二维码|使用手機號或二維碼|使用手機號碼或行動條碼)$"
	tabText        = "^(QR code|二维码|二維碼|扫码登录|掃碼登入|行動條碼)$"
)

func loginOrigin(raw string) (string, error) {
	u, err := url.Parse(raw)
	if err == nil && u.Scheme == "https" && u.User == nil && (u.Host == domestic || u.Host == overseas) {
		return u.Host, nil
	}
	return "", errors.New("非預期的登入頁面，已停止。請在自己的電腦核對官方網站")
}

// 某些瀏覽器在 Navigate 回傳後仍短暫顯示 about:blank。
// 等候目標網址交接即可，避免首頁下方的影片和腳本拖延登入。
func navigate(p *rod.Page, target string) error {
	if err := p.Navigate(target); err != nil {
		return err
	}
	tick := time.NewTicker(100 * time.Millisecond)
	defer tick.Stop()
	for {
		info, err := p.Info()
		if err != nil {
			return err
		}
		if info.URL != "" && info.URL != "about:blank" {
			_, err = loginOrigin(info.URL)
			return err
		}
		select {
		case <-p.GetContext().Done():
			return p.GetContext().Err()
		case <-tick.C:
		}
	}
}

func origin(p *rod.Page) (string, error) {
	info, err := p.Info()
	if err != nil {
		return "", errors.New("無法確認登入頁面")
	}
	return loginOrigin(info.URL)
}

func signedIn(p *rod.Page) bool {
	host, err := origin(p)
	if err != nil {
		return false
	}
	selector := ".main-container .user .link-wrapper .channel"
	if host == overseas {
		// 不可把動態牆裡其他作者的個人頁面當成自己登入成功。
		selector += ", .xhs-rednote-sidebar a[href^='/user/profile/']"
		if guest, _, err := p.Has(guestLink); err != nil || guest {
			return false
		}
	}
	if ok, el, err := p.Has(selector); err == nil && ok {
		visible, err := el.Visible()
		return err == nil && visible
	}
	return false
}

func (a *LoginAction) CheckLoginStatus(ctx context.Context) (bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	p := a.page.Context(ctx)
	if navigate(p, explore) != nil {
		return false, errors.New("無法載入小紅書，請檢查連線")
	}
	if _, err := origin(p); err != nil {
		return false, err
	}
	ticker := time.NewTicker(250 * time.Millisecond)
	defer ticker.Stop()
	for {
		if signedIn(p) {
			return true, nil
		}
		if guest, _, _ := p.Has(guestLink + ", .login-container, .xhs-login-card, .side-bar .login-btn"); guest {
			return false, nil
		}
		select {
		case <-ctx.Done():
			return false, errors.New("無法確認登入狀態，請檢查官方頁面")
		case <-ticker.C:
		}
	}
}

// 只選擇掃碼方式，不提交資料、不勾選條款、不操作第三方帳戶。
func selectQR(p *rod.Page, selector, label string) (bool, error) {
	found, el, err := p.HasR(selector, label)
	if err != nil || !found {
		return false, nil
	}
	if shown, err := el.Visible(); err != nil || !shown {
		return false, nil
	}
	if host, err := origin(p); err != nil || host != overseas {
		return false, errors.New("登入頁面已變更，已停止")
	}
	if el.Click(proto.InputMouseButtonLeft, 1) != nil {
		return false, errors.New("無法選擇掃碼登入，請檢查官方頁面")
	}
	return true, nil
}

func validImage(src string) bool {
	const prefix = "data:image/png;base64,"
	if !strings.HasPrefix(src, prefix) || len(src) > 1024*1024 {
		return false
	}
	data, err := base64.StdEncoding.DecodeString(src[len(prefix):])
	if err != nil {
		return false
	}
	cfg, err := png.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width != cfg.Height || cfg.Width < 64 || cfg.Width > 2048 {
		return false
	}
	_, err = png.Decode(bytes.NewReader(data))
	return err == nil
}

// 依據實際轉址決定是否開啟 RedNote 的登入頁。只等待登入元件，不等首頁全部影音。
func (a *LoginAction) FetchQrcodeImage(ctx context.Context) (string, bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	p := a.page.Context(ctx)
	if err := navigate(p, explore); err != nil {
		return "", false, errors.New("無法開啟小紅書，請檢查連線與系統憑證")
	}
	ticker := time.NewTicker(250 * time.Millisecond)
	defer ticker.Stop()
	var entered, method, tab bool
	for {
		host, err := origin(p)
		if err != nil {
			return "", false, err
		}
		if signedIn(p) {
			return "", true, nil
		}
		if host == overseas {
			if !entered {
				if guest, _, _ := p.Has(guestLink); guest {
					if err := navigate(p, redLogin); err != nil {
						return "", false, errors.New("無法開啟 RedNote 官方登入頁")
					}
					entered = true
					continue
				}
			}
			if !method {
				method, err = selectQR(p, methodSelector, methodText)
				if err != nil {
					return "", false, err
				}
			}
			if !tab {
				tab, err = selectQR(p, tabSelector, tabText)
				if err != nil {
					return "", false, err
				}
			}
		}
		if has, el, _ := p.Has(qrSelector); has {
			visible, _ := el.Visible()
			src, err := el.Attribute("src")
			if visible && err == nil && src != nil && validImage(*src) {
				if final, err := origin(p); err == nil && final == host {
					return *src, false, nil
				}
			}
		}
		select {
		case <-ctx.Done():
			return "", false, errors.New("未能載入登入碼，請核對官方登入頁面或改用個人部署包的視窗登入")
		case <-ticker.C:
		}
	}
}

func (a *LoginAction) Login(ctx context.Context) error {
	_, loggedIn, err := a.FetchQrcodeImage(ctx)
	if err != nil || loggedIn {
		return err
	}
	ctx, cancel := context.WithTimeout(ctx, 4*time.Minute)
	defer cancel()
	if !a.WaitForLogin(ctx) {
		return errors.New("未完成掃碼登入")
	}
	return nil
}

func (a *LoginAction) WaitForLogin(ctx context.Context) bool {
	p := a.page.Context(ctx)
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return false
		case <-ticker.C:
			if signedIn(p) {
				return true
			}
		}
	}
}
