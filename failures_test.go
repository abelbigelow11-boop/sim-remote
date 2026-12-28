package main

import (
	"reflect"
	"testing"
	"time"
)

// world is a tiny aircraft that obeys, or ignores, what the failures send.
func world(list string, secs int, obey bool, v map[string]float64, pilot func(s float64, v map[string]float64)) (*failures, map[string]int, time.Time) {
	now := time.Unix(1e9, 0)
	f, count := newFailures(list, now), map[string]int{}
	for i := 0; i < secs*20; i++ {
		now = now.Add(50 * time.Millisecond)
		pilot(float64(i)/20, v)
		for _, a := range f.step(now, v) {
			count[a.event+a.axis]++
			if !obey {
				continue
			}
			switch a.event + a.axis {
			case "TOGGLE_ENGINE1_FAILURE":
				v["failed1"], v["run1"] = 1-v["failed1"], 0
			case "THROTTLE1_SET":
				v["thr1"] = 0
			case "FLAPS_UP":
				v["flaps"]--
			case "aileron":
				v["aileron"] = 0
			case "AUTOPILOT_OFF":
				v["ap"] = 0
			}
		}
	}
	return f, count, now
}

func plane() map[string]float64 {
	return map[string]float64{"engines": 2, "thr1": 60, "thr2": 60, "run1": 1, "run2": 1, "flaps": 3, "ap": 1, "aileron": .4}
}

func TestFailures(t *testing.T) {
	still := func(float64, map[string]float64) {}
	v := plane()
	f, n, now := world("e1,a,f", 40, true, v, still)
	held, broke := f.result(now)
	if !reflect.DeepEqual(held, []string{"e1", "a", "f"}) || broke != nil {
		t.Fatal("should hold:", held, broke, f.used)
	}
	if n["TOGGLE_ENGINE1_FAILURE"] != 1 || n["TOGGLE_ENGINE2_FAILURE"] != 0 || n["FLAPS_UP"] != 3 || v["thr2"] != 60 || v["ap"] != 0 || v["thr1"] != 0 {
		t.Fatal(n, v)
	}
	if u := f.undo(v); len(u) != 1 || u[0].event != "TOGGLE_ENGINE1_FAILURE" {
		t.Fatal("undo", u)
	}

	// Someone who keeps fighting the stick, on an aircraft that ignores us.
	f, _, now = world("e1,a,f", 40, false, plane(), still)
	if held, broke = f.result(now); held != nil || len(broke) != 3 {
		t.Fatal("should not hold:", held, broke)
	}
	// The failure event does nothing but the throttle can be held at idle.
	f, _, now = world("e1", 40, true, plane(), func(_ float64, v map[string]float64) { v["run1"], v["failed1"] = 1, 0 })
	if held, _ = f.result(now); len(held) != 1 {
		t.Fatal("idle engine should count")
	}
	// Landing before the engine has failed proves nothing.
	f, _, now = world("eA", 8, true, plane(), still)
	if _, broke = f.result(now); len(broke) != 1 {
		t.Fatal("too early")
	}
	f, n, _ = world("eA", 12, true, plane(), still)
	if n["TOGGLE_ENGINE1_FAILURE"] != 1 || n["TOGGLE_ENGINE2_FAILURE"] != 1 || n["TOGGLE_ENGINE3_FAILURE"] != 0 {
		t.Fatal("all engines", n)
	}
	for _, bad := range []string{"", "x", "e1;a", "a,", "GEAR_UP"} {
		if newFailures(bad, now) != nil {
			t.Fatal("accepted", bad)
		}
	}
	var none *failures
	if h, b := none.result(now); h != nil || b != nil || none.undo(v) != nil || none.has("a") {
		t.Fatal("no failures")
	}
}

func TestWindIsAveraged(t *testing.T) {
	f := newFlight()
	f.fly(40*time.Second, map[string]float64{"ground": 0, "agl": 400, "vs": -300, "windKt": 20, "windDir": 350})
	f.fly(time.Second, map[string]float64{"windKt": 0})
	f.fly(6*time.Second, map[string]float64{"ground": 1, "agl": 0, "tdV": -2})
	if l := f.done; len(l) != 1 || l[0].WindKt < 17 || l[0].WindKt > 20 || l[0].WindDir < 345 || l[0].WindDir > 355 {
		t.Fatalf("%+v", l)
	}
}
