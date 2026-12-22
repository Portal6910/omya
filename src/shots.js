/**
 * Kamera planları. [bölüm, ilerleme (0 sabitlenme anı, 1 ayrılma anı), poz]
 * w,h: ekrana sığması gereken en az genişlik/yükseklik (mm) · rx: yukarıdan bakış · ry: dönüş · ox,oy: ekrandaki kayma
 * Yazılmayan değer bir önceki plandan devam eder. P: dar/dikey ekran.
 */
export const shots = (P, tickY) => [ // tickY: 8000 Hz çizgilerinin ekrandaki yüksekliği (merkeze göre)
  ['giris', 0, P ? { w: 150, h: 210, rx: 24, ry: 146, cy: 17, ox: 0, oy: -.06, shade: 1, lift: 0, roll: 0, pitch: 0, unroll: 0 } : { w: 172, h: 104, rx: 16, ry: 143, cy: 17, ox: .025, oy: -.062, shade: 1, lift: 0, roll: 0, pitch: 0, unroll: 0 }],
  ['giris', 1, P ? { rx: 50, ry: 90, oy: .1 } : { w: 206, h: 158, rx: 48, ry: 86, ox: .16, oy: -.02 }],
  ['soz', .12, P ? { w: 142, h: 246, rx: 86, ry: 24, oy: .17 } : { w: 210, h: 164, rx: 86, ry: 22, ox: .235, oy: -.01 }],
  ['soz', 1, { ry: 6 }],
  // 54 gram: yerden kalkar, süzülür
  ['tasarim', .07, P ? { w: 144, h: 250, rx: 16, ry: 40, cy: 40, lift: 30, roll: -7, pitch: 6, oy: .13 } : { w: 214, h: 146, rx: 15, ry: 40, cy: 40, lift: 30, roll: -7, pitch: 6, ox: .15, oy: .02 }],
  ['tasarim', .17, { ry: 50, cy: 44, lift: 42, roll: 5, pitch: -3 }],
  // yan profil
  ['tasarim', .3, P ? { w: 148, h: 230, rx: 5, ry: 90, cy: 17, lift: 0, roll: 0, pitch: 0, oy: .1 } : { w: 190, h: 118, rx: 4, ry: 90, cy: 17, lift: 0, roll: 0, pitch: 0, ox: 0, oy: -.2 }],
  ['tasarim', .43, { ry: 97 }],
  // tekerlek ve tuşlara yakın plan
  ['tasarim', .56, P ? { w: 92, h: 150, rx: 36, ry: 156, cy: 25, mz: 26, oy: .16 } : { w: 122, h: 78, rx: 33, ry: 152, cy: 24, mz: 22, ox: -.17, oy: .02 }],
  ['tasarim', .7, { ry: 166, rx: 38 }],
  // alt yüz
  ['tasarim', .84, P ? { w: 124, h: 230, rx: -58, ry: 208, cy: 12, mz: 0, lift: 0, shade: 0, oy: .15 } : { w: 190, h: 138, rx: -58, ry: 208, cy: 12, mz: 0, lift: 0, shade: 0, ox: .15, oy: 0 }],
  ['tasarim', 1, { ry: 220, rx: -52 }],
  // pad serilir, mouse iner
  ['pad', .1, P ? { w: 420, h: 640, rx: 34, ry: 312, cy: 10, lift: 150, shade: 1, ox: 0, oy: .13, roll: 8, pitch: -4 } : { w: 760, h: 462, rx: 27, ry: 312, cy: 14, lift: 170, shade: 1, ox: .075, oy: -.14, roll: 10, pitch: -6 }],
  ['pad', .16, { unroll: 0 }],
  ['pad', .56, { unroll: 1, ry: 318 }],
  ['pad', .66, { lift: 96, roll: 0, pitch: 0 }],
  ['pad', .9, P ? { lift: 0, w: 330, h: 520 } : { lift: 0, w: 380, h: 236, rx: 31, cy: 12, ox: .1, oy: -.05 }],
  // röntgen
  ['guc', -.04, P ? { w: 196, h: 340, rx: 33, ry: 322, cy: 12, oy: .17 } : { w: 270, h: 168, rx: 31, ry: 322, cy: 12, ox: .13, oy: -.03 }],
  ['guc', .16, P ? { w: 170, h: 300, ry: 330 } : { w: 236, h: 146, ry: 330 }],
  ['guc', .3, P ? { w: 148, h: 262, rx: 40, ry: 338, cy: 10 } : { w: 214, h: 132, rx: 38, ry: 338, cy: 10, ox: .2, oy: .03 }],
  ['guc', .5, { ry: 346 }],
  ['guc', .6, P ? { w: 120, h: 200, rx: 52, ry: 352, cy: 8, mz: 0 } : { w: 164, h: 104, rx: 50, ry: 352, cy: 8, ox: .19, oy: -.015 }],
  ['guc', .76, { ry: 357 }],
  ['guc', .81, { lift: 0 }],
  ['guc', .92, P ? { w: 168, h: 320, rx: 20, ry: 330, cy: 44, lift: 58, roll: -6 } : { w: 250, h: 172, rx: 18, ry: 330, cy: 46, lift: 58, roll: -6, ox: .15, oy: -.02 }],
  ['guc', 1, { ry: 334, lift: 62 }],
  // açılış: yandan başlar, döne döne önden biter
  ['ic', 0, P ? { w: 170, h: 330, rx: 22, ry: 344, cy: 20, lift: 30, roll: 0, oy: .06, unroll: 1 } : { w: 236, h: 164, rx: 18, ry: 344, cy: 34, lift: 30, roll: 0, ox: 0, oy: -.02, unroll: 1 }],
  ['ic', .34, P ? { w: 178, h: 330, rx: 21, ry: 410, cy: 78, lift: 0, oy: .055 } : { w: 250, h: 214, rx: 19, ry: 410, cy: 78, lift: 0, oy: -.03 }],
  ['ic', .84, { ry: 502 }],
  ['ic', 1, P ? { w: 170, h: 300, rx: 40, ry: 530, cy: 18, oy: .1 } : { w: 220, h: 160, rx: 40, ry: 530, cy: 18, oy: 0 }],
  // 8000 Hz: tepeden, küçük, soldan sağa
  ['hiz', -.02, P ? { w: 330, h: 300, rx: 90, ry: 720, cy: 0, ox: -.72, oy: tickY, shade: 0 } : { w: 820, h: 470, rx: 90, ry: 720, cy: 0, ox: -.62, oy: tickY, shade: 0 }],
  ['hiz', 1, { ry: 720 }],
];
