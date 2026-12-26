import {test} from "node:test";
import assert from "node:assert/strict";
import {caseLabel, filterCases, median, buildShiftHandover} from "../lib/operations-view.mjs";
const blocked={id:"a",asset_id:"CV-04",asset_name:"Conveyor",status:"blocked",issue:"Grinding noise",reported_urgency:"high",blocked_actions:[{name:"draft_ticket",reason:"disabled by local policy"}],session_id:"session-a"};
const confirmed={id:"b",status:"ticket_created",asset_id:"FL-12",issue:"Hydraulic leak",ticket_id:"T-1",reported_urgency:"normal"};
test("filter incident evidence without guessing resolution",()=>{
 assert.deepEqual(filterCases([blocked,confirmed],"conveyor","attention"),[blocked]);
 assert.equal(caseLabel("existing_ticket"),"Existing ticket found");
 assert.equal(caseLabel("unknown"),"Outcome unknown");
 assert.equal(median([null, 200, 400]),300);
 assert.equal(median([null]),null);
});
test("handover records blocked actions and separate confirmed tickets",()=>{
 const output=buildShiftHandover({generated_at:"2026-12-26",tickets:[confirmed],pending:[],blocked:[blocked]});
 assert.match(output,/CONFIRMED TICKETS/);
 assert.match(output,/Ticket: T-1/);
 assert.match(output,/POLICY BLOCKED/);
 assert.match(output,/Disabled actions: draft_ticket/);
 assert.match(output,/No automatic dispatch/);
 assert.doesNotMatch(output,/\[object Object\]/);
});
