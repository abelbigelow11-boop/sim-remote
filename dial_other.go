//go:build !windows

package main

import (
	"errors"
	"net"
	"time"
)

func dialSim(addr string) (net.Conn, error) {
	if addr == "" {
		return nil, errors.New("use -sim host:port when not on Windows")
	}
	return net.DialTimeout("tcp", addr, 5*time.Second)
}

func openBrowser(string) {}
