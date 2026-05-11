import { describe, expect, it } from "vitest";
import { formatBytes, isoWeekRange, scrubDigestHtml } from "@/lib/digests";

describe("isoWeekRange", () => {
  it("returns the input string when the iso-week format is wrong", () => {
    expect(isoWeekRange("2026", "en")).toBe("2026");
    expect(isoWeekRange("not-an-isoweek", "fr")).toBe("not-an-isoweek");
    expect(isoWeekRange("2026-W7", "en")).toBe("2026-W7");
  });

  it("formats an ISO week as the Monday→Sunday date range in en-US", () => {
    expect(isoWeekRange("2026-W17", "en")).toBe("Apr 20–Apr 26");
  });

  it("formats an ISO week as the Monday→Sunday date range in fr-FR", () => {
    expect(isoWeekRange("2026-W17", "fr")).toBe("20 avr.–26 avr.");
  });

  it("handles ISO week 01 spanning the previous year's Monday", () => {
    expect(isoWeekRange("2026-W01", "en")).toBe("Dec 29–Jan 4");
  });
});

describe("formatBytes", () => {
  it("renders raw bytes when below 1 KB", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1023)).toBe("1023 B");
  });

  it("renders kilobytes with one decimal place when below 1 MB", () => {
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 * 1023)).toBe("1023.0 KB");
  });

  it("renders megabytes with one decimal place when 1 MB or above", () => {
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
    expect(formatBytes(1024 * 1024 * 5 + 512 * 1024)).toBe("5.5 MB");
  });
});

describe("scrubDigestHtml", () => {
  it("strips <script> blocks including their contents", () => {
    const raw = "<p>OK</p><script>alert('x')</script><p>still here</p>";
    expect(scrubDigestHtml(raw)).toBe("<p>OK</p><p>still here</p>");
  });

  it("strips <iframe>, <object>, <embed> opening and closing tags", () => {
    const raw = "<iframe src='x'></iframe><object data='y'></object><embed src='z'>";
    expect(scrubDigestHtml(raw)).toBe("");
  });

  it("strips inline event handlers in both quote styles", () => {
    expect(scrubDigestHtml('<a href="/x" onclick="boom()">go</a>')).toBe(
      '<a href="/x">go</a>',
    );
    expect(scrubDigestHtml("<a href='/x' onmouseover='boom()'>go</a>")).toBe(
      "<a href='/x'>go</a>",
    );
  });

  it("strips javascript: URL schemes", () => {
    expect(scrubDigestHtml('<a href="javascript:alert(1)">x</a>')).toBe(
      '<a href="alert(1)">x</a>',
    );
  });

  it("leaves benign HTML untouched", () => {
    const raw = '<h1>Weekly digest</h1><p>3 vessels above threshold.</p><a href="/v/1">link</a>';
    expect(scrubDigestHtml(raw)).toBe(raw);
  });
});
