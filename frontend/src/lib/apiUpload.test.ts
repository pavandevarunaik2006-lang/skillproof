import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiUpload, tokenStore } from "./api";

/** A stand-in XMLHttpRequest that lets the test drive progress and the response. */
class FakeXhr {
  static last: FakeXhr;
  upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  status = 0;
  responseText = "";
  headers: Record<string, string> = {};
  url = "";
  constructor() {
    FakeXhr.last = this;
  }
  open(_method: string, url: string) {
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send() {}
}

afterEach(() => {
  vi.unstubAllGlobals();
  tokenStore.clear();
});

describe("apiUpload", () => {
  it("reports byte progress, sends the token and resolves with the body", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    tokenStore.set("t0k");
    const seen: number[] = [];
    const done = apiUpload<{ id: number }>("/uploads", new FormData(), (f) => seen.push(f));
    const xhr = FakeXhr.last;
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 200 });
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 200, total: 200 });
    xhr.status = 201;
    xhr.responseText = '{"id":7}';
    xhr.onload?.();
    await expect(done).resolves.toEqual({ id: 7 });
    expect(seen).toEqual([0.25, 1]);
    expect(xhr.url).toBe("/api/v1/uploads");
    expect(xhr.headers.Authorization).toBe("Bearer t0k");
  });

  it("turns a problem response into an ApiError with its detail", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    const done = apiUpload("/uploads", new FormData());
    const xhr = FakeXhr.last;
    xhr.status = 413;
    xhr.responseText = '{"type":"https://skillproof/problems/too-large","detail":"The file is over 10 MB."}';
    xhr.onload?.();
    await expect(done).rejects.toEqual(new ApiError(413, "too-large", "The file is over 10 MB."));
  });
});
