// Sim Remote: control Microsoft Flight Simulator from a web page on your PC,
// phone or tablet.
package main

import (
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/base64"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"math/big"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/skip2/go-qrcode"
)

//go:embed web
var webFiles embed.FS

const version = "1.7.0"

// siteOrigin is the public web site whose copy of the control page may connect
// to this app. If you fork the project, change it to your own GitHub Pages address.
const siteOrigin = "https://abelbigelow11-boop.github.io"
const sitePage = siteOrigin + "/sim-remote/web/"

type client struct {
	ws *websocket.Conn
	mu sync.Mutex
}

func (c *client) send(v any) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.ws.SetWriteDeadline(time.Now().Add(3 * time.Second))
	return c.ws.WriteJSON(v)
}

type server struct {
	sim  *Sim
	pin  string
	port int

	mu      sync.Mutex
	clients map[*client]bool
	badPins []time.Time
}

type msg map[string]any

func (s *server) broadcast(v any) {
	s.mu.Lock()
	list := make([]*client, 0, len(s.clients))
	for c := range s.clients {
		list = append(list, c)
	}
	s.mu.Unlock()
	for _, c := range list {
		if c.send(v) != nil {
			c.ws.Close()
		}
	}
}

func (s *server) pump() {
	ver, landed := -1, 0
	for range time.Tick(100 * time.Millisecond) {
		m := s.sim
		m.mu.Lock()
		d := make(map[string]float64, len(m.values))
		for k, v := range m.values {
			d[k] = v
		}
		out := msg{"t": "data", "on": m.conn != nil, "sim": m.simName, "plane": m.aircraft, "atc": m.atcModel, "cat": m.category, "paused": m.paused, "d": d}
		if m.failing != nil {
			out["fail"] = m.failing.mods
		}
		var list msg
		if m.listVer != ver {
			ver = m.listVer
			list = m.cockpit()
			m.changed = map[string]float64{}
		} else if len(m.changed) > 0 {
			out["c"] = m.changed
			m.changed = map[string]float64{}
		}
		var log msg
		if m.landingVer != landed {
			landed = m.landingVer
			log = m.landingLog()
			log["new"] = len(m.landings) > 0
		}
		m.mu.Unlock()
		if list != nil {
			s.broadcast(list)
		}
		if log != nil {
			s.broadcast(log)
		}
		s.broadcast(out)
	}
}

func (m *Sim) landingLog() msg {
	return msg{"t": "landings", "list": append([]Landing{}, m.landings...)}
}

// cockpit copies the control list so it can be sent without the lock held.
func (m *Sim) cockpit() msg {
	list := make([]Input, len(m.inputs))
	for i, in := range m.inputs {
		list[i] = *in
	}
	return msg{"t": "cockpit", "list": list}
}

// checkPin limits guessing to 10 wrong PINs a minute across all devices.
func (s *server) checkPin(pin string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	keep := s.badPins[:0]
	for _, t := range s.badPins {
		if time.Since(t) < time.Minute {
			keep = append(keep, t)
		}
	}
	s.badPins = keep
	if len(keep) >= 10 {
		return "locked"
	}
	if subtle.ConstantTimeCompare([]byte(pin), []byte(s.pin)) == 1 {
		return ""
	}
	if pin == "" {
		return "needed"
	}
	s.badPins = append(s.badPins, time.Now())
	return "wrong"
}

