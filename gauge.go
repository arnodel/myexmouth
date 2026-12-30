package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Readings of the Environment Agency's tide gauge at Exmouth, every 15 minutes, in metres above
// Ordnance Datum. The API only has the last four weeks, so they are kept in a file that grows.
const (
	gaugeFile   = "gauge.csv"
	gaugeAPI    = "https://environment.data.gov.uk/flood-monitoring/id/stations/45127/readings"
	archiveURL  = "https://environment.data.gov.uk/flood-monitoring/archive/readings-%s.csv"
	gaugeInFile = "/45127-level-tidal_level-"
	maxLevel    = 5.0 // metres: anything beyond is a fault of the gauge
	downloads   = 4   // at the same time
)

type readings map[time.Time]float64

var client = &http.Client{Timeout: 5 * time.Minute}

// Adds the last four weeks to the file, and the given days from the archive (60 MB each).
func updateGauge(days []string) error {
	all, err := loadReadings()
	if err != nil && !os.IsNotExist(err) {
		return err
	}
	if all == nil {
		all = readings{}
	}
	before := len(all)
	if err := fetchRecent(all); err != nil {
		return err
	}

	var wg sync.WaitGroup
	var mu sync.Mutex
	var firstErr error
	slots := make(chan struct{}, downloads)
	for _, day := range days {
		wg.Add(1)
		go func() {
			defer wg.Done()
			slots <- struct{}{}
			defer func() { <-slots }()
			found, err := fetchArchive(day)
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				fmt.Fprintf(os.Stderr, "%s: %v\n", day, err)
				firstErr = err
				return
			}
			for t, level := range found {
				all[t] = level
			}
		}()
	}
	wg.Wait()
	fmt.Printf("%d readings, %d new\n", len(all), len(all)-before)
	if err := saveReadings(all); err != nil {
		return err
	}
	return firstErr
}

func get(url string) (io.ReadCloser, error) {
	resp, err := client.Get(url)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != http.StatusOK {
		resp.Body.Close()
		return nil, fmt.Errorf("%s: %s", url, resp.Status)
	}
	return resp.Body, nil
}

func fetchRecent(all readings) error {
	now := time.Now().UTC()
	url := fmt.Sprintf("%s?startdate=%s&enddate=%s&_limit=10000", gaugeAPI,
		now.AddDate(0, 0, -28).Format(time.DateOnly), now.Format(time.DateOnly))
	body, err := get(url)
	if err != nil {
		return err
	}
	defer body.Close()
	var data struct {
		Items []struct {
			DateTime time.Time
			Value    any // a list, on the rare occasions when there are two
		}
	}
	if err := json.NewDecoder(body).Decode(&data); err != nil {
		return err
	}
	if len(data.Items) == 0 {
		return fmt.Errorf("no recent readings")
	}
	for _, item := range data.Items {
		if level, ok := item.Value.(float64); ok && isPlausible(level) {
			all[item.DateTime.UTC()] = level
		}
	}
	return nil
}

func fetchArchive(day string) (readings, error) {
	body, err := get(fmt.Sprintf(archiveURL, day))
	if err != nil {
		return nil, err
	}
	defer body.Close()
	found := readings{}
	lines := bufio.NewScanner(body)
	for lines.Scan() {
		if strings.Contains(lines.Text(), gaugeInFile) {
			parseReading(lines.Text(), found)
		}
	}
	return found, lines.Err()
}

func isPlausible(level float64) bool { return level > -maxLevel && level < maxLevel }

// The first field is the time, and the last one the level.
func parseReading(line string, into readings) {
	fields := strings.Split(line, ",")
	t, err := time.Parse(time.RFC3339, fields[0])
	if err != nil {
		return
	}
	if level, err := strconv.ParseFloat(fields[len(fields)-1], 64); err == nil && isPlausible(level) {
		into[t.UTC()] = level
	}
}

func loadReadings() (readings, error) {
	content, err := os.ReadFile(gaugeFile)
	if err != nil {
		return nil, err
	}
	all := readings{}
	for _, line := range strings.Split(string(content), "\n") {
		parseReading(line, all)
	}
	return all, nil
}

func (r readings) times() []time.Time {
	times := make([]time.Time, 0, len(r))
	for t := range r {
		times = append(times, t)
	}
	sort.Slice(times, func(i, j int) bool { return times[i].Before(times[j]) })
	return times
}

func saveReadings(all readings) error {
	var out strings.Builder
	for _, t := range all.times() {
		fmt.Fprintf(&out, "%s,%.3f\n", t.Format(time.RFC3339), all[t])
	}
	return os.WriteFile(gaugeFile, []byte(out.String()), 0o644)
}
