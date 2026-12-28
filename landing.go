package main

import (
	"encoding/json"
	"math"
	"os"
	"time"
)

// Landing holds what was measured at a touchdown. The page turns it into a score.
type Landing struct {
	Time    time.Time `json:"time"`
	Plane   string    `json:"plane"`
	Lat     float64   `json:"lat"`
	Lon     float64   `json:"lon"`
	Heading float64   `json:"hdg"`   // true degrees
	Track   float64   `json:"trk"`   // true degrees over the ground
	IAS     float64   `json:"ias"`   // knots
	GS      float64   `json:"gs"`    // knots
	Rate    float64   `json:"rate"`  // feet per minute, positive = down
	G       float64   `json:"g"`     // highest
	Pitch   float64   `json:"pitch"` // + = nose up
	Bank    float64   `json:"bank"`  // + = right
	Bounces int       `json:"bounces"`
	WindKt  float64   `json:"windKt"`          // average over the last part of the approach
	WindDir float64   `json:"windDir"`         // true degrees, where it comes from
	Held    []string  `json:"held,omitempty"`  // challenge failures that lasted to the landing
	Broke   []string  `json:"broke,omitempty"` // and those that didn't
}

const (
	minAirtime = 10 * time.Second // shorter hops, spawning and teleporting don't count
	minHeight  = 50.0             // feet above the ground
	settle     = 4 * time.Second  // on the ground this long means the landing is over
	maxLogged  = 200
)

// tracker watches the data stream for touchdowns.
type tracker struct {
	started  bool
	ground   bool
	airSince time.Time
	maxAGL   float64
	last     map[string]float64 // newest sample while airborne
	lat, lon float64
	cur      *Landing
	touched  time.Time
	seen     time.Time
	wx, wy   float64 // smoothed wind
}

// step takes one sample and returns a landing once it has finished.
func (t *tracker) step(now time.Time, v map[string]float64, plane string) *Landing {
	ground := v["ground"] != 0
	jumped := t.started && (math.Abs(v["lat"]-t.lat) > .05 || math.Abs(v["lon"]-t.lon) > .05)
	if jumped {
		*t = tracker{}
	}
	t.lat, t.lon = v["lat"], v["lon"]
	if !t.started {
		t.started, t.ground, t.airSince = true, ground, now
	}

	x, y := v["windKt"]*math.Cos(v["windDir"]*math.Pi/180), v["windKt"]*math.Sin(v["windDir"]*math.Pi/180)
	if t.seen.IsZero() {
		t.wx, t.wy = x, y
	} else if !ground {
		k := min(1, now.Sub(t.seen).Seconds()/15)
		t.wx, t.wy = t.wx+(x-t.wx)*k, t.wy+(y-t.wy)*k
	}
	t.seen = now

	switch {
	case !ground:
		if t.ground {
			t.airSince = now
			if t.cur == nil {
				t.maxAGL = 0
			}
		}
		t.maxAGL = max(t.maxAGL, v["agl"])
		t.last = map[string]float64{"vs": v["vs"], "ias": v["ias"], "gs": v["gs"]}
	case !t.ground && t.cur != nil:
		t.cur.Bounces++
		t.touched = now
	case !t.ground && now.Sub(t.airSince) >= minAirtime && t.maxAGL >= minHeight:
		t.cur = &Landing{Time: now, Plane: plane, Lat: v["lat"], Lon: v["lon"], Heading: v["hdgT"], Track: v["trk"],
			IAS: t.last["ias"], GS: t.last["gs"], Rate: math.Abs(t.last["vs"]), G: v["g"], Pitch: -v["pitch"], Bank: -v["bank"],
			WindKt: math.Hypot(t.wx, t.wy), WindDir: math.Mod(math.Atan2(t.wy, t.wx)*180/math.Pi+360, 360)}
		t.touched = now
	}
	t.ground = ground

	if t.cur == nil {
		return nil
	}
	since := now.Sub(t.touched)
	if since <= 2*time.Second {
		t.cur.G = max(t.cur.G, v["g"])
	}
	// The simulator's own touchdown figure is more exact, but arrives slightly late.
	if ground && since >= 200*time.Millisecond && v["tdV"] != 0 {
		if r := math.Abs(v["tdV"]) * 60; t.cur.Bounces == 0 {
			t.cur.Rate = r
		} else {
			t.cur.Rate = max(t.cur.Rate, r)
		}
	}
	if (ground && since >= settle) || (!ground && now.Sub(t.airSince) >= minAirtime) {
		done := t.cur
		t.cur, t.maxAGL = nil, 0
		return done
	}
	return nil
}

func loadLandings() []Landing {
	var l []Landing
	if b, err := os.ReadFile(configPath("landings.json")); err == nil {
		json.Unmarshal(b, &l)
	}
	return l
}

func saveLandings(l []Landing) {
	if b, err := json.Marshal(l); err == nil {
		os.WriteFile(configPath("landings.json"), b, 0o600)
	}
}

// trackLanding is called with the lock held, once per data sample.
func (m *Sim) trackLanding() {
	if m.paused {
		return
	}
	l := m.track.step(time.Now(), m.values, m.aircraft)
	if l == nil {
		return
	}
	if m.failing != nil {
		l.Held, l.Broke = m.failing.result(l.Time)
		go m.fail("") // the challenge is over
	}
	m.landings = append(m.landings, *l)
	if n := len(m.landings) - maxLogged; n > 0 {
		m.landings = m.landings[n:]
	}
	m.landingVer++
	saveLandings(m.landings)
}
