import { describe, expect, it } from "vitest";
import { coverOf, photoBytes, type Photo } from "./photo";

const blob = (size: number) => new Blob([new Uint8Array(size)], { type: "image/jpeg" });
const photo = (id: number, createdAt: number): Photo => ({
  id,
  carId: 1,
  full: blob(100),
  thumb: blob(10),
  width: 1,
  height: 1,
  createdAt,
});

describe("photos", () => {
  it("the cover is the chosen photo, else the first one, else nothing", () => {
    const photos = [photo(5, 50), photo(3, 30), photo(9, 90)];
    expect(coverOf({ coverPhotoId: 9 }, photos)?.id).toBe(9);
    expect(coverOf({}, photos)?.id).toBe(3);
    expect(coverOf({ coverPhotoId: 42 }, photos)?.id).toBe(3); // chosen one is gone
    expect(coverOf({}, [])).toBeUndefined();
    expect(coverOf({}, [photo(2, 10), photo(1, 10)])?.id).toBe(2); // same moment: the first listed
  });
  it("adds up the bytes", () => {
    expect(photoBytes([photo(1, 1), photo(2, 2)])).toBe(220);
    expect(photoBytes([])).toBe(0);
  });
});
