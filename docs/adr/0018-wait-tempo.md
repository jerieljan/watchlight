# ADR-0018: Slow the working animation during confirmed waits

Accepted 2026-12-01. The user wants one visual cue when agents are waiting on threads or jobs.
Double the durations and offsets of the selected T3 working animation when every active T3 thread
qualifies. A thread qualifies when T3 reports a thread wait, or when its only remaining work
consists of explicitly awaited background commands or monitors. A foreground run still executing
takes the usual tempo. A generic waiting status alone gives too little information.

Use the existing locality rule and signal priority. Any active remote environment selects the
scanner on Pro and synchronized double pulses on Dot. Preserve the normal power and completion
decisions. Existing custom animation directories may override the new bundled slow variants.
