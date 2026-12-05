Safari blocks: implementer DONE_WITH_CONCERNS at be66fe0 (bbec9aa fix, ae53be4 audit, merge of main). Injected NaN 85-93% black -> 0. Review dispatched on review.diff (1358f95..be66fe0).
Review: approve with fixes; I-1 (bit test could fold under Metal fast math; untested vs real symptom), I-2 (GTAO buffers unguarded). Fix round 1 sent: uniform-XOR bit test, GTAO guard, ?nan=off / ?nan=show switch for the owner's Mac, DoF toggle in script, perf.
Deployed first safeguard (883da31 tree) to main as 584ccc2 on owner's report that title blocks came back; 967/967. Ruling: ship the reviewed v1 before the fix round — no Critical, normal frames unchanged, strictly safer — cost if wrong: one more deploy.
Round 2 (0da2cda) re-review approved; merged to main e308010, 971/971, deployed. m-1 (hasOwn) sent as follow-up; m-2, m-3 (perf on real GPU) parked.
m-1 fixed at 6ebd1ff (Object.hasOwn), checked by controller; ships with the next merge. Waiting on owner's Safari check with ?nan=show.
