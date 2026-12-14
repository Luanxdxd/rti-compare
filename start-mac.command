#!/bin/bash
# Double-click to start RTI Compare (Mac). Close this window to stop.
# One-time setup needed: see README.md ("Mac").
cd "$(dirname "$0")"
if command -v python3 >/dev/null 2>&1; then
	python3 server.py
else
	echo "Python 3 was not found."
	echo "Install it from https://www.python.org/downloads/ and try again."
	read -r -p "Press Enter to close..."
fi
