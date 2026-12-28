package main

// A minimal SimConnect client that speaks the wire protocol directly, so no
// SimConnect.dll is needed. Works with MSFS 2020 and 2024.

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"math"
	"net"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	protocolVersion = 5 // "KittyHawk", accepted by both MSFS 2020 and 2024

	opOpen         = 0x01
	opMapEvent     = 0x04
	opTransmit     = 0x05
	opAddToDef     = 0x0c
	opRequestData  = 0x0e
	opSetData      = 0x10
	opSubscribeSys = 0x17

	opEnumInputs = 0x4f
	opGetInput   = 0x50
	opSetInput   = 0x51
	opSubInput   = 0x52

	recvException = 1
	recvOpen      = 2
	recvQuit      = 3
	recvEvent     = 4
	recvSimData   = 8
	recvInputList = 34
	recvInputGet  = 35
	recvInputSub  = 36

	typeFloat64   = 4
	typeString256 = 9
	typeInitPos   = 12

	unused = 0xffffffff
)

type simConn struct {
	c      net.Conn
	mu     sync.Mutex
	sent   uint32
	labels map[uint32]string // recent packet ids, to explain errors
}

func str256(s string) []byte {
	b := make([]byte, 256)
	copy(b[:255], s)
	return b
}

func (s *simConn) send(op uint32, label string, fields ...any) error {
	var body bytes.Buffer
	for _, f := range fields {
		binary.Write(&body, binary.LittleEndian, f)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	id := s.sent
	s.sent++
	s.labels[id] = label
	delete(s.labels, id-1024)
	pkt := make([]byte, 16, 16+body.Len())
	binary.LittleEndian.PutUint32(pkt[0:], uint32(16+body.Len()))
	binary.LittleEndian.PutUint32(pkt[4:], protocolVersion)
	binary.LittleEndian.PutUint32(pkt[8:], 0xf0000000|op)
	binary.LittleEndian.PutUint32(pkt[12:], id)
	s.c.SetWriteDeadline(time.Now().Add(5 * time.Second))
	_, err := s.c.Write(append(pkt, body.Bytes()...))
	if err != nil {
		s.c.Close()
	}
	return err
}

func (s *simConn) label(id uint32) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.labels[id]
}

func (s *simConn) open(app string) error {
	return s.send(opOpen, "open", str256(app), uint32(0), byte(0), []byte("HK\x00"),
		uint32(11), uint32(0), uint32(62651), uint32(3))
}

func (s *simConn) mapEvent(id uint32, name string) error {
	return s.send(opMapEvent, name, id, str256(name))
}

func (s *simConn) transmit(id uint32, name string, value int32) error {
	// Group 1 = highest priority, flag 0x10 = "group id is a priority".
	return s.send(opTransmit, name, uint32(0), id, value, uint32(1), uint32(0x10))
}

func (s *simConn) addToDef(def uint32, name, unit string, typ, datum uint32) error {
	return s.send(opAddToDef, name, def, str256(name), str256(unit), typ, float32(0), datum)
}

func (s *simConn) requestData(req, def, period, flags, interval uint32) error {
	return s.send(opRequestData, "data request", req, def, uint32(0), period, flags, uint32(0), interval, uint32(0))
}

func (s *simConn) setData(def uint32, name string, v float64) error {
	return s.send(opSetData, name, def, uint32(0), uint32(0), uint32(1), uint32(8), v)
}

// place moves the aircraft (the SDK's SIMCONNECT_DATA_INITPOSITION).
func (s *simConn) place(p Place) error {
	ground := uint32(0)
	if p.Ground {
		ground = 1
	}
	return s.send(opSetData, "Initial Position", uint32(defPos), uint32(0), uint32(0), uint32(1), uint32(56),
		p.Lat, p.Lon, p.Alt, float64(0), float64(0), p.Heading, ground, int32(p.Speed))
}

func (s *simConn) subscribe(id uint32, name string) error {
	return s.send(opSubscribeSys, name, id, str256(name))
}

// Input events are the aircraft's own cockpit switches and knobs.
func (s *simConn) enumInputs(req uint32) error {
	return s.send(opEnumInputs, "cockpit control list", req)
}
func (s *simConn) getInput(req uint32, hash uint64) error {
	return s.send(opGetInput, "cockpit control value", req, hash)
}
func (s *simConn) setInput(hash uint64, name string, v float64) error {
	return s.send(opSetInput, name, hash, uint32(8), v)
}
func (s *simConn) subInputs() error {
	return s.send(opSubInput, "cockpit control updates", uint64(0)) // 0 = all
}

