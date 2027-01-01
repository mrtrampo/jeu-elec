// Campagne triée par complexité croissante (scripts/integrate-levels.ts) :
// LEVELS[i].id === « l » + (i+1). Régénérer les deux d'un bloc.
import { parseTerminal, terminalsOf } from '../game/types';
import type { LevelDef } from '../game/types';

import l1 from './l1.json';
import l2 from './l2.json';
import l3 from './l3.json';
import l4 from './l4.json';
import l5 from './l5.json';
import l6 from './l6.json';
import l7 from './l7.json';
import l8 from './l8.json';
import l9 from './l9.json';
import l10 from './l10.json';
import l11 from './l11.json';
import l12 from './l12.json';
import l13 from './l13.json';
import l14 from './l14.json';
import l15 from './l15.json';
import l16 from './l16.json';
import l17 from './l17.json';
import l18 from './l18.json';
import l19 from './l19.json';
import l20 from './l20.json';
import l21 from './l21.json';
import l22 from './l22.json';
import l23 from './l23.json';
import l24 from './l24.json';
import l25 from './l25.json';
import l26 from './l26.json';
import l27 from './l27.json';
import l28 from './l28.json';
import l29 from './l29.json';
import l30 from './l30.json';
import l31 from './l31.json';
import l32 from './l32.json';
import l33 from './l33.json';
import l34 from './l34.json';
import l35 from './l35.json';
import l36 from './l36.json';
import l37 from './l37.json';
import l38 from './l38.json';
import l39 from './l39.json';
import l40 from './l40.json';
import l41 from './l41.json';
import l42 from './l42.json';
import l43 from './l43.json';
import l44 from './l44.json';
import l45 from './l45.json';
import l46 from './l46.json';
import l47 from './l47.json';
import l48 from './l48.json';
import l49 from './l49.json';
import l50 from './l50.json';
import l51 from './l51.json';
import l52 from './l52.json';
import l53 from './l53.json';
import l54 from './l54.json';
import l55 from './l55.json';
import l56 from './l56.json';
import l57 from './l57.json';
import l58 from './l58.json';
import l59 from './l59.json';
import l60 from './l60.json';
import l61 from './l61.json';
import l62 from './l62.json';
import l63 from './l63.json';
import l64 from './l64.json';
import l65 from './l65.json';
import l66 from './l66.json';
import l67 from './l67.json';
import l68 from './l68.json';
import l69 from './l69.json';
import l70 from './l70.json';
import l71 from './l71.json';
import l72 from './l72.json';
import l73 from './l73.json';
import l74 from './l74.json';
import l75 from './l75.json';
import l76 from './l76.json';
import l77 from './l77.json';
import l78 from './l78.json';
import l79 from './l79.json';
import l80 from './l80.json';
import l81 from './l81.json';
import l82 from './l82.json';
import l83 from './l83.json';
import l84 from './l84.json';
import l85 from './l85.json';
import l86 from './l86.json';
import l87 from './l87.json';
import l88 from './l88.json';
import l89 from './l89.json';
import l90 from './l90.json';
import l91 from './l91.json';
import l92 from './l92.json';
import l93 from './l93.json';
import l94 from './l94.json';
import l95 from './l95.json';
import l96 from './l96.json';
import l97 from './l97.json';
import l98 from './l98.json';
import l99 from './l99.json';
import l100 from './l100.json';
import l101 from './l101.json';
import l102 from './l102.json';
import l103 from './l103.json';
import l104 from './l104.json';
import l105 from './l105.json';
import l106 from './l106.json';
import l107 from './l107.json';
import l108 from './l108.json';
import l109 from './l109.json';
import l110 from './l110.json';
import l111 from './l111.json';
import l112 from './l112.json';
import l113 from './l113.json';
import l114 from './l114.json';
import l115 from './l115.json';
import l116 from './l116.json';
import l117 from './l117.json';
import l118 from './l118.json';
import l119 from './l119.json';
import l120 from './l120.json';
import l121 from './l121.json';
import l122 from './l122.json';
import l123 from './l123.json';
import l124 from './l124.json';
import l125 from './l125.json';
import l126 from './l126.json';
import l127 from './l127.json';
import l128 from './l128.json';
import l129 from './l129.json';
import l130 from './l130.json';
import l131 from './l131.json';
import l132 from './l132.json';
import l133 from './l133.json';
import l134 from './l134.json';
import l135 from './l135.json';
import l136 from './l136.json';
import l137 from './l137.json';
import l138 from './l138.json';
import l139 from './l139.json';
import l140 from './l140.json';
import l141 from './l141.json';
import l142 from './l142.json';
import l143 from './l143.json';
import l144 from './l144.json';
import l145 from './l145.json';
import l146 from './l146.json';
import l147 from './l147.json';
import l148 from './l148.json';
import l149 from './l149.json';
import l150 from './l150.json';
import l151 from './l151.json';
import l152 from './l152.json';
import l153 from './l153.json';
import l154 from './l154.json';
import l155 from './l155.json';
import l156 from './l156.json';
import l157 from './l157.json';
import l158 from './l158.json';
import l159 from './l159.json';
import l160 from './l160.json';
import l161 from './l161.json';
import l162 from './l162.json';
import l163 from './l163.json';
import l164 from './l164.json';
import l165 from './l165.json';
import l166 from './l166.json';
import l167 from './l167.json';
import l168 from './l168.json';
import l169 from './l169.json';
import l170 from './l170.json';
import l171 from './l171.json';
import l172 from './l172.json';
import l173 from './l173.json';
import l174 from './l174.json';
import l175 from './l175.json';
import l176 from './l176.json';
import l177 from './l177.json';
import l178 from './l178.json';
import l179 from './l179.json';
import l180 from './l180.json';
import l181 from './l181.json';
import l182 from './l182.json';
import l183 from './l183.json';
import l184 from './l184.json';
import l185 from './l185.json';
import l186 from './l186.json';
import l187 from './l187.json';
import l188 from './l188.json';
import l189 from './l189.json';
import l190 from './l190.json';
import l191 from './l191.json';
import l192 from './l192.json';
import l193 from './l193.json';
import l194 from './l194.json';
import l195 from './l195.json';
import l196 from './l196.json';
import l197 from './l197.json';
import l198 from './l198.json';
import l199 from './l199.json';
import l200 from './l200.json';
import l201 from './l201.json';
import l202 from './l202.json';
import l203 from './l203.json';
import l204 from './l204.json';
import l205 from './l205.json';
import l206 from './l206.json';
import l207 from './l207.json';
import l208 from './l208.json';
import l209 from './l209.json';
import l210 from './l210.json';
import l211 from './l211.json';
import l212 from './l212.json';
import l213 from './l213.json';
import l214 from './l214.json';
import l215 from './l215.json';
import l216 from './l216.json';
import l217 from './l217.json';
import l218 from './l218.json';
import l219 from './l219.json';
import l220 from './l220.json';
import l221 from './l221.json';
import l222 from './l222.json';
import l223 from './l223.json';
import l224 from './l224.json';
import l225 from './l225.json';
import l226 from './l226.json';
import l227 from './l227.json';
import l228 from './l228.json';
import l229 from './l229.json';
import l230 from './l230.json';
import l231 from './l231.json';
import l232 from './l232.json';
import l233 from './l233.json';
import l234 from './l234.json';
import l235 from './l235.json';
import l236 from './l236.json';
import l237 from './l237.json';
import l238 from './l238.json';
import l239 from './l239.json';
import l240 from './l240.json';
import l241 from './l241.json';
import l242 from './l242.json';
import l243 from './l243.json';
import l244 from './l244.json';
import l245 from './l245.json';
import l246 from './l246.json';
import l247 from './l247.json';
import l248 from './l248.json';
import l249 from './l249.json';
import l250 from './l250.json';
import l251 from './l251.json';
import l252 from './l252.json';
import l253 from './l253.json';
import l254 from './l254.json';
import l255 from './l255.json';
import l256 from './l256.json';
import l257 from './l257.json';
import l258 from './l258.json';
import l259 from './l259.json';
import l260 from './l260.json';
import l261 from './l261.json';
import l262 from './l262.json';
import l263 from './l263.json';
import l264 from './l264.json';
import l265 from './l265.json';
import l266 from './l266.json';
import l267 from './l267.json';
import l268 from './l268.json';
import l269 from './l269.json';
import l270 from './l270.json';
import l271 from './l271.json';
import l272 from './l272.json';
import l273 from './l273.json';
import l274 from './l274.json';
import l275 from './l275.json';
import l276 from './l276.json';
import l277 from './l277.json';
import l278 from './l278.json';
import l279 from './l279.json';
import l280 from './l280.json';
import l281 from './l281.json';
import l282 from './l282.json';
import l283 from './l283.json';
import l284 from './l284.json';
import l285 from './l285.json';
import l286 from './l286.json';
import l287 from './l287.json';
import l288 from './l288.json';
import l289 from './l289.json';
import l290 from './l290.json';
import l291 from './l291.json';
import l292 from './l292.json';
import l293 from './l293.json';
import l294 from './l294.json';
import l295 from './l295.json';
import l296 from './l296.json';
import l297 from './l297.json';
import l298 from './l298.json';
import l299 from './l299.json';
import l300 from './l300.json';
import l301 from './l301.json';
import l302 from './l302.json';
import l303 from './l303.json';
import l304 from './l304.json';
import l305 from './l305.json';
import l306 from './l306.json';
import l307 from './l307.json';
import l308 from './l308.json';
import l309 from './l309.json';
import l310 from './l310.json';
import l311 from './l311.json';
import l312 from './l312.json';
import l313 from './l313.json';
import l314 from './l314.json';
import l315 from './l315.json';
import l316 from './l316.json';
import l317 from './l317.json';
import l318 from './l318.json';
import l319 from './l319.json';
import l320 from './l320.json';
import l321 from './l321.json';
import l322 from './l322.json';
import l323 from './l323.json';
import l324 from './l324.json';
import l325 from './l325.json';
import l326 from './l326.json';
import l327 from './l327.json';
import l328 from './l328.json';
import l329 from './l329.json';
import l330 from './l330.json';
import l331 from './l331.json';
import l332 from './l332.json';
import l333 from './l333.json';
import l334 from './l334.json';
import l335 from './l335.json';
import l336 from './l336.json';
import l337 from './l337.json';
import l338 from './l338.json';
import l339 from './l339.json';
import l340 from './l340.json';
import l341 from './l341.json';
import l342 from './l342.json';
import l343 from './l343.json';
import l344 from './l344.json';
import l345 from './l345.json';
import l346 from './l346.json';
import l347 from './l347.json';
import l348 from './l348.json';
import l349 from './l349.json';
import l350 from './l350.json';
import l351 from './l351.json';
import l352 from './l352.json';
import l353 from './l353.json';
import l354 from './l354.json';
import l355 from './l355.json';
import l356 from './l356.json';
import l357 from './l357.json';
import l358 from './l358.json';
import l359 from './l359.json';
import l360 from './l360.json';
import l361 from './l361.json';
import l362 from './l362.json';
import l363 from './l363.json';
import l364 from './l364.json';
import l365 from './l365.json';
import l366 from './l366.json';
import l367 from './l367.json';
import l368 from './l368.json';
import l369 from './l369.json';
import l370 from './l370.json';
import l371 from './l371.json';
import l372 from './l372.json';
import l373 from './l373.json';
import l374 from './l374.json';
import l375 from './l375.json';
import l376 from './l376.json';
import l377 from './l377.json';
import l378 from './l378.json';
import l379 from './l379.json';
import l380 from './l380.json';
import l381 from './l381.json';
import l382 from './l382.json';
import l383 from './l383.json';
import l384 from './l384.json';
import l385 from './l385.json';
import l386 from './l386.json';
import l387 from './l387.json';
import l388 from './l388.json';
import l389 from './l389.json';
import l390 from './l390.json';
import l391 from './l391.json';
import l392 from './l392.json';
import l393 from './l393.json';
import l394 from './l394.json';
import l395 from './l395.json';
import l396 from './l396.json';
import l397 from './l397.json';
import l398 from './l398.json';
import l399 from './l399.json';
import l400 from './l400.json';
import l401 from './l401.json';
import l402 from './l402.json';
import l403 from './l403.json';
import l404 from './l404.json';
import l405 from './l405.json';
import l406 from './l406.json';
import l407 from './l407.json';
import l408 from './l408.json';
import l409 from './l409.json';
import l410 from './l410.json';
import l411 from './l411.json';
import l412 from './l412.json';
import l413 from './l413.json';
import l414 from './l414.json';
import l415 from './l415.json';
import l416 from './l416.json';
import l417 from './l417.json';
import l418 from './l418.json';
import l419 from './l419.json';
import l420 from './l420.json';
import l421 from './l421.json';
import l422 from './l422.json';
import l423 from './l423.json';
import l424 from './l424.json';
import l425 from './l425.json';
import l426 from './l426.json';
import l427 from './l427.json';
import l428 from './l428.json';
import l429 from './l429.json';
import l430 from './l430.json';
import l431 from './l431.json';
import l432 from './l432.json';
import l433 from './l433.json';
import l434 from './l434.json';
import l435 from './l435.json';
import l436 from './l436.json';
import l437 from './l437.json';
import l438 from './l438.json';
import l439 from './l439.json';
import l440 from './l440.json';
import l441 from './l441.json';
import l442 from './l442.json';
import l443 from './l443.json';
import l444 from './l444.json';
import l445 from './l445.json';
import l446 from './l446.json';
import l447 from './l447.json';
import l448 from './l448.json';
import l449 from './l449.json';
import l450 from './l450.json';
import l451 from './l451.json';
import l452 from './l452.json';
import l453 from './l453.json';
import l454 from './l454.json';
import l455 from './l455.json';
import l456 from './l456.json';
import l457 from './l457.json';
import l458 from './l458.json';
import l459 from './l459.json';
import l460 from './l460.json';
import l461 from './l461.json';
import l462 from './l462.json';
import l463 from './l463.json';
import l464 from './l464.json';
import l465 from './l465.json';
import l466 from './l466.json';
import l467 from './l467.json';
import l468 from './l468.json';
import l469 from './l469.json';
import l470 from './l470.json';
import l471 from './l471.json';
import l472 from './l472.json';
import l473 from './l473.json';
import l474 from './l474.json';
import l475 from './l475.json';
import l476 from './l476.json';
import l477 from './l477.json';
import l478 from './l478.json';
import l479 from './l479.json';
import l480 from './l480.json';
import l481 from './l481.json';
import l482 from './l482.json';
import l483 from './l483.json';
import l484 from './l484.json';
import l485 from './l485.json';
import l486 from './l486.json';
import l487 from './l487.json';
import l488 from './l488.json';
import l489 from './l489.json';
import l490 from './l490.json';
import l491 from './l491.json';
import l492 from './l492.json';
import l493 from './l493.json';
import l494 from './l494.json';
import l495 from './l495.json';
import l496 from './l496.json';
import l497 from './l497.json';
import l498 from './l498.json';
import l499 from './l499.json';
import l500 from './l500.json';
import l501 from './l501.json';
import l502 from './l502.json';
import l503 from './l503.json';
import l504 from './l504.json';
import l505 from './l505.json';
import l506 from './l506.json';
import l507 from './l507.json';
import l508 from './l508.json';
import l509 from './l509.json';
import l510 from './l510.json';
import l511 from './l511.json';
import l512 from './l512.json';
import l513 from './l513.json';
import l514 from './l514.json';
import l515 from './l515.json';
import l516 from './l516.json';
import l517 from './l517.json';
import l518 from './l518.json';
import l519 from './l519.json';
import l520 from './l520.json';
import l521 from './l521.json';
import l522 from './l522.json';
import l523 from './l523.json';
import l524 from './l524.json';
import l525 from './l525.json';
import l526 from './l526.json';
import l527 from './l527.json';
import l528 from './l528.json';
import l529 from './l529.json';
import l530 from './l530.json';
import l531 from './l531.json';
import l532 from './l532.json';
import l533 from './l533.json';
import l534 from './l534.json';
import l535 from './l535.json';
import l536 from './l536.json';
import l537 from './l537.json';
import l538 from './l538.json';
import l539 from './l539.json';
import l540 from './l540.json';
import l541 from './l541.json';
import l542 from './l542.json';
import l543 from './l543.json';
import l544 from './l544.json';
import l545 from './l545.json';
import l546 from './l546.json';
import l547 from './l547.json';
import l548 from './l548.json';
import l549 from './l549.json';
import l550 from './l550.json';
import l551 from './l551.json';
import l552 from './l552.json';
import l553 from './l553.json';
import l554 from './l554.json';
import l555 from './l555.json';
import l556 from './l556.json';
import l557 from './l557.json';
import l558 from './l558.json';
import l559 from './l559.json';
import l560 from './l560.json';
import l561 from './l561.json';
import l562 from './l562.json';
import l563 from './l563.json';
import l564 from './l564.json';
import l565 from './l565.json';
import l566 from './l566.json';
import l567 from './l567.json';
import l568 from './l568.json';
import l569 from './l569.json';
import l570 from './l570.json';
import l571 from './l571.json';
import l572 from './l572.json';
import l573 from './l573.json';
import l574 from './l574.json';
import l575 from './l575.json';
import l576 from './l576.json';
import l577 from './l577.json';
import l578 from './l578.json';
import l579 from './l579.json';
import l580 from './l580.json';
import l581 from './l581.json';
import l582 from './l582.json';
import l583 from './l583.json';
import l584 from './l584.json';
import l585 from './l585.json';
import l586 from './l586.json';
import l587 from './l587.json';
import l588 from './l588.json';
import l589 from './l589.json';
import l590 from './l590.json';
import l591 from './l591.json';
import l592 from './l592.json';
import l593 from './l593.json';
import l594 from './l594.json';
import l595 from './l595.json';
import l596 from './l596.json';
import l597 from './l597.json';
import l598 from './l598.json';
import l599 from './l599.json';
import l600 from './l600.json';
import l601 from './l601.json';
import l602 from './l602.json';
import l603 from './l603.json';
import l604 from './l604.json';
import l605 from './l605.json';
import l606 from './l606.json';
import l607 from './l607.json';
import l608 from './l608.json';
import l609 from './l609.json';
import l610 from './l610.json';
import l611 from './l611.json';
import l612 from './l612.json';
import l613 from './l613.json';
import l614 from './l614.json';
import l615 from './l615.json';
import l616 from './l616.json';
import l617 from './l617.json';
import l618 from './l618.json';
import l619 from './l619.json';
import l620 from './l620.json';
import l621 from './l621.json';
import l622 from './l622.json';
import l623 from './l623.json';
import l624 from './l624.json';
import l625 from './l625.json';
import l626 from './l626.json';
import l627 from './l627.json';
import l628 from './l628.json';
import l629 from './l629.json';
import l630 from './l630.json';
import l631 from './l631.json';
import l632 from './l632.json';
import l633 from './l633.json';
import l634 from './l634.json';
import l635 from './l635.json';
import l636 from './l636.json';
import l637 from './l637.json';
import l638 from './l638.json';
import l639 from './l639.json';
import l640 from './l640.json';
import l641 from './l641.json';
import l642 from './l642.json';
import l643 from './l643.json';
import l644 from './l644.json';
import l645 from './l645.json';
import l646 from './l646.json';
import l647 from './l647.json';
import l648 from './l648.json';
import l649 from './l649.json';
import l650 from './l650.json';
import l651 from './l651.json';
import l652 from './l652.json';
import l653 from './l653.json';
import l654 from './l654.json';
import l655 from './l655.json';
import l656 from './l656.json';
import l657 from './l657.json';
import l658 from './l658.json';
import l659 from './l659.json';
import l660 from './l660.json';
import l661 from './l661.json';
import l662 from './l662.json';
import l663 from './l663.json';
import l664 from './l664.json';
import l665 from './l665.json';
import l666 from './l666.json';
import l667 from './l667.json';
import l668 from './l668.json';
import l669 from './l669.json';
import l670 from './l670.json';
import l671 from './l671.json';
import l672 from './l672.json';
import l673 from './l673.json';
import l674 from './l674.json';
import l675 from './l675.json';
import l676 from './l676.json';
import l677 from './l677.json';
import l678 from './l678.json';
import l679 from './l679.json';
import l680 from './l680.json';
import l681 from './l681.json';
import l682 from './l682.json';
import l683 from './l683.json';
import l684 from './l684.json';
import l685 from './l685.json';
import l686 from './l686.json';
import l687 from './l687.json';
import l688 from './l688.json';
import l689 from './l689.json';
import l690 from './l690.json';
import l691 from './l691.json';
import l692 from './l692.json';
import l693 from './l693.json';
import l694 from './l694.json';
import l695 from './l695.json';
import l696 from './l696.json';
import l697 from './l697.json';
import l698 from './l698.json';
import l699 from './l699.json';
import l700 from './l700.json';
import l701 from './l701.json';
import l702 from './l702.json';
import l703 from './l703.json';
import l704 from './l704.json';
import l705 from './l705.json';
import l706 from './l706.json';
import l707 from './l707.json';
import l708 from './l708.json';
import l709 from './l709.json';
import l710 from './l710.json';
import l711 from './l711.json';
import l712 from './l712.json';
import l713 from './l713.json';
import l714 from './l714.json';
import l715 from './l715.json';
import l716 from './l716.json';
import l717 from './l717.json';
import l718 from './l718.json';
import l719 from './l719.json';
import l720 from './l720.json';
import l721 from './l721.json';
import l722 from './l722.json';
import l723 from './l723.json';
import l724 from './l724.json';
import l725 from './l725.json';
import l726 from './l726.json';
import l727 from './l727.json';
import l728 from './l728.json';
import l729 from './l729.json';
import l730 from './l730.json';
import l731 from './l731.json';
import l732 from './l732.json';
import l733 from './l733.json';
import l734 from './l734.json';
import l735 from './l735.json';
import l736 from './l736.json';
import l737 from './l737.json';
import l738 from './l738.json';
import l739 from './l739.json';
import l740 from './l740.json';
import l741 from './l741.json';
import l742 from './l742.json';
import l743 from './l743.json';
import l744 from './l744.json';
import l745 from './l745.json';
import l746 from './l746.json';
import l747 from './l747.json';
import l748 from './l748.json';
import l749 from './l749.json';
import l750 from './l750.json';
import l751 from './l751.json';
import l752 from './l752.json';
import l753 from './l753.json';
import l754 from './l754.json';
import l755 from './l755.json';
import l756 from './l756.json';
import l757 from './l757.json';
import l758 from './l758.json';
import l759 from './l759.json';
import l760 from './l760.json';
import l761 from './l761.json';
import l762 from './l762.json';
import l763 from './l763.json';
import l764 from './l764.json';
import l765 from './l765.json';
import l766 from './l766.json';
import l767 from './l767.json';
import l768 from './l768.json';
import l769 from './l769.json';
import l770 from './l770.json';
import l771 from './l771.json';
import l772 from './l772.json';
import l773 from './l773.json';
import l774 from './l774.json';
import l775 from './l775.json';
import l776 from './l776.json';
import l777 from './l777.json';
import l778 from './l778.json';
import l779 from './l779.json';
import l780 from './l780.json';
import l781 from './l781.json';
import l782 from './l782.json';
import l783 from './l783.json';
import l784 from './l784.json';
import l785 from './l785.json';
import l786 from './l786.json';
import l787 from './l787.json';
import l788 from './l788.json';

