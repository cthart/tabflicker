# Builds the zip to upload to addons.mozilla.org: dist/tabflicker-<version>.zip
# The version comes from manifest.json; bump it there before each upload.

NAME    := tabflicker
VERSION := $(shell python3 -c 'import json; print(json.load(open("manifest.json"))["version"])')
ZIP     := dist/$(NAME)-$(VERSION).zip

# What goes in the zip (the icons folder is added whole).
CONTENTS := manifest.json $(wildcard *.js *.html *.css) icons
# Rebuild when any of these change (the icons folder itself changes when a file is added or removed).
DEPS     := manifest.json $(wildcard *.js *.html *.css) icons $(wildcard icons/*) Makefile

.PHONY: all dist clean

all: dist

dist: $(ZIP)

$(ZIP): $(DEPS)
	@mkdir -p dist
	@rm -f $@
	python3 -m zipfile -c $@ $(CONTENTS)
	@echo "Built $@"

clean:
	rm -rf dist