func isLoopback(remote string) bool {
	host, _, _ := net.SplitHostPort(remote)
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

// hostAllowed blocks web sites from reaching the app through a DNS name that
// points at this PC.
func hostAllowed(h string) bool {
	if host, _, err := net.SplitHostPort(h); err == nil {
		h = host
	}
	name, _ := os.Hostname()
	h = strings.ToLower(strings.Trim(h, "[]"))
	name = strings.ToLower(name)
	return net.ParseIP(h) != nil || h == "localhost" || (name != "" && (h == name || h == name+".local"))
}

var eventName = regexp.MustCompile(`^[A-Za-z0-9_.#:]{2,128}$`)

func (s *server) serveWS(w http.ResponseWriter, r *http.Request) {
	// Only this app's own page and the project's web site may connect.
	up := websocket.Upgrader{CheckOrigin: func(r *http.Request) bool {
		o := r.Header.Get("Origin")
		return o == "" || o == siteOrigin || strings.EqualFold(o, "http://"+r.Host)
	}}
	ws, err := up.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer ws.Close()
	ws.SetReadLimit(4096)
	c := &client{ws: ws}
	if !isLoopback(r.RemoteAddr) {
		if why := s.checkPin(r.URL.Query().Get("pin")); why != "" {
			c.send(msg{"t": "auth", "why": why})
			return
		}
	}
	c.send(s.info())
	s.mu.Lock()
	s.clients[c] = true
	s.mu.Unlock()
	s.sim.mu.Lock()
	list, log := s.sim.cockpit(), s.sim.landingLog()
	s.sim.mu.Unlock()
	c.send(list)
	c.send(log)

	held := map[string]bool{} // springy controls this device is holding
	defer func() {
		s.mu.Lock()
		delete(s.clients, c)
		s.mu.Unlock()
		for k := range held {
			s.sim.axis(k, 0)
		}
	}()

	for {
		// The page pings every second; if a phone drops off the Wi-Fi we
		// notice quickly and let go of the stick and brakes.
		ws.SetReadDeadline(time.Now().Add(4 * time.Second))
		var in struct {
			T string  `json:"t"`
			N string  `json:"n"`
			H string  `json:"h"`
			V float64 `json:"v"`
			Place
		}
		if err := ws.ReadJSON(&in); err != nil {
			return
		}
		switch in.T {
		case "ev":
			if !eventName.MatchString(in.N) || in.V < -(1<<31) || in.V >= 1<<32 {
				err = fmt.Errorf("that isn't a valid command")
			} else {
				err = s.sim.event(in.N, int32(uint32(int64(in.V))))
			}
		case "tp":
			err = s.sim.teleport(in.Place)
		case "fail":
			s.sim.fail(in.N)
		case "clear":
			s.sim.mu.Lock()
			s.sim.landings = nil
			s.sim.landingVer++
			saveLandings(nil)
			s.sim.mu.Unlock()
		case "in":
			err = s.sim.input(in.H, in.V)
		case "axis":
			err = s.sim.axis(in.N, in.V)
			for _, a := range axes {
				if a.key == in.N && a.spring {
					if in.V != 0 {
						held[in.N] = true
					} else {
						delete(held, in.N)
					}
				}
			}
		}
		if err != nil {
			c.send(msg{"t": "err", "msg": "Not sent: " + err.Error()})
			err = nil
		}
	}
}

func lanIPs() []string {
	var out []string
	// No traffic is sent; this just asks Windows which address it would use.
	if c, err := net.Dial("udp4", "192.0.2.1:9"); err == nil {
		out = append(out, c.LocalAddr().(*net.UDPAddr).IP.String())
		c.Close()
	}
	addrs, _ := net.InterfaceAddrs()
	for _, a := range addrs {
		n, ok := a.(*net.IPNet)
		if !ok || n.IP.To4() == nil || !n.IP.IsPrivate() {
			continue
		}
		if ip := n.IP.String(); len(out) == 0 || ip != out[0] {
			out = append(out, ip)
		}
	}
	return out
}

func (s *server) info() msg {
	urls := []string{}
	for _, ip := range lanIPs() {
		urls = append(urls, fmt.Sprintf("http://%s:%d", ip, s.port))
	}
	out := msg{"t": "info", "version": version, "pin": s.pin, "urls": urls}
	if len(urls) > 0 {
		if png, err := qrcode.Encode(urls[0]+"/#pin="+s.pin, qrcode.Medium, 480); err == nil {
			out["qr"] = "data:image/png;base64," + base64.StdEncoding.EncodeToString(png)
		}
	}
	return out
}

// configPath is where a settings file lives, creating the folder if needed.
func configPath(name string) string {
	dir, err := os.UserConfigDir()
	if err != nil {
		return name
	}
	dir = filepath.Join(dir, "SimRemote")
	os.MkdirAll(dir, 0o700)
	return filepath.Join(dir, name)
}

// loadPin keeps the same PIN between runs so paired phones stay paired.
func loadPin() string {
	path := configPath("config.json")
	var cfg struct {
		Pin string `json:"pin"`
	}
	if b, err := os.ReadFile(path); err == nil && json.Unmarshal(b, &cfg) == nil && len(cfg.Pin) == 6 {
		return cfg.Pin
	}
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		panic(err)
	}
	cfg.Pin = fmt.Sprintf("%06d", n)
	b, _ := json.Marshal(cfg)
	os.WriteFile(path, b, 0o600)
	return cfg.Pin
}

