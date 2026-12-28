package main

import (
	"fmt"
	"math"
	"regexp"
	"strings"
	"time"
)

// Failures for landing challenges. The simulator has an engine failure event but
// nothing for stuck ailerons or flaps, and aircraft differ, so each failure is
// caused, held in place, and watched to see that it really held until landing:
//
//	e1 engine 1 fails, eA all engines fail, a ailerons stuck, f flaps stuck up
var failureList = regexp.MustCompile(`^(e1|eA|a|f)(,(e1|eA|a|f)){0,3}$`)

const (
	engineDelay = 10 * time.Second // after the start of the challenge
	engineGrace = 10 * time.Second // to run down
	allowance   = 3 * time.Second  // of use before a failure counts as not held
)

type failures struct {
	mods    []string
	start   time.Time
	last    time.Time
	sent    map[string]time.Time
	toggled map[int]bool
	used    map[string]time.Duration
}

// action is one thing to send to the simulator: an event, or an axis when axis is set.
type action struct {
	event string
	value int32
	axis  string
}

func newFailures(list string, now time.Time) *failures {
	if !failureList.MatchString(list) {
		return nil
	}
	return &failures{mods: strings.Split(list, ","), start: now, last: now, sent: map[string]time.Time{}, toggled: map[int]bool{}, used: map[string]time.Duration{}}
}

func (f *failures) has(m string) bool {
	if f == nil {
		return false
	}
	for _, x := range f.mods {
		if x == m {
			return true
		}
	}
	return false
}

// failed lists the engines that should be dead.
func (f *failures) failed(v map[string]float64) (out []int) {
	n := min(int(v["engines"]), 4)
	if f.has("e1") {
		n = min(n, 1)
	} else if !f.has("eA") {
		n = 0
	}
	for i := 1; i <= n; i++ {
		out = append(out, i)
	}
	return
}

// step looks at the newest values and says what to send.
func (f *failures) step(now time.Time, v map[string]float64) (out []action) {
	dt := min(now.Sub(f.last), time.Second)
	f.last = now
	air, since := v["ground"] == 0, now.Sub(f.start)
	send := func(every time.Duration, a action) {
		k := a.event + a.axis
		if now.Sub(f.sent[k]) >= every {
			f.sent[k] = now
			out = append(out, a)
		}
	}
	use := func(mod string, grace time.Duration) {
		if air && since > grace {
			f.used[mod] += dt
		}
	}
	if f.has("a") {
		if v["ap"] != 0 {
			send(time.Second, action{event: "AUTOPILOT_OFF"}) // it steers with the ailerons
		}
		if a := math.Abs(v["aileron"]); a > .02 {
			send(80*time.Millisecond, action{axis: "aileron"})
			if a > .15 {
				use("a", 2*time.Second)
			}
		}
	}
	if f.has("f") && v["flaps"] > 0 {
		send(500*time.Millisecond, action{event: "FLAPS_UP"})
		use("f", 5*time.Second)
	}
	if since >= engineDelay {
		for _, i := range f.failed(v) {
			mod := "eA"
			if f.has("e1") {
				mod = "e1"
			}
			if !f.toggled[i] {
				f.toggled[i] = true
				if v[fmt.Sprintf("failed%d", i)] == 0 {
					out = append(out, action{event: fmt.Sprintf("TOGGLE_ENGINE%d_FAILURE", i)})
				}
			}
			// Where that does nothing, an engine held at idle is the next best thing.
			if thr := v[fmt.Sprintf("thr%d", i)]; thr > 2 {
				send(80*time.Millisecond, action{event: fmt.Sprintf("THROTTLE%d_SET", i)})
				if i == 1 && thr > 15 && v[fmt.Sprintf("run%d", i)] != 0 {
					use(mod, engineDelay+engineGrace)
				}
			}
		}
	}
	return
}

// result says which failures held until the landing and which didn't.
func (f *failures) result(now time.Time) (held, broke []string) {
	if f == nil {
		return
	}
	for _, m := range f.mods {
		late := (m == "e1" || m == "eA") && now.Sub(f.start) < engineDelay+engineGrace/2
		if f.used[m] > allowance || late {
			broke = append(broke, m)
		} else {
			held = append(held, m)
		}
	}
	return
}

// undo clears engine failures this caused. The engine still has to be restarted.
func (f *failures) undo(v map[string]float64) (out []action) {
	for i := 1; i <= 4; i++ {
		if f != nil && f.toggled[i] && (v[fmt.Sprintf("failed%d", i)] != 0 || v[fmt.Sprintf("run%d", i)] == 0) {
			out = append(out, action{event: fmt.Sprintf("TOGGLE_ENGINE%d_FAILURE", i)})
		}
	}
	return
}

// fail starts the listed failures, replacing any already going. An empty list ends them.
func (m *Sim) fail(list string) {
	m.mu.Lock()
	undo := m.failing.undo(m.values)
	m.failing = newFailures(list, time.Now())
	m.mu.Unlock()
	m.perform(undo)
}

func (m *Sim) perform(list []action) {
	for _, a := range list {
		if a.axis != "" {
			m.axis(a.axis, 0)
		} else {
			m.event(a.event, a.value)
		}
	}
}

func (m *Sim) holdFailures() {
	for range time.Tick(50 * time.Millisecond) {
		m.mu.Lock()
		var do []action
		if m.failing != nil && m.conn != nil && !m.paused {
			do = m.failing.step(time.Now(), m.values)
		}
		m.mu.Unlock()
		m.perform(do)
	}
}
