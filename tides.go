package main

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"time"
)

// The tide is a sum of waves, whose speeds are known from astronomy, and whose sizes depend on the
// place. They are found here from the readings of the gauge. The slow changes over the 18.6 years
// of the Moon's nodal cycle are ignored, so this has to be run again from time to time.
const (
	tidesFile = "tides.json"
	// Discourages large waves that the readings don't really support.
	damping = 0.002
	// The gauge is out of the water below about -1.45 m: at the lowest tides, it stays at that level
	// while the sea goes on falling.
	gaugeFloor = -1.42
)

var epoch = time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)

// In degrees per hour
var speeds = []struct {
	name  string
	speed float64
}{
	{"SA", 0.0410686}, {"SSA", 0.0821373},
	{"Q1", 13.3986609}, {"O1", 13.9430356}, {"P1", 14.9589314}, {"K1", 15.0410686},
	{"2N2", 27.8953548}, {"MU2", 27.9682084}, {"N2", 28.4397295}, {"NU2", 28.5125831}, {"M2", 28.9841042},
	{"LDA2", 29.4556253}, {"L2", 29.5284789}, {"T2", 29.9589333}, {"S2", 30.0}, {"K2", 30.0821373}, {"2SM2", 31.0158958},
	{"M3", 43.4761563}, {"MN4", 57.4238337}, {"M4", 57.9682084}, {"MS4", 58.9841042}, {"MK4", 59.0662415}, {"S4", 60.0},
	{"2MN6", 86.4079380}, {"M6", 86.9523127}, {"2MS6", 87.9682084}, {"2SM6", 88.9841042},
	{"M8", 115.9364169}, {"3MS8", 116.9523127},
}

type wave struct {
	Name  string  `json:"name"`
	Speed float64 `json:"speed"` // degrees per hour
	Cos   float64 `json:"cos"`   // metres
	Sin   float64 `json:"sin"`   // metres
}

type tides struct {
	Epoch time.Time `json:"epoch"`
	From  string    `json:"from"` // first and last days of the readings
	To    string    `json:"to"`
	Mean  float64   `json:"mean"` // metres above Ordnance Datum
	Waves []wave    `json:"waves"`
}

func updateTides() error {
	all, err := loadReadings()
	if err != nil {
		return err
	}
	all = all.aboveFloor()
	fitted, err := fit(all)
	if err != nil {
		return err
	}
	rms := fitted.error(all)
	fmt.Printf("%d readings, typical difference %.2f m\n", len(all), rms)
	if rms > 0.3 {
		return fmt.Errorf("the tides do not match the readings")
	}
	content, err := json.MarshalIndent(fitted, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(tidesFile, append(content, '\n'), 0o644)
}

func (r readings) aboveFloor() readings {
	kept := readings{}
	for t, level := range r {
		if level > gaugeFloor {
			kept[t] = level
		}
	}
	return kept
}

// The value of each wave of size 1 at a given time, after a constant
func basis(t time.Time) []float64 {
	hours := t.Sub(epoch).Hours()
	row := []float64{1}
	for _, s := range speeds {
		angle := s.speed * hours * math.Pi / 180
		row = append(row, math.Cos(angle), math.Sin(angle))
	}
	return row
}

// Least squares
func fit(all readings) (*tides, error) {
	times := all.times()
	if len(times) < 2000 {
		return nil, fmt.Errorf("only %d readings", len(times))
	}
	n := 1 + 2*len(speeds)
	m := make([][]float64, n) // the normal equations, with the right-hand side as last column
	for i := range m {
		m[i] = make([]float64, n+1)
	}
	for _, t := range times {
		row := basis(t)
		for i := range n {
			for j := range n {
				m[i][j] += row[i] * row[j]
			}
			m[i][n] += row[i] * all[t]
		}
	}
	for i := 1; i < n; i++ {
		m[i][i] += damping * float64(len(times))
	}
	x := solve(m)
	fitted := &tides{Epoch: epoch, From: times[0].Format(time.DateOnly), To: times[len(times)-1].Format(time.DateOnly), Mean: round(x[0])}
	for i, s := range speeds {
		fitted.Waves = append(fitted.Waves, wave{s.name, s.speed, round(x[1+2*i]), round(x[2+2*i])})
	}
	return fitted, nil
}

func round(x float64) float64 { return math.Round(x*1e4) / 1e4 }

// Gaussian elimination, with the right-hand side as last column
func solve(m [][]float64) []float64 {
	n := len(m)
	for i := range n {
		best := i
		for k := i + 1; k < n; k++ {
			if math.Abs(m[k][i]) > math.Abs(m[best][i]) {
				best = k
			}
		}
		m[i], m[best] = m[best], m[i]
		for k := i + 1; k < n; k++ {
			f := m[k][i] / m[i][i]
			for j := i; j <= n; j++ {
				m[k][j] -= f * m[i][j]
			}
		}
	}
	x := make([]float64, n)
	for i := n - 1; i >= 0; i-- {
		x[i] = m[i][n]
		for j := i + 1; j < n; j++ {
			x[i] -= m[i][j] * x[j]
		}
		x[i] /= m[i][i]
	}
	return x
}

func (p *tides) level(t time.Time) float64 {
	row := basis(t)
	level := p.Mean
	for i, w := range p.Waves {
		level += w.Cos*row[1+2*i] + w.Sin*row[2+2*i]
	}
	return level
}

// Root mean square of the differences with the readings
func (p *tides) error(all readings) float64 {
	sum := 0.0
	for t, level := range all {
		d := p.level(t) - level
		sum += d * d
	}
	return math.Sqrt(sum / float64(len(all)))
}