// read returns the next message type and its payload.
func (s *simConn) read() (uint32, []byte, error) {
	var h [12]byte
	if _, err := io.ReadFull(s.c, h[:]); err != nil {
		return 0, nil, err
	}
	size := binary.LittleEndian.Uint32(h[0:])
	if size < 12 || size > 1<<20 {
		return 0, nil, fmt.Errorf("bad packet size %d", size)
	}
	body := make([]byte, size-12)
	if _, err := io.ReadFull(s.c, body); err != nil {
		return 0, nil, err
	}
	return binary.LittleEndian.Uint32(h[8:]), body, nil
}

func u32(b []byte, i int) uint32 {
	if len(b) < i*4+4 {
		return 0
	}
	return binary.LittleEndian.Uint32(b[i*4:])
}

func cstr(b []byte) string {
	if i := bytes.IndexByte(b, 0); i >= 0 {
		b = b[:i]
	}
	return string(bytes.ToValidUTF8(b, []byte("?")))
}

const (
	defMain, defTitle, defPos, defAxis = 1, 2, 3, 100
	evPause, evFirst                   = 1, 1000
)

// Place is somewhere to move the aircraft to.
type Place struct {
	Lat     float64 `json:"lat"`
	Lon     float64 `json:"lon"`
	Alt     float64 `json:"alt"` // feet above sea level
	Heading float64 `json:"hdg"` // true degrees
	Speed   float64 `json:"spd"` // knots
	Ground  bool    `json:"ground"`
}

// Input is one of the aircraft's own cockpit controls.
type Input struct {
	Hash  string   `json:"h"`
	Name  string   `json:"n"`
	Value *float64 `json:"v"`
	hash  uint64
}

// Sim keeps a connection to the simulator alive and holds the latest state.
type Sim struct {
	addr string // optional host:port override

	mu         sync.Mutex
	conn       *simConn
	simName    string
	aircraft   string
	atcModel   string
	category   string
	inputs     []*Input
	byHash     map[uint64]*Input
	listGen    uint32             // request id of the current cockpit control list
	listVer    int                // bumped when the list changes
	changed    map[string]float64 // values since the last broadcast
	paused     bool
	values     map[string]float64
	eventIDs   map[string]uint32
	onError    func(string)
	track      tracker
	landings   []Landing
	landingVer int
	failing    *failures
	lastError  map[string]time.Time
	lastDial   string
}

func (m *Sim) run() {
	for {
		err := m.session()
		m.mu.Lock()
		was := m.conn != nil
		m.conn, m.values, m.aircraft, m.simName, m.paused = nil, nil, "", "", false
		m.atcModel, m.category = "", ""
		m.clearInputs()
		m.track, m.failing = tracker{}, nil
		m.mu.Unlock()
		if was {
			fmt.Println("  Disconnected from the simulator:", err)
			fmt.Println("  Waiting for it to come back...")
		}
		time.Sleep(3 * time.Second)
	}
}

func (m *Sim) session() error {
	c, err := dialSim(m.addr)
	if err != nil {
		// "Not found" just means the simulator isn't running yet.
		if t := err.Error(); !errors.Is(err, fs.ErrNotExist) && t != m.lastDial {
			fmt.Println("  Can't reach the simulator yet:", t)
			m.lastDial = t
		}
		return err
	}
	defer c.Close()
	s := &simConn{c: c, labels: map[uint32]string{}}
	if err := s.open("Sim Remote"); err != nil {
		return err
	}
	c.SetReadDeadline(time.Now().Add(10 * time.Second))
	for {
		typ, b, err := s.read()
		if err != nil {
			return err
		}
		switch typ {
		case recvOpen:
			c.SetReadDeadline(time.Time{})
			if err := m.setup(s, cstr(b[:min(256, len(b))])); err != nil {
				return err
			}
		case recvQuit:
			return errors.New("the simulator closed")
		case recvException:
			m.exception(s, u32(b, 0), u32(b, 1))
		case recvEvent:
			if u32(b, 1) == evPause {
				m.mu.Lock()
				m.paused = u32(b, 2) != 0
				m.mu.Unlock()
			}
		case recvSimData:
			m.data(s, b)
		case recvInputList:
			m.inputList(s, b)
		case recvInputGet:
			// request id, type (0 = number), value
			if len(b) >= 16 && u32(b, 1) == 0 {
				m.mu.Lock()
				if i := int(u32(b, 0) - m.listGen - 1); i >= 0 && i < len(m.inputs) {
					m.setValue(m.inputs[i], f64(b[8:]))
				}
				m.mu.Unlock()
			}
		case recvInputSub:
			// hash, type (0 = number), value
			if len(b) >= 20 && u32(b, 2) == 0 {
				m.mu.Lock()
				if in := m.byHash[binary.LittleEndian.Uint64(b)]; in != nil {
					m.setValue(in, f64(b[12:]))
				}
				m.mu.Unlock()
			}
		}
	}
}

