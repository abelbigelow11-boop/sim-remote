// mocksim is a stand-in for the simulator's SimConnect server, for testing
// Sim Remote without Flight Simulator. It understands just enough of the
// protocol to answer data requests and toggle a few switches.
package main

import (
	"bytes"
	"encoding/binary"
	"encoding/hex"
	"flag"
	"fmt"
	"io"
	"log"
	"math"
	"net"
	"strings"
	"sync"
	"time"
)

var toggles = map[string]string{
	"GEAR_TOGGLE": "GEAR HANDLE POSITION", "AP_MASTER": "AUTOPILOT MASTER", "PARKING_BRAKES": "BRAKE PARKING POSITION",
	"AP_HDG_HOLD": "AUTOPILOT HEADING LOCK", "AP_ALT_HOLD": "AUTOPILOT ALTITUDE LOCK", "TOGGLE_NAV_LIGHTS": "LIGHT NAV",
	"TOGGLE_FLIGHT_DIRECTOR": "AUTOPILOT FLIGHT DIRECTOR ACTIVE",
}
var sets = map[string]string{
	"HEADING_BUG_SET": "AUTOPILOT HEADING LOCK DIR", "AP_ALT_VAR_SET_ENGLISH": "AUTOPILOT ALTITUDE LOCK VAR",
	"AP_VS_VAR_SET_ENGLISH": "AUTOPILOT VERTICAL HOLD VAR", "AP_SPD_VAR_SET": "AUTOPILOT AIRSPEED HOLD VAR",
}
var scaled = map[string]string{"THROTTLE_SET": "GENERAL ENG THROTTLE LEVER POSITION:1", "SPOILERS_SET": "SPOILERS HANDLE POSITION"}

func main() {
	addr := flag.String("listen", "127.0.0.1:5111", "address")
	dump := flag.Bool("dump", false, "print each packet as hex")
	title := flag.String("title", "Twin Otter Demo", "aircraft title")
	engType := flag.Float64("engine-type", 5, "0 piston, 1 jet, 2 none, 5 turboprop")
	flag.Parse()
	accept, err := listen(*addr)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("mock simulator on", *addr)
	for {
		c, err := accept()
		if err != nil {
			log.Fatal(err)
		}
		go serve(c, *dump, *title, *engType)
	}
}

func listenTCP(addr string) (func() (io.ReadWriteCloser, error), error) {
	l, err := net.Listen("tcp", addr)
	if err != nil {
		return nil, err
	}
	return func() (io.ReadWriteCloser, error) { return l.Accept() }, nil
}

type datum struct {
	id   uint32
	name string
	typ  uint32
}

