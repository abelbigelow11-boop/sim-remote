package main

import (
	"context"
	"net"
	"os/exec"
	"time"

	"github.com/Microsoft/go-winio"
	"golang.org/x/sys/windows"
)

const simPipe = `\\.\pipe\Microsoft Flight Simulator\SimConnect`

func dialSim(addr string) (net.Conn, error) {
	if addr != "" {
		return net.DialTimeout("tcp", addr, 5*time.Second)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	return winio.DialPipeAccessImpLevel(ctx, simPipe,
		windows.GENERIC_READ|windows.GENERIC_WRITE, winio.PipeImpLevelImpersonation)
}

func openBrowser(url string) {
	exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
}
