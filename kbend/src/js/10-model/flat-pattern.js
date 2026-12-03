/* 10-model: 2D-развёртка дерева граней, угловые разгрузки (прямоугольная/круглая/скос 45°) и единый лазерный контур. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    KB.model = KB.model || {};

    var constants = KB.core.constants;
    var treeModel = KB.model.tree;
    var SIDES = constants.SIDES;

    // Локальные направления сторон в правой 2D-системе координат грани:
    // +X = право, +Y = верх. Обход контура против часовой стрелки (CCW).
    // Для каждой стороны: out = нормаль наружу, tan = касательная вдоль ребра в порядке CCW.
    var SIDE_BASIS = {
        bottom: { ox:  0, oy: -1, tx:  1, ty:  0, leftAdj: 'left',   rightAdj: 'right'  },
        right:  { ox:  1, oy:  0, tx:  0, ty:  1, leftAdj: 'bottom', rightAdj: 'top'    },
        top:    { ox:  0, oy:  1, tx: -1, ty:  0, leftAdj: 'right',  rightAdj: 'left'   },
        left:   { ox: -1, oy:  0, tx:  0, ty: -1, leftAdj: 'top',    rightAdj: 'bottom' }
    };

    var CCW_SIDES = ['bottom', 'right', 'top', 'left'];

    function toWorld2D(frame, lx, ly) {
        return {
            x: frame.cx + frame.ux * lx + frame.vx * ly,
            y: frame.cy + frame.uy * lx + frame.vy * ly
        };
    }

    function getBendGeom(geom, bendIndex) {
        if (geom && geom.bends && geom.bends[bendIndex]) return geom.bends[bendIndex];
        return { bendAngleDeg: 90, loadBendDeg: 90, springbackDeg: 0, OSSB: 0, BA: 0, BD: 0 };
    }

    function getSideOSSB(face, side, geom, parentBranch) {
        if (side === 'bottom' && parentBranch) {
            return getBendGeom(geom, parentBranch.bendIndex).OSSB;
        }
        var br = face.children && face.children[side];
        if (!br) return 0;
        return getBendGeom(geom, br.bendIndex).OSSB;
    }

    function hasSideBend(face, side, parentBranch) {
        if (side === 'bottom' && parentBranch) return true;
        return !!(face.children && face.children[side]);
    }

    // Проверяет, действительно ли гиб на стороне `side` доходит до угла со смежной стороной `adjSide`
    // (а не отодвинут отступом insetLeft / insetRight более чем на 1 мм, как у боковых ушек).
    function bendReachesCorner(face, side, adjSide, parentBranch) {
        if (side === 'bottom' && parentBranch) return true;
        var br = face.children && face.children[side];
        if (!br) return false;
        var basis = SIDE_BASIS[side];
        if (adjSide === basis.leftAdj) {
            return (Number(br.insetLeft) || 0) <= 1.0;
        }
        if (adjSide === basis.rightAdj) {
            return (Number(br.insetRight) || 0) <= 1.0;
        }
        return true;
    }

    function computeLocalNetRect(face, effW, geom, parentBranch, relief) {
        var ossbL = getSideOSSB(face, 'left', geom, parentBranch);
        var ossbR = getSideOSSB(face, 'right', geom, parentBranch);
        var ossbB = getSideOSSB(face, 'bottom', geom, parentBranch);
        var ossbT = getSideOSSB(face, 'top', geom, parentBranch);

        var x0 = -effW / 2 + ossbL;
        var x1 =  effW / 2 - ossbR;
        var y0 = -face.length / 2 + ossbB;
        var y1 =  face.length / 2 - ossbT;

        if (x1 < x0 + 0.2) {
            var mx = (x0 + x1) / 2;
            x0 = mx - 0.1;
            x1 = mx + 0.1;
        }
        if (y1 < y0 + 0.2) {
            var my = (y0 + y1) / 2;
            y0 = my - 0.1;
            y1 = my + 0.1;
        }
        return {
            x0: x0, x1: x1, y0: y0, y1: y1,
            ossb: { left: ossbL, right: ossbR, bottom: ossbB, top: ossbT },
            extW: effW, extL: face.length,
            reliefGap: relief.gap
        };
    }

    function getSideEdgeEndpoints(rect, side) {
        if (side === 'bottom') return { sx: rect.x0, sy: rect.y0, ex: rect.x1, ey: rect.y0 };
        if (side === 'right')  return { sx: rect.x1, sy: rect.y0, ex: rect.x1, ey: rect.y1 };
        if (side === 'top')    return { sx: rect.x1, sy: rect.y1, ex: rect.x0, ey: rect.y1 };
        return                        { sx: rect.x0, sy: rect.y1, ex: rect.x0, ey: rect.y0 };
    }

    function computePortalInterval(parentFace, parentRect, side, branch, childEffW, geom, parentBranch, relief) {
        var basis = SIDE_BASIS[side];
        var edge = getSideEdgeEndpoints(parentRect, side);
        var edgeLen = Math.hypot(edge.ex - edge.sx, edge.ey - edge.sy);

        var startAdjBend = hasSideBend(parentFace, basis.leftAdj, parentBranch);
        var endAdjBend = hasSideBend(parentFace, basis.rightAdj, parentBranch);
        var halfGap = (relief.gap || 0) * 0.5;

        var trimStart = startAdjBend ? halfGap : 0;
        var trimEnd = endAdjBend ? halfGap : 0;

        var insetStart = Math.max(0, Number(branch.insetLeft) || 0);
        var insetEnd = Math.max(0, Number(branch.insetRight) || 0);
        var offset = Number(branch.face.offsetAlongEdge) || 0;

        var maxAvail = Math.max(0.5, edgeLen - trimStart - trimEnd);
        var portalW = Math.min(maxAvail, Math.max(0.5, childEffW - trimStart - trimEnd));

        var centerT = edgeLen * 0.5 + offset + (insetStart - insetEnd) * 0.5;
        var t0 = centerT - portalW * 0.5;
        var t1 = centerT + portalW * 0.5;

        if (t0 < trimStart) {
            t0 = trimStart;
            t1 = Math.min(edgeLen - trimEnd, t0 + portalW);
        }
        if (t1 > edgeLen - trimEnd) {
            t1 = edgeLen - trimEnd;
            t0 = Math.max(trimStart, t1 - portalW);
        }

        return {
            t0: t0,
            t1: t1,
            width: Math.max(0.5, t1 - t0),
            startAdjBend: startAdjBend,
            endAdjBend: endAdjBend,
            edge: edge
        };
    }

    function pushUniquePoint(arr, pt) {
        if (arr.length > 0) {
            var prev = arr[arr.length - 1];
            if (Math.hypot(prev.x - pt.x, prev.y - pt.y) < 1e-4) return;
        }
        arr.push(pt);
    }

    function rectPolygonWorld(frame, rect) {
        return [
            toWorld2D(frame, rect.x0, rect.y0),
            toWorld2D(frame, rect.x1, rect.y0),
            toWorld2D(frame, rect.x1, rect.y1),
            toWorld2D(frame, rect.x0, rect.y1)
        ];
    }

    function bboxOfPolygon(pts) {
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (var i = 0; i < pts.length; i++) {
            var p = pts[i];
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
        }
        return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
    }

    function boxesStrictlyOverlap(a, b, eps) {
        return (a.maxX - eps > b.minX) && (b.maxX - eps > a.minX) &&
               (a.maxY - eps > b.minY) && (b.maxY - eps > a.minY);
    }

    function normDeg(rad) {
        var d = (rad * 180 / Math.PI) % 360;
        return d < 0 ? d + 360 : d;
    }

    function intersectSegmentCircle(x1, y1, x2, y2, cx, cy, r, wantEntry) {
        var dx = x2 - x1;
        var dy = y2 - y1;
        var fx = x1 - cx;
        var fy = y1 - cy;
        var a = dx * dx + dy * dy;
        if (a < 1e-12) return null;
        var b = 2 * (fx * dx + fy * dy);
        var c = fx * fx + fy * fy - r * r;
        var disc = b * b - 4 * a * c;
        if (disc < 0) return null;
        var sq = Math.sqrt(Math.max(0, disc));
        var t1 = (-b - sq) / (2 * a);
        var t2 = (-b + sq) / (2 * a);
        var t = wantEntry ? t1 : t2;
        if (t < -1e-6 || t > 1 + 1e-6) {
            var alt = wantEntry ? t2 : t1;
            if (alt >= -1e-6 && alt <= 1 + 1e-6) t = alt;
            else return null;
        }
        t = Math.max(0, Math.min(1, t));
        return { x: x1 + dx * t, y: y1 + dy * t };
    }

    // Врезает угловые разгрузки ('round', 'rect_relief', 'miter45') непосредственно в замкнутый
    // внешний контур OUTLINE (LINE + ARC) без самопересечений и отдельных примитивов.
    function buildOutlineSegmentsWithReliefs(outline, reliefCandidates, reliefType) {
        var segs = [];
        var n = outline.length;
        for (var i = 0; i < n; i++) {
            var a = outline[i];
            var b = outline[(i + 1) % n];
            if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-4) continue;
            segs.push({ type: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        }
        if (!reliefCandidates || reliefCandidates.length === 0 || segs.length < 3 || reliefType === 'rect') {
            return segs;
        }

        for (var ci = 0; ci < reliefCandidates.length; ci++) {
            var rc = reliefCandidates[ci];
            var r = rc.r;
            var M = segs.length;

            // Ищем стык сегментов, ближайший к центру угла C = (rc.cx, rc.cy)
            var bestIdx = -1;
            var bestDist = Infinity;
            for (var k = 0; k < M; k++) {
                var d = Math.hypot(segs[k].x1 - rc.cx, segs[k].y1 - rc.cy);
                if (d < bestDist) {
                    bestDist = d;
                    bestIdx = k;
                }
            }
            if (bestIdx === -1 || bestDist >= r - 0.08) continue;

            // Идём назад от bestIdx: ищем входящий LINE-сегмент (снаружи -> внутрь зоны r)
            var inIdx = -1;
            for (var stepBack = 1; stepBack <= M; stepBack++) {
                var idxB = (bestIdx - stepBack + M) % M;
                var sb = segs[idxB];
                var dStart = Math.hypot(sb.x1 - rc.cx, sb.y1 - rc.cy);
                var dEnd = Math.hypot(sb.x2 - rc.cx, sb.y2 - rc.cy);
                if (sb.type === 'line' && dStart >= r - 1e-4 && dEnd < r - 1e-4) {
                    inIdx = idxB;
                    break;
                }
                if (dStart >= r - 1e-4) break;
            }

            // Идём вперёд от bestIdx: ищем выходящий LINE-сегмент (изнутри -> наружу зоны r)
            var outIdx = -1;
            for (var stepFwd = 0; stepFwd < M; stepFwd++) {
                var idxF = (bestIdx + stepFwd) % M;
                var sf = segs[idxF];
                var dStartF = Math.hypot(sf.x1 - rc.cx, sf.y1 - rc.cy);
                var dEndF = Math.hypot(sf.x2 - rc.cx, sf.y2 - rc.cy);
                if (sf.type === 'line' && dStartF < r - 1e-4 && dEndF >= r - 1e-4) {
                    outIdx = idxF;
                    break;
                }
                if (dEndF >= r - 1e-4) break;
            }

            if (inIdx === -1 || outIdx === -1 || inIdx === outIdx) continue;

            var segIn = segs[inIdx];
            var segOut = segs[outIdx];
            var lenIn = Math.hypot(segIn.x2 - segIn.x1, segIn.y2 - segIn.y1);
            var lenOut = Math.hypot(segOut.x2 - segOut.x1, segOut.y2 - segOut.y1);
            if (lenIn < 1e-4 || lenOut < 1e-4) continue;

            // Единичные направления входящего и выходящего рёбер
            var dInX = (segIn.x2 - segIn.x1) / lenIn;
            var dInY = (segIn.y2 - segIn.y1) / lenIn;
            var dOutX = (segOut.x2 - segOut.x1) / lenOut;
            var dOutY = (segOut.y2 - segOut.y1) / lenOut;

            // Разгрузка ставится только на истинном вогнутом угле ~90° (перпендикулярные рёбра),
            // а не на прямом участке со ступенькой (например, отступ ушка от стенки).
            var dotDir = dInX * dOutX + dInY * dOutY;
            var crossDir = dInX * dOutY - dInY * dOutX;
            if (Math.abs(dotDir) > 0.25 || crossDir > -0.5) continue;

            var replacement = [];

            if (reliefType === 'round') {
                var pIn = intersectSegmentCircle(segIn.x1, segIn.y1, segIn.x2, segIn.y2, rc.cx, rc.cy, r, true);
                var pOut = intersectSegmentCircle(segOut.x1, segOut.y1, segOut.x2, segOut.y2, rc.cx, rc.cy, r, false);
                if (!pIn || !pOut) continue;

                var angIn = Math.atan2(pIn.y - rc.cy, pIn.x - rc.cx);
                var angOut = Math.atan2(pOut.y - rc.cy, pOut.x - rc.cx);
                var cwSweep = ((angIn - angOut) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
                if (cwSweep < 0.05 || cwSweep > 2 * Math.PI - 0.05) continue;

                if (Math.hypot(pIn.x - segIn.x1, pIn.y - segIn.y1) > 1e-4) {
                    replacement.push({ type: 'line', x1: segIn.x1, y1: segIn.y1, x2: pIn.x, y2: pIn.y });
                }
                replacement.push({
                    type: 'arc',
                    cx: rc.cx,
                    cy: rc.cy,
                    r: r,
                    x1: pIn.x,
                    y1: pIn.y,
                    x2: pOut.x,
                    y2: pOut.y,
                    startAngleDeg: normDeg(angOut),
                    endAngleDeg: normDeg(angIn),
                    largeArc: cwSweep > Math.PI ? 1 : 0
                });
                if (Math.hypot(segOut.x2 - pOut.x, segOut.y2 - pOut.y) > 1e-4) {
                    replacement.push({ type: 'line', x1: pOut.x, y1: pOut.y, x2: segOut.x2, y2: segOut.y2 });
                }
            } else if (reliefType === 'rect_relief' || reliefType === 'miter45') {
                // В локальной СК угла (u вдоль dOut, v вдоль dIn):
                // segIn лежит на u = uIn (~ -halfGap), идёт в +v; segOut лежит на v = vOut (~ +halfGap), идёт в +u.
                var uIn = (segIn.x1 - rc.cx) * dOutX + (segIn.y1 - rc.cy) * dOutY;
                var vOut = (segOut.x2 - rc.cx) * dInX + (segOut.y2 - rc.cy) * dInY;

                var pInR = {
                    x: rc.cx + uIn * dOutX - r * dInX,
                    y: rc.cy + uIn * dOutY - r * dInY
                };
                var pOutR = {
                    x: rc.cx + r * dOutX + vOut * dInX,
                    y: rc.cy + r * dOutY + vOut * dInY
                };

                // Проверяем, что pInR и pOutR лежат внутри исходных отрезков segIn и segOut
                var tIn = ((pInR.x - segIn.x1) * dInX + (pInR.y - segIn.y1) * dInY) / lenIn;
                var tOut = ((pOutR.x - segOut.x1) * dOutX + (pOutR.y - segOut.y1) * dOutY) / lenOut;
                if (tIn < -1e-4 || tIn > 1 + 1e-4 || tOut < -1e-4 || tOut > 1 + 1e-4) continue;

                if (Math.hypot(pInR.x - segIn.x1, pInR.y - segIn.y1) > 1e-4) {
                    replacement.push({ type: 'line', x1: segIn.x1, y1: segIn.y1, x2: pInR.x, y2: pInR.y });
                }

                if (reliefType === 'rect_relief') {
                    // Чистый прямоугольный (квадратный 2r × 2r) вырез разгрузки в угол
                    var q1 = { x: rc.cx - r * dOutX - r * dInX, y: rc.cy - r * dOutY - r * dInY };
                    var q2 = { x: rc.cx - r * dOutX + r * dInX, y: rc.cy - r * dOutY + r * dInY };
                    var q3 = { x: rc.cx + r * dOutX + r * dInX, y: rc.cy + r * dOutY + r * dInY };
                    if (Math.hypot(q1.x - pInR.x, q1.y - pInR.y) > 1e-4) {
                        replacement.push({ type: 'line', x1: pInR.x, y1: pInR.y, x2: q1.x, y2: q1.y });
                    }
                    replacement.push({ type: 'line', x1: q1.x, y1: q1.y, x2: q2.x, y2: q2.y });
                    replacement.push({ type: 'line', x1: q2.x, y1: q2.y, x2: q3.x, y2: q3.y });
                    if (Math.hypot(pOutR.x - q3.x, pOutR.y - q3.y) > 1e-4) {
                        replacement.push({ type: 'line', x1: q3.x, y1: q3.y, x2: pOutR.x, y2: pOutR.y });
                    }
                } else {
                    // Чистый скос 45° от pInR к pOutR без зигзагов
                    replacement.push({ type: 'line', x1: pInR.x, y1: pInR.y, x2: pOutR.x, y2: pOutR.y });
                }

                if (Math.hypot(segOut.x2 - pOutR.x, segOut.y2 - pOutR.y) > 1e-4) {
                    replacement.push({ type: 'line', x1: pOutR.x, y1: pOutR.y, x2: segOut.x2, y2: segOut.y2 });
                }
            }

            if (replacement.length === 0) continue;

            var nextSegs = [];
            if (inIdx < outIdx) {
                for (var a1 = 0; a1 < inIdx; a1++) nextSegs.push(segs[a1]);
                for (var r1 = 0; r1 < replacement.length; r1++) nextSegs.push(replacement[r1]);
                for (var a2 = outIdx + 1; a2 < M; a2++) nextSegs.push(segs[a2]);
            } else {
                for (var a3 = outIdx + 1; a3 < inIdx; a3++) nextSegs.push(segs[a3]);
                for (var r2 = 0; r2 < replacement.length; r2++) nextSegs.push(replacement[r2]);
            }
            segs = nextSegs;
        }

        return segs;
    }

    // Подрезает концы линии гиба (centerLine / bound1 / bound2), если они попадают в угловой вырез,
    // чтобы линии гиба не торчали в пустоту внутри разгрузки.
    function trimLineByReliefs(line, reliefs) {
        if (!reliefs || reliefs.length === 0) return line;
        var dx = line.x2 - line.x1;
        var dy = line.y2 - line.y1;
        var len = Math.hypot(dx, dy);
        if (len < 0.5) return line;
        var ux = dx / len;
        var uy = dy / len;
        var tStart = 0;
        var tEnd = len;

        for (var i = 0; i < reliefs.length; i++) {
            var rc = reliefs[i];
            var d1 = Math.hypot(line.x1 - rc.cx, line.y1 - rc.cy);
            var d2 = Math.hypot(line.x2 - rc.cx, line.y2 - rc.cy);
            if (d1 < rc.r + 0.2) {
                var proj1 = (rc.cx - line.x1) * ux + (rc.cy - line.y1) * uy;
                tStart = Math.max(tStart, proj1 + rc.r);
            }
            if (d2 < rc.r + 0.2) {
                var proj2 = (rc.cx - line.x1) * ux + (rc.cy - line.y1) * uy;
                tEnd = Math.min(tEnd, proj2 - rc.r);
            }
        }
        if (tEnd <= tStart + 0.5) return line;
        return {
            x1: line.x1 + ux * tStart,
            y1: line.y1 + uy * tStart,
            x2: line.x1 + ux * tEnd,
            y2: line.y1 + uy * tEnd
        };
    }

    function computeFlatPattern(tree, geom) {
        if (!tree || !tree.root || !geom) return null;

        var relief = treeModel.normalizeCornerRelief(tree.cornerRelief);
        var faces = [];
        var bendZones = [];
        var reliefCandidates = [];
        var outline = [];

        function buildNode(face, effW, frame, parentBranch, parentId, depth) {
            var rect = computeLocalNetRect(face, effW, geom, parentBranch, relief);
            var poly = rectPolygonWorld(frame, rect);
            var box = bboxOfPolygon(poly);
            var netW = rect.x1 - rect.x0;
            var netL = rect.y1 - rect.y0;

            faces.push({
                id: face.id,
                parentId: parentId,
                label: face.label,
                depth: depth,
                netWidth: netW,
                netLength: netL,
                extWidth: effW,
                extLength: face.length,
                polygon: poly,
                bbox: box,
                frame: frame,
                localRect: rect
            });

            // Для типов 'round', 'rect_relief' и 'miter45' собираем углы, где реально сходятся 2 гиба
            // (без отступа inset > 1 мм — иначе там уже есть ступенька, как у боковых ушек).
            if (relief.type === 'round' || relief.type === 'rect_relief' || relief.type === 'miter45') {
                var maxR = Math.min(relief.radius, 0.35 * Math.min(netW, netL));
                if (maxR > (relief.gap || 0) * 0.5 + 0.15) {
                    var corners = [
                        { s1: 'bottom', s2: 'left',   lx: rect.x0, ly: rect.y0 },
                        { s1: 'bottom', s2: 'right',  lx: rect.x1, ly: rect.y0 },
                        { s1: 'top',    s2: 'right',  lx: rect.x1, ly: rect.y1 },
                        { s1: 'top',    s2: 'left',   lx: rect.x0, ly: rect.y1 }
                    ];
                    for (var c = 0; c < corners.length; c++) {
                        var cr = corners[c];
                        if (hasSideBend(face, cr.s1, parentBranch) &&
                            hasSideBend(face, cr.s2, parentBranch)) {
                            var wp = toWorld2D(frame, cr.lx, cr.ly);
                            reliefCandidates.push({ cx: wp.x, cy: wp.y, r: maxR, faceId: face.id });
                        }
                    }
                }
            }

            var sidesOrder = parentBranch ? ['right', 'top', 'left'] : CCW_SIDES;

            for (var si = 0; si < sidesOrder.length; si++) {
                var side = sidesOrder[si];
                var basis = SIDE_BASIS[side];
                var edge = getSideEdgeEndpoints(rect, side);
                var pStart = toWorld2D(frame, edge.sx, edge.sy);
                var pEnd = toWorld2D(frame, edge.ex, edge.ey);

                pushUniquePoint(outline, pStart);

                var br = face.children && face.children[side];
                if (br) {
                    var bg = getBendGeom(geom, br.bendIndex);
                    var childEffW = treeModel.getEffectiveBranchWidth(effW, face.length, side, br);
                    var portal = computePortalInterval(face, rect, side, br, childEffW, geom, parentBranch, relief);

                    var portalStartLocalX = edge.sx + basis.tx * portal.t0;
                    var portalStartLocalY = edge.sy + basis.ty * portal.t0;
                    var portalEndLocalX   = edge.sx + basis.tx * portal.t1;
                    var portalEndLocalY   = edge.sy + basis.ty * portal.t1;

                    var pPortalStart = toWorld2D(frame, portalStartLocalX, portalStartLocalY);
                    var pPortalEnd   = toWorld2D(frame, portalEndLocalX, portalEndLocalY);
                    pushUniquePoint(outline, pPortalStart);

                    var outWx = frame.ux * basis.ox + frame.vx * basis.oy;
                    var outWy = frame.uy * basis.ox + frame.vy * basis.oy;
                    var childUx = -(frame.ux * basis.tx + frame.vx * basis.ty);
                    var childUy = -(frame.uy * basis.tx + frame.vy * basis.ty);

                    var ba = Math.max(0.1, bg.BA);
                    var b1 = pPortalStart;
                    var b2 = pPortalEnd;
                    var b3 = { x: b2.x + outWx * ba, y: b2.y + outWy * ba };
                    var b4 = { x: b1.x + outWx * ba, y: b1.y + outWy * ba };
                    var c1 = { x: b1.x + outWx * (ba * 0.5), y: b1.y + outWy * (ba * 0.5) };
                    var c2 = { x: b2.x + outWx * (ba * 0.5), y: b2.y + outWy * (ba * 0.5) };

                    bendZones.push({
                        bendIndex: br.bendIndex,
                        bendId: br.bendId,
                        parentFaceId: face.id,
                        childFaceId: br.face.id,
                        side: side,
                        label: br.face.label,
                        ba: bg.BA,
                        ossb: bg.OSSB,
                        bd: bg.BD,
                        angle: br.angle,
                        direction: br.direction,
                        edgeLength: portal.width,
                        polygon: [b1, b2, b3, b4],
                        centerLine: { x1: c1.x, y1: c1.y, x2: c2.x, y2: c2.y },
                        bound1: { x1: b1.x, y1: b1.y, x2: b2.x, y2: b2.y },
                        bound2: { x1: b4.x, y1: b4.y, x2: b3.x, y2: b3.y }
                    });

                    var childRectPreview = computeLocalNetRect(br.face, portal.width, geom, br, relief);
                    var portalMidX = (b4.x + b3.x) * 0.5;
                    var portalMidY = (b4.y + b3.y) * 0.5;
                    var childFrame = {
                        cx: portalMidX - outWx * childRectPreview.y0,
                        cy: portalMidY - outWy * childRectPreview.y0,
                        ux: childUx, uy: childUy,
                        vx: outWx,   vy: outWy
                    };

                    pushUniquePoint(outline, b4);
                    buildNode(br.face, portal.width, childFrame, br, face.id, depth + 1);
                    pushUniquePoint(outline, b3);
                    pushUniquePoint(outline, pPortalEnd);
                }

                pushUniquePoint(outline, pEnd);
            }
        }

        var rootFrame = { cx: 0, cy: 0, ux: 1, uy: 0, vx: 0, vy: 1 };
        buildNode(tree.root, tree.root.width, rootFrame, null, null, 0);

        if (outline.length > 2) {
            var first = outline[0];
            var last = outline[outline.length - 1];
            if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-4) {
                outline.pop();
            }
        }

        // Строим единый замкнутый контур LINE + ARC с врезанными разгрузками углов
        var outlineSegments = buildOutlineSegmentsWithReliefs(outline, reliefCandidates, relief.type);

        // Подрезаем линии гибов (bound1/bound2/centerLine), чтобы они не торчали внутрь вырезов разгрузки
        if (reliefCandidates.length > 0 && relief.type !== 'rect') {
            for (var bzi = 0; bzi < bendZones.length; bzi++) {
                var bz = bendZones[bzi];
                bz.bound1 = trimLineByReliefs(bz.bound1, reliefCandidates);
                bz.centerLine = trimLineByReliefs(bz.centerLine, reliefCandidates);
                bz.bound2 = trimLineByReliefs(bz.bound2, reliefCandidates);
            }
        }

        var bbox = bboxOfPolygon(outline.length > 0 ? outline : [{ x: 0, y: 0 }]);
        bbox.width = Math.max(0, bbox.maxX - bbox.minX);
        bbox.height = Math.max(0, bbox.maxY - bbox.minY);

        var overlaps = [];
        for (var i = 0; i < faces.length; i++) {
            for (var j = i + 1; j < faces.length; j++) {
                var fa = faces[i], fb = faces[j];
                if (fa.parentId === fb.id || fb.parentId === fa.id) continue;
                if (boxesStrictlyOverlap(fa.bbox, fb.bbox, 0.25)) {
                    overlaps.push({ faceA: fa.label, faceB: fb.label });
                }
            }
        }

        // Точная площадь развёртки (мм²) по формуле Гаусса для замкнутого контура
        var area2 = 0;
        for (var ai = 0; ai < outlineSegments.length; ai++) {
            var sg = outlineSegments[ai];
            area2 += (sg.x1 * sg.y2 - sg.x2 * sg.y1);
        }
        var areaMm2 = Math.abs(area2) * 0.5;
        // Вычитаем площадь сегментов круглых вырезов (если есть дуги)
        for (var a2 = 0; a2 < outlineSegments.length; a2++) {
            var arcS = outlineSegments[a2];
            if (arcS.type === 'arc') {
                var aIn = Math.atan2(arcS.y1 - arcS.cy, arcS.x1 - arcS.cx);
                var aOut = Math.atan2(arcS.y2 - arcS.cy, arcS.x2 - arcS.cx);
                var sw = ((aIn - aOut) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
                areaMm2 -= 0.5 * arcS.r * arcS.r * (sw - Math.sin(sw));
            }
        }
        areaMm2 = Math.max(0, areaMm2);

        return {
            bbox: bbox,
            areaMm2: areaMm2,
            faces: faces,
            bendZones: bendZones,
            outlineLoops: outline.length >= 3 ? [outline] : [],
            outlineSegments: outlineSegments,
            reliefCircles: [],
            overlaps: overlaps,
            cornerRelief: relief
        };
    }

    KB.model.flatPattern = Object.freeze({
        computeFlatPattern: computeFlatPattern
    });
})(typeof window !== 'undefined' ? window : globalThis);