/** Vérifie la cohérence d'un niveau (erreurs de fichier vue tout de suite). */
export function assertLevel(level: LevelDef): void {
  const where = `Niveau ${level.id}`;
  const batteries = level.components.filter((c) => c.kind === 'battery');
  if (batteries.length !== 1) {
    throw new Error(`${where} : il faut exactement une pile (trouvé : ${batteries.length}).`);
  }
  const known = new Map<string, Set<string>>();
  for (const c of level.components) {
    if (known.has(c.id)) throw new Error(`${where} : id de composant dupliqué « ${c.id} ».`);
    const expected = terminalsOf(c.kind);
    if (c.terms[0] !== expected[0] || c.terms[1] !== expected[1]) {
      throw new Error(
        `${where} : bornes de « ${c.id} » incohérentes (attendu : ${expected.join(', ')}).`,
      );
    }
    known.set(c.id, new Set(expected));
  }
  for (const link of level.links) {
    for (const ref of link) {
      const { id, terminal } = parseTerminal(ref);
      const terminals = known.get(id);
      if (!terminals || !terminals.has(terminal)) {
        throw new Error(`${where} : fil vers une borne inconnue « ${ref} ».`);
      }
    }
  }
  if (level.hints.length === 0) throw new Error(`${where} : au moins un indice est requis.`);
}