// startPage is what opens on this PC: the public web site, told to connect to
// this app, or the app's own copy of the page when the site can't be reached.
func startPage(site string, port int, local bool) string {
	if !local {
		cl := http.Client{Timeout: 4 * time.Second}
		if r, err := cl.Get(site); err == nil {
			r.Body.Close()
			if r.StatusCode == http.StatusOK {
				return fmt.Sprintf("%s#connect=%d", site, port)
			}
		}
	}
	return fmt.Sprintf("http://localhost:%d", port)
}

func alreadyRunning(port int) bool {
	cl := http.Client{Timeout: time.Second}
	r, err := cl.Get(fmt.Sprintf("http://127.0.0.1:%d/whoami", port))
	if err != nil {
		return false
	}
	defer r.Body.Close()
	return r.Header.Get("X-Sim-Remote") != ""
}

func main() {
	port := flag.Int("port", 8642, "web page port")
	simAddr := flag.String("sim", "", "SimConnect host:port (default: the simulator on this PC)")
	noBrowser := flag.Bool("no-browser", false, "don't open the web page on start")
	local := flag.Bool("local", false, "open the page from this PC instead of the web site")
	flag.Parse()

	var ln net.Listener
	var err error
	for p := *port; p < *port+10; p++ {
		if ln, err = net.Listen("tcp4", fmt.Sprintf(":%d", p)); err == nil {
			*port = p
			break
		}
		if alreadyRunning(p) {
			fmt.Println("Sim Remote is already running. Opening its page.")
			openBrowser(startPage(sitePage, p, *local))
			time.Sleep(2 * time.Second)
			return
		}
	}
	if err != nil {
		fmt.Println("Could not start:", err)
		time.Sleep(15 * time.Second)
		os.Exit(1)
	}

	s := &server{pin: loadPin(), port: *port, clients: map[*client]bool{}}
	s.sim = &Sim{addr: *simAddr, landings: loadLandings(), onError: func(e string) { s.broadcast(msg{"t": "err", "msg": e}) }}

	fmt.Printf("\n  SIM REMOTE %s\n\n", version)
	fmt.Printf("  On this PC:          %s\n", sitePage)
	fmt.Printf("  Without internet:    http://localhost:%d\n", *port)
	for _, ip := range lanIPs() {
		fmt.Printf("  On a phone/tablet:   http://%s:%d\n", ip, *port)
	}
	fmt.Printf("  PIN for devices:     %s\n\n", s.pin)
	fmt.Println("  Keep this window open while you fly. Close it to stop.")
	fmt.Println("  Waiting for Microsoft Flight Simulator...")

	go s.sim.run()
	go s.sim.holdFailures()
	go s.pump()

	web, _ := fs.Sub(webFiles, "web")
	files := http.FileServerFS(web)
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !hostAllowed(r.Host) {
			http.Error(w, "Open this page by its address, not a name.", http.StatusForbidden)
			return
		}
		w.Header().Set("X-Sim-Remote", version)
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("X-Frame-Options", "DENY")
		switch r.URL.Path {
		case "/ws":
			s.serveWS(w, r)
		case "/whoami":
		default:
			files.ServeHTTP(w, r)
		}
	})
	if !*noBrowser {
		go func() { openBrowser(startPage(sitePage, *port, *local)) }()
	}
	srv := &http.Server{Handler: h, ReadHeaderTimeout: 10 * time.Second}
	fmt.Println(srv.Serve(ln))
}