func (m *Sim) setup(s *simConn, name string) error {
	for i, v := range simVars {
		if err := s.addToDef(defMain, v.name, v.unit, typeFloat64, uint32(i)); err != nil {
			return err
		}
	}
	for _, n := range []string{"TITLE", "ATC MODEL", "CATEGORY"} {
		s.addToDef(defTitle, n, "", typeString256, unused)
	}
	s.addToDef(defPos, "Initial Position", "", typeInitPos, unused)
	for i, a := range axes {
		s.addToDef(defAxis+uint32(i), a.name, a.unit, typeFloat64, unused)
	}
	s.subscribe(evPause, "Pause")
	s.subInputs()
	// Every 3rd visual frame, tagged: a variable the sim rejects then can't
	// shift the others out of place.
	s.requestData(defMain, defMain, 2, 0x2, 3)
	if err := s.requestData(defTitle, defTitle, 4, 0x1, 0); err != nil {
		return err
	}
	m.mu.Lock()
	m.conn, m.simName, m.values, m.eventIDs = s, name, map[string]float64{}, map[string]uint32{}
	m.mu.Unlock()
	fmt.Println("  Connected to", name)
	return nil
}

func f64(b []byte) float64 { return math.Float64frombits(binary.LittleEndian.Uint64(b)) }

func (m *Sim) clearInputs() {
	m.inputs, m.byHash, m.changed = nil, map[uint64]*Input{}, map[string]float64{}
	m.listVer++
}

func (m *Sim) setValue(in *Input, v float64) {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return
	}
	in.Value = &v
	m.changed[in.Hash] = v
}

const inputSize = 64 + 8 + 4

