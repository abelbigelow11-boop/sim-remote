package main

import "fmt"

type simVar struct{ key, name, unit string }

// Everything the web page shows. The key is the name the page uses.
var simVars = []simVar{
	{"ias", "AIRSPEED INDICATED", "knots"},
	{"gs", "GROUND VELOCITY", "knots"},
	{"alt", "INDICATED ALTITUDE", "feet"},
	{"agl", "PLANE ALT ABOVE GROUND", "feet"},
	{"vs", "VERTICAL SPEED", "feet per minute"},
	{"hdg", "PLANE HEADING DEGREES MAGNETIC", "degrees"},
	{"pitch", "PLANE PITCH DEGREES", "degrees"},
	{"bank", "PLANE BANK DEGREES", "degrees"},
	{"ground", "SIM ON GROUND", "bool"},
	{"stall", "STALL WARNING", "bool"},
	{"overspeed", "OVERSPEED WARNING", "bool"},
	{"windDir", "AMBIENT WIND DIRECTION", "degrees"},
	{"windKt", "AMBIENT WIND VELOCITY", "knots"},

	{"elevator", "ELEVATOR POSITION", "position"},
	{"aileron", "AILERON POSITION", "position"},
	{"rudder", "RUDDER POSITION", "position"},

	{"ap", "AUTOPILOT MASTER", "bool"},
	{"fd", "AUTOPILOT FLIGHT DIRECTOR ACTIVE", "bool"},
	{"yd", "AUTOPILOT YAW DAMPER", "bool"},
	{"apHdg", "AUTOPILOT HEADING LOCK", "bool"},
	{"apHdgV", "AUTOPILOT HEADING LOCK DIR", "degrees"},
	{"apNav", "AUTOPILOT NAV1 LOCK", "bool"},
	{"apApr", "AUTOPILOT APPROACH HOLD", "bool"},
	{"apBc", "AUTOPILOT BACKCOURSE HOLD", "bool"},
	{"apAlt", "AUTOPILOT ALTITUDE LOCK", "bool"},
	{"apAltV", "AUTOPILOT ALTITUDE LOCK VAR", "feet"},
	{"apVs", "AUTOPILOT VERTICAL HOLD", "bool"},
	{"apVsV", "AUTOPILOT VERTICAL HOLD VAR", "feet per minute"},
	{"apFlc", "AUTOPILOT FLIGHT LEVEL CHANGE", "bool"},
	{"apSpd", "AUTOPILOT AIRSPEED HOLD", "bool"},
	{"apSpdV", "AUTOPILOT AIRSPEED HOLD VAR", "knots"},
	{"apLvl", "AUTOPILOT WING LEVELER", "bool"},
	{"at", "AUTOPILOT THROTTLE ARM", "bool"},
	{"gpsNav", "GPS DRIVES NAV1", "bool"},

	{"gearR", "IS GEAR RETRACTABLE", "bool"},
	{"gear", "GEAR HANDLE POSITION", "bool"},
	{"gearN", "GEAR CENTER POSITION", "percent"},
	{"gearL", "GEAR LEFT POSITION", "percent"},
	{"gearRt", "GEAR RIGHT POSITION", "percent"},
	{"flaps", "FLAPS HANDLE INDEX", "number"},
	{"flapsN", "FLAPS NUM HANDLE POSITIONS", "number"},
	{"spoiler", "SPOILERS HANDLE POSITION", "percent"},
	{"spoilerArm", "SPOILERS ARMED", "bool"},
	{"park", "BRAKE PARKING POSITION", "bool"},
	{"trimE", "ELEVATOR TRIM PCT", "percent"},
	{"trimA", "AILERON TRIM PCT", "percent"},
	{"trimR", "RUDDER TRIM PCT", "percent"},

	{"engines", "NUMBER OF ENGINES", "number"},
	{"engType", "ENGINE TYPE", "number"},
	{"mix", "GENERAL ENG MIXTURE LEVER POSITION:1", "percent"},
	{"prop", "GENERAL ENG PROPELLER LEVER POSITION:1", "percent"},
	{"fuel", "FUEL TOTAL QUANTITY", "gallons"},
	{"fuelCap", "FUEL TOTAL CAPACITY", "gallons"},

	{"batt", "ELECTRICAL MASTER BATTERY", "bool"},
	{"altr", "GENERAL ENG MASTER ALTERNATOR:1", "bool"},
	{"avio", "AVIONICS MASTER SWITCH", "bool"},
	{"pump", "GENERAL ENG FUEL PUMP SWITCH:1", "bool"},
	{"extPwr", "EXTERNAL POWER ON", "bool"},
	{"apu", "APU PCT RPM", "percent"},
	{"pitot", "PITOT HEAT", "bool"},
	{"engIce", "ENG ANTI ICE:1", "bool"},
	{"deice", "STRUCTURAL DEICE SWITCH", "bool"},

	{"lNav", "LIGHT NAV", "bool"},
	{"lBeacon", "LIGHT BEACON", "bool"},
	{"lStrobe", "LIGHT STROBE", "bool"},
	{"lLanding", "LIGHT LANDING", "bool"},
	{"lTaxi", "LIGHT TAXI", "bool"},
	{"lPanel", "LIGHT PANEL", "bool"},
	{"lCabin", "LIGHT CABIN", "bool"},
	{"lWing", "LIGHT WING", "bool"},
	{"lLogo", "LIGHT LOGO", "bool"},
	{"lRecog", "LIGHT RECOGNITION", "bool"},

	{"com1", "COM ACTIVE FREQUENCY:1", "MHz"},
	{"com1s", "COM STANDBY FREQUENCY:1", "MHz"},
	{"com2", "COM ACTIVE FREQUENCY:2", "MHz"},
	{"com2s", "COM STANDBY FREQUENCY:2", "MHz"},
	{"nav1", "NAV ACTIVE FREQUENCY:1", "MHz"},
	{"nav1s", "NAV STANDBY FREQUENCY:1", "MHz"},
	{"nav2", "NAV ACTIVE FREQUENCY:2", "MHz"},
	{"nav2s", "NAV STANDBY FREQUENCY:2", "MHz"},
	{"obs1", "NAV OBS:1", "degrees"},
	{"xpdr", "TRANSPONDER CODE:1", "number"},
	{"baro", "KOHLSMAN SETTING HG", "inHg"},

	{"lat", "PLANE LATITUDE", "degrees"},
	{"lon", "PLANE LONGITUDE", "degrees"},
	{"hdgT", "PLANE HEADING DEGREES TRUE", "degrees"},
	{"trk", "GPS GROUND TRUE TRACK", "degrees"},
	{"g", "G FORCE", "gforce"},
	{"tdV", "PLANE TOUCHDOWN NORMAL VELOCITY", "feet per second"},

	{"apOk", "AUTOPILOT AVAILABLE", "bool"},
	{"tail", "IS TAIL DRAGGER", "bool"},
	{"spoilOk", "SPOILER AVAILABLE", "bool"},
	{"flapOk", "FLAPS AVAILABLE", "bool"},
	{"vs0", "DESIGN SPEED VS0", "knots"},
	{"vs1", "DESIGN SPEED VS1", "knots"},
	{"vrot", "DESIGN SPEED MIN ROTATION", "knots"},
	{"vclimb", "DESIGN SPEED CLIMB", "knots"},
	{"vcruise", "DESIGN SPEED VC", "knots"},
	{"collective", "COLLECTIVE POSITION", "percent"},
	{"rotor", "ROTOR RPM PCT:1", "percent"},
	{"seatbelt", "CABIN SEATBELTS ALERT SWITCH", "bool"},
	{"smoking", "CABIN NO SMOKING ALERT SWITCH", "bool"},
	{"tailLock", "TAILWHEEL LOCK ON", "bool"},
	{"wrudder", "WATER RUDDER HANDLE POSITION", "percent"},
	{"wingfold", "FOLDING WING HANDLE POSITION", "bool"},

	{"rate", "SIMULATION RATE", "number"},
	{"camera", "CAMERA STATE", "number"},
}

