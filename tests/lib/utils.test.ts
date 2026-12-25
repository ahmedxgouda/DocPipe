import {
  cn,
  detectFileKind,
  formatBytes,
  getFileName,
  getFileStem,
  isTauriRuntime,
  presetForFileKind,
  validatePageRange,
} from "@/lib/utils";

describe("cn", () => {
  it("merges class names and resolves Tailwind conflicts", () => {
    const isHidden = false;
    expect(cn("px-2 py-1", "px-4", isHidden && "hidden", undefined)).toBe("py-1 px-4");
  });
});

describe("isTauriRuntime", () => {
  const win = window as unknown as Record<string, unknown>;

  afterEach(() => {
    delete win.__TAURI_INTERNALS__;
  });

  it("returns false when __TAURI_INTERNALS__ is absent", () => {
    delete win.__TAURI_INTERNALS__;
    expect(isTauriRuntime()).toBe(false);
  });

  it("returns true when __TAURI_INTERNALS__ is present on window", () => {
    win.__TAURI_INTERNALS__ = {};
    expect(isTauriRuntime()).toBe(true);
  });
});

describe("formatBytes", () => {
  it("formats zero and non-positive values as 0 B", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(-50)).toBe("0 B");
  });

  it("formats bytes, kilobytes, megabytes, and gigabytes cleanly", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(12 * 1024)).toBe("12 KB");
    expect(formatBytes(2.5 * 1024 * 1024)).toBe("2.5 MB");
    expect(formatBytes(3 * 1024 * 1024 * 1024)).toBe("3.0 GB");
  });
});

describe("getFileName and getFileStem", () => {
  it("extracts basenames from Unix and Windows paths", () => {
    expect(getFileName("/home/user/notes/chapter-1.md")).toBe("chapter-1.md");
    expect(getFileName("C:\\Users\\docs\\book.pdf")).toBe("book.pdf");
    expect(getFileName("plain.txt")).toBe("plain.txt");
  });

  it("extracts stems without extensions while handling dotfiles and multi-dot names", () => {
    expect(getFileStem("/path/to/archive.tar.gz")).toBe("archive.tar");
    expect(getFileStem("book.pdf")).toBe("book");
    expect(getFileStem("README")).toBe("README");
    expect(getFileStem(".gitignore")).toBe(".gitignore");
  });
});

describe("detectFileKind", () => {
  it("classifies markdown, pdf, image, and unknown extensions case-insensitively", () => {
    expect(detectFileKind("notes.md")).toBe("markdown");
    expect(detectFileKind("BOOK.MARKDOWN")).toBe("markdown");
    expect(detectFileKind("/tmp/doc.PDF")).toBe("pdf");
    expect(detectFileKind("scan.png")).toBe("image");
    expect(detectFileKind("photo.JPG")).toBe("image");
    expect(detectFileKind("photo.jpeg")).toBe("image");
    expect(detectFileKind("diagram.webp")).toBe("image");
    expect(detectFileKind("anim.gif")).toBe("image");
    expect(detectFileKind("archive.zip")).toBe("unknown");
  });
});

describe("presetForFileKind", () => {
  it("maps each file kind to the expected pipeline preset", () => {
    expect(presetForFileKind("markdown", "pdf-to-anki")).toBe("full-flow");
    expect(presetForFileKind("markdown", "md-to-pdf")).toBe("md-to-pdf");
    expect(presetForFileKind("pdf", "full-flow")).toBe("pdf-to-anki");
    expect(presetForFileKind("image", "full-flow")).toBe("images-to-anki");
    expect(presetForFileKind("unknown", "full-flow")).toBeNull();
  });
});

describe("validatePageRange", () => {
  it("returns empty valid list when maxPages <= 0", () => {
    expect(validatePageRange("1-3", 0)).toEqual({ valid: true, pages: [] });
  });

  it("selects all pages for blank expressions", () => {
    expect(validatePageRange("   ", 4)).toEqual({
      valid: true,
      pages: [1, 2, 3, 4],
    });
  });

  it("parses single pages, ranges, open-ended ranges, deduplicates, and sorts", () => {
    expect(validatePageRange("5, 1-3, 2, 8-", 10)).toEqual({
      valid: true,
      pages: [1, 2, 3, 5, 8, 9, 10],
    });
  });

  it("clamps range upper bounds to maxPages", () => {
    expect(validatePageRange("3-99", 5)).toEqual({
      valid: true,
      pages: [3, 4, 5],
    });
  });

  it("rejects malformed, inverted, zero, and out-of-range expressions", () => {
    expect(validatePageRange("1-2-3", 10).valid).toBe(false);
    expect(validatePageRange("5-2", 10).valid).toBe(false);
    expect(validatePageRange("0", 10).valid).toBe(false);
    expect(validatePageRange("abc", 10).valid).toBe(false);
    expect(validatePageRange("11, 12", 10).valid).toBe(false);
  });
});
