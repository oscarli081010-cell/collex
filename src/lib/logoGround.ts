// A logo rather than a photo: all four corners are see-through or the same flat, light colour. Such a picture is shown
// whole and small on that colour (white if see-through) instead of cropped to fill the card. Returns the colour, or
// null for a photo. (An image the canvas may not read, from another site, is treated as a photo.)
export function logoGround(img: HTMLImageElement): string | null {
  try {
    const n = 24, cv = document.createElement("canvas");
    cv.width = cv.height = n;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    if (!cx) return null;
    cx.drawImage(img, 0, 0, n, n);
    let r = 0, g = 0, b = 0, seen = 0, clear = 0;
    const first: number[] = [];
    for (const [x, y] of [[0, 0], [n - 2, 0], [0, n - 2], [n - 2, n - 2]]) {
      const d = cx.getImageData(x, y, 2, 2).data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 24) { clear++; continue; }
        if (Math.min(d[i], d[i + 1], d[i + 2]) < 212) return null; // a photo, or a dark ground
        if (!first.length) first.push(d[i], d[i + 1], d[i + 2]);
        else if (Math.abs(d[i] - first[0]) + Math.abs(d[i + 1] - first[1]) + Math.abs(d[i + 2] - first[2]) > 30) return null; // not one flat colour
        r += d[i]; g += d[i + 1]; b += d[i + 2]; seen++;
      }
    }
    if (!seen) return "#fff";
    if (clear) return "#fff"; // partly see-through: white shows through it
    return `rgb(${Math.round(r / seen)}, ${Math.round(g / seen)}, ${Math.round(b / seen)})`;
  } catch { return null; }
}
