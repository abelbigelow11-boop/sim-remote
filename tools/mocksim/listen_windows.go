package main

import (
	"errors"
	"io"
	"os"

	"golang.org/x/sys/windows"
)

const simPipe = `\\.\pipe\Microsoft Flight Simulator\SimConnect`

// listen returns a function that waits for the next client.
func listen(addr string) (func() (io.ReadWriteCloser, error), error) {
	if addr != "pipe" {
		return listenTCP(addr)
	}
	name, _ := windows.UTF16PtrFromString(simPipe)
	return func() (io.ReadWriteCloser, error) {
		h, err := windows.CreateNamedPipe(name, windows.PIPE_ACCESS_DUPLEX|windows.FILE_FLAG_OVERLAPPED,
			windows.PIPE_TYPE_BYTE|windows.PIPE_WAIT, windows.PIPE_UNLIMITED_INSTANCES, 65536, 65536, 0, nil)
		if err != nil {
			return nil, err
		}
		ev, _ := windows.CreateEvent(nil, 1, 0, nil)
		defer windows.CloseHandle(ev)
		o := windows.Overlapped{HEvent: ev}
		err = windows.ConnectNamedPipe(h, &o)
		if errors.Is(err, windows.ERROR_IO_PENDING) {
			var n uint32
			err = windows.GetOverlappedResult(h, &o, &n, true)
		}
		if err != nil && !errors.Is(err, windows.ERROR_PIPE_CONNECTED) {
			return nil, err
		}
		return os.NewFile(uintptr(h), simPipe), nil
	}, nil
}
