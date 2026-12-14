/* 사진 손질: 책상 무늬·그림자 같은 배경을 지우고 글자만 검게 남깁니다.
   방법: 작은 크기로 줄여 "주변에서 가장 흔한 밝기"(배경)를 구한 뒤,
   배경과 밝기 차이가 큰 점만 글자로 봅니다. 어두운 바탕의 흰 글자도 검은 글자로 바뀝니다. */
(function (root) {
  "use strict";

  function cleanCanvas(cv, opt) {
    opt = opt || {};
    var W = cv.width, H = cv.height;
    var g = cv.getContext("2d", { willReadFrequently: true });
    var im = g.getImageData(0, 0, W, H), p = im.data;
    var gray = new Uint8Array(W * H), i, j;
    for (i = 0, j = 0; i < p.length; i += 4, j++) gray[j] = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000 | 0;

    // 1) 작게 줄이기 (칸마다 평균)
    var step = Math.max(2, Math.round(Math.max(W, H) / 260));
    var sw = Math.ceil(W / step), sh = Math.ceil(H / step);
    var small = new Uint8Array(sw * sh), x, y, xx, yy;
    for (y = 0; y < sh; y++) for (x = 0; x < sw; x++) {
      var sum = 0, n = 0, y1 = Math.min(H, (y + 1) * step), x1 = Math.min(W, (x + 1) * step);
      for (yy = y * step; yy < y1; yy++) for (xx = x * step; xx < x1; xx++) { sum += gray[yy * W + xx]; n++; }
      small[y * sw + x] = sum / n | 0;
    }

    // 2) 배경 밝기: 주변 칸들의 가운데값
    var r = opt.r || 20, bg = new Uint8Array(sw * sh), hist = new Uint16Array(256);
    for (y = 0; y < sh; y++) {
      hist.fill(0);
      var cnt = 0, ya = Math.max(0, y - r), yb = Math.min(sh - 1, y + r);
      for (x = -r; x < sw; x++) {
        var add = x + r, rem = x - r - 1;
        if (add < sw) for (yy = ya; yy <= yb; yy++) { hist[small[yy * sw + add]]++; cnt++; }
        if (rem >= 0) for (yy = ya; yy <= yb; yy++) { hist[small[yy * sw + rem]]--; cnt--; }
        if (x < 0) continue;
        var half = cnt >> 1, acc = 0, v = 0;
        for (v = 0; v < 256; v++) { acc += hist[v]; if (acc > half) break; }
        bg[y * sw + x] = v;
      }
    }

    // 3) 배경과의 차이만 남기기
    var lo = opt.lo || 38, hi = opt.hi || 98;
    for (y = 0; y < H; y++) {
      var fy = Math.min(sh - 1, y / step), y0 = fy | 0, y2 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
      for (x = 0; x < W; x++) {
        var fx = Math.min(sw - 1, x / step), x0 = fx | 0, x2 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
        var b = (bg[y0 * sw + x0] * (1 - tx) + bg[y0 * sw + x2] * tx) * (1 - ty) + (bg[y2 * sw + x0] * (1 - tx) + bg[y2 * sw + x2] * tx) * ty;
        var d = Math.abs(gray[y * W + x] - b);
        var out = d <= lo ? 255 : d >= hi ? 0 : 255 - (d - lo) * 255 / (hi - lo);
        var k = (y * W + x) * 4;
        p[k] = p[k + 1] = p[k + 2] = out; p[k + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    return cv;
  }

  root.cleanCanvas = cleanCanvas;
})(typeof window !== "undefined" ? window : globalThis);
