# make day=1 part=1            build days/day1/part1.s and run it on days/day1/input.txt
# make example day=1 part=1    the same on days/day1/example.txt
# make build day=1 part=1      build only (for lldb)
# make clean

# The default macOS 27 SDK fails at link time on this machine (2026-12-01).
export SDKROOT := /Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk

ifneq ($(MAKECMDGOALS),clean)
ifeq ($(and $(day),$(part)),)
$(error usage: make [example|build] day=N part=M)
endif
endif

dir  := days/day$(day)
bin  := build/day$(day)-part$(part)
file := input.txt

run: $(bin)
	@test -f $(dir)/$(file) || { echo "$(dir)/$(file) is missing"; exit 1; }
	@cd $(dir) && /usr/bin/time -p ../../$(bin) $(file)

example: file := example.txt
example: run

build: $(bin)

# The object file stays in build/: lldb reads the source lines from it.
# The rule of the challenge: the program calls no library function,
# so the linked binary must have no undefined symbol.
$(bin): $(dir)/part$(part).s
	@mkdir -p build
	clang -g -c $< -o $@.o
	clang $@.o -o $@
	@u=$$(nm -u $@); if [ -n "$$u" ]; then echo "$< refers to library functions:"; echo "$$u"; rm $@; exit 1; fi

clean:
	rm -rf build

.PHONY: run example build clean
