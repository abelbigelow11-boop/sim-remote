//go:build !windows

package main

import "io"

func listen(addr string) (func() (io.ReadWriteCloser, error), error) { return listenTCP(addr) }
