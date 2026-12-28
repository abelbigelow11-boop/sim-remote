package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestStartPage(t *testing.T) {
	up := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	defer up.Close()
	missing := httptest.NewServer(http.NotFoundHandler())
	defer missing.Close()
	for _, c := range []struct {
		site  string
		local bool
		want  string
	}{
		{up.URL + "/", false, up.URL + "/#connect=8643"},
		{up.URL + "/", true, "http://localhost:8643"},
		{missing.URL, false, "http://localhost:8643"},
		{"http://127.0.0.1:1/", false, "http://localhost:8643"},
	} {
		if got := startPage(c.site, 8643, c.local); got != c.want {
			t.Errorf("startPage(%q, %v) = %q, want %q", c.site, c.local, got, c.want)
		}
	}
}
