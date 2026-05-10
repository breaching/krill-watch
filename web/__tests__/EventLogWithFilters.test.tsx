import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventLogWithFilters } from "@/components/vessels/EventLogWithFilters";
import type { VesselEvent } from "@/lib/krill-watch";

function makeEvent(overrides: Partial<VesselEvent> & { id: number; event_type: string }): VesselEvent {
  return {
    vessel_slug: "antarctic_endurance",
    vessel_name: "Antarctic Endurance",
    mmsi: "257400000",
    ts: "2026-04-27T22:29:00Z",
    zone_id: null,
    zone_name: null,
    severity: null,
    lat: null,
    lon: null,
    payload: null,
    ...overrides,
  };
}

const ENTERED_EVENT = makeEvent({
  id: 1,
  event_type: "ZONE_ENTERED",
  zone_name: "CCAMLR-48.1",
  ts: "2026-04-27T22:29:00Z",
});

const LEFT_EVENT = makeEvent({
  id: 2,
  event_type: "ZONE_LEFT",
  zone_name: "CCAMLR-48.1",
  ts: "2026-04-27T23:00:00Z",
});

const GAP_OPEN_EVENT = makeEvent({
  id: 3,
  event_type: "AIS_GAP_OPENED",
  ts: "2026-04-28T01:00:00Z",
  severity: "SUSPICIOUS",
});

const GAP_CLOSE_EVENT = makeEvent({
  id: 4,
  event_type: "AIS_GAP_CLOSED",
  ts: "2026-04-28T03:00:00Z",
});

const SEVERITY_EVENT = makeEvent({
  id: 5,
  event_type: "SEVERITY_CHANGED",
  ts: "2026-04-28T04:29:00Z",
  severity: "CRITICAL",
});

describe("EventLogWithFilters", () => {
  it("renders the empty-state copy when no events are passed", () => {
    render(<EventLogWithFilters events={[]} locale="en" />);
    expect(screen.getByText(/no events/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: /filter events by type/i }),
    ).not.toBeInTheDocument();
  });

  it("renders one row per event and labels each event type", () => {
    render(
      <EventLogWithFilters
        events={[ENTERED_EVENT, LEFT_EVENT, GAP_OPEN_EVENT, SEVERITY_EVENT]}
        locale="en"
      />,
    );
    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
    expect(within(list).getByText("Zone entered")).toBeInTheDocument();
    expect(within(list).getByText("Zone left")).toBeInTheDocument();
    expect(within(list).getByText("AIS gap")).toBeInTheDocument();
    expect(within(list).getByText("Severity changed")).toBeInTheDocument();
  });

  it("only shows filter chips for event types that are present", () => {
    render(<EventLogWithFilters events={[ENTERED_EVENT, GAP_OPEN_EVENT]} locale="en" />);
    const group = screen.getByRole("group", { name: /filter events by type/i });
    const chips = within(group).getAllByRole("button");
    const labels = chips.map((b) => b.textContent?.trim());
    expect(labels).toContain("All");
    expect(labels).toContain("Zone entered");
    expect(labels).toContain("AIS gap");
    expect(labels).not.toContain("Zone left");
    expect(labels).not.toContain("Severity changed");
  });

  it("filters the visible list when a chip is clicked and shows the count on the active chip", async () => {
    const user = userEvent.setup();
    render(
      <EventLogWithFilters
        events={[ENTERED_EVENT, LEFT_EVENT, GAP_OPEN_EVENT, GAP_CLOSE_EVENT, SEVERITY_EVENT]}
        locale="en"
      />,
    );

    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(5);

    const aisGapChip = screen.getByRole("button", { name: /AIS gap/i });
    await user.click(aisGapChip);

    const list = screen.getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(aisGapChip).toHaveAttribute("aria-pressed", "true");
    expect(aisGapChip.textContent).toMatch(/\(2\)/);

    expect(within(list).queryByText("Zone entered")).not.toBeInTheDocument();
    expect(within(list).queryByText("Severity changed")).not.toBeInTheDocument();
  });

  it("returns to the full list when ALL is reselected", async () => {
    const user = userEvent.setup();
    render(
      <EventLogWithFilters events={[ENTERED_EVENT, GAP_OPEN_EVENT]} locale="en" />,
    );

    await user.click(screen.getByRole("button", { name: /Zone entered/i }));
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: /^All$/i }));
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(2);
  });

  it("renders French labels under locale 'fr'", () => {
    render(<EventLogWithFilters events={[ENTERED_EVENT, GAP_OPEN_EVENT]} locale="fr" />);
    expect(screen.getByRole("button", { name: /^Tous$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Entrée zone/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Coupure AIS/i })).toBeInTheDocument();
    const list = screen.getByRole("list");
    expect(within(list).getByText("Entrée zone")).toBeInTheDocument();
  });

  it("renders the severity chip when an event carries one", () => {
    render(<EventLogWithFilters events={[SEVERITY_EVENT]} locale="en" />);
    expect(screen.getByText("CRITICAL")).toBeInTheDocument();
  });
});
