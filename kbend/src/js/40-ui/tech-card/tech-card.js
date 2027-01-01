/* 40-ui: операторская техкарта. Разметка, A4-пагинация, показ и экспорт. */
(function (KB) {
    "use strict";

    var geometry = KB.model && KB.model.geometry;
    var MM = 96 / 25.4;
    var LIMIT = 268; // полезная высота листа, мм (A4 297 − поля 2×10 − запас)
    var GAP = 3;     // margin-bottom блока .tc-block, мм

    var currentMarkup = '';
    var currentTitle = 'Технологическая карта K-Bend';
    var collectContext = null;
    var initialized = false;

    function techCardEscape(value) {
        return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, function (ch) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
        });
    }

    function techCardNumber(value, digits) {
        var n = Number(value);
        return Number.isFinite(n) ? n.toFixed(digits === undefined ? 1 : digits) : '—';
    }

    function fieldValue(id) {
        var el = document.getElementById(id);
        return el && typeof el.value === 'string' ? el.value.trim() : '';
    }

    // Схема сечения. Единицы viewBox подобраны так, чтобы подписи читались на печати.
    function buildTechCardProfileSvg(geom, dims, angleValues, highlightBendIdx, turned, opts) {
        highlightBendIdx = highlightBendIdx === undefined ? -1 : highlightBendIdx;
        turned = !!turned;
        opts = opts || {};
        var W = opts.w || 170;
        var H = opts.h || 55;
        var padX = opts.padX || 9;
        var padY = opts.padY || 9;
        var maxScale = opts.maxScale || 3;
        var strokeW = opts.strokeW || 1.7;
        var showLabels = opts.showLabels === true;
        var labelFont = opts.labelFont || 4.6;
        var svgClass = opts.className || 'tc-profile-svg';
        var formedCount = (opts.formedCount === undefined) ? Infinity : opts.formedCount;
        if (!geom || !dims || !dims.segments || dims.segments.length === 0) {
            return '<svg class="' + svgClass + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Профиль отсутствует"><text x="' + (W / 2) + '" y="' + (H / 2) + '" text-anchor="middle" fill="#94a3b8" font-size="' + labelFont + '">Нет геометрии</text></svg>';
        }

        var points = [{ x: 0, y: 0 }];
        var x = 0, y = 0, heading = 0;
        for (var i = 0; i < dims.segments.length; i++) {
            var segLen = Number(dims.segments[i].length) || 0;
            try {
                if (geometry && typeof geometry.getSegmentNetLengthAtAngles === 'function') {
                    segLen = geometry.getSegmentNetLengthAtAngles(geom, dims, angleValues, i, -1, 1);
                }
            } catch (e) {}
            segLen = Math.max(1, segLen);
            x += Math.cos(heading) * segLen;
            y += Math.sin(heading) * segLen;
            points.push({ x: x, y: y });
            if (i < dims.bends.length) {
                var angle = Number(angleValues[i]) || 0;
                var direction = dims.bends[i].direction >= 0 ? 1 : -1;
                heading += direction * angle * Math.PI / 180;
            }
        }

        if (turned) points.forEach(function (p) { p.x = -p.x; });
        var xs = points.map(function (p) { return p.x; });
        var ys = points.map(function (p) { return p.y; });
        var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
        var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
        var spanX = Math.max(1, maxX - minX), spanY = Math.max(1, maxY - minY);
        var scale = Math.min((W - 2 * padX) / spanX, (H - 2 * padY) / spanY, maxScale);
        var midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
        var mapPoint = function (p) {
            return {
                x: W / 2 + (p.x - midX) * scale,
                y: H / 2 - (p.y - midY) * scale
            };
        };
        var screenPoints = points.map(mapPoint);

        var isFormed = function (idx) {
            return idx >= 0 && idx < dims.bends.length && (idx < formedCount || (formedCount === Infinity && (Number(angleValues[idx]) || 0) > 0.01));
        };
        var segmentColor = function (idx) {
            if (highlightBendIdx >= 0 && (idx === highlightBendIdx || idx - 1 === highlightBendIdx)) return '#ea580c';
            if (isFormed(idx - 1) || isFormed(idx)) return '#2563eb';
            return '#cbd5e1';
        };

        var svg = '<svg class="' + svgClass + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Схема сечения детали">';
        for (var j = 0; j < screenPoints.length - 1; j++) {
            var a = screenPoints[j], b = screenPoints[j + 1];
            var active = (j === highlightBendIdx || j - 1 === highlightBendIdx);
            svg += '<line x1="' + a.x.toFixed(2) + '" y1="' + a.y.toFixed(2) + '" x2="' + b.x.toFixed(2) + '" y2="' + b.y.toFixed(2) + '" stroke="' + segmentColor(j) + '" stroke-width="' + (active ? (strokeW * 1.25).toFixed(2) : strokeW.toFixed(2)) + '" stroke-linecap="round" stroke-linejoin="round"/>';
        }
        for (var k = 0; k < dims.bends.length; k++) {
            var p = screenPoints[k + 1];
            if (!p) continue;
            var isActive = k === highlightBendIdx;
            var formed = isFormed(k);
            var fill = isActive ? '#ea580c' : (formed ? '#2563eb' : '#ffffff');
            var stroke = isActive || formed ? '#ffffff' : '#94a3b8';
            var r = showLabels ? (isActive ? 3.4 : 3.1) : (isActive ? 2.3 : 1.7);
            svg += '<circle cx="' + p.x.toFixed(2) + '" cy="' + p.y.toFixed(2) + '" r="' + r + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="0.7"/>';
            if (showLabels) {
                svg += '<text x="' + p.x.toFixed(2) + '" y="' + (p.y + labelFont * 0.26).toFixed(2) + '" text-anchor="middle" fill="#ffffff" font-size="' + (labelFont * 0.72).toFixed(2) + '" font-weight="800">' + (k + 1) + '</text>';
            }
        }
        if (turned && showLabels) {
            svg += '<text x="' + (padX * 0.5).toFixed(2) + '" y="' + (H - padY * 0.35).toFixed(2) + '" fill="#b45309" font-size="' + labelFont + '" font-weight="700">↻ разворот 180°</text>';
        }
        svg += '</svg>';
        return svg;
    }

    function buildTechCardFlatSvg(geom, dims, totalLen) {
        var W = 1000, H = 92;
        if (!geom || !dims || !totalLen || totalLen <= 0) {
            return '<svg class="tc-flat-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Развёртка отсутствует"><text x="' + (W / 2) + '" y="' + (H / 2) + '" text-anchor="middle" fill="#94a3b8" font-size="16">Нет данных развёртки</text></svg>';
        }
        var left = 10, right = 10, bandY = 34, bandH = 32;
        var scale = (W - left - right) / Math.max(1, totalLen);
        var parts = [];
        for (var i = 0; i < dims.segments.length; i++) {
            var leftOSSB = 0, rightOSSB = 0;
            if (i < geom.bends.length) leftOSSB = geom.bends[i].OSSB;
            if (i > 0 && i - 1 < geom.bends.length) rightOSSB = geom.bends[i - 1].OSSB;
            parts.push({ type: 'segment', index: i, len: Math.max(0, dims.segments[i].length - leftOSSB - rightOSSB) });
            if (i < geom.bends.length) parts.push({ type: 'bend', index: i, len: geom.bends[i].BA });
        }
        var svg = '<svg class="tc-flat-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Схема плоской заготовки">';
        svg += '<rect x="' + left + '" y="' + bandY + '" width="' + (totalLen * scale).toFixed(2) + '" height="' + bandH + '" fill="#f8fafc" stroke="#475569" stroke-width="1.2"/>';
        var offset = 0;
        parts.forEach(function (part) {
            var partWidth = part.len * scale;
            if (part.type === 'bend') {
                var x1 = left + offset * scale, xm = x1 + partWidth / 2, x2 = x1 + partWidth;
                svg += '<line x1="' + x1.toFixed(2) + '" y1="' + (bandY - 6) + '" x2="' + x1.toFixed(2) + '" y2="' + (bandY + bandH + 6) + '" stroke="#ea580c" stroke-width="1.1"/>';
                svg += '<line x1="' + xm.toFixed(2) + '" y1="' + (bandY - 6) + '" x2="' + xm.toFixed(2) + '" y2="' + (bandY + bandH + 6) + '" stroke="#ea580c" stroke-dasharray="4 3" stroke-width="1"/>';
                svg += '<line x1="' + x2.toFixed(2) + '" y1="' + (bandY - 6) + '" x2="' + x2.toFixed(2) + '" y2="' + (bandY + bandH + 6) + '" stroke="#ea580c" stroke-width="1.1"/>';
                svg += '<text x="' + xm.toFixed(2) + '" y="' + (bandY - 11) + '" text-anchor="middle" fill="#c2410c" font-size="15" font-weight="700">Г' + (part.index + 1) + '</text>';
            } else if (partWidth > 46) {
                var mid = left + (offset + part.len / 2) * scale;
                svg += '<text x="' + mid.toFixed(2) + '" y="' + (bandY + bandH + 18) + '" text-anchor="middle" fill="#334155" font-size="14">' + techCardEscape(techCardNumber(part.len, 1)) + '</text>';
            }
            offset += part.len;
        });
        svg += '</svg>';
        return svg;
    }


    // Изометрическая 3D-проекция коробочки для техкарты (готовая деталь и миниатюры шагов).
    function buildTechCardTreeIsoSvg(tree, geom, formedAngles, highlightBendIdx, opts) {
        opts = opts || {};
        var W = opts.w || 170;
        var H = opts.h || 72;
        var padX = opts.padX || 10;
        var padY = opts.padY || 9;
        var showLabels = opts.showLabels === true;
        var svgClass = opts.className || 'tc-profile-svg';
        var kin3D = KB.solver && KB.solver.kinematics3D;

        if (!tree || !tree.root || !geom || !kin3D) {
            return '<svg class="' + svgClass + '" viewBox="0 0 ' + W + ' ' + H + '"><text x="' + (W / 2) + '" y="' + (H / 2) + '" text-anchor="middle" fill="#94a3b8" font-size="6">Нет 3D-данных</text></svg>';
        }

        var kin = kin3D.computeTreeKinematics(tree, geom, formedAngles, -1, 1.0, false);
        if (!kin || !kin.faces || kin.faces.length === 0) {
            return '<svg class="' + svgClass + '" viewBox="0 0 ' + W + ' ' + H + '"></svg>';
        }

        var cosY = Math.cos(0.62), sinY = Math.sin(0.62);
        var cosP = Math.cos(0.46), sinP = Math.sin(0.46);
        function proj(pt) {
            var rx = pt.x * cosY + pt.z * sinY;
            var rz = -pt.x * sinY + pt.z * cosY;
            var ry = pt.y * cosP - rz * sinP;
            var depth = pt.y * sinP + rz * cosP;
            return { x: rx, y: -ry, depth: depth };
        }

        var polys = [];
        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

        for (var fi = 0; fi < kin.faces.length; fi++) {
            var f = kin.faces[fi];
            var b = f.bounds;
            var m = f.worldMatrix;
            var corners3D = [
                kin3D.transformPt(m, b.x0, 0, b.z0),
                kin3D.transformPt(m, b.x1, 0, b.z0),
                kin3D.transformPt(m, b.x1, 0, b.z1),
                kin3D.transformPt(m, b.x0, 0, b.z1)
            ];
            var corners2D = [];
            var avgDepth = 0;
            for (var k = 0; k < 4; k++) {
                var pr = proj(corners3D[k]);
                corners2D.push(pr);
                avgDepth += pr.depth;
                if (pr.x < minX) minX = pr.x;
                if (pr.x > maxX) maxX = pr.x;
                if (pr.y < minY) minY = pr.y;
                if (pr.y > maxY) maxY = pr.y;
            }
            var bIdx = f.parentBendIndex;
            var isActive = (highlightBendIdx >= 0 && bIdx === highlightBendIdx);
            var isFormed = (bIdx >= 0 && (Number(formedAngles[bIdx]) || 0) > 1);
            polys.push({
                id: f.id,
                bendIdx: bIdx,
                pts: corners2D,
                depth: avgDepth * 0.25,
                isActive: isActive,
                isFormed: isFormed,
                isRoot: (f.id === 'root')
            });
        }

        var bendSegs = [];
        for (var bi = 0; bi < kin.bends.length; bi++) {
            var bd = kin.bends[bi];
            var halfL = Math.max(2, bd.edgeLength * 0.5);
            var pA = proj(kin3D.transformPt(bd.edgeMatrix, 0, 0, -halfL));
            var pB = proj(kin3D.transformPt(bd.edgeMatrix, 0, 0,  halfL));
            var pMid = { x: (pA.x + pB.x) * 0.5, y: (pA.y + pB.y) * 0.5 };
            bendSegs.push({
                bendIndex: bd.bendIndex,
                a: pA,
                b: pB,
                mid: pMid,
                isActive: (bd.bendIndex === highlightBendIdx),
                isFormed: ((Number(formedAngles[bd.bendIndex]) || 0) > 1)
            });
        }

        var spanX = Math.max(1, maxX - minX);
        var spanY = Math.max(1, maxY - minY);
        var scale = Math.min((W - 2 * padX) / spanX, (H - 2 * padY) / spanY);
        var midX = (minX + maxX) * 0.5;
        var midY = (minY + maxY) * 0.5;
        function map(p) {
            return {
                x: W * 0.5 + (p.x - midX) * scale,
                y: H * 0.5 + (p.y - midY) * scale
            };
        }

        // Painter's algorithm: дальние грани рисуем первыми
        polys.sort(function (a, b) { return a.depth - b.depth; });

        var svg = '<svg class="' + svgClass + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Изометрическая схема 3D-детали">';
        for (var pi = 0; pi < polys.length; pi++) {
            var pl = polys[pi];
            var fill = pl.isActive ? '#fed7aa' : (pl.isFormed ? '#dbeafe' : (pl.isRoot ? '#e2e8f0' : '#f1f5f9'));
            var stroke = pl.isActive ? '#ea580c' : (pl.isFormed ? '#2563eb' : (pl.isRoot ? '#475569' : '#94a3b8'));
            var sw = pl.isActive ? (showLabels ? '1.3' : '1.1') : (showLabels ? '0.9' : '0.65');
            var ptsStr = pl.pts.map(function (pt) {
                var m2 = map(pt);
                return m2.x.toFixed(1) + ',' + m2.y.toFixed(1);
            }).join(' ');
            svg += '<polygon points="' + ptsStr + '" fill="' + fill + '" fill-opacity="0.88" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linejoin="round"/>';
        }

        for (var si = 0; si < bendSegs.length; si++) {
            var bs = bendSegs[si];
            var ma = map(bs.a);
            var mb = map(bs.b);
            if (bs.isActive) {
                svg += '<line x1="' + ma.x.toFixed(1) + '" y1="' + ma.y.toFixed(1) + '" x2="' + mb.x.toFixed(1) + '" y2="' + mb.y.toFixed(1) + '" stroke="#ea580c" stroke-width="' + (showLabels ? '2.0' : '1.5') + '" stroke-linecap="round"/>';
            }
            if (showLabels) {
                var mm = map(bs.mid);
                var r = bs.isActive ? 4.4 : 3.8;
                var cf = bs.isActive ? '#ea580c' : '#2563eb';
                svg += '<circle cx="' + mm.x.toFixed(1) + '" cy="' + mm.y.toFixed(1) + '" r="' + r + '" fill="' + cf + '" stroke="#ffffff" stroke-width="0.7"/>';
                svg += '<text x="' + mm.x.toFixed(1) + '" y="' + (mm.y + 1.4).toFixed(1) + '" text-anchor="middle" fill="#ffffff" font-size="4.2" font-weight="800">' + (bs.bendIndex + 1) + '</text>';
            }
        }
        svg += '</svg>';
        return svg;
    }

    function buildTechCardTreeFlatSvg(flatPattern) {
        var W = 1000, H = 180;
        if (!flatPattern || !flatPattern.outlineLoops || !flatPattern.outlineLoops.length) {
            return '<svg class="tc-flat-svg" viewBox="0 0 ' + W + ' ' + H + '"><text x="500" y="90" text-anchor="middle" fill="#94a3b8" font-size="16">Нет данных развёртки</text></svg>';
        }
        var bb = flatPattern.bbox;
        var pad = 18;
        var scale = Math.min((W - pad * 2) / Math.max(1, bb.width), (H - pad * 2) / Math.max(1, bb.height));
        var cx = (bb.minX + bb.maxX) * 0.5, cy = (bb.minY + bb.maxY) * 0.5;
        var map = function (p) { return { x: W * 0.5 + (p.x - cx) * scale, y: H * 0.5 - (p.y - cy) * scale }; };
        var svg = '<svg class="tc-flat-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="2D-развёртка коробочки">';
        if (flatPattern.outlineSegments && flatPattern.outlineSegments.length > 0) {
            var segs = flatPattern.outlineSegments;
            var p0 = map({ x: segs[0].x1, y: segs[0].y1 });
            var dParts = ['M ' + p0.x.toFixed(1) + ' ' + p0.y.toFixed(1)];
            for (var si = 0; si < segs.length; si++) {
                var sg = segs[si];
                var pe = map({ x: sg.x2, y: sg.y2 });
                if (sg.type === 'arc') {
                    var rs = (sg.r * scale).toFixed(1);
                    dParts.push('A ' + rs + ' ' + rs + ' 0 ' + (sg.largeArc ? 1 : 0) + ' 1 ' + pe.x.toFixed(1) + ' ' + pe.y.toFixed(1));
                } else {
                    dParts.push('L ' + pe.x.toFixed(1) + ' ' + pe.y.toFixed(1));
                }
            }
            dParts.push('Z');
            svg += '<path d="' + dParts.join(' ') + '" fill="#f8fafc" stroke="#475569" stroke-width="1.4"/>';
        } else {
            var pts = flatPattern.outlineLoops[0].map(function (p) {
                var m = map(p);
                return m.x.toFixed(1) + ',' + m.y.toFixed(1);
            }).join(' ');
            svg += '<polygon points="' + pts + '" fill="#f8fafc" stroke="#475569" stroke-width="1.4"/>';
        }
        flatPattern.bendZones.forEach(function (bz) {
            var c1 = map({ x: bz.centerLine.x1, y: bz.centerLine.y1 });
            var c2 = map({ x: bz.centerLine.x2, y: bz.centerLine.y2 });
            svg += '<line x1="' + c1.x.toFixed(1) + '" y1="' + c1.y.toFixed(1) + '" x2="' + c2.x.toFixed(1) + '" y2="' + c2.y.toFixed(1) + '" stroke="#ea580c" stroke-dasharray="6 4" stroke-width="1.4"/>';
            svg += '<text x="' + ((c1.x + c2.x) * 0.5).toFixed(1) + '" y="' + ((c1.y + c2.y) * 0.5 + 4).toFixed(1) + '" text-anchor="middle" fill="#c2410c" stroke="#ffffff" stroke-width="3.5" paint-order="stroke" font-size="12" font-weight="800">Г' + (bz.bendIndex + 1) + '</text>';
        });
        svg += '</svg>';
        return svg;
    }

    function techCardHeadBlock(profileName, statusShort, statusKind, dateText) {
        var statusClass = statusKind === 'ok' ? 'tc-status tc-status-ok' : (statusKind === 'warn' ? 'tc-status tc-status-warn' : 'tc-status tc-status-bad');
        return '<header class="tc-block tc-head">'
            + '<div class="tc-head-main">'
            + '<div class="tc-brand"><span class="tc-brand-k">K-BEND</span><span class="tc-brand-sub">листогибочный пресс · операционная карта</span></div>'
            + '<h1 class="tc-title">Технологическая карта гибки</h1>'
            + '<div class="tc-part"><span class="tc-part-label">Деталь</span><span class="tc-part-name">' + techCardEscape(profileName) + '</span></div>'
            + '</div>'
            + '<div class="tc-head-side">'
            + '<div class="' + statusClass + '"><span class="tc-dot"></span>' + techCardEscape(statusShort) + '</div>'
            + '<div class="tc-meta-row">'
            + '<span class="tc-meta-chip"><b>Заказ</b><i data-tech-bind="order">—</i></span>'
            + '<span class="tc-meta-chip"><b>Кол-во</b><i data-tech-bind="quantity">—</i></span>'
            + '<span class="tc-meta-chip"><b>Оператор</b><i data-tech-bind="operator">—</i></span>'
            + '<span class="tc-meta-chip"><b>Дата</b><i>' + techCardEscape(dateText) + '</i></span>'
            + '</div>'
            + '</div>'
            + '</header>';
    }

    function techCardOverviewBlock(geom, dims, sequence, totalLen, materialName, punchName, forceValue, bendLength, flatPattern) {
        var allAngles = geom.bends.map(function (b) { return b.bendAngleDeg; });
        var finalSvg = (dims && dims.tree) ? buildTechCardTreeIsoSvg(dims.tree, geom, allAngles, -1, { w: 170, h: 72, showLabels: true }) : buildTechCardProfileSvg(geom, dims, allAngles, -1, false, { showLabels: true });
        var flatSvg = flatPattern ? buildTechCardTreeFlatSvg(flatPattern) : buildTechCardFlatSvg(geom, dims, totalLen);
        var flatHint = flatPattern ? ('Габарит ' + techCardEscape(techCardNumber(flatPattern.bbox.width, 1)) + ' × ' + techCardEscape(techCardNumber(flatPattern.bbox.height, 1)) + ' мм') : ('L = ' + techCardEscape(techCardNumber(totalLen, 2)) + ' мм · гиб ' + techCardEscape(techCardNumber(bendLength, 0)) + ' мм');
        var orderText = sequence.length ? sequence.map(function (step) { return 'Г' + (step.bendIdx + 1); }).join(' → ') : 'не определён';
        var param = function (label, value) {
            return '<div class="tc-param"><small>' + label + '</small><b>' + value + '</b></div>';
        };
        return '<section class="tc-block tc-overview">'
            + '<div class="tc-card"><div class="tc-card-title"><span>Готовая деталь</span><span class="tc-hint">номера гибов · схема условная</span></div>' + finalSvg + '</div>'
            + '<div class="tc-card"><div class="tc-card-title"><span>Параметры</span><span class="tc-hint">модель гибки</span></div>'
            + '<div class="tc-params">'
            + param('Материал', techCardEscape(materialName))
            + param('Толщина S', techCardEscape(techCardNumber(geom.S, 2)) + ' мм')
            + param('Матрица', 'V' + techCardEscape(techCardNumber(geom.V, 0)))
            + param('Пуансон', techCardEscape(punchName))
            + param('Радиус Ri', techCardEscape(techCardNumber(geom.R, 2)) + ' мм')
            + param('K-фактор', techCardEscape(techCardNumber(geom.K, 3)))
            + param('Развёртка', flatPattern ? (techCardEscape(techCardNumber(flatPattern.bbox.width, 1)) + '×' + techCardEscape(techCardNumber(flatPattern.bbox.height, 1)) + ' мм') : (techCardEscape(techCardNumber(totalLen, 2)) + ' мм'))
            + param('Длина гиба', techCardEscape(techCardNumber(bendLength, 0)) + ' мм')
            + param('Усилие', techCardEscape(forceValue))
            + param('Гибов', String(dims.bends.length))
            + '<div class="tc-param tc-param-wide"><small>Порядок</small><b>' + techCardEscape(orderText) + '</b></div>'
            + '</div></div>'
            + '<div class="tc-card tc-card-flat"><div class="tc-card-title"><span>Плоская заготовка · линии гибов</span><span class="tc-hint">' + flatHint + '</span></div>' + flatSvg + '</div>'
            + '</section>';
    }

    var TECH_CARD_TABLE_HEAD = '<thead><tr>'
        + '<th class="tc-col-num">№</th>'
        + '<th class="tc-col-thumb">Схема детали · текущий гиб</th>'
        + '<th class="tc-col-bend">Гиб</th>'
        + '<th class="tc-col-angle">Угол</th>'
        + '<th class="tc-col-punch">Пуансон</th>'
        + '<th class="tc-col-orient">Ориентация детали</th>'
        + '<th class="tc-col-fact">Факт, °</th>'
        + '</tr></thead>';

    function techCardStepRow(step, stepIndex, geom, dims, sequence, defaultPunchPlan) {
        var bendIdx = step.bendIdx;
        var bendInput = dims.bends[bendIdx] || { angle: 90, direction: 1 };
        var bendModel = geom.bends[bendIdx] || { bendAngleDeg: 180 - bendInput.angle, loadBendDeg: 180 - bendInput.angle, springbackDeg: 0, BA: 0 };
        var allAngles = geom.bends.map(function (bend) { return bend.bendAngleDeg; });
        var turnedBefore = stepIndex > 0 ? !!sequence[stepIndex - 1].partTurned : false;
        var thumb;
        if (dims && dims.tree) {
            var stepAngles = new Array(geom.bends.length);
            for (var ai = 0; ai < stepAngles.length; ai++) stepAngles[ai] = 0;
            for (var si = 0; si <= stepIndex; si++) {
                var sbIdx = sequence[si] ? ((sequence[si].bendIdx !== undefined) ? sequence[si].bendIdx : sequence[si].bendIndex) : -1;
                if (sbIdx >= 0 && sbIdx < stepAngles.length) stepAngles[sbIdx] = allAngles[sbIdx] || 90;
            }
            thumb = buildTechCardTreeIsoSvg(dims.tree, geom, stepAngles, bendIdx, { w: 68, h: 44, padX: 4, padY: 4, showLabels: false, className: 'tc-step-svg' });
        } else {
            thumb = buildTechCardProfileSvg(geom, dims, allAngles, bendIdx, turnedBefore, { w: 48, h: 36, padX: 3, padY: 3, maxScale: 0.8, strokeW: 1.6, showLabels: false, className: 'tc-step-svg', formedCount: stepIndex });
        }
        var directionText = bendInput.direction >= 0 ? 'вверх' : 'вниз';
        var punchText = step.punchType === 'acute' ? 'Прямой' : 'Гусёк';
        // Угол в нагруженном состоянии: заданный угол между полками минус
        // пружинение. Пружинение посчитано от поворота материала
        // (180° минус заданный угол), поэтому при равных условиях для острого угла оно больше.
        // Угловой ход — поворот материала под нагрузкой.
        var loadedAngle = bendModel.loadedAngle ?? (bendInput.angle - (Number(bendModel.springbackDeg)||0));
        var punchTravel = bendModel.loadBendDeg ?? (180-loadedAngle);
        var orientChip = step.turnBeforeStep
            ? '<span class="tc-chip tc-chip-turn">↻ Поворот' + (step.yawDeg !== undefined ? (' (' + step.yawDeg + '°)') : ' 180°') + '</span>'
            : '<span class="tc-chip tc-chip-muted">без поворота' + (step.yawDeg !== undefined ? (' (' + step.yawDeg + '°)') : '') + '</span>';
        var withdrawChip = step.withdrawalCollision ? '<span class="tc-chip tc-chip-warn">⚠ контакт при отводе</span>' : '';
        return '<tr>'
            + '<td><span class="tc-step-dot">' + (stepIndex + 1) + '</span></td>'
            + '<td class="tc-cell-thumb">' + thumb + '</td>'
            + '<td class="tc-cell-bend"><b>Г' + (bendIdx + 1) + '</b><span class="tc-sub">' + directionText + '</span></td>'
            + '<td class="tc-cell-angle" title="Угол между полками детали. «Нагр.» — угол в нагруженном состоянии: заданный минус пружинение. «Ход» — на сколько градусов доводит пуансон, это 180° минус угол под нагрузкой."><b>' + techCardEscape(techCardNumber(bendInput.angle, 0)) + '°</b><span class="tc-sub">нагр. ' + techCardEscape(techCardNumber(loadedAngle, 2)) + '°</span><span class="tc-sub">ход ' + techCardEscape(techCardNumber(punchTravel, 2)) + '°</span><span class="tc-sub">α BA ' + techCardEscape(techCardNumber(bendModel.allowanceDeg, 2)) + '°</span></td>'
            + '<td class="tc-cell-punch">' + punchText + ((step.punchPlan && step.punchPlan.ok) ? '<span class="tc-sub">' + techCardEscape(step.punchPlan.label) + '</span>' : ((defaultPunchPlan && defaultPunchPlan.ok) ? '<span class="tc-sub">' + techCardEscape(defaultPunchPlan.label) + '</span>' : '')) + '</td>'
            + '<td class="tc-cell-orient">' + orientChip + withdrawChip
            + '<span class="tc-sub">BA ' + techCardEscape(techCardNumber(bendModel.BA, 3)) + ' мм</span>'
            + '<span class="tc-sub">BD ' + techCardEscape(techCardNumber(bendModel.BD, 3)) + ' мм</span></td>'
            + '<td class="tc-cell-fact"><span class="tc-fact-box"></span></td>'
            + '</tr>';
    }

    function techCardInfeasibleBlock(solveResult, warnings) {
        var message = solveResult && solveResult.message ? solveResult.message : 'Нет результата проверки';
        return '<section class="tc-block tc-alert">'
            + '<div class="tc-alert-title">⚠ Последовательность не подтверждена расчётом</div>'
            + '<div class="tc-alert-msg">' + techCardEscape(message) + '</div>'
            + (warnings.length ? '<ul class="tc-alert-list">' + warnings.map(function (w) { return '<li>' + techCardEscape(w) + '</li>'; }).join('') + '</ul>' : '')
            + '<div class="tc-alert-foot">Не используйте карту как разрешение на изготовление: устраните причину и повторите расчёт.</div>'
            + '</section>';
    }

    function techCardSignsBlock() {
        return '<section class="tc-block tc-signs">'
            + '<div class="tc-sign"><span>Наладчик · подпись</span><i></i></div>'
            + '<div class="tc-sign"><span>Оператор · подпись</span><i></i></div>'
            + '<div class="tc-sign"><span>Контроль первой детали</span><i></i></div>'
            + '</section>';
    }

    function updateTechCardBindings() {
        var values = {
            order: fieldValue('techCardOrderInput'),
            quantity: fieldValue('techCardQuantityInput'),
            operator: fieldValue('techCardOperatorInput')
        };
        var nodes = document.querySelectorAll('[data-tech-bind]');
        Array.prototype.forEach.call(nodes, function (el) {
            var key = el.getAttribute('data-tech-bind');
            var value = values[key] || '—';
            if (key === 'quantity' && values.quantity) value += ' шт.';
            el.textContent = value;
        });
    }

    // Раскладываем блоки по листам A4 с реальным замером высоты.
    function layoutTechCardPages(blocks) {
        var host = document.createElement('div');
        host.className = 'tc-sheet';
        host.style.cssText = 'position:absolute;left:-99999px;top:0;width:210mm;min-height:0;height:auto;max-height:none;margin:0;box-shadow:none;';
        document.body.appendChild(host);

        var measure = function (html) {
            if (!html) return 0;
            host.innerHTML = html;
            var el = host.firstElementChild;
            return el ? el.getBoundingClientRect().height / MM + GAP : 0;
        };

        try {
            var headH = measure(blocks.head);
            var overviewH = measure(blocks.overview);
            var notesH = measure(blocks.notes);
            var signsH = measure(blocks.signs);
            var infeasibleH = measure(blocks.infeasible);
            var contH = measure(blocks.contHead);

            var theadH = 8, rowH = 16;
            if (blocks.rows.length) {
                host.innerHTML = '<div class="tc-block"><table class="tc-steps">' + blocks.tableHead + '<tbody>' + blocks.rows[0] + '</tbody></table></div>';
                var thead = host.querySelector('thead');
                var row = host.querySelector('tbody tr');
                if (thead) theadH = thead.getBoundingClientRect().height / MM + GAP;
                if (row) rowH = row.getBoundingClientRect().height / MM;
            }

            var pages = [];
            var page = null;
            var startPage = function () {
                page = { items: [], used: 0, table: null };
                var isFirst = pages.length === 0;
                pages.push(page);
                if (!isFirst) {
                    page.items.push({ html: blocks.contHead });
                    page.used += contH;
                }
            };
            var addBlock = function (html, height) {
                if (!html || !height) return;
                if (page.used + height > LIMIT && page.items.length) startPage();
                page.items.push({ html: html });
                page.used += height;
            };

            startPage();
            addBlock(blocks.head, headH);
            addBlock(blocks.overview, overviewH);
            if (blocks.infeasible) {
                addBlock(blocks.infeasible, infeasibleH);
            } else if (blocks.rows.length) {
                var i = 0;
                while (i < blocks.rows.length) {
                    if (!page.table) {
                        if (page.used + theadH + rowH > LIMIT && page.items.length) { startPage(); continue; }
                        page.table = { rows: [] };
                        page.items.push(page.table);
                        page.used += theadH;
                    }
                    if (page.used + rowH > LIMIT && page.table.rows.length) { startPage(); continue; }
                    page.table.rows.push(blocks.rows[i]);
                    page.used += rowH;
                    i += 1;
                }
            }
            addBlock(blocks.notes, notesH);
            if (signsH && page.used + signsH > LIMIT) startPage();
            page.items.push({ html: blocks.signs });
            page.used += signsH;

            var markup = pages.map(function (pg, idx) {
                var html = '';
                pg.items.forEach(function (item) {
                    if (item.rows) {
                        html += '<div class="tc-block tc-table-wrap"><table class="tc-steps">' + blocks.tableHead + '<tbody>' + item.rows.join('') + '</tbody></table></div>';
                    } else {
                        html += item.html;
                    }
                });
                var footer = '<footer class="tc-foot"><span>K-Bend · расчётная карта · ' + techCardEscape(blocks.dateText) + '</span><span>' + techCardEscape(blocks.partName) + '</span><span>Лист ' + (idx + 1) + ' из ' + pages.length + '</span></footer>';
                return '<section class="tc-sheet">' + html + footer + '</section>';
            }).join('');

            return { html: markup, pageCount: pages.length };
        } finally {
            document.body.removeChild(host);
        }
    }

    function buildTechCard(data) {
        data = data || {};
        var geom = data.geom;
        var dims = data.dims;
        if (!geom || !dims || !dims.segments || dims.segments.length === 0) {
            return {
                markup: '<section class="tc-sheet"><div class="tc-alert"><div class="tc-alert-title">Невозможно сформировать техкарту</div><div class="tc-alert-msg">Сначала задайте материал, толщину и геометрию детали.</div></div></section>',
                pageCount: 1,
                title: 'Технологическая карта K-Bend',
                partName: ''
            };
        }

        var totalLen = Number(data.totalLen) || 0;
        var bendLength = Number(data.bendLength) || 0;
        var solveResult = data.solveResult || null;
        var rawSequence = solveResult && Array.isArray(solveResult.sequence) ? solveResult.sequence : [];
        var isFeasible = !!(solveResult && solveResult.isFeasible);
        // Частичную последовательность не печатаем как рабочую инструкцию.
        var sequence = isFeasible ? rawSequence : [];
        var profileName = String(data.profileName || '').trim() || 'Без названия';
        var materialName = data.materialName || geom.matKey || '';
        var hasWithdrawalNotes = sequence.some(function (step) { return step.withdrawalCollision; });
        var statusKind = isFeasible ? (hasWithdrawalNotes ? 'warn' : 'ok') : 'bad';
        var statusShort = isFeasible ? (hasWithdrawalNotes ? 'Выполнима · контакт при отводе' : 'Выполнима') : 'Не подтверждена расчётом';
        var forceValue = String(data.forceValue === undefined || data.forceValue === null ? '—' : data.forceValue).trim() || '—';
        var manualPunch = data.manualPunch || 'auto';

        var punchName = 'Авто';
        if (sequence.length) {
            var types = {};
            sequence.forEach(function (step) { types[step.punchType] = true; });
            var typeKeys = Object.keys(types);
            punchName = typeKeys.length > 1 ? 'Прямой и «гусёк»' : (types.acute ? 'Прямой' : 'Гусёк');
        } else if (manualPunch === 'acute') {
            punchName = 'Прямой';
        } else if (manualPunch === 'gooseneck') {
            punchName = 'Гусёк';
        }

        var warnings = Array.isArray(data.warnings) ? data.warnings.map(function (w) { return String(w).trim(); }).filter(Boolean) : [];
        var dateText = data.dateText || new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

        var blocks = {
            partName: profileName,
            dateText: dateText,
            head: techCardHeadBlock(profileName, statusShort, statusKind, dateText),
            overview: techCardOverviewBlock(geom, dims, sequence, totalLen, materialName, punchName, forceValue, bendLength, data.flatPattern),
            tableHead: TECH_CARD_TABLE_HEAD,
            rows: sequence.map(function (step, idx) { return techCardStepRow(step, idx, geom, dims, sequence, data.punchPlan1D); }),
            infeasible: isFeasible ? '' : techCardInfeasibleBlock(solveResult, warnings),
            notes: '',
            signs: techCardSignsBlock(),
            contHead: '<div class="tc-block tc-cont-head"><b>' + techCardEscape(profileName) + '</b><span>технологическая карта · продолжение</span></div>'
        };

        if (isFeasible) {
            var notes = '<section class="tc-block tc-notes"><div class="tc-note tc-note-info"><b>Развёртка.</b> '+(geom.method==='nominal'?'По повороту готовой детали.':'Совместимость K-Bend. Для BA и BD из поворота готовой детали вычтена расчётная поправка.')+' α BA — поворот для расчёта припуска и вычета. Углы под нагрузкой приведены отдельно.</div>';
            notes += '<div class="tc-note tc-note-info"><b>Порядок действий.</b> Гнуть сверху вниз по таблице. Пуансон и матрицу не разворачивать; «Повернуть 180°» — разворот заготовки до установки в пресс. Схемы условные, размеры с них не снимать. Цвета: оранжевый — текущий гиб, синий — уже выполнен, серый — предстоит.</div>';
            notes += '<div class="tc-note tc-note-info"><b>Углы.</b> Задан угол между полками готовой детали. «Нагр.» — расчётный угол между полками под нагрузкой с учётом пружинения. «Ход» — поворот листа в градусах, равный 180° минус угол под нагрузкой.</div>';
            if (hasWithdrawalNotes) {
                notes += '<div class="tc-note tc-note-warn"><b>Контакт при отводе.</b> Расчёт отметил возможное касание на гибах ' + techCardEscape(sequence.filter(function (step) { return step.withdrawalCollision; }).map(function (step) { return step.bendIdx + 1; }).join(', ')) + '. Это не блокирует процесс: проверьте на пробной детали и при необходимости поправьте отвод.</div>';
            }
            if (warnings.length) {
                notes += '<div class="tc-note tc-note-warn"><b>Замечания расчёта.</b><ul class="tc-note-list">' + warnings.map(function (w) { return '<li>' + techCardEscape(w) + '</li>'; }).join('') + '</ul></div>';
            }
            notes += '</section>';
            blocks.notes = notes;
        }

        var laidOut = layoutTechCardPages(blocks);
        var title = 'Техкарта — ' + profileName;
        return {
            markup: laidOut.html,
            pageCount: laidOut.pageCount,
            title: title,
            partName: profileName
        };
    }

    function showTechCard(data) {
        var built = buildTechCard(data);
        currentMarkup = built.markup;
        currentTitle = built.title || currentTitle;
        var documentHost = document.getElementById('techCardDocument');
        if (documentHost) documentHost.innerHTML = currentMarkup;
        var overlay = document.getElementById('techCardOverlay');
        if (overlay) {
            overlay.hidden = false;
            overlay.classList.add('show');
            overlay.setAttribute('aria-hidden', 'false');
        }
        document.body.classList.remove('tech-card-printing');
        updateTechCardBindings();
        return built;
    }

    function closeTechCard() {
        var overlay = document.getElementById('techCardOverlay');
        if (overlay) {
            overlay.classList.remove('show');
            overlay.hidden = true;
            overlay.setAttribute('aria-hidden', 'true');
        }
        document.body.classList.remove('tech-card-printing');
    }

    function wrapStandalone(markup, title) {
        var safeTitle = techCardEscape(title || currentTitle || 'Технологическая карта K-Bend');
        var css = KB.ui.techCard && KB.ui.techCard.css ? KB.ui.techCard.css : '';
        return '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + safeTitle + '</title><style>' + css + '</style></head><body class="tech-card-standalone tech-card-printing"><div class="tc-export-toolbar"><button type="button" onclick="window.print()">Печать / сохранить PDF</button></div><main class="tech-card-document">' + markup + '</main></body></html>';
    }

    function downloadTechCardHtml() {
        if (!currentMarkup) showTechCard(collectContext ? collectContext() : null);
        updateTechCardBindings();
        var host = document.getElementById('techCardDocument');
        var html = wrapStandalone(host ? host.innerHTML : currentMarkup, currentTitle);
        var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        var filename = (currentTitle || 'K-Bend-techcard').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').slice(0, 90);
        link.href = url;
        link.download = filename + '.html';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }

    function initTechCard(collector) {
        collectContext = typeof collector === 'function' ? collector : null;
        if (initialized) return;
        initialized = true;

        var trigger = document.getElementById('btnTechCard');
        if (trigger) trigger.addEventListener('click', function () { showTechCard(collectContext ? collectContext() : null); });

        var closeBtn = document.getElementById('techCardCloseBtn');
        if (closeBtn) closeBtn.addEventListener('click', closeTechCard);

        var printBtn = document.getElementById('techCardPrintBtn');
        if (printBtn) printBtn.addEventListener('click', function () {
            updateTechCardBindings();
            document.body.classList.add('tech-card-printing');
            window.print();
        });

        var downloadBtn = document.getElementById('techCardDownloadBtn');
        if (downloadBtn) downloadBtn.addEventListener('click', downloadTechCardHtml);

        ['techCardOrderInput', 'techCardQuantityInput', 'techCardOperatorInput'].forEach(function (id) {
            var input = document.getElementById(id);
            if (input) input.addEventListener('input', updateTechCardBindings);
        });

        var overlay = document.getElementById('techCardOverlay');
        if (overlay) overlay.addEventListener('click', function (e) {
            if (e.target === overlay) closeTechCard();
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && overlay && overlay.classList.contains('show')) closeTechCard();
        });

        window.addEventListener('afterprint', function () { document.body.classList.remove('tech-card-printing'); });
    }

    KB.ui = KB.ui || {};
    var api = {
        css: (KB.ui.techCard && KB.ui.techCard.css) || '',
        escape: techCardEscape,
        number: techCardNumber,
        profileSvg: buildTechCardProfileSvg,
        flatSvg: buildTechCardFlatSvg,
        tableHead: TECH_CARD_TABLE_HEAD,
        layout: layoutTechCardPages,
        build: buildTechCard,
        show: showTechCard,
        close: closeTechCard,
        updateBindings: updateTechCardBindings,
        wrapStandalone: wrapStandalone,
        download: downloadTechCardHtml,
        init: initTechCard
    };
    KB.ui.techCard = Object.freeze(api);
})(window.KB = window.KB || {});

