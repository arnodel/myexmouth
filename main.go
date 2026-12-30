// Scripts generating the data files of the app. See README.md.
package main

import (
	"fmt"
	"os"
)

func main() {
	var err error
	switch {
	case len(os.Args) > 1 && os.Args[1] == "gauge":
		err = updateGauge(os.Args[2:])
	case len(os.Args) == 2 && os.Args[1] == "tides":
		err = updateTides()
	default:
		err = fmt.Errorf("usage: go run . gauge [YYYY-MM-DD...] | tides")
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
