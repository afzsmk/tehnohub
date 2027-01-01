/* 20-solver: кинематический профиль детали и проверка коллизий.
 * Чистые функции: без DOM, Three.js и глобального состояния.
 */
(function (KB) {
    "use strict";

    const modelGeometry = KB.model.geometry;
    const toolGeometry = KB.solver.tools;

    function getPolygonIndexCache(poly) {
        if (poly.__kbidx) return poly.__kbidx;
        const edges = [];
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const xj = poly[j].x, yj = poly[j].y;
            const xi = poly[i].x, yi = poly[i].y;
            edges.push({
                xj: xj, yj: yj, xi: xi, yi: yi,
                ymin: yj < yi ? yj : yi,
                ymax: yj > yi ? yj : yi
            });
            if (xi < minX) minX = xi;
            if (xi > maxX) maxX = xi;
            if (yi < minY) minY = yi;
            if (yi > maxY) maxY = yi;
        }
        const BINS = 64;
        const span = maxY - minY;
        const inv = span > 0 ? BINS / span : 0;
        const bins = new Array(BINS);
        for (let b = 0; b < BINS; b++) bins[b] = [];
        for (const e of edges) {
            let b0 = span > 0 ? Math.floor((e.ymin - minY) * inv) : 0;
            let b1 = span > 0 ? Math.floor((e.ymax - minY) * inv) : 0;
            if (b0 < 0) b0 = 0;
            if (b0 > BINS - 1) b0 = BINS - 1;
            if (b1 < 0) b1 = 0;
            if (b1 > BINS - 1) b1 = BINS - 1;
            for (let b = b0; b <= b1; b++) bins[b].push(e);
        }
        poly.__kbidx = { minX: minX, maxX: maxX, minY: minY, maxY: maxY, span: span, inv: inv, bins: bins, binsCount: BINS };
        return poly.__kbidx;
    }

    function pointInPolygonIndexed(x, y, idx) {
        if (x < idx.minX || x > idx.maxX || y < idx.minY || y > idx.maxY) return false;
        let b = idx.span > 0 ? Math.floor((y - idx.minY) * idx.inv) : 0;
        if (b < 0) b = 0;
        else if (b >= idx.binsCount) b = idx.binsCount - 1;
        const list = idx.bins[b];
        let inside = false;
        for (let k = 0; k < list.length; k++) {
            const e = list[k];
            if (((e.yi > y) !== (e.yj > y)) && (x < (e.xj - e.xi) * (y - e.yi) / (e.yj - e.yi) + e.xi)) inside = !inside;
        }
        return inside;
    }

    function ccwFast(ax, ay, bx, by, cx, cy) {
        return (cy - ay) * (bx - ax) > (by - ay) * (cx - ax);
    }

    function segmentsIntersectFast(ax, ay, bx, by, cx, cy, dx, dy) {
        return (ccwFast(ax, ay, cx, cy, dx, dy) !== ccwFast(bx, by, cx, cy, dx, dy)) &&
            (ccwFast(ax, ay, bx, by, cx, cy) !== ccwFast(ax, ay, bx, by, dx, dy));
    }

    function segmentBoxIntersectFast(x1, y1, x2, y2, xmin, xmax, ymin, ymax) {
        if (x1 >= xmin && x1 <= xmax && y1 >= ymin && y1 <= ymax) return true;
        if (x2 >= xmin && x2 <= xmax && y2 >= ymin && y2 <= ymax) return true;
        return segmentsIntersectFast(x1, y1, x2, y2, xmin, ymax, xmax, ymax) ||
            segmentsIntersectFast(x1, y1, x2, y2, xmax, ymax, xmax, ymin) ||
            segmentsIntersectFast(x1, y1, x2, y2, xmax, ymin, xmin, ymin) ||
            segmentsIntersectFast(x1, y1, x2, y2, xmin, ymin, xmin, ymax);
    }

    // Область, за пределами которой точки детали не могут столкнуться ни с одним
    // инструментом. Определяется по фактическим габаритам пуансонов и матриц.
    function computeCollisionKeepRegion(geom) {
        const S = geom.S;
        const V = geom.V;
        const boxes = [
            getPolygonIndexCache(toolGeometry.getPunchPolygon('gooseneck')),
            getPolygonIndexCache(toolGeometry.getPunchPolygon('acute')),
            getPolygonIndexCache(toolGeometry.getDiePolygon(V, true)),
            getPolygonIndexCache(toolGeometry.getDiePolygon(V, false))
        ];
        let xMax = 35;
        let yMin = Infinity, yMax = -Infinity;
        for (const b of boxes) {
            xMax = Math.max(xMax, Math.abs(b.minX), Math.abs(b.maxX));
        }
        yMin = Math.min(boxes[0].minY, boxes[1].minY, boxes[2].minY - S, boxes[3].minY - S) - 0.5;
        yMax = Math.max(boxes[0].maxY + 35, boxes[1].maxY + 35, boxes[2].maxY - S, boxes[3].maxY - S) + 0.5;
        return { xMax: xMax + 0.5, yMin: yMin, yMax: yMax };
    }

    function keepCollisionPoint(x, y, keepRegion) {
        const ax = x < 0 ? -x : x;
        if (ax <= 35) return true;
        if (ax > keepRegion.xMax) return false;
        return y >= keepRegion.yMin && y <= keepRegion.yMax;
    }

    // Линейный диапазон s in [0..steps], где a + b*s попадает в [lo, hi]
    function linearSampleRange(a, b, lo, hi, steps) {
        let s0, s1;
        if (b === 0) {
            if (a < lo || a > hi) return null;
            s0 = 0; s1 = steps;
        } else {
            s0 = (lo - a) / b;
            s1 = (hi - a) / b;
            if (s0 > s1) { const t = s0; s0 = s1; s1 = t; }
            if (s0 < 0) s0 = 0;
            if (s1 > steps) s1 = steps;
            if (s0 > s1) return null;
        }
        return [s0, s1];
    }

    function getKinematicProfile2D(geom, dims, formedAngles, activeBendIdx, progress, keepRegion) {
        const S = geom.S;
        const Ri = geom.R;
        const Rc = Ri + S / 2;
        const segs = dims.segments;
        const bds = dims.bends;
        const bendGeom = geom.bends;
        const numBends = bds.length;
        const B = activeBendIdx;

        const targetBendDeg = bendGeom[B].bendAngleDeg;
        const curBendDeg = targetBendDeg * progress;
        const curBendRad = curBendDeg * Math.PI / 180;
        const halfAngle = curBendRad / 2;

        const testPoints = [];
        const outlineSegments = [];

        const contactSafeDist = Math.max(3.0, Ri + S * 0.2 + 1.2);
        const halfS = S / 2;

        let leftStart, leftTan, leftNorm;
        let rightStart, rightTan, rightNorm;

        // Учёт min/max по X: отдельно по полкам ("Полка N") и по всем точкам
        let minX = Infinity, maxX = -Infinity, minXLabel = '', maxXLabel = '';
        let allMinX = Infinity, allMaxX = -Infinity, allMinXLabel = '', allMaxXLabel = '';
        let flangeSamples = 0;

        const pushArcPoint = (x, y, isWorkZone, label) => {
            if (x < allMinX) { allMinX = x; allMinXLabel = label; }
            if (x > allMaxX) { allMaxX = x; allMaxXLabel = label; }
            testPoints.push({
                x: x, y: y, isWorkZone: isWorkZone,
                skipPunch: isWorkZone && Math.hypot(x, y) <= contactSafeDist,
                label: label
            });
        };

        if (curBendRad < 0.005) {
            const flatLen = bendGeom[B].BA || (bendGeom[B].OSSB * 2) || 0.1;
            leftStart = { x: -flatLen / 2, y: -S / 2 };
            leftTan = { x: -1, y: 0 };
            leftNorm = { x: 0, y: 1 };

            rightStart = { x: flatLen / 2, y: -S / 2 };
            rightTan = { x: 1, y: 0 };
            rightNorm = { x: 0, y: 1 };

            for (let t = -0.5; t <= 0.5; t += 0.25) {
                pushArcPoint(t * flatLen, 0, true, `Гиб ${B + 1}`);
                pushArcPoint(t * flatLen, -S, true, `Гиб ${B + 1}`);
            }
        } else {
            const cY = Ri + S / 2;
            leftStart = {
                x: -Rc * Math.sin(halfAngle),
                y: cY - Rc * Math.cos(halfAngle)
            };
            leftTan = {
                x: -Math.cos(halfAngle),
                y: Math.sin(halfAngle)
            };
            leftNorm = {
                x: -Math.sin(halfAngle),
                y: -Math.cos(halfAngle)
            };

            rightStart = {
                x: Rc * Math.sin(halfAngle),
                y: cY - Rc * Math.cos(halfAngle)
            };
            rightTan = {
                x: Math.cos(halfAngle),
                y: Math.sin(halfAngle)
            };
            rightNorm = {
                x: Math.sin(halfAngle),
                y: -Math.cos(halfAngle)
            };

            const arcSteps = Math.max(8, Math.ceil(curBendDeg / 5));
            for (let k = 0; k <= arcSteps; k++) {
                const phi = -Math.PI / 2 - halfAngle + (k / arcSteps) * curBendRad;
                const px = Rc * Math.cos(phi);
                const py = cY + Rc * Math.sin(phi);
                pushArcPoint(px, py, true, `Гиб ${B + 1}`);
                pushArcPoint(Ri * Math.cos(phi), cY - S / 2 + Ri * Math.sin(phi), true, `Гиб ${B + 1}`);
                pushArcPoint((Ri + S) * Math.cos(phi), cY - S / 2 + (Ri + S) * Math.sin(phi), true, `Гиб ${B + 1}`);
            }
        }

        // Генерация точек полки с отсевом заведомо недостижимых зон и
        // аналитическим учётом крайних X (для проверки опоры на матрицу)
        const emitFlange = (pStartX, pStartY, tanX, tanY, normX, normY, netLen, steps, isAdj, label) => {
            flangeSamples++;
            const stepLen = netLen / steps;

            // min/max по X всех трёх параллельных линий (линейно -> крайние точки)
            for (let o = -1; o <= 1; o++) {
                const ox = normX * halfS * o;
                const x0 = pStartX + ox;
                const x1 = pStartX + tanX * netLen + ox;
                const lmin = x0 < x1 ? x0 : x1;
                const lmax = x0 > x1 ? x0 : x1;
                if (lmin < minX) { minX = lmin; minXLabel = label; }
                if (lmax > maxX) { maxX = lmax; maxXLabel = label; }
                if (lmin < allMinX) { allMinX = lmin; allMinXLabel = label; }
                if (lmax > allMaxX) { allMaxX = lmax; allMaxXLabel = label; }
            }

            // Интервалы индексов выборки, где точки могут столкнуться с оснасткой
            const ranges = [];
            for (let o = -1; o <= 1; o++) {
                const ox = normX * halfS * o;
                const oy = normY * halfS * o;
                const ax = pStartX + ox, bx = tanX * stepLen;
                const ay = pStartY + oy, by = tanY * stepLen;
                // зона действия балки/стола: |x| <= 35 при любом y
                const rInner = linearSampleRange(ax, bx, -35, 35, steps);
                if (rInner) ranges.push(rInner);
                // зона действия пуансона/матрицы по габаритам инструмента
                const rOuterX = linearSampleRange(ax, bx, -keepRegion.xMax, keepRegion.xMax, steps);
                if (rOuterX) {
                    const rOuterY = linearSampleRange(ay, by, keepRegion.yMin, keepRegion.yMax, steps);
                    if (rOuterY) {
                        const s0 = Math.max(rOuterX[0], rOuterY[0]);
                        const s1 = Math.min(rOuterX[1], rOuterY[1]);
                        if (s0 <= s1) ranges.push([s0, s1]);
                    }
                }
            }
            ranges.sort((a, b) => a[0] - b[0]);
            const merged = [];
            for (const r of ranges) {
                const last = merged[merged.length - 1];
                if (last && r[0] <= last[1] + 1) {
                    if (r[1] > last[1]) last[1] = r[1];
                } else {
                    merged.push([r[0], r[1]]);
                }
            }

            for (const r of merged) {
                const sStart = Math.max(0, Math.ceil(r[0] - 1e-6));
                const sEnd = Math.min(steps, Math.floor(r[1] + 1e-6));
                for (let s = sStart; s <= sEnd; s++) {
                    const t = s / steps;
                    const midX = pStartX + tanX * netLen * t;
                    const midY = pStartY + tanY * netLen * t;
                    const isNearTip = isAdj && (Math.hypot(midX, midY) <= contactSafeDist);

                    const cx = midX;
                    const cy = midY;
                    const nx = midX + normX * halfS;
                    const ny = midY + normY * halfS;
                    const mx = midX - normX * halfS;
                    const my = midY - normY * halfS;

                    if (keepCollisionPoint(cx, cy, keepRegion)) {
                        testPoints.push({ x: cx, y: cy, isWorkZone: isNearTip, skipPunch: isNearTip && Math.hypot(cx, cy) <= contactSafeDist, label: label });
                    }
                    if (keepCollisionPoint(nx, ny, keepRegion)) {
                        testPoints.push({ x: nx, y: ny, isWorkZone: isNearTip, skipPunch: isNearTip && Math.hypot(nx, ny) <= contactSafeDist, label: label });
                    }
                    if (keepCollisionPoint(mx, my, keepRegion)) {
                        testPoints.push({ x: mx, y: my, isWorkZone: isNearTip, skipPunch: isNearTip && Math.hypot(mx, my) <= contactSafeDist, label: label });
                    }
                }
            }
        };

        const pushOutline = (pStartX, pStartY, pEndX, pEndY, isWorkZone, label) => {
            outlineSegments.push({ p1: { x: pStartX, y: pStartY }, p2: { x: pEndX, y: pEndY }, isWorkZone: isWorkZone, label: label });
        };

        let curP = { x: leftStart.x, y: leftStart.y };
        let curTan = { x: leftTan.x, y: leftTan.y };
        let curNorm = { x: leftNorm.x, y: leftNorm.y };

        for (let k = B; k >= 0; k--) {
            const netLen = modelGeometry.getSegmentNetLengthAtAngles(geom, dims, formedAngles, k, B, progress);
            const isAdj = (k === B);

            const pStart = { x: curP.x, y: curP.y };
            const pEnd = { x: curP.x + curTan.x * netLen, y: curP.y + curTan.y * netLen };
            pushOutline(pStart.x, pStart.y, pEnd.x, pEnd.y, isAdj, `Полка ${k + 1}`);

            const steps = Math.max(2, Math.ceil(netLen / 3));
            emitFlange(pStart.x, pStart.y, curTan.x, curTan.y, curNorm.x, curNorm.y, netLen, steps, isAdj, `Полка ${k + 1}`);

            curP = pEnd;

            if (k > 0) {
                const prevBIdx = k - 1;
                const prevBendDeg = formedAngles[prevBIdx] || 0;
                const prevBendRad = prevBendDeg * Math.PI / 180;
                const dirRel = -bds[prevBIdx].direction * bds[B].direction;

                if (prevBendRad > 0.005) {
                    const dTheta = dirRel * prevBendRad;
                    const cosT = Math.cos(dTheta), sinT = Math.sin(dTheta);
                    const nextTan = {
                        x: curTan.x * cosT - curTan.y * sinT,
                        y: curTan.x * sinT + curTan.y * cosT
                    };
                    const nextNorm = {
                        x: curNorm.x * cosT - curNorm.y * sinT,
                        y: curNorm.x * sinT + curNorm.y * cosT
                    };

                    const arcCenter = {
                        x: curP.x + curNorm.x * Rc * dirRel,
                        y: curP.y + curNorm.y * Rc * dirRel
                    };
                    for (let a = 0; a <= 3; a++) {
                        const phi = a / 3 * dTheta;
                        const cP = Math.cos(phi), sP = Math.sin(phi);
                        const rx = -curNorm.x * Rc * dirRel * cP + curTan.x * Rc * dirRel * sP;
                        const ry = -curNorm.y * Rc * dirRel * cP + curTan.y * Rc * dirRel * sP;
                        pushArcPoint(arcCenter.x + rx, arcCenter.y + ry, false, `Гиб ${prevBIdx + 1}`);
                    }

                    curTan = nextTan;
                    curNorm = nextNorm;
                } else {
                    const ba = bendGeom[prevBIdx].BA || (bendGeom[prevBIdx].OSSB * 2) || 0;
                    curP = { x: curP.x + curTan.x * ba, y: curP.y + curTan.y * ba };
                }
            }
        }

        curP = { x: rightStart.x, y: rightStart.y };
        curTan = { x: rightTan.x, y: rightTan.y };
        curNorm = { x: rightNorm.x, y: rightNorm.y };

        for (let k = B + 1; k < segs.length; k++) {
            const netLen = modelGeometry.getSegmentNetLengthAtAngles(geom, dims, formedAngles, k, B, progress);
            const isAdj = (k === B + 1);

            const pStart = { x: curP.x, y: curP.y };
            const pEnd = { x: curP.x + curTan.x * netLen, y: curP.y + curTan.y * netLen };
            pushOutline(pStart.x, pStart.y, pEnd.x, pEnd.y, isAdj, `Полка ${k + 1}`);

            const steps = Math.max(2, Math.ceil(netLen / 3));
            emitFlange(pStart.x, pStart.y, curTan.x, curTan.y, curNorm.x, curNorm.y, netLen, steps, isAdj, `Полка ${k + 1}`);

            curP = pEnd;

            if (k < numBends) {
                const nextBIdx = k;
                const nextBendDeg = formedAngles[nextBIdx] || 0;
                const nextBendRad = nextBendDeg * Math.PI / 180;
                const dirRel = bds[nextBIdx].direction * bds[B].direction;

                if (nextBendRad > 0.005) {
                    const dTheta = dirRel * nextBendRad;
                    const cosT = Math.cos(dTheta), sinT = Math.sin(dTheta);
                    const nextTan = {
                        x: curTan.x * cosT - curTan.y * sinT,
                        y: curTan.x * sinT + curTan.y * cosT
                    };
                    const nextNorm = {
                        x: curNorm.x * cosT - curNorm.y * sinT,
                        y: curNorm.x * sinT + curNorm.y * cosT
                    };

                    const arcCenter = {
                        x: curP.x + curNorm.x * Rc * dirRel,
                        y: curP.y + curNorm.y * Rc * dirRel
                    };
                    for (let a = 0; a <= 3; a++) {
                        const phi = a / 3 * dTheta;
                        const cP = Math.cos(phi), sP = Math.sin(phi);
                        const rx = -curNorm.x * Rc * dirRel * cP + curTan.x * Rc * dirRel * sP;
                        const ry = -curNorm.y * Rc * dirRel * cP + curTan.y * Rc * dirRel * sP;
                        pushArcPoint(arcCenter.x + rx, arcCenter.y + ry, false, `Гиб ${nextBIdx + 1}`);
                    }

                    curTan = nextTan;
                    curNorm = nextNorm;
                } else {
                    const ba = bendGeom[nextBIdx].BA || (bendGeom[nextBIdx].OSSB * 2) || 0;
                    curP = { x: curP.x + curTan.x * ba, y: curP.y + curTan.y * ba };
                }
            }
        }

        // Проверка опоры на матрицу (только для плоского состояния, progress === 0)
        let supportFailure = null;
        if (progress === 0.0) {
            let useMinX = minX, useMaxX = maxX, useMinLabel = minXLabel, useMaxLabel = maxXLabel;
            if (flangeSamples === 0) {
                useMinX = allMinX; useMaxX = allMaxX;
                useMinLabel = allMinXLabel; useMaxLabel = allMaxXLabel;
            }
            const minSupport = geom.V / 2 + 3.0;
            if (useMinX > -minSupport) {
                supportFailure = { collides: true, tool: 'die_support', label: `${useMinLabel || 'Полка'} висит в воздухе (нет опоры на матрицу V${geom.V})` };
            } else if (useMaxX < minSupport) {
                supportFailure = { collides: true, tool: 'die_support', label: `${useMaxLabel || 'Полка'} висит в воздухе (нет опоры на матрицу V${geom.V})` };
            }
        }

        return { testPoints: testPoints, outlineSegments: outlineSegments, progress: progress, supportFailure: supportFailure };
    }

    function pointSegmentDistance(px, py, x1, y1, x2, y2) {
        const dx = x2 - x1, dy = y2 - y1;
        const len2 = dx * dx + dy * dy;
        let t = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const qx = x1 + t * dx, qy = y1 + t * dy;
        return Math.hypot(px - qx, py - qy);
    }

    // Расстояние от точки до границы полигона (по трём соседним корзинам по Y).
    // Нужно, чтобы отличить касание пуансона от настоящего внедрения.
    function distanceToPolygonBoundary(x, y, idx) {
        let b = idx.span > 0 ? Math.floor((y - idx.minY) * idx.inv) : 0;
        if (b < 0) b = 0;
        else if (b >= idx.binsCount) b = idx.binsCount - 1;
        let best = Infinity;
        const from = Math.max(0, b - 1);
        const to = Math.min(idx.binsCount - 1, b + 1);
        for (let k = from; k <= to; k++) {
            const list = idx.bins[k];
            for (let i = 0; i < list.length; i++) {
                const e = list[i];
                const d = pointSegmentDistance(x, y, e.xj, e.yj, e.xi, e.yi);
                if (d < best) best = d;
            }
        }
        return best;
    }

    // Допуск на касание пуансона: внедрение меньше четверти толщины
    // материала — это контакт (заготовка прилегает к пуансону), а не
    // коллизия. Профиль детали в модели приближён: полки стоят симметрично
    // относительно оси гиба, поэтому у гусёка, у которого спинка лезвия
    // проходит рядом с заготовкой, касание в пределах десятых долей
    // миллиметра не является блокирующей коллизией.
    function punchContactTolerance(sheetThickness) {
        return Math.max(0.3, sheetThickness * 0.25);
    }

    function checkKinematicCollision(profile, geom, dims, activeBendIdx, partTurned, punchTypeOverride, punchYOffset) {
        const testPoints = profile.testPoints;
        const outlineSegments = profile.outlineSegments;
        const offset = punchYOffset || 0;

        if (profile.progress === 0.0 && profile.supportFailure) return profile.supportFailure;

        const S = geom.S;
        const V = geom.V;
        const isAcute = punchTypeOverride ? punchTypeOverride==='acute' : dims.bends[activeBendIdx].angle < 85;
        const punchType = punchTypeOverride || (isAcute ? 'acute' : 'gooseneck');
        const punchPoly = toolGeometry.getPunchPolygon(punchType);
        const punchIdx = getPolygonIndexCache(punchPoly);
        const diePoly = toolGeometry.getDiePolygon(V, isAcute);
        const dieIdx = getPolygonIndexCache(diePoly);
        const halfV = V / 2;
        const dieBaseY = (V <= 10 && !isAcute) ? -120 : -60;
        const sx = partTurned ? -1 : 1;

        const pbMinX = punchIdx.minX, pbMaxX = punchIdx.maxX;
        const pbMinY = punchIdx.minY, pbMaxY = punchIdx.maxY;
        const dbMinX = dieIdx.minX, dbMaxX = dieIdx.maxX;
        const dbMinY = dieIdx.minY, dbMaxY = dieIdx.maxY;

        for (let pi = 0; pi < testPoints.length; pi++) {
            const pt = testPoints[pi];
            const px = pt.x * sx;
            const py = pt.y - offset;

            if (py >= 144 && px >= -35 && px <= 35) {
                return { collides: true, tool: 'ram', label: pt.label, point:{x:px,y:pt.y} };
            }

            if (!pt.skipPunch) {
                if (px >= pbMinX && px <= pbMaxX && py >= pbMinY && py <= pbMaxY) {
                    if (pointInPolygonIndexed(px, py, punchIdx)) {
                        // Касание (глубокое внедрение) не блокирует гибку,
                        // настоящее внедрение — блокирует.
                        if (distanceToPolygonBoundary(px, py, punchIdx) > punchContactTolerance(S)) {
                            return { collides: true, tool: 'punch', label: pt.label, point:{x:px,y:pt.y} };
                        }
                    }
                }
            }

            const dy = pt.y + S;
            if (dy <= dieBaseY && px >= -35 && px <= 35) {
                return { collides: true, tool: 'bed', label: pt.label, point:{x:px,y:pt.y} };
            }

            const inDieGroove = pt.isWorkZone && (px >= -(halfV + 1.5) && px <= halfV + 1.5) && (dy >= -20 && dy <= 1.5);
            const isRestingOnDieTop = (dy >= -0.8 && dy <= 1.0 && px >= -30.5 && px <= 30.5);
            if (!inDieGroove && !isRestingOnDieTop) {
                if (px >= dbMinX && px <= dbMaxX && dy >= dbMinY && dy <= dbMaxY) {
                    if (pointInPolygonIndexed(px, dy, dieIdx)) {
                        return { collides: true, tool: 'die', label: pt.label, point:{x:px,y:pt.y} };
                    }
                }
            }
        }

        for (let si = 0; si < outlineSegments.length; si++) {
            const seg = outlineSegments[si];
            if (seg.isWorkZone) continue;
            const p1x = seg.p1.x * sx, p1y = seg.p1.y - offset;
            const p2x = seg.p2.x * sx, p2y = seg.p2.y - offset;

            if ((p1y >= 144 || p2y >= 144) && segmentBoxIntersectFast(p1x, p1y, p2x, p2y, -35, 35, 144, 400)) {
                return { collides: true, tool: 'ram', label: seg.label };
            }

            const d1y = seg.p1.y + S;
            const d2y = seg.p2.y + S;
            if ((d1y <= dieBaseY || d2y <= dieBaseY) && segmentBoxIntersectFast(p1x, d1y, p2x, d2y, -35, 35, -400, dieBaseY)) {
                return { collides: true, tool: 'bed', label: seg.label };
            }

            if (segmentBoxIntersectFast(p1x, p1y, p2x, p2y, pbMinX, pbMaxX, pbMinY, pbMaxY)) {
                for (let i = 0, j = punchPoly.length - 1; i < punchPoly.length; j = i++) {
                    const a = punchPoly[i], b = punchPoly[j];
                    if (segmentsIntersectFast(p1x, p1y, p2x, p2y, a.x, a.y, b.x, b.y)) {
                        return { collides: true, tool: 'punch', label: seg.label };
                    }
                }
            }
        }

        return { collides: false };
    }


    function pointToSegmentDist2D(px, py, ax, ay, bx, by) {
        const dx = bx - ax, dy = by - ay;
        const len2 = dx * dx + dy * dy;
        let t = len2 > 1e-12 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    }

    function segmentToSegmentDist2D(ax, ay, bx, by, cx, cy, dx, dy) {
        if (segmentsIntersectFast(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
        return Math.min(
            pointToSegmentDist2D(ax, ay, cx, cy, dx, dy),
            pointToSegmentDist2D(bx, by, cx, cy, dx, dy),
            pointToSegmentDist2D(cx, cy, ax, ay, bx, by),
            pointToSegmentDist2D(dx, dy, ax, ay, bx, by)
        );
    }

    // Проверка самопересечения полок 1D-профиля (металл в металл) при заданных углах гиба.
    function checkProfileSelfCollision2D(geom, dims, formedAngles) {
        if (!geom || !dims || !dims.segments || dims.segments.length < 3) return { collides: false };
        const S = geom.S;
        const Ri = geom.R;
        const Rc = Ri + S * 0.5;
        const segs = dims.segments;
        const bds = dims.bends;
        const bendGeom = geom.bends;
        const n = segs.length;

        let x = 0, y = 0, heading = 0;
        const chains = [];
        for (let i = 0; i < n; i++) {
            const netLen = Math.max(0.2, modelGeometry.getSegmentNetLengthAtAngles(geom, dims, formedAngles, i, -1, 1));
            const tx = Math.cos(heading), ty = Math.sin(heading);
            const x1 = x + tx * netLen;
            const y1 = y + ty * netLen;
            const trim = Math.min(0.3, netLen * 0.2);
            chains.push({
                idx: i,
                ax: x + tx * trim, ay: y + ty * trim,
                bx: x1 - tx * trim, by: y1 - ty * trim,
                label: (i === 0 || i === n - 1) ? ('Полка ' + (i + 1)) : ('Сегмент ' + (i + 1))
            });
            x = x1; y = y1;
            if (i < bds.length) {
                const deg = Number(formedAngles[i]) || 0;
                const rad = deg * Math.PI / 180;
                const dir = bds[i].direction >= 0 ? 1 : -1;
                if (rad < 0.005) {
                    const flatLen = (bendGeom[i] && bendGeom[i].BA) ? bendGeom[i].BA : 0.1;
                    x += tx * flatLen;
                    y += ty * flatLen;
                } else {
                    const nx = -ty * dir, ny = tx * dir;
                    const cx = x + nx * Rc, cy = y + ny * Rc;
                    const startPhi = Math.atan2(y - cy, x - cx);
                    const endPhi = startPhi + dir * rad;
                    x = cx + Rc * Math.cos(endPhi);
                    y = cy + Rc * Math.sin(endPhi);
                    heading += dir * rad;
                }
            }
        }

        const minClear = Math.max(0.2, S - 0.15);
        for (let i = 0; i < chains.length; i++) {
            const a = chains[i];
            for (let j = i + 2; j < chains.length; j++) {
                const b = chains[j];
                const d = segmentToSegmentDist2D(a.ax, a.ay, a.bx, a.by, b.ax, b.ay, b.bx, b.by);
                if (d < minClear) {
                    return {
                        collides: true,
                        tool: 'self',
                        segA: i,
                        segB: j,
                        label: a.label + ' ✕ ' + b.label
                    };
                }
            }
        }
        return { collides: false };
    }

    KB.solver.kinematics = Object.freeze({
        getPolygonIndexCache: getPolygonIndexCache,
        pointInPolygonIndexed: pointInPolygonIndexed,
        computeCollisionKeepRegion: computeCollisionKeepRegion,
        keepCollisionPoint: keepCollisionPoint,
        linearSampleRange: linearSampleRange,
        getKinematicProfile2D: getKinematicProfile2D,
        checkKinematicCollision: checkKinematicCollision,
        checkProfileSelfCollision2D: checkProfileSelfCollision2D
    });
})((typeof window !== 'undefined' ? window : globalThis).KB = (typeof window !== 'undefined' ? window : globalThis).KB || {});

