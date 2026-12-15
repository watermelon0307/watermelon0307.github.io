package xiaohongshu

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/png"
	"regexp"
	"strings"
	"testing"
)

func TestWarmthOrigin(t *testing.T) {
	for _, s := range []string{explore, redLogin, "https://www.rednote.com/"} {
		if _, err := loginOrigin(s); err != nil {
			t.Fatal(s)
		}
	}
	for _, s := range []string{"about:blank", "https://www.rednote.com.example.org/login", "http://www.xiaohongshu.com", "https://www.rednote.com:8000", "https://a@www.rednote.com", "file:///login"} {
		if _, err := loginOrigin(s); err == nil {
			t.Fatal(s)
		}
	}
}

func TestWarmthLoginChoices(t *testing.T) {
	method := regexp.MustCompile(methodText)
	tab := regexp.MustCompile(tabText)
	for _, label := range []string{"Use phone or QR code", "使用手机号或扫码登录", "使用手機號或掃碼登入"} {
		if !method.MatchString(label) {
			t.Fatal(label)
		}
	}
	for _, label := range []string{"QR code", "扫码登录", "掃碼登入"} {
		if !tab.MatchString(label) {
			t.Fatal(label)
		}
	}
	for _, label := range []string{"Continue with Apple", "使用 Google 账号登录", "Get code", "I agree", "Phone number", "QR code help"} {
		if tab.MatchString(label) || method.MatchString(label) {
			t.Fatal(label)
		}
	}
}

func TestWarmthQRFormat(t *testing.T) {
	dataURI := func(w, h int) string {
		var buf bytes.Buffer
		if err := png.Encode(&buf, image.NewGray(image.Rect(0, 0, w, h))); err != nil {
			t.Fatal(err)
		}
		return "data:image/png;base64," + base64.StdEncoding.EncodeToString(buf.Bytes())
	}
	if !validImage(dataURI(128, 128)) {
		t.Fatal("PNG")
	}
	for _, src := range []string{"", "https://example.org/login.png", "data:image/png;base64,AA==", dataURI(1, 1), dataURI(120, 160), strings.Repeat("x", 1024*1024+1)} {
		if validImage(src) {
			t.Fatal("invalid image")
		}
	}
}