const LEVELS: LevelDef[] = [
  l1,
  l2,
  l3,
  l4,
  l5,
  l6,
  l7,
  l8,
  l9,
  l10,
  l11,
  l12,
  l13,
  l14,
  l15,
  l16,
  l17,
  l18,
  l19,
  l20,
  l21,
  l22,
  l23,
  l24,
  l25,
  l26,
  l27,
  l28,
  l29,
  l30,
  l31,
  l32,
  l33,
  l34,
  l35,
  l36,
  l37,
  l38,
  l39,
  l40,
  l41,
  l42,
  l43,
  l44,
  l45,
  l46,
  l47,
  l48,
  l49,
  l50,
  l51,
  l52,
  l53,
  l54,
  l55,
  l56,
  l57,
  l58,
  l59,
  l60,
  l61,
  l62,
  l63,
  l64,
  l65,
  l66,
  l67,
  l68,
  l69,
  l70,
  l71,
  l72,
  l73,
  l74,
  l75,
  l76,
  l77,
  l78,
  l79,
  l80,
  l81,
  l82,
  l83,
  l84,
  l85,
  l86,
  l87,
  l88,
  l89,
  l90,
  l91,
  l92,
  l93,
  l94,
  l95,
  l96,
  l97,
  l98,
  l99,
  l100,
  l101,
  l102,
  l103,
  l104,
  l105,
  l106,
  l107,
  l108,
  l109,
  l110,
  l111,
  l112,
  l113,
  l114,
  l115,
  l116,
  l117,
  l118,
  l119,
  l120,
  l121,
  l122,
  l123,
  l124,
  l125,
  l126,
  l127,
  l128,
  l129,
  l130,
  l131,
  l132,
  l133,
  l134,
  l135,
  l136,
  l137,
  l138,
  l139,
  l140,
  l141,
  l142,
  l143,
  l144,
  l145,
  l146,
  l147,
  l148,
  l149,
  l150,
  l151,
  l152,
  l153,
  l154,
  l155,
  l156,
  l157,
  l158,
  l159,
  l160,
  l161,
  l162,
  l163,
  l164,
  l165,
  l166,
  l167,
  l168,
  l169,
  l170,
  l171,
  l172,
  l173,
  l174,
  l175,
  l176,
  l177,
  l178,
  l179,
  l180,
  l181,
  l182,
  l183,
  l184,
  l185,
  l186,
  l187,
  l188,
  l189,
  l190,
  l191,
  l192,
  l193,
  l194,
  l195,
  l196,
  l197,
  l198,
  l199,
  l200,
  l201,
  l202,
  l203,
  l204,
  l205,
  l206,
  l207,
  l208,
  l209,
  l210,
  l211,
  l212,
  l213,
  l214,
  l215,
  l216,
  l217,
  l218,
  l219,
  l220,
  l221,
  l222,
  l223,
  l224,
  l225,
  l226,
  l227,
  l228,
  l229,
  l230,
  l231,
  l232,
  l233,
  l234,
  l235,
  l236,
  l237,
  l238,
  l239,
  l240,
  l241,
  l242,
  l243,
  l244,
  l245,
  l246,
  l247,
  l248,
  l249,
  l250,
  l251,
  l252,
  l253,
  l254,
  l255,
  l256,
  l257,
  l258,
  l259,
  l260,
  l261,
  l262,
  l263,
  l264,
  l265,
  l266,
  l267,
  l268,
  l269,
  l270,
  l271,
  l272,
  l273,
  l274,
  l275,
  l276,
  l277,
  l278,
  l279,
  l280,
  l281,
  l282,
  l283,
  l284,
  l285,
  l286,
  l287,
  l288,
  l289,
  l290,
  l291,
  l292,
  l293,
  l294,
  l295,
  l296,
  l297,
  l298,
  l299,
  l300,
  l301,
  l302,
  l303,
  l304,
  l305,
  l306,
  l307,
  l308,
  l309,
  l310,
  l311,
  l312,
  l313,
  l314,
  l315,
  l316,
  l317,
  l318,
  l319,
  l320,
  l321,
  l322,
  l323,
  l324,
  l325,
  l326,
  l327,
  l328,
  l329,
  l330,
  l331,
  l332,
  l333,
  l334,
  l335,
  l336,
  l337,
  l338,
  l339,
  l340,
  l341,
  l342,
  l343,
  l344,
  l345,
  l346,
  l347,
  l348,
  l349,
  l350,
  l351,
  l352,
  l353,
  l354,
  l355,
  l356,
  l357,
  l358,
  l359,
  l360,
  l361,
  l362,
  l363,
  l364,
  l365,
  l366,
  l367,
  l368,
  l369,
  l370,
  l371,
  l372,
  l373,
  l374,
  l375,
  l376,
  l377,
  l378,
  l379,
  l380,
  l381,
  l382,
  l383,
  l384,
  l385,
  l386,
  l387,
  l388,
  l389,
  l390,
  l391,
  l392,
  l393,
  l394,
  l395,
  l396,
  l397,
  l398,
  l399,
  l400,
  l401,
  l402,
  l403,
  l404,
  l405,
  l406,
  l407,
  l408,
  l409,
  l410,
  l411,
  l412,
  l413,
  l414,
  l415,
  l416,
  l417,
  l418,
  l419,
  l420,
  l421,
  l422,
  l423,
  l424,
  l425,
  l426,
  l427,
  l428,
  l429,
  l430,
  l431,
  l432,
  l433,
  l434,
  l435,
  l436,
  l437,
  l438,
  l439,
  l440,
  l441,
  l442,
  l443,
  l444,
  l445,
  l446,
  l447,
  l448,
  l449,
  l450,
  l451,
  l452,
  l453,
  l454,
  l455,
  l456,
  l457,
  l458,
  l459,
  l460,
  l461,
  l462,
  l463,
  l464,
  l465,
  l466,
  l467,
  l468,
  l469,
  l470,
  l471,
  l472,
  l473,
  l474,
  l475,
  l476,
  l477,
  l478,
  l479,
  l480,
  l481,
  l482,
  l483,
  l484,
  l485,
  l486,
  l487,
  l488,
  l489,
  l490,
  l491,
  l492,
  l493,
  l494,
  l495,
  l496,
  l497,
  l498,
  l499,
  l500,
  l501,
  l502,
  l503,
  l504,
  l505,
  l506,
  l507,
  l508,
  l509,
  l510,
  l511,
  l512,
  l513,
  l514,
  l515,
  l516,
  l517,
  l518,
  l519,
  l520,
  l521,
  l522,
  l523,
  l524,
  l525,
  l526,
  l527,
  l528,
  l529,
  l530,
  l531,
  l532,
  l533,
  l534,
  l535,
  l536,
  l537,
  l538,
  l539,
  l540,
  l541,
  l542,
  l543,
  l544,
  l545,
  l546,
  l547,
  l548,
  l549,
  l550,
  l551,
  l552,
  l553,
  l554,
  l555,
  l556,
  l557,
  l558,
  l559,
  l560,
  l561,
  l562,
  l563,
  l564,
  l565,
  l566,
  l567,
  l568,
  l569,
  l570,
  l571,
  l572,
  l573,
  l574,
  l575,
  l576,
  l577,
  l578,
  l579,
  l580,
  l581,
  l582,
  l583,
  l584,
  l585,
  l586,
  l587,
  l588,
  l589,
  l590,
  l591,
  l592,
  l593,
  l594,
  l595,
  l596,
  l597,
  l598,
  l599,
  l600,
  l601,
  l602,
  l603,
  l604,
  l605,
  l606,
  l607,
  l608,
  l609,
  l610,
  l611,
  l612,
  l613,
  l614,
  l615,
  l616,
  l617,
  l618,
  l619,
  l620,
  l621,
  l622,
  l623,
  l624,
  l625,
  l626,
  l627,
  l628,
  l629,
  l630,
  l631,
  l632,
  l633,
  l634,
  l635,
  l636,
  l637,
  l638,
  l639,
  l640,
  l641,
  l642,
  l643,
  l644,
  l645,
  l646,
  l647,
  l648,
  l649,
  l650,
  l651,
  l652,
  l653,
  l654,
  l655,
  l656,
  l657,
  l658,
  l659,
  l660,
  l661,
  l662,
  l663,
  l664,
  l665,
  l666,
  l667,
  l668,
  l669,
  l670,
  l671,
  l672,
  l673,
  l674,
  l675,
  l676,
  l677,
  l678,
  l679,
  l680,
  l681,
  l682,
  l683,
  l684,
  l685,
  l686,
  l687,
  l688,
  l689,
  l690,
  l691,
  l692,
  l693,
  l694,
  l695,
  l696,
  l697,
  l698,
  l699,
  l700,
  l701,
  l702,
  l703,
  l704,
  l705,
  l706,
  l707,
  l708,
  l709,
  l710,
  l711,
  l712,
  l713,
  l714,
  l715,
  l716,
  l717,
  l718,
  l719,
  l720,
  l721,
  l722,
  l723,
  l724,
  l725,
  l726,
  l727,
  l728,
  l729,
  l730,
  l731,
  l732,
  l733,
  l734,
  l735,
  l736,
  l737,
  l738,
  l739,
  l740,
  l741,
  l742,
  l743,
  l744,
  l745,
  l746,
  l747,
  l748,
  l749,
  l750,
  l751,
  l752,
  l753,
  l754,
  l755,
  l756,
  l757,
  l758,
  l759,
  l760,
  l761,
  l762,
  l763,
  l764,
  l765,
  l766,
  l767,
  l768,
  l769,
  l770,
  l771,
  l772,
  l773,
  l774,
  l775,
  l776,
  l777,
  l778,
  l779,
  l780,
  l781,
  l782,
  l783,
  l784,
  l785,
  l786,
  l787,
  l788,
] as unknown as LevelDef[];
for (const level of LEVELS) assertLevel(level);

export { LEVELS };