func serve(c io.ReadWriteCloser, dump bool, title string, engType float64) {
	defer c.Close()
	v := map[string]float64{
		"AIRSPEED INDICATED": 118, "GROUND VELOCITY": 124, "INDICATED ALTITUDE": 4480, "PLANE ALT ABOVE GROUND": 3120, "VERTICAL SPEED": 520,
		"PLANE HEADING DEGREES MAGNETIC": 274, "PLANE HEADING DEGREES TRUE": 290, "PLANE PITCH DEGREES": -5, "PLANE BANK DEGREES": -12, "IS GEAR RETRACTABLE": 1, "GEAR HANDLE POSITION": 1,
		"GEAR CENTER POSITION": 100, "GEAR LEFT POSITION": 100, "GEAR RIGHT POSITION": 100, "FLAPS HANDLE INDEX": 1, "FLAPS NUM HANDLE POSITIONS": 3,
		"NUMBER OF ENGINES": 2, "GENERAL ENG THROTTLE LEVER POSITION:1": 72, "GENERAL ENG THROTTLE LEVER POSITION:2": 72, "GENERAL ENG COMBUSTION:1": 1, "GENERAL ENG COMBUSTION:2": 1,
		"GENERAL ENG RPM:1": 2410, "GENERAL ENG RPM:2": 2405, "ENG FUEL FLOW GPH:1": 11.2, "ENG FUEL FLOW GPH:2": 11.1, "FUEL TOTAL QUANTITY": 88.4, "FUEL TOTAL CAPACITY": 144,
		"AUTOPILOT HEADING LOCK DIR": 280, "AUTOPILOT ALTITUDE LOCK VAR": 6000, "AUTOPILOT VERTICAL HOLD VAR": 500, "AUTOPILOT AIRSPEED HOLD VAR": 120,
		"COM ACTIVE FREQUENCY:1": 118.3, "COM STANDBY FREQUENCY:1": 121.5, "NAV ACTIVE FREQUENCY:1": 110.5, "NAV STANDBY FREQUENCY:1": 113.9, "TRANSPONDER CODE:1": 1200,
		"KOHLSMAN SETTING HG": 29.92, "SIMULATION RATE": 1, "CAMERA STATE": 2, "LIGHT NAV": 1, "LIGHT BEACON": 1, "ELECTRICAL MASTER BATTERY": 1,
	}
	v["ENGINE TYPE"], v["AUTOPILOT AVAILABLE"], v["FLAPS AVAILABLE"] = engType, 1, 1
	v["DESIGN SPEED VS0"], v["DESIGN SPEED VS1"], v["DESIGN SPEED CLIMB"] = 58, 73, 100
	if engType == 2 {
		v["NUMBER OF ENGINES"] = 0
	}
	inputs := []string{"LIGHTING_LANDING_1", "AIRLINER_AUTOBRAKE", "FUEL_PUMP_1", "ENGINE_IGNITION_1", "HANDLING_FLAPS", "PROP_SYNC", "ELECTRICAL_BUS_TIE", "OXYGEN_SUPPLY"}
	ival := make([]float64, len(inputs))
	v["PLANE LATITUDE"], v["PLANE LONGITUDE"], v["G FORCE"] = 47.5, -122.3, 1
	var mu sync.Mutex
	defs := map[uint32][]datum{}
	events := map[uint32]string{}
	reply := func(typ uint32, body []byte) {
		h := make([]byte, 12)
		binary.LittleEndian.PutUint32(h, uint32(12+len(body)))
		binary.LittleEndian.PutUint32(h[4:], 5)
		binary.LittleEndian.PutUint32(h[8:], typ)
		c.Write(append(h, body...))
	}
	w := func(a ...any) []byte {
		var b bytes.Buffer
		for _, x := range a {
			binary.Write(&b, binary.LittleEndian, x)
		}
		return b.Bytes()
	}
	u := func(b []byte, i int) uint32 { return binary.LittleEndian.Uint32(b[i:]) }
	s := func(b []byte, i int) string { return strings.TrimRight(string(b[i:i+256]), "\x00") }
	for {
		h := make([]byte, 16)
		if _, err := io.ReadFull(c, h); err != nil {
			fmt.Println("client gone:", err)
			return
		}
		b := make([]byte, u(h, 0)-16)
		io.ReadFull(c, b)
		if dump {
			fmt.Println("PKT", hex.EncodeToString(append(h, b...)))
		}
		mu.Lock()
		switch u(h, 8) & 0xff {
		case 1:
			name := make([]byte, 256)
			copy(name, "Mock Simulator")
			reply(2, w(name, make([]byte, 40)))
		case 4:
			if strings.HasPrefix(s(b, 4), "BOGUS") {
				reply(1, w(uint32(7), u(h, 12), uint32(0)))
			}
			events[u(b, 0)] = s(b, 4)
		case 5:
			n, val := events[u(b, 4)], int32(u(b, 8))
			fmt.Println("EVENT", n, val)
			if i := strings.TrimSuffix(strings.TrimPrefix(n, "TOGGLE_ENGINE"), "_FAILURE"); len(i) == 1 {
				v["ENG FAILED:"+i] = 1 - v["ENG FAILED:"+i]
				v["GENERAL ENG COMBUSTION:"+i] = 0
			} else if n == "FLAPS_UP" {
				v["FLAPS HANDLE INDEX"] = 0
			} else if n == "THROTTLE1_SET" {
				v["GENERAL ENG THROTTLE LEVER POSITION:1"] = float64(val) / 163.83
			} else if n == "MOCK_HOP" { // meters ahead
				a := v["PLANE HEADING DEGREES TRUE"] * math.Pi / 180
				v["PLANE LATITUDE"] += float64(val) * math.Cos(a) / 111320
				v["PLANE LONGITUDE"] += float64(val) * math.Sin(a) / 111320 / math.Cos(v["PLANE LATITUDE"]*math.Pi/180)
			} else if n == "MOCK_WIND" { // speed * 1000 + direction
				v["AMBIENT WIND VELOCITY"], v["AMBIENT WIND DIRECTION"] = float64(val/1000), float64(val%1000)
			} else if k := toggles[n]; k != "" {
				v[k] = 1 - v[k]
			} else if n == "MOCK_TOUCHDOWN" { // value = feet per minute
				v["SIM ON GROUND"], v["PLANE ALT ABOVE GROUND"], v["PLANE TOUCHDOWN NORMAL VELOCITY"], v["G FORCE"] = 1, 0, -float64(val)/60, 1.2
			} else if k := sets[n]; k != "" {
				v[k] = float64(val)
			} else if k := scaled[n]; k != "" {
				v[k] = float64(val) / 163.83
			}
		case 0x0c:
			d := u(b, 0)
			// One rejected variable, to prove the rest stay aligned.
			if s(b, 4) == "LIGHT RECOGNITION" {
				reply(1, w(uint32(7), u(h, 12), uint32(0)))
				break
			}
			defs[d] = append(defs[d], datum{u(b, 524), s(b, 4), u(b, 516)})
		case 0x0e:
			req, def, flags := u(b, 0), u(b, 4), u(b, 16)
			go func() {
				for range time.Tick(80 * time.Millisecond) {
					mu.Lock()
					body := w(req, uint32(1), def, flags, uint32(1), uint32(1), uint32(len(defs[def])))
					for _, x := range defs[def] {
						if x.typ == 9 {
							t := make([]byte, 256)
							copy(t, map[string]string{"TITLE": title, "CATEGORY": "Airplane"}[x.name])
							body = append(body, t...)
						} else {
							body = append(body, w(x.id, math.Float64bits(v[x.name]))...)
						}
					}
					reply(8, body)
					mu.Unlock()
					if _, err := c.Write(nil); err != nil {
						return
					}
				}
			}()
		case 0x4f:
			// Two chunks, like the real thing does for long lists.
			for k := 0; k < 2; k++ {
				part := inputs[k*4 : k*4+4]
				body := w(u(b, 0), uint32(len(part)), uint32(k), uint32(2))
				for i, n := range part {
					name := make([]byte, 64)
					copy(name, n)
					body = append(body, w(name, uint64(1<<60+k*4+i), uint32(0))...)
				}
				reply(34, body)
			}
		case 0x50:
			reply(35, w(u(b, 0), uint32(0), ival[int(b[4])]))
		case 0x51:
			val := math.Float64frombits(binary.LittleEndian.Uint64(b[12:]))
			ival[int(b[0])] = val
			fmt.Printf("INPUT %s %.3f\n", inputs[int(b[0])], val)
			reply(36, w(b[:8], uint32(0), val))
		case 0x10:
			val := math.Float64frombits(binary.LittleEndian.Uint64(b[20:]))
			n := defs[u(b, 0)][0].name
			if n == "Initial Position" {
				f := func(i int) float64 { return math.Float64frombits(binary.LittleEndian.Uint64(b[20+8*i:])) }
				fmt.Printf("PLACE %.5f %.5f alt %.0f hdg %.1f ground %d speed %d\n", f(0), f(1), f(2), f(5), u(b, 68), int32(u(b, 72)))
				v["PLANE LATITUDE"], v["PLANE LONGITUDE"], v["INDICATED ALTITUDE"] = f(0), f(1), f(2)
				v["PLANE HEADING DEGREES TRUE"], v["GPS GROUND TRUE TRACK"], v["SIM ON GROUND"] = f(5), f(5), float64(u(b, 68))
				v["PLANE HEADING DEGREES MAGNETIC"] = math.Mod(f(5)+344, 360)
				break
			}
			fmt.Printf("SET %s %.3f\n", n, val)
			v[n] = val
		}
		mu.Unlock()
	}
}