func init() {
	for i := 1; i <= 4; i++ {
		simVars = append(simVars,
			simVar{fmt.Sprintf("thr%d", i), fmt.Sprintf("GENERAL ENG THROTTLE LEVER POSITION:%d", i), "percent"},
			simVar{fmt.Sprintf("failed%d", i), fmt.Sprintf("ENG FAILED:%d", i), "bool"},
			simVar{fmt.Sprintf("run%d", i), fmt.Sprintf("GENERAL ENG COMBUSTION:%d", i), "bool"},
			simVar{fmt.Sprintf("rpm%d", i), fmt.Sprintf("GENERAL ENG RPM:%d", i), "rpm"},
			simVar{fmt.Sprintf("n1%d", i), fmt.Sprintf("TURB ENG N1:%d", i), "percent"},
			simVar{fmt.Sprintf("ff%d", i), fmt.Sprintf("ENG FUEL FLOW GPH:%d", i), "gallons per hour"})
	}
}

// Controls written directly to the aircraft instead of sent as events.
// For springy ones, letting go or losing the connection returns them to zero.
var axes = []struct {
	key, name, unit string
	min, max        float64
	spring          bool
}{
	{"elevator", "ELEVATOR POSITION", "position", -1, 1, true}, // + = nose up
	{"aileron", "AILERON POSITION", "position", -1, 1, true},   // + = right
	{"rudder", "RUDDER POSITION", "position", -1, 1, true},     // + = right
	{"brakeL", "BRAKE LEFT POSITION", "position", 0, 1, true},
	{"brakeR", "BRAKE RIGHT POSITION", "position", 0, 1, true},
	{"camera", "CAMERA STATE", "number", 2, 6, false},
}
