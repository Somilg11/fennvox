/** Human-readable labels do not infer maintenance resolution from ticket creation. */
export function caseLabel(status) {
  return ({ticket_created:"Ticket confirmed",draft_pending:"Draft awaiting review",blocked:"Action blocked",existing_ticket:"Existing ticket found",lookup_only:"Lookup only",failed:"Technical failure",reported:"Report captured",no_activity:"No activity",unknown:"Outcome unknown"})[status] ?? "Outcome unknown";
}
export function filterCases(cases, query, filter) {
  const text=query.trim().toLocaleLowerCase();
  return cases.filter(item=>{
    const matches=filter === "all" || (filter === "attention" ? ["draft_pending","blocked","failed","reported","lookup_only","unknown"].includes(item.status) : item.status === filter);
    return matches && (!text || [item.asset_id,item.asset_name,item.issue,item.ticket_id,item.session_id].some(value=>typeof value === "string" && value.toLocaleLowerCase().includes(text)));
  });
}
export function median(values) {
  const numbers=values.filter(value=>typeof value === "number" && Number.isFinite(value)).sort((a,b)=>a-b);
  if (!numbers.length) return null;
  const middle=Math.floor(numbers.length/2);
  return numbers.length%2 ? numbers[middle] : (numbers[middle-1]+numbers[middle])/2;
}
export function buildShiftHandover(handover) {
  const lines=["FENNVOX · SHIFT HANDOVER",`Generated: ${handover.generated_at || "Unknown"}`,"Recorded evidence only. No automatic dispatch.",""];
  for(const [label,items] of [["CONFIRMED TICKETS",handover.tickets],["AWAITING A DECISION",handover.pending],["POLICY BLOCKED",handover.blocked]]) {
    lines.push(label);
    if(!items.length) lines.push("No recorded items.");
    for(const item of [...items].sort((a,b)=>(a.asset_id || "").localeCompare(b.asset_id || ""))) {
      const urgency=item.reported_urgency ? `${item.reported_urgency} urgency` : "Urgency unknown";
      lines.push(`- ${item.asset_id || "Unverified asset"}: ${item.issue || "No issue recorded"} (${urgency}; ${caseLabel(item.status)})`);
      if(item.ticket_id) lines.push(`  Ticket: ${item.ticket_id}`);
      if(item.session_id) lines.push(`  Session: ${item.session_id}`);
      if(item.blocked_actions?.length) lines.push(`  Disabled actions: ${item.blocked_actions.map(action => action.name).join(", ")}`);
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}
