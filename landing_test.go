package main

import (
	"math"
	"testing"
	"time"
)

type flight struct {
	t    tracker
	now  time.Time
	v    map[string]float64
	done []*Landing
}

func (f *flight) fly(d time.Duration, change map[string]float64) {
	for k, x := range change {
		f.v[k] = x
	}
	for end := f.now.Add(d); f.now.Before(end); f.now = f.now.Add(50 * time.Millisecond) {
		if l := f.t.step(f.now, f.v, "Test"); l != nil {
			f.done = append(f.done, l)
		}
	}
}

func newFlight() *flight {
	return &flight{now: time.Unix(1e9, 0), v: map[string]float64{"lat": 47, "lon": -122, "g": 1}}
}

func TestLandings(t *testing.T) {
	air := map[string]float64{"ground": 0, "agl": 400, "vs": -300, "ias": 70}
	down := map[string]float64{"ground": 1, "agl": 0, "vs": 0, "g": 1.4, "tdV": -4}

	f := newFlight()
	f.fly(20*time.Second, air)
	f.fly(time.Second, down)
	f.fly(5*time.Second, map[string]float64{"g": 1})
	if len(f.done) != 1 || math.Abs(f.done[0].Rate-240) > .1 || f.done[0].G != 1.4 || f.done[0].IAS != 70 || f.done[0].Bounces != 0 {
		t.Fatalf("normal landing: %+v", f.done)
	}

	f = newFlight()
	f.fly(20*time.Second, air)
	f.fly(500*time.Millisecond, down)
	f.fly(time.Second, map[string]float64{"ground": 0, "agl": 4})
	f.fly(6*time.Second, map[string]float64{"ground": 1, "tdV": -6})
	if len(f.done) != 1 || f.done[0].Bounces != 1 || math.Abs(f.done[0].Rate-360) > .1 {
		t.Fatalf("bounce should be one landing: %+v", f.done)
	}

	f = newFlight()
	f.fly(20*time.Second, air)
	f.fly(2*time.Second, down)
	f.fly(15*time.Second, air)
	f.fly(6*time.Second, down)
	if len(f.done) != 2 {
		t.Fatalf("touch and go, then landing: %d", len(f.done))
	}

	f = newFlight()
	f.fly(20*time.Second, map[string]float64{"ground": 1})
	f.fly(3*time.Second, air)
	f.fly(6*time.Second, down)
	if len(f.done) != 0 {
		t.Fatal("a short hop isn't a landing")
	}

	f = newFlight()
	f.fly(20*time.Second, air)
	f.fly(6*time.Second, map[string]float64{"ground": 1, "lat": 40})
	if len(f.done) != 0 {
		t.Fatal("teleporting onto a runway isn't a landing")
	}
}
