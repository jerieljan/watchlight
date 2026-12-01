# ADR-0019: Hold purple for unread completions

Accepted 2026-12-01. After the final T3 completion, keep the existing cyan/purple fill and
three-second hold. At the end of the hold, select the current display signal. Steady purple
(#7700FF) has priority 10, below working (20) and above off. Going from purple to idle plays a 900
ms fade on each display. If the result was read during the fill, use that fade directly. The Dot
reaches the decision after 3,450 ms and the Pro after 4,130 ms, measured from its own accepted
write. Partial completions retain the full animation from ADR-0008.

Count a successful visible top-level completion when its completion time is later than its recorded
visit. Exclude archived, settled, stopped, delegated, side-chat and subagent completions. An absent
visit field, a null visit or an invalid timestamp contributes no confirmed unread completion.
Aggregate across environments. Recompute on thread updates and after synchronization, including
manual mark-unread and thread removal. A reconnect can restore steady purple without a new flash.
Unknown status keeps its existing pattern. Unread state has no effect on sleep prevention.

The selected brightness applies to both models. Custom animation directories may override the
bundled completion-hold, unread-purple and purple-fade programs.