func (m *Sim) inputList(s *simConn, b []byte) {
	if len(b) < 16 {
		return
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if u32(b, 0) != m.listGen {
		return // an answer about the previous aircraft
	}
	entry, outOf := u32(b, 2), u32(b, 3)
	for p := b[16:]; len(p) >= inputSize && len(m.inputs) < 5000; p = p[inputSize:] {
		h := binary.LittleEndian.Uint64(p[64:])
		if m.byHash[h] != nil || binary.LittleEndian.Uint32(p[72:]) != 0 {
			continue // duplicates and text-only controls
		}
		in := &Input{Hash: strconv.FormatUint(h, 10), Name: cstr(p[:64]), hash: h}
		m.byHash[h] = in
		m.inputs = append(m.inputs, in)
	}
	m.listVer++
	if entry+1 < outOf {
		return
	}
	// The whole list is here: ask for the current values, gently.
	list, gen := append([]*Input(nil), m.inputs...), m.listGen
	go func() {
		for i, in := range list {
			m.mu.Lock()
			stale := m.conn != s || m.listGen != gen
			m.mu.Unlock()
			if stale || s.getInput(gen+1+uint32(i), in.hash) != nil {
				return
			}
			time.Sleep(4 * time.Millisecond)
		}
	}()
}

// newAircraft asks for the cockpit control list. The sim fills it in while the
// aircraft loads, so ask again a little later too.
func (m *Sim) newAircraft(s *simConn, title string) {
	for _, wait := range []time.Duration{2, 15, 45} {
		time.Sleep(wait * time.Second)
		m.mu.Lock()
		if m.conn != s || m.aircraft != title {
			m.mu.Unlock()
			return
		}
		m.listGen += 10000
		m.clearInputs()
		gen := m.listGen
		m.mu.Unlock()
		if s.enumInputs(gen) != nil {
			return
		}
		time.Sleep(3 * time.Second)
		m.mu.Lock()
		found := len(m.inputs)
		m.mu.Unlock()
		if found > 0 {
			return
		}
	}
}

func (m *Sim) input(hash string, v float64) error {
	h, err := strconv.ParseUint(hash, 10, 64)
	if err != nil {
		return errors.New("unknown cockpit control")
	}
	m.mu.Lock()
	s, in := m.conn, m.byHash[h]
	m.mu.Unlock()
	if s == nil {
		return errors.New("the simulator isn't connected")
	}
	if in == nil {
		return errors.New("this aircraft doesn't have that control")
	}
	return s.setInput(h, in.Name, v)
}

func (m *Sim) data(s *simConn, b []byte) {
	const head = 28
	if len(b) < head {
		return
	}
	req, count, p := u32(b, 0), int(u32(b, 6)), b[head:]
	m.mu.Lock()
	defer m.mu.Unlock()
	switch req {
	case defTitle:
		var t [3]string
		for i := range t {
			if len(p) >= 256 {
				t[i], p = cstr(p[:256]), p[256:]
			}
		}
		if t[0] != m.aircraft {
			m.clearInputs()
			m.track, m.failing = tracker{}, nil
			m.listGen += 10000
			go m.newAircraft(s, t[0])
			if t[0] != "" {
				fmt.Println("  Aircraft:", t[0])
			}
		}
		m.aircraft, m.atcModel, m.category = t[0], t[1], t[2]
	case defMain:
		for ; count > 0 && len(p) >= 12; count-- {
			id := binary.LittleEndian.Uint32(p)
			v := math.Float64frombits(binary.LittleEndian.Uint64(p[4:]))
			p = p[12:]
			if int(id) < len(simVars) && !math.IsNaN(v) && !math.IsInf(v, 0) {
				round := 1e4
				if k := simVars[id].key; k == "lat" || k == "lon" {
					round = 1e7
				}
				m.values[simVars[id].key] = math.Round(v*round) / round
			}
		}
		m.trackLanding()
	}
}

func (m *Sim) exception(s *simConn, code, sendID uint32) {
	what := s.label(sendID)
	if strings.HasPrefix(what, "cockpit control ") {
		return // older sims and some aircraft don't offer these
	}
	msg := fmt.Sprintf("The simulator rejected %q (error %d)", what, code)
	if code == 7 {
		msg = fmt.Sprintf("The simulator doesn't know %q", what)
	}
	m.mu.Lock()
	if m.lastError == nil {
		m.lastError = map[string]time.Time{}
	}
	recent := time.Since(m.lastError[msg]) < 5*time.Second
	m.lastError[msg] = time.Now()
	m.mu.Unlock()
	if !recent {
		fmt.Println("  Note:", msg)
		m.onError(msg)
	}
}

func (m *Sim) event(name string, value int32) error {
	m.mu.Lock()
	s := m.conn
	if s == nil {
		m.mu.Unlock()
		return errors.New("the simulator isn't connected")
	}
	id, ok := m.eventIDs[name]
	if !ok {
		if len(m.eventIDs) >= 1000 {
			m.mu.Unlock()
			return errors.New("too many different commands, restart Sim Remote")
		}
		id = evFirst + uint32(len(m.eventIDs))
		m.eventIDs[name] = id
		if err := s.mapEvent(id, name); err != nil {
			m.mu.Unlock()
			return err
		}
	}
	m.mu.Unlock()
	return s.transmit(id, name, value)
}

func (m *Sim) teleport(p Place) error {
	m.fail("")
	for _, x := range []float64{p.Lat, p.Lon, p.Alt, p.Heading, p.Speed} {
		if math.IsNaN(x) || math.IsInf(x, 0) {
			return errors.New("that isn't a valid place")
		}
	}
	if math.Abs(p.Lat) > 89.9 || math.Abs(p.Lon) > 180 || p.Alt < -2000 || p.Alt > 100000 || p.Speed < 0 || p.Speed > 1000 {
		return errors.New("that isn't a valid place")
	}
	p.Heading = math.Mod(math.Mod(p.Heading, 360)+360, 360)
	m.mu.Lock()
	s := m.conn
	m.track = tracker{} // arriving on a runway isn't a landing
	m.mu.Unlock()
	if s == nil {
		return errors.New("the simulator isn't connected")
	}
	return s.place(p)
}

func (m *Sim) axis(key string, v float64) error {
	m.mu.Lock()
	s := m.conn
	m.mu.Unlock()
	if s == nil {
		return errors.New("the simulator isn't connected")
	}
	for i, a := range axes {
		if a.key == key {
			if math.IsNaN(v) {
				v = 0
			}
			return s.setData(defAxis+uint32(i), a.name, max(a.min, min(a.max, v)))
		}
	}
	return errors.New("unknown control " + key)
}
