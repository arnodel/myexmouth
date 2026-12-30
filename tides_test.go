package main

import (
	"math"
	"sort"
	"testing"
	"time"
)

// Predicts days that were left out of the fit, to know how good the predictions really are.
func TestPredictionsOfUnseenDays(t *testing.T) {
	all, err := loadReadings()
	if err != nil {
		t.Fatal(err)
	}
	for _, day := range []string{"2026-01-20", "2026-03-20", "2026-06-15", "2026-09-12", "2026-11-05", "2026-12-15"} {
		t.Run(day, func(t *testing.T) {
			t.Parallel()
			start, _ := time.Parse(time.DateOnly, day)
			seen, unseen := readings{}, readings{}
			for at, level := range all {
				if d := at.Sub(start); d >= 0 && d < 24*time.Hour {
					unseen[at] = level
				} else if d < -24*time.Hour || d >= 48*time.Hour { // the days around it would help too much
					seen[at] = level
				}
			}
			fitted, err := fit(seen.aboveFloor())
			if err != nil {
				t.Fatal(err)
			}
			rms := fitted.error(unseen.aboveFloor())
			var timeErrors, heightErrors []float64
			for _, high := range []bool{true, false} {
				for _, at := range turns(unseen, high) {
					if unseen[at] <= gaugeFloor {
						continue // lower than the gauge can tell
					}
					best, bestAt := math.Inf(-1), at
					for m := -90; m <= 90; m++ {
						x := at.Add(time.Duration(m) * time.Minute)
						v := fitted.level(x)
						if !high {
							v = -v
						}
						if v > best {
							best, bestAt = v, x
						}
					}
					timeErrors = append(timeErrors, bestAt.Sub(at).Minutes())
					heightErrors = append(heightErrors, math.Round(100*(fitted.level(bestAt)-unseen[at])))
				}
			}
			t.Logf("rms %.2f m; high then low waters: minutes %v, cm %v", rms, timeErrors, heightErrors)
			if rms > 0.4 {
				t.Errorf("typical difference of %.2f m", rms)
			}
			for _, m := range timeErrors {
				if math.Abs(m) > 45 {
					t.Errorf("a turn of the tide is %v minutes off", m)
				}
			}
		})
	}
}

// The times of the high (or low) waters: the extreme readings within three hours, not at the ends
func turns(day readings, high bool) []time.Time {
	times := day.times()
	sort.Slice(times, func(i, j int) bool { return (day[times[i]] > day[times[j]]) == high && day[times[i]] != day[times[j]] })
	var found []time.Time
	for _, at := range times[:12] {
		isNew := at.Hour() >= 1 && at.Hour() < 23
		for _, other := range found {
			if at.Sub(other).Abs() < 5*time.Hour {
				isNew = false
			}
		}
		if isNew {
			found = append(found, at)
		}
	}
	return found
}
